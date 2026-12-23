package com.hld.partitioning;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** An authored table, layout and ordered workload; illustrative, never a measured production workload. */
public record PartitioningInput(String schemaVersion, String modelVersion, List<RecordSpec> records,
        Layout layout, List<Step> steps) {
    public static final String SCHEMA_VERSION = "1.0";
    public static final String MODEL_VERSION = "1.0.0";
    public static final String ID_PATTERN = "[a-z][a-z0-9-]{0,31}";
    public static final int MAX_INITIAL_RECORDS = 24;
    public static final int MAX_TOTAL_RECORDS = 32;
    public static final int MAX_STEPS = 24;
    public static final int MAX_RESHARDS = 4;
    public static final int MAX_PARTITIONS = 6;
    public static final int MAX_KEY = 999;
    public static final int MAX_COUNT = 1000;

    public PartitioningInput {
        records = owned(records);
        steps = owned(steps);
    }

    /** Copies while preserving null elements so the validator can reject them explicitly. */
    static <T> List<T> owned(List<T> values) {
        return values == null ? null : Collections.unmodifiableList(new ArrayList<>(values));
    }

    public enum KeyField { CUSTOMER, DAY }
    public enum Strategy { HASH, RANGE }
    public enum StepKind { POINT, RANGE_SCAN, INSERT, RESHARD }

    public record RecordSpec(String id, Integer customer, Integer day) {
        public int valueOf(KeyField field) {
            return field == KeyField.CUSTOMER ? customer : day;
        }
    }

    /** One partition is one logical storage location; a null upper bound is valid only where documented. */
    public record PartitionSpec(String id, Integer upperExclusive) {}

    public record Layout(KeyField keyField, Strategy strategy, List<PartitionSpec> partitions) {
        public Layout {
            partitions = owned(partitions);
        }
    }

    /** Field applicability depends on kind and is checked by {@link PartitioningValidator}. */
    public record Step(String id, StepKind kind, KeyField field, Integer value, Integer from, Integer to,
            Integer count, RecordSpec record, Layout layout) {}
}
