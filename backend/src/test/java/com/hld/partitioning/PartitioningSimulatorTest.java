package com.hld.partitioning;

import static com.hld.partitioning.PartitioningInput.*;
import static com.hld.partitioning.PartitioningPresets.*;
import static com.hld.partitioning.PartitioningResult.*;
import static org.assertj.core.api.Assertions.*;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Expected owners and counts were derived independently from the documented fmix32/range rules. */
class PartitioningSimulatorTest {
    final PartitioningSimulator simulator = new PartitioningSimulator();
    PartitioningResult run(String id) { return simulator.run(preset(id).input()); }
    EpochSummary epoch(PartitioningResult result, int number) { return result.epochs().get(number - 1); }
    List<Integer> visits(EpochSummary summary) { return summary.partitions().stream().map(PartitionLoad::visits).toList(); }

    @Test void fixedHashMatchesThePublishedFinalizerAndRangeOwnersFollowBounds() {
        assertThat(PartitioningSimulator.hash(7)).isEqualTo(415_870_660L);
        assertThat(PartitioningSimulator.hash(215)).isEqualTo(3_469_300_155L);
        assertThat(PartitioningSimulator.hash(0)).isZero();
        assertThat(PartitioningSimulator.owner(DAY_RANGES, 0)).isZero();
        assertThat(PartitioningSimulator.owner(DAY_RANGES, 99)).isZero();
        assertThat(PartitioningSimulator.owner(DAY_RANGES, 100)).isEqualTo(1);
        assertThat(PartitioningSimulator.owner(DAY_RANGES, 299)).isEqualTo(2);
        assertThat(PartitioningSimulator.owner(DAY_RANGES, 999)).isEqualTo(3);
        var initial = run("range-day-locality").initialState();
        assertThat(initial.partitions()).extracting(Partition::recordIds).containsExactly(
                List.of("order-01", "order-02", "order-03", "order-11"), List.of("order-04", "order-05", "order-12"),
                List.of("order-06", "order-07"), List.of("order-08", "order-09", "order-10"));
        assertThat(initial.partitions()).extracting(Partition::lowestKey).containsExactly(0, 100, 200, 300);
        assertThat(initial.partitions()).extracting(Partition::highestKey).containsExactly(99, 199, 299, 999);
        assertThat(initial.records()).allSatisfy(p -> assertThat(p.keyHash()).isNull());
    }

    @Test void rangeOnDayKeepsADayRangeLocalButBroadcastsACustomerLookup() {
        var result = run("range-day-locality");
        var scan = result.events().get(0);
        assertThat(scan.routing()).isEqualTo(Routing.TARGETED);
        assertThat(scan.routedPartitionIds()).containsExactly("p2");
        assertThat(scan.crossPartition()).isFalse();
        assertThat(scan.partitionVisits()).isEqualTo(50);
        assertThat(scan.matchedRecordIds()).containsExactly("order-04", "order-05", "order-12");
        var customer = result.events().get(1);
        assertThat(customer.routing()).isEqualTo(Routing.BROADCAST);
        assertThat(customer.fanOut()).isEqualTo(4);
        assertThat(customer.partitionVisits()).isEqualTo(80);
        assertThat(customer.matchedRecordIds()).containsExactly("order-05", "order-06");
        assertThat(result.events().get(2).routedPartitionIds()).containsExactly("p3");
        var summary = epoch(result, 1);
        assertThat(visits(summary)).containsExactly(20, 70, 30, 20);
        assertThat(summary.hottestPartitionIds()).containsExactly("p2");
        assertThat(summary.peakToEvenPermille()).isEqualTo(2000);
        assertThat(result.metrics().singlePartitionRequests()).isEqualTo(60);
        assertThat(result.metrics().crossPartitionRequests()).isEqualTo(20);
    }

    @Test void hashOnDayScattersTheSameRangeButKeepsAnEqualityTargeted() {
        var result = run("hash-day-scatter");
        var scan = result.events().get(0);
        assertThat(scan.routing()).isEqualTo(Routing.BROADCAST);
        assertThat(scan.routedPartitionIds()).containsExactly("p1", "p2", "p3", "p4");
        assertThat(scan.partitionVisits()).isEqualTo(200);
        assertThat(scan.matchedRecordIds()).containsExactly("order-04", "order-05", "order-12");
        assertThat(result.events().get(2).routedPartitionIds()).containsExactly("p4");
        assertThat(result.initialState().records()).filteredOn(p -> p.recordId().equals("order-06"))
                .singleElement().satisfies(p -> {
                    assertThat(p.keyHash()).isEqualTo(3_469_300_155L);
                    assertThat(p.partitionId()).isEqualTo("p4");
                });
        assertThat(result.initialState().partitions()).extracting(Partition::hashBucket).containsExactly(0, 1, 2, 3);
        var summary = epoch(result, 1);
        assertThat(visits(summary)).containsExactly(70, 70, 70, 80);
        assertThat(summary.peakToEvenPermille()).isEqualTo(1103);
        assertThat(result.metrics().partitionVisits()).isEqualTo(290);
    }

    @Test void monotonicNewDaysPileOntoTheLastRangeButSpreadUnderHash() {
        var range = run("range-new-days");
        assertThat(range.events()).allSatisfy(e -> assertThat(e.routedPartitionIds()).containsExactly("p4"));
        assertThat(visits(epoch(range, 1))).containsExactly(0, 0, 0, 6);
        assertThat(epoch(range, 1).peakToEvenPermille()).isEqualTo(4000);
        assertThat(range.finalState().partitions().get(3).recordIds()).hasSize(9);
        var hash = run("hash-new-days");
        assertThat(hash.events()).extracting(e -> e.routedPartitionIds().get(0)).containsExactly("p2", "p1", "p3", "p3", "p3", "p4");
        assertThat(visits(epoch(hash, 1))).containsExactly(1, 1, 3, 1);
        assertThat(epoch(hash, 1).peakToEvenPermille()).isEqualTo(2000);
        assertThat(hash.metrics().insertedRecords()).isEqualTo(6);
        assertThat(hash.metrics().finalRecords()).isEqualTo(18);
        assertThat(hash.events().get(0).matchedRecordIds()).containsExactly("order-361");
        assertThat(hash.events().get(0).postState().records()).hasSize(13);
    }

    @Test void oneHotCustomerDominatesOnePartitionAndIsReportedAsAHotKey() {
        var result = run("hot-customer");
        var summary = epoch(result, 1);
        assertThat(visits(summary)).containsExactly(640, 80, 0, 0);
        assertThat(summary.hottestPartitionIds()).containsExactly("p1");
        assertThat(summary.peakToEvenPermille()).isEqualTo(3555);
        assertThat(summary.keyLoads()).containsExactly(new KeyLoad(7, "p1", 600), new KeyLoad(15, "p2", 40),
                new KeyLoad(42, "p1", 40), new KeyLoad(84, "p2", 40));
        assertThat(result.metrics().crossPartitionRequests()).isZero();
    }

    @Test void morePartitionsMoveRecordsButNeverSplitOneHotKey() {
        var result = run("hot-customer-more-partitions");
        var reshard = result.events().get(4);
        assertThat(reshard.routing()).isEqualTo(Routing.NOT_A_REQUEST);
        assertThat(reshard.moves()).extracting(Move::recordId).containsExactly("order-01", "order-02", "order-03",
                "order-04", "order-09", "order-10", "order-11", "order-12");
        assertThat(reshard.moves().get(0)).isEqualTo(new Move("order-01", "p1", "p5"));
        assertThat(reshard.recordsConsidered()).isEqualTo(12);
        assertThat(result.epochs()).hasSize(2);
        assertThat(epoch(result, 1).closedByStepId()).isEqualTo("grow-to-six");
        assertThat(epoch(result, 2).closedByStepId()).isNull();
        assertThat(visits(epoch(result, 2))).containsExactly(40, 0, 0, 0, 600, 80);
        assertThat(epoch(result, 2).peakToEvenPermille()).isEqualTo(5000);
        assertThat(epoch(result, 2).keyLoads().get(0)).isEqualTo(new KeyLoad(7, "p5", 600));
        assertThat(reshard.postState().partitions()).allSatisfy(p -> assertThat(p.visits()).isZero());
        assertThat(reshard.postState().keyLoads()).isEmpty();
        assertThat(result.metrics().movedRecords()).isEqualTo(8);
    }

    @Test void splittingOneRangeMovesOnlyItsRecordsWhileStableIdsStayPut() {
        var result = run("range-split");
        assertThat(result.events().get(0).routedPartitionIds()).containsExactly("p4");
        assertThat(result.events().get(1).moves()).containsExactly(new Move("order-09", "p4", "p5"), new Move("order-10", "p4", "p5"));
        var after = result.events().get(2);
        assertThat(after.routedPartitionIds()).containsExactly("p4", "p5");
        assertThat(after.crossPartition()).isTrue();
        assertThat(after.matchedRecordIds()).containsExactly("order-09", "order-10");
        assertThat(after.postState().partitions().get(3).highestKey()).isEqualTo(339);
    }

    @Test void changingTheHashCountMovesMostRecords() {
        var result = run("hash-four-to-five");
        assertThat(result.events().get(1).moves()).extracting(Move::recordId).containsExactly("order-03", "order-04",
                "order-05", "order-06", "order-07", "order-09", "order-10", "order-11", "order-12");
        assertThat(result.events().get(0).routedPartitionIds()).containsExactly("p2");
        assertThat(result.events().get(2).routedPartitionIds()).containsExactly("p1");
        assertThat(result.metrics().movedRecords()).isEqualTo(9);
    }

    @Test void changingThePartitionKeySwapsWhichRequestsStayLocal() {
        var result = run("change-partition-key");
        assertThat(result.events()).extracting(Event::fanOut).containsExactly(4, 1, 0, 1, 4);
        assertThat(result.events()).extracting(Event::routing).containsExactly(Routing.BROADCAST, Routing.TARGETED,
                Routing.NOT_A_REQUEST, Routing.TARGETED, Routing.BROADCAST);
        assertThat(result.events().get(2).moves()).hasSize(10);
        assertThat(result.events().get(2).moves()).extracting(Move::recordId).doesNotContain("order-01", "order-02");
        assertThat(epoch(result, 1).keyLoads()).isEmpty();
        assertThat(epoch(result, 2).keyLoads()).containsExactly(new KeyLoad(42, "p1", 20));
        assertThat(result.finalState().layout()).isEqualTo(CUSTOMER_HASH);
        assertThat(result.finalState().epoch()).isEqualTo(2);
    }

    @Test void ownerIsVisitedWithoutAMatchAndOnePartitionNeverCrosses() {
        var missing = simulator.run(input(CUSTOMER_HASH, point("nobody", KeyField.CUSTOMER, 500, 3)));
        assertThat(missing.events().get(0).fanOut()).isEqualTo(1);
        assertThat(missing.events().get(0).partitionVisits()).isEqualTo(3);
        assertThat(missing.events().get(0).matchedRecordIds()).isEmpty();
        var one = simulator.run(input(hash(KeyField.DAY, 1), point("by-customer", KeyField.CUSTOMER, 7, 4),
                scan("days", KeyField.DAY, 0, 999, 2)));
        assertThat(one.events()).allSatisfy(e -> {
            assertThat(e.routing()).isEqualTo(Routing.BROADCAST);
            assertThat(e.crossPartition()).isFalse();
        });
        assertThat(one.metrics().crossPartitionRequests()).isZero();
        assertThat(one.epochs().get(0).peakToEvenPermille()).isEqualTo(1000);
        assertThat(one.initialState().partitions().get(0).recordIds()).hasSize(12);
    }

    @Test void tiesZeroLoadEpochsAndCountChangesAreExplicit() {
        var tie = simulator.run(input(DAY_RANGES, point("early", KeyField.DAY, 50, 5), point("middle", KeyField.DAY, 150, 5)));
        assertThat(tie.epochs().get(0).hottestPartitionIds()).containsExactly("p1", "p2");
        var idle = simulator.run(input(DAY_RANGES, reshard("immediately", DAY_HASH)));
        assertThat(idle.epochs().get(0).totalVisits()).isZero();
        assertThat(idle.epochs().get(0).hottestPartitionIds()).isEmpty();
        assertThat(idle.epochs().get(0).peakToEvenPermille()).isNull();
        assertThat(idle.epochs().get(1).peakToEvenPermille()).isNull();
        var same = simulator.run(input(DAY_RANGES, reshard("same-layout", DAY_RANGES)));
        assertThat(same.events().get(0).moves()).isEmpty();
        var doubled = simulator.run(input(DAY_RANGES, scan("recent-orders", KeyField.DAY, 120, 180, 100)));
        assertThat(doubled.events().get(0).partitionVisits()).isEqualTo(100);
        var wider = simulator.run(input(DAY_RANGES, scan("recent-orders", KeyField.DAY, 90, 210, 50)));
        assertThat(wider.events().get(0).routedPartitionIds()).containsExactly("p1", "p2", "p3");
        assertThat(wider.events().get(0).partitionVisits()).isEqualTo(150);
    }

    @Test void inputAndEverySnapshotAreOwnedAndEarlierSnapshotsMatchPrefixRuns() {
        var steps = new ArrayList<Step>(List.of(point("one", KeyField.DAY, 12, 1)));
        var records = new ArrayList<RecordSpec>(ORDERS);
        var input = new PartitioningInput(SCHEMA_VERSION, MODEL_VERSION, records, DAY_RANGES, steps);
        steps.add(point("two", KeyField.DAY, 12, 1)); records.clear();
        assertThat(input.steps()).hasSize(1); assertThat(input.records()).hasSize(12);
        assertThatThrownBy(() -> input.steps().add(null)).isInstanceOf(UnsupportedOperationException.class);
        var result = simulator.run(input);
        assertThatThrownBy(() -> result.events().clear()).isInstanceOf(UnsupportedOperationException.class);
        assertThatThrownBy(() -> result.finalState().partitions().get(0).recordIds().clear())
                .isInstanceOf(UnsupportedOperationException.class);
        for (var preset : all()) {
            var full = simulator.run(preset.input());
            assertThat(simulator.run(preset.input())).isEqualTo(full);
            for (int k = 1; k < preset.input().steps().size(); k++) {
                var prefix = new PartitioningInput(SCHEMA_VERSION, MODEL_VERSION, ORDERS, preset.input().layout(),
                        preset.input().steps().subList(0, k));
                assertThat(simulator.run(prefix).events()).isEqualTo(full.events().subList(0, k));
            }
        }
    }
}
