package com.hld.partitioning;

import static com.hld.partitioning.PartitioningInput.*;
import java.util.HashSet;
import java.util.Set;

/** Validate the complete program before allocating run state; every accepted step executes. */
public final class PartitioningValidator {
    private PartitioningValidator() {}

    public static void validate(PartitioningInput input) {
        require(input != null, "input is required");
        require(SCHEMA_VERSION.equals(input.schemaVersion()), "unsupported schemaVersion");
        require(MODEL_VERSION.equals(input.modelVersion()), "unsupported modelVersion");
        require(input.records() != null && !input.records().isEmpty()
                && input.records().size() <= MAX_INITIAL_RECORDS, "records must contain 1–24 entries");
        var recordIds = new HashSet<String>();
        for (var record : input.records()) record(record, recordIds);
        layout(input.layout(), "layout");
        require(input.steps() != null && !input.steps().isEmpty() && input.steps().size() <= MAX_STEPS,
                "steps must contain 1–24 entries");
        var stepIds = new HashSet<String>();
        int reshards = 0;
        for (var step : input.steps()) {
            require(step != null, "steps cannot contain null");
            id(step.id(), "step id");
            require(stepIds.add(step.id()), "step ids must be unique");
            require(step.kind() != null, "step kind is required");
            boolean request = step.kind() == StepKind.POINT || step.kind() == StepKind.RANGE_SCAN;
            if (request) {
                require(step.field() != null, "field is required for POINT/RANGE_SCAN");
                bounded(step.count(), 1, MAX_COUNT, "count");
            } else require(step.field() == null && step.count() == null, "field/count only apply to POINT/RANGE_SCAN");
            if (step.kind() == StepKind.POINT) bounded(step.value(), 0, MAX_KEY, "value");
            else require(step.value() == null, "value only applies to POINT");
            if (step.kind() == StepKind.RANGE_SCAN) {
                bounded(step.from(), 0, MAX_KEY, "from");
                bounded(step.to(), 0, MAX_KEY, "to");
                require(step.from() <= step.to(), "from must not exceed to");
            } else require(step.from() == null && step.to() == null, "from/to only apply to RANGE_SCAN");
            if (step.kind() == StepKind.INSERT) record(step.record(), recordIds);
            else require(step.record() == null, "record only applies to INSERT");
            if (step.kind() == StepKind.RESHARD) { layout(step.layout(), "reshard layout"); reshards++; }
            else require(step.layout() == null, "layout only applies to RESHARD");
        }
        require(recordIds.size() <= MAX_TOTAL_RECORDS, "at most 32 records including inserts are allowed");
        require(reshards <= MAX_RESHARDS, "at most 4 reshards are allowed");
    }

    private static void record(RecordSpec record, Set<String> ids) {
        require(record != null, "records cannot contain null");
        id(record.id(), "record id");
        require(ids.add(record.id()), "record ids must be unique, including inserts");
        bounded(record.customer(), 0, MAX_KEY, "customer");
        bounded(record.day(), 0, MAX_KEY, "day");
    }

    private static void layout(Layout layout, String name) {
        require(layout != null, name + " is required");
        require(layout.keyField() != null, name + " keyField is required");
        require(layout.strategy() != null, name + " strategy is required");
        var partitions = layout.partitions();
        require(partitions != null && !partitions.isEmpty() && partitions.size() <= MAX_PARTITIONS,
                name + " must contain 1–6 partitions");
        var ids = new HashSet<String>();
        int previous = 0;
        for (int i = 0; i < partitions.size(); i++) {
            var partition = partitions.get(i);
            require(partition != null, name + " partitions cannot contain null");
            id(partition.id(), "partition id");
            require(ids.add(partition.id()), "partition ids must be unique within a layout");
            Integer upper = partition.upperExclusive();
            if (layout.strategy() == Strategy.HASH) require(upper == null, "HASH partitions have no upper bound");
            else if (i == partitions.size() - 1) require(upper == null, "the last RANGE partition owns the rest of the key space");
            else {
                bounded(upper, 1, MAX_KEY, "upperExclusive");
                require(upper > previous, "RANGE upper bounds must be strictly ascending");
                previous = upper;
            }
        }
    }

    private static void id(String value, String name) {
        require(value != null && value.matches(ID_PATTERN), name + " must be a supported identity");
    }

    private static void bounded(Integer value, int minimum, int maximum, String name) {
        require(value != null && value >= minimum && value <= maximum, name + " is outside its finite bound");
    }

    private static void require(boolean value, String message) {
        if (!value) throw new IllegalArgumentException(message);
    }
}
