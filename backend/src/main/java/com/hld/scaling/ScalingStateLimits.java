package com.hld.scaling;

import static com.hld.scaling.ScalingStateInput.*;

/** Descriptor bounds refer to the same constants used by whole-input validation. */
public record ScalingStateLimits(int minNodes, int maxNodes, int maxWorkersPerNode,
        int maxQueueCapacity, int maxSessions, int minRequests, int maxRequests,
        int maxInputTimeMs, int maxAppTimeMs, int maxReadTimeMs, int maxStoreWorkers,
        int maxNodeFailures, int maxStoreOutages, int maxIdLength, int maxEvents,
        int maxVirtualTimeMs) {
    public static final ScalingStateLimits CURRENT = new ScalingStateLimits(1, MAX_NODES,
            MAX_WORKERS, MAX_QUEUE_CAPACITY, MAX_SESSIONS, 1, MAX_REQUESTS, MAX_INPUT_TIME_MS,
            MAX_APP_TIME_MS, MAX_READ_TIME_MS, MAX_STORE_WORKERS, MAX_NODES,
            MAX_STORE_OUTAGES, MAX_ID_LENGTH, MAX_EVENTS, MAX_VIRTUAL_TIME_MS);
}
