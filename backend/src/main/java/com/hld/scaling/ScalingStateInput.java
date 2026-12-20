package com.hld.scaling;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Complete finite read-only preference workload, not an HTTP session implementation. */
public record ScalingStateInput(String schemaVersion, String modelVersion, Placement placement,
        Routing routing, List<Node> nodes, List<Session> initialSessions, Store store,
        List<Request> requests, List<NodeFailure> nodeFailures, List<StoreOutage> storeOutages) {
    public static final String SCHEMA_VERSION = "1.0";
    public static final String MODEL_VERSION = "1.0.0";
    public static final String STORE_ID = "session-store";
    public static final String ID_PATTERN = "[a-z][a-z0-9-]{0,31}";
    public static final int MAX_ID_LENGTH = 32;
    public static final int MAX_STORE_WORKERS = 2;
    public static final int MAX_STORE_OUTAGES = 2;
    public static final int MAX_NODES = 3;
    public static final int MAX_WORKERS = 3;
    public static final int MAX_QUEUE_CAPACITY = 12;
    public static final int MAX_SESSIONS = 8;
    public static final int MAX_REQUESTS = 12;
    public static final int MAX_INPUT_TIME_MS = 10_000;
    public static final int MAX_APP_TIME_MS = 1_000;
    public static final int MAX_READ_TIME_MS = 500;
    public static final int MAX_EVENTS = 256;
    public static final int MAX_CALLBACKS = 256;
    public static final int MAX_VIRTUAL_TIME_MS = 60_000;

    public ScalingStateInput {
        nodes = own(nodes);
        initialSessions = own(initialSessions);
        requests = own(requests);
        nodeFailures = own(nodeFailures);
        storeOutages = own(storeOutages);
    }

    // Preserve malformed null entries for intentional domain validation, as in RetryInput.
    private static <T> List<T> own(List<T> values) {
        return values == null ? null : Collections.unmodifiableList(new ArrayList<>(values));
    }

    public enum Placement { REQUEST_INPUT, NODE_LOCAL, EXTERNAL }
    public enum Routing { ROUND_ROBIN, SESSION_AFFINITY }
    public enum Theme { BLUE, GREEN }
    public record Node(String id, Integer workers, Integer queueCapacity) {}
    public record Session(String id, Theme theme, String ownerId) {}
    public record Store(Integer workers, Integer queueCapacity, Integer readTimeMs) {}
    public record Request(String id, Integer arrivalTimeMs, Integer appTimeMs, String sessionId, Theme suppliedTheme) {}
    public record NodeFailure(String id, String nodeId, Integer failAtMs, Integer recoverAtMs) {}
    public record StoreOutage(String id, Integer downAtMs, Integer upAtMs) {}
}
