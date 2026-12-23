package com.hld.partitioning;

import static com.hld.partitioning.PartitioningInput.*;
import static com.hld.partitioning.PartitioningPresets.*;
import static org.assertj.core.api.Assertions.*;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class PartitioningSerializationTest {
    @Autowired ObjectMapper mapper;

    @Test void configuredMapperRoundTripsAllOriginalProgramsAndResultsWithoutWritingFixtures() {
        for (var preset : all()) {
            var result = new PartitioningSimulator().run(preset.input());
            assertThat(mapper.readValue(mapper.writeValueAsBytes(preset.input()), PartitioningInput.class)).isEqualTo(preset.input());
            assertThat(mapper.readValue(mapper.writeValueAsBytes(result), PartitioningResult.class)).isEqualTo(result);
            var tree = mapper.valueToTree(result);
            assertThat(tree.path("status").asString()).isEqualTo("completed");
            assertThat(tree.path("simulationId").asString()).isEqualTo("partitioning");
        }
    }

    @Test void maximumProgramHasCompleteSnapshotsAndBoundedActualConfiguredBytes() {
        var records = new ArrayList<RecordSpec>();
        for (int i = 0; i < MAX_INITIAL_RECORDS; i++) records.add(order("record-" + i, i * 41 % 1000, i * 37 % 1000));
        var steps = new ArrayList<Step>();
        for (int i = 0; i < MAX_TOTAL_RECORDS - MAX_INITIAL_RECORDS; i++)
            steps.add(insert("insert-" + i, "inserted-" + i, 900 + i, 990 + i % 10));
        for (int i = 0; i < MAX_RESHARDS; i++)
            steps.add(reshard("reshard-" + i, i % 2 == 0 ? hash(KeyField.CUSTOMER, MAX_PARTITIONS)
                    : range(KeyField.DAY, 100, 300, 500, 700, 900)));
        while (steps.size() < MAX_STEPS)
            steps.add(scan("scan-" + steps.size(), KeyField.CUSTOMER, 0, MAX_KEY, MAX_COUNT));
        var input = new PartitioningInput(SCHEMA_VERSION, MODEL_VERSION, records, hash(KeyField.DAY, MAX_PARTITIONS), steps);
        var result = new PartitioningSimulator().run(input);
        byte[] bytes = mapper.writeValueAsBytes(result);
        assertThat(bytes.length).isLessThan(2 * 1024 * 1024);
        assertThat(result.events()).hasSize(MAX_STEPS);
        assertThat(result.finalState().records()).hasSize(MAX_TOTAL_RECORDS);
        assertThat(result.epochs()).hasSize(MAX_RESHARDS + 1);
        assertThat(result.metrics().partitionVisits()).isEqualTo(8 + 12 * MAX_COUNT * MAX_PARTITIONS);
        System.out.printf("PARTITIONING_SERIALIZATION steps=%d records=%d partitions=%d inputBytes=%d resultBytes=%d%n",
                MAX_STEPS, MAX_TOTAL_RECORDS, MAX_PARTITIONS, mapper.writeValueAsBytes(input).length, bytes.length);
    }

    @Test void simultaneousRunsOfTheSameSimulatorRemainExactlyIndependent() throws Exception {
        var simulator = new PartitioningSimulator(); var presets = all();
        var expected = presets.stream().map(p -> simulator.run(p.input())).toList();
        var executor = Executors.newFixedThreadPool(4);
        try {
            var tasks = new ArrayList<Callable<PartitioningResult>>();
            for (int i = 0; i < 36; i++) { var preset = presets.get(i % presets.size()); tasks.add(() -> simulator.run(preset.input())); }
            var futures = executor.invokeAll(tasks);
            for (int i = 0; i < futures.size(); i++)
                assertThat(futures.get(i).get(10, TimeUnit.SECONDS)).isEqualTo(expected.get(i % expected.size()));
        } finally { executor.shutdownNow(); }
    }

    @Test void everySnapshotPlacesEachRecordOnceAndVisitsAgreeWithEvents() {
        for (var preset : all()) {
            var run = new PartitioningSimulator().run(preset.input());
            int epochVisits = 0;
            for (var event : run.events()) {
                var state = event.postState();
                var seen = new HashSet<String>();
                for (var partition : state.partitions()) for (var id : partition.recordIds()) assertThat(seen.add(id)).isTrue();
                assertThat(seen).hasSize(state.records().size());
                for (var placement : state.records())
                    assertThat(state.partitions()).filteredOn(p -> p.id().equals(placement.partitionId()))
                            .singleElement().satisfies(p -> assertThat(p.recordIds()).contains(placement.recordId()));
                assertThat(event.partitionVisits()).isEqualTo(event.requestCount() * event.fanOut());
                assertThat(event.crossPartition()).isEqualTo(event.fanOut() > 1);
                epochVisits = event.kind() == StepKind.RESHARD ? 0 : epochVisits + event.partitionVisits();
                assertThat(state.partitions().stream().mapToInt(PartitioningResult.Partition::visits).sum()).isEqualTo(epochVisits);
            }
            assertThat(run.epochs().stream().mapToInt(PartitioningResult.EpochSummary::totalVisits).sum())
                    .isEqualTo(run.metrics().partitionVisits());
        }
    }
}
