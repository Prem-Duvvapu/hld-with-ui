package com.hld.replication;

import static com.hld.replication.ReplicationInput.*;

/** Descriptor bounds refer to the same constants used by whole-input validation. */
public record ReplicationLimits(int minActions, int maxActions, int maxWrites, int maxTimeMs,
        int maxValue, int maxIdLength, int maxEvents) {
    public static final int MAX_ID_LENGTH = 32;
    public static final ReplicationLimits CURRENT = new ReplicationLimits(1, MAX_ACTIONS, MAX_WRITES,
            MAX_TIME_MS, MAX_VALUE, MAX_ID_LENGTH, MAX_ACTIONS);
}
