package com.hld.replication;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Authored logical actions; neither physical database configuration nor network measurements. */
public record ReplicationInput(String schemaVersion, String modelVersion, AckPolicy ackPolicy,
        Integer initialValue, List<Action> actions) {
    public static final String SCHEMA_VERSION = "1.0";
    public static final String MODEL_VERSION = "1.0.0";
    public static final String ID_PATTERN = "[a-z][a-z0-9-]{0,31}";
    public static final int MAX_ACTIONS = 32;
    public static final int MAX_WRITES = 12;
    public static final int MAX_TIME_MS = 10_000;
    public static final int MAX_VALUE = 100;
    public ReplicationInput {
        actions = actions == null ? null : Collections.unmodifiableList(new ArrayList<>(actions));
    }
    public enum AckPolicy { LOCAL, REPLICA_RECEIVED, REPLICA_APPLIED }
    public enum Kind { WRITE, TRANSFER, APPLY, READ, LOSE_LEADER, LOSE_REPLICA, PROMOTE }
    public enum NodeId { LEADER, REPLICA }
    public record Action(String id, Integer timeMs, Kind kind, String writeId, Integer value,
            String throughWriteId, NodeId target) {}
}
