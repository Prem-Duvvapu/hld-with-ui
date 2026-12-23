package com.hld.partitioning;

import static com.hld.partitioning.PartitioningInput.*;

/** Descriptor bounds refer to the same constants used by whole-input validation. */
public record PartitioningLimits(int minRecords, int maxInitialRecords, int maxTotalRecords, int minSteps,
        int maxSteps, int maxReshards, int minPartitions, int maxPartitions, int maxKey, int maxCount,
        int maxIdLength, int maxEvents) {
    public static final int MAX_ID_LENGTH = 32;
    public static final PartitioningLimits CURRENT = new PartitioningLimits(1, MAX_INITIAL_RECORDS,
            MAX_TOTAL_RECORDS, 1, MAX_STEPS, MAX_RESHARDS, 1, MAX_PARTITIONS, MAX_KEY, MAX_COUNT, MAX_ID_LENGTH,
            MAX_STEPS);
}
