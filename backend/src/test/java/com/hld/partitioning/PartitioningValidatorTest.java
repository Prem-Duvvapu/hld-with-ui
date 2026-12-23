package com.hld.partitioning;

import static com.hld.partitioning.PartitioningInput.*;
import static com.hld.partitioning.PartitioningPresets.*;
import static org.assertj.core.api.Assertions.*;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class PartitioningValidatorTest {
    void reject(PartitioningInput input) {
        assertThatIllegalArgumentException().isThrownBy(() -> PartitioningValidator.validate(input));
        assertThatIllegalArgumentException().isThrownBy(() -> new PartitioningSimulator().run(input));
    }
    void accept(PartitioningInput input) { assertThatCode(() -> PartitioningValidator.validate(input)).doesNotThrowAnyException(); }
    PartitioningInput records(List<RecordSpec> records) {
        return new PartitioningInput(SCHEMA_VERSION, MODEL_VERSION, records, DAY_RANGES, List.of(point("one", KeyField.DAY, 1, 1)));
    }
    PartitioningInput layout(Layout layout) { return input(layout, point("one", KeyField.DAY, 1, 1)); }
    PartitioningInput steps(Step... steps) { return input(DAY_RANGES, steps); }
    Layout layout(Strategy strategy, PartitionSpec... specs) { return new Layout(KeyField.DAY, strategy, Arrays.asList(specs)); }
    PartitionSpec p(String id, Integer upper) { return new PartitionSpec(id, upper); }

    @Test void everyPresetIsAcceptedAndVersionsAreExact() {
        for (var preset : all()) accept(preset.input());
        reject(null);
        for (String version : Arrays.asList(null, "", "1.1", "1.0.0"))
            reject(new PartitioningInput(version, MODEL_VERSION, ORDERS, DAY_RANGES, List.of(point("one", KeyField.DAY, 1, 1))));
        for (String version : Arrays.asList(null, "", "1.0", "1.0.1"))
            reject(new PartitioningInput(SCHEMA_VERSION, version, ORDERS, DAY_RANGES, List.of(point("one", KeyField.DAY, 1, 1))));
    }

    @Test void recordsAreBoundedUniqueAndWithinTheKeyDomain() {
        reject(records(null)); reject(records(List.of())); reject(records(Arrays.asList((RecordSpec) null)));
        var many = new ArrayList<RecordSpec>();
        for (int i = 0; i < MAX_INITIAL_RECORDS; i++) many.add(order("r" + i, i, i));
        accept(records(many));
        many.add(order("one-more", 1, 1)); reject(records(many));
        reject(records(List.of(order("same", 1, 1), order("same", 2, 2))));
        for (String id : Arrays.asList(null, "", "A", "1a", " a", "a ", "é", "a".repeat(33)))
            reject(records(List.of(new RecordSpec(id, 1, 1))));
        for (Integer value : Arrays.asList(null, -1, 1000, Integer.MAX_VALUE)) {
            reject(records(List.of(new RecordSpec("r", value, 1))));
            reject(records(List.of(new RecordSpec("r", 1, value))));
        }
        accept(records(List.of(order("a".repeat(32), 0, MAX_KEY))));
    }

    @Test void layoutsAreClosedForEachStrategy() {
        reject(layout((Layout) null));
        reject(layout(new Layout(null, Strategy.HASH, List.of(p("p1", null)))));
        reject(layout(new Layout(KeyField.DAY, null, List.of(p("p1", null)))));
        reject(layout(new Layout(KeyField.DAY, Strategy.HASH, null)));
        reject(layout(new Layout(KeyField.DAY, Strategy.HASH, List.of())));
        reject(layout(layout(Strategy.HASH, (PartitionSpec) null)));
        reject(layout(hash(KeyField.DAY, MAX_PARTITIONS + 1)));
        accept(layout(hash(KeyField.DAY, MAX_PARTITIONS)));
        accept(layout(range(KeyField.DAY, 1, 2, 3, 4, MAX_KEY)));
        reject(layout(layout(Strategy.HASH, p("p1", null), p("p1", null))));
        reject(layout(layout(Strategy.HASH, p("P1", null))));
        reject(layout(layout(Strategy.HASH, p("p1", 10), p("p2", null))));
        accept(layout(layout(Strategy.RANGE, p("only", null))));
        reject(layout(layout(Strategy.RANGE, p("p1", 100), p("p2", 100))));
        reject(layout(layout(Strategy.RANGE, p("p1", 200), p("p2", 100), p("p3", null))));
        reject(layout(layout(Strategy.RANGE, p("p1", 0), p("p2", null))));
        reject(layout(layout(Strategy.RANGE, p("p1", 1000), p("p2", null))));
        reject(layout(layout(Strategy.RANGE, p("p1", null), p("p2", null))));
        reject(layout(layout(Strategy.RANGE, p("p1", 100), p("p2", 200))));
    }

    @Test void stepsAreBoundedUniqueAndFieldsApplyOnlyToTheirKind() {
        reject(new PartitioningInput(SCHEMA_VERSION, MODEL_VERSION, ORDERS, DAY_RANGES, null));
        reject(new PartitioningInput(SCHEMA_VERSION, MODEL_VERSION, ORDERS, DAY_RANGES, List.of()));
        reject(new PartitioningInput(SCHEMA_VERSION, MODEL_VERSION, ORDERS, DAY_RANGES, Arrays.asList((Step) null)));
        var many = new ArrayList<Step>();
        for (int i = 0; i < MAX_STEPS; i++) many.add(point("s" + i, KeyField.DAY, 1, 1));
        accept(input(DAY_RANGES, many.toArray(Step[]::new)));
        many.add(point("extra", KeyField.DAY, 1, 1)); reject(input(DAY_RANGES, many.toArray(Step[]::new)));
        reject(steps(point("dup", KeyField.DAY, 1, 1), point("dup", KeyField.DAY, 2, 1)));
        reject(steps(new Step("kindless", null, null, null, null, null, null, null, null)));
        for (Integer count : Arrays.asList(null, 0, MAX_COUNT + 1)) {
            reject(steps(new Step("p", StepKind.POINT, KeyField.DAY, 1, null, null, count, null, null)));
            reject(steps(new Step("s", StepKind.RANGE_SCAN, KeyField.DAY, null, 1, 2, count, null, null)));
        }
        for (Integer key : Arrays.asList(null, -1, MAX_KEY + 1)) {
            reject(steps(new Step("p", StepKind.POINT, KeyField.DAY, key, null, null, 1, null, null)));
            reject(steps(new Step("s", StepKind.RANGE_SCAN, KeyField.DAY, null, key, 2, 1, null, null)));
            reject(steps(new Step("s", StepKind.RANGE_SCAN, KeyField.DAY, null, 1, key, 1, null, null)));
        }
        reject(steps(scan("backwards", KeyField.DAY, 5, 4, 1)));
        accept(steps(scan("one-day", KeyField.DAY, 4, 4, MAX_COUNT)));
        reject(steps(new Step("p", StepKind.POINT, null, 1, null, null, 1, null, null)));
        var record = order("new-order", 1, 1);
        // Each kind rejects every field that belongs only to another kind.
        reject(steps(new Step("p", StepKind.POINT, KeyField.DAY, 1, 1, null, 1, null, null)));
        reject(steps(new Step("p", StepKind.POINT, KeyField.DAY, 1, null, null, 1, record, null)));
        reject(steps(new Step("p", StepKind.POINT, KeyField.DAY, 1, null, null, 1, null, DAY_HASH)));
        reject(steps(new Step("s", StepKind.RANGE_SCAN, KeyField.DAY, 1, 1, 2, 1, null, null)));
        reject(steps(new Step("i", StepKind.INSERT, KeyField.DAY, null, null, null, null, record, null)));
        reject(steps(new Step("i", StepKind.INSERT, null, null, null, null, 1, record, null)));
        reject(steps(new Step("i", StepKind.INSERT, null, null, null, null, null, null, null)));
        reject(steps(new Step("i", StepKind.INSERT, null, null, null, null, null, record, DAY_HASH)));
        reject(steps(new Step("r", StepKind.RESHARD, null, null, null, null, null, null, null)));
        reject(steps(new Step("r", StepKind.RESHARD, KeyField.DAY, null, null, null, null, null, DAY_HASH)));
        reject(steps(new Step("r", StepKind.RESHARD, null, null, null, null, null, record, DAY_HASH)));
        reject(steps(reshard("bad-layout", layout(Strategy.HASH, p("p1", 5)))));
    }

    @Test void insertsShareTheRecordNamespaceAndReshardsAndTotalsAreBounded() {
        reject(steps(insert("dup-of-initial", "order-01", 1, 1)));
        reject(steps(insert("a", "order-new", 1, 1), insert("b", "order-new", 2, 2)));
        reject(steps(insert("bad", "order-new", 1, MAX_KEY + 1)));
        var full = new ArrayList<Step>();
        for (int i = 0; i < MAX_TOTAL_RECORDS - ORDERS.size(); i++) full.add(insert("i" + i, "new-" + i, i, i));
        accept(input(DAY_RANGES, full.toArray(Step[]::new)));
        full.add(insert("overflow", "new-overflow", 1, 1)); reject(input(DAY_RANGES, full.toArray(Step[]::new)));
        var reshards = new ArrayList<Step>();
        for (int i = 0; i < MAX_RESHARDS; i++) reshards.add(reshard("r" + i, i % 2 == 0 ? DAY_HASH : DAY_RANGES));
        accept(input(DAY_RANGES, reshards.toArray(Step[]::new)));
        reshards.add(reshard("fifth", DAY_HASH)); reject(input(DAY_RANGES, reshards.toArray(Step[]::new)));
    }
}
