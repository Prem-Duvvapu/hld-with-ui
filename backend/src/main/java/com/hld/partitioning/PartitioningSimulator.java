package com.hld.partitioning;

import static com.hld.partitioning.PartitioningInput.*;
import static com.hld.partitioning.PartitioningResult.*;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** A finite authored analysis; every mutable object belongs to one invocation. */
public final class PartitioningSimulator {
    public static final String SIMULATION_ID = "partitioning";
    public static final List<String> ASSUMPTIONS = List.of(
            "Records, keys and request counts are original illustrative values, not a measured production workload.",
            "Each partition is one logical storage location identified by its stable ID; a record moves exactly when its owning partition ID changes.",
            "HASH placement applies the fixed public-domain MurmurHash3 fmix32 finalizer to the key value, unsigned, modulo the partition count; no seed is used.",
            "RANGE placement uses ascending exclusive upper bounds; the last partition owns the rest of the key space through 999.",
            "Routing is a declared rule: equality on the key field visits its owner; a key-field range under RANGE visits intersecting ranges; every other request visits all partitions.",
            "The router never inspects stored records to narrow a fan-out; an owner is visited even when no record matches.",
            "One request instance costs one visit on every routed partition. Steps execute in input order; there is no clock, latency, concurrency or throughput.",
            "A reshard reassigns every record at once and closes the current load epoch; copy duration, dual writes and blocked traffic are not modeled.",
            "Hot-key units count only targeted POINT and INSERT steps on the current key field.",
            "Consistent hashing, virtual nodes, replication, secondary indexes, balancing and cross-partition transactions are not modeled.");

    public PartitioningResult run(PartitioningInput input) {
        PartitioningValidator.validate(input);
        return new Execution(input).run();
    }

    /** MurmurHash3 fmix32 (public domain, Austin Appleby), returned as an unsigned value. */
    public static long hash(int keyValue) {
        int h = keyValue;
        h ^= h >>> 16; h *= 0x85ebca6b; h ^= h >>> 13; h *= 0xc2b2ae35; h ^= h >>> 16;
        return Integer.toUnsignedLong(h);
    }

    /** Owning partition position for one key value under a validated layout. */
    public static int owner(Layout layout, int keyValue) {
        var partitions = layout.partitions();
        if (layout.strategy() == Strategy.HASH) return (int) (hash(keyValue) % partitions.size());
        for (int i = 0; i < partitions.size() - 1; i++) if (keyValue < partitions.get(i).upperExclusive()) return i;
        return partitions.size() - 1;
    }

    private static final class Execution {
        final PartitioningInput input;
        final List<RecordSpec> records = new ArrayList<>();
        final List<Event> events = new ArrayList<>();
        final List<EpochSummary> epochs = new ArrayList<>();
        Layout layout;
        int epoch = 1;
        int[] visits;
        Map<Integer, Integer> keyUnits = new TreeMap<>();

        Execution(PartitioningInput input) {
            this.input = input;
            records.addAll(input.records());
            startEpoch(input.layout());
        }

        void startEpoch(Layout next) {
            layout = next; visits = new int[next.partitions().size()]; keyUnits = new TreeMap<>();
        }

        PartitioningResult run() {
            var initial = snapshot();
            int requests = 0, single = 0, cross = 0, totalVisits = 0, inserted = 0, moved = 0, requestSteps = 0, reshards = 0;
            for (var step : input.steps()) {
                var event = execute(step);
                events.add(event);
                if (step.kind() == StepKind.RESHARD) { reshards++; moved += event.moves().size(); continue; }
                requestSteps++;
                requests += event.requestCount();
                totalVisits += event.partitionVisits();
                if (event.crossPartition()) cross += event.requestCount(); else single += event.requestCount();
                if (step.kind() == StepKind.INSERT) inserted++;
            }
            epochs.add(summary(null));
            var metrics = new Metrics(events.size(), requestSteps, reshards, requests, single, cross, totalVisits,
                    inserted, moved, records.size());
            return new PartitioningResult(SCHEMA_VERSION, MODEL_VERSION, SIMULATION_ID, "completed", input, ASSUMPTIONS,
                    initial, events, snapshot(), epochs, metrics);
        }

        Event execute(Step step) {
            return switch (step.kind()) {
                case POINT -> point(step);
                case RANGE_SCAN -> scan(step);
                case INSERT -> insert(step);
                case RESHARD -> reshard(step);
            };
        }

        Event point(Step step) {
            boolean targeted = step.field() == layout.keyField();
            var routed = targeted ? List.of(owner(layout, step.value())) : all();
            if (targeted) keyUnits.merge(step.value(), step.count(), Integer::sum);
            var matched = matching(step.field(), step.value(), step.value());
            String why = targeted
                    ? "Equality on the partition key " + layout.keyField() + " routes to its owner only"
                    : step.field() + " is not the partition key " + layout.keyField() + ", so every partition is asked";
            return request(step, targeted ? Routing.TARGETED : Routing.BROADCAST, routed, step.count(), matched,
                    why + "; " + matched.size() + " record(s) match.");
        }

        Event scan(Step step) {
            boolean keyed = step.field() == layout.keyField();
            boolean targeted = keyed && layout.strategy() == Strategy.RANGE;
            var routed = new ArrayList<Integer>();
            if (targeted) {
                for (int i = 0; i < layout.partitions().size(); i++)
                    if (lowest(i) <= step.to() && highest(i) >= step.from()) routed.add(i);
            } else routed.addAll(all());
            var matched = matching(step.field(), step.from(), step.to());
            String why = targeted ? "The key range intersects " + routed.size() + " partition range(s)"
                    : keyed ? "Hash placement does not keep neighbouring " + layout.keyField() + " values together, so every partition is asked"
                    : step.field() + " is not the partition key " + layout.keyField() + ", so every partition is asked";
            return request(step, targeted ? Routing.TARGETED : Routing.BROADCAST, routed, step.count(), matched,
                    why + "; " + matched.size() + " record(s) match.");
        }

        Event insert(Step step) {
            var record = step.record();
            records.add(record);
            int key = record.valueOf(layout.keyField());
            keyUnits.merge(key, 1, Integer::sum);
            int target = owner(layout, key);
            return request(step, Routing.TARGETED, List.of(target), 1, List.of(record.id()),
                    "Insert " + record.id() + " goes to the owner of " + layout.keyField() + " " + key + ".");
        }

        Event request(Step step, Routing routing, List<Integer> routed, int count, List<String> matched, String why) {
            for (int index : routed) visits[index] += count;
            var ids = routed.stream().map(i -> layout.partitions().get(i).id()).toList();
            return new Event(events.size() + 1, step.id(), step.kind(), routing, ids, routed.size(), routed.size() > 1,
                    count, count * routed.size(), matched, List.of(), records.size(), why, snapshot());
        }

        Event reshard(Step step) {
            var next = step.layout();
            var moves = new ArrayList<Move>();
            for (var record : records) {
                String from = partitionId(layout, record), to = partitionId(next, record);
                if (!from.equals(to)) moves.add(new Move(record.id(), from, to));
            }
            epochs.add(summary(step.id()));
            epoch++;
            startEpoch(next);
            return new Event(events.size() + 1, step.id(), step.kind(), Routing.NOT_A_REQUEST, List.of(), 0, false, 0, 0,
                    List.of(), moves, records.size(), "Resharding to " + next.strategy() + " on " + next.keyField() + " moved "
                    + moves.size() + " of " + records.size() + " records; epoch " + epoch + " starts with zero load.", snapshot());
        }

        String partitionId(Layout target, RecordSpec record) {
            return target.partitions().get(owner(target, record.valueOf(target.keyField()))).id();
        }

        List<Integer> all() {
            var indexes = new ArrayList<Integer>();
            for (int i = 0; i < layout.partitions().size(); i++) indexes.add(i);
            return indexes;
        }

        List<String> matching(KeyField field, int from, int to) {
            return records.stream().filter(r -> r.valueOf(field) >= from && r.valueOf(field) <= to).map(RecordSpec::id).toList();
        }

        int lowest(int index) { return index == 0 ? 0 : layout.partitions().get(index - 1).upperExclusive(); }

        int highest(int index) {
            Integer upper = layout.partitions().get(index).upperExclusive();
            return upper == null ? MAX_KEY : upper - 1;
        }

        List<String> held(int index) {
            return records.stream().filter(r -> owner(layout, r.valueOf(layout.keyField())) == index).map(RecordSpec::id).toList();
        }

        List<KeyLoad> keyLoads() {
            return keyUnits.entrySet().stream()
                    .map(e -> new KeyLoad(e.getKey(), layout.partitions().get(owner(layout, e.getKey())).id(), e.getValue()))
                    .sorted(Comparator.comparingInt(KeyLoad::units).reversed().thenComparingInt(KeyLoad::keyValue)).toList();
        }

        State snapshot() {
            boolean range = layout.strategy() == Strategy.RANGE;
            var partitions = new ArrayList<Partition>();
            for (int i = 0; i < layout.partitions().size(); i++)
                partitions.add(new Partition(layout.partitions().get(i).id(), range ? lowest(i) : null,
                        range ? highest(i) : null, range ? null : i, held(i), visits[i]));
            var placements = records.stream().map(r -> {
                int key = r.valueOf(layout.keyField());
                return new Placement(r.id(), r.customer(), r.day(), key, range ? null : hash(key),
                        layout.partitions().get(owner(layout, key)).id());
            }).toList();
            return new State(epoch, layout, partitions, placements, keyLoads());
        }

        EpochSummary summary(String closedBy) {
            var loads = new ArrayList<PartitionLoad>();
            int total = 0, hottest = 0;
            for (int i = 0; i < visits.length; i++) {
                loads.add(new PartitionLoad(layout.partitions().get(i).id(), visits[i], held(i).size()));
                total += visits[i]; hottest = Math.max(hottest, visits[i]);
            }
            var hottestIds = new ArrayList<String>();
            if (total > 0) for (var load : loads) if (load.visits() == hottest) hottestIds.add(load.partitionId());
            Integer permille = total == 0 ? null : (int) ((long) hottest * visits.length * 1000 / total);
            return new EpochSummary(epoch, layout, closedBy, loads, total, hottest, hottestIds, permille, keyLoads());
        }
    }
}
