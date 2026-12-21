package com.hld.replication;

import static com.hld.replication.ReplicationInput.*;
import java.util.HashSet;

/** Validate the complete program before allocating run state; temporal rejection stays observable. */
public final class ReplicationValidator {
    private ReplicationValidator() {}
    public static void validate(ReplicationInput input) {
        require(input != null, "input is required");
        require(SCHEMA_VERSION.equals(input.schemaVersion()), "unsupported schemaVersion");
        require(MODEL_VERSION.equals(input.modelVersion()), "unsupported modelVersion");
        require(input.ackPolicy() != null, "ackPolicy is required");
        bounded(input.initialValue(), MAX_VALUE, "initialValue");
        require(input.actions() != null && !input.actions().isEmpty()
                && input.actions().size() <= MAX_ACTIONS, "actions must contain 1–32 entries");
        var ids = new HashSet<String>(); var writes = new HashSet<String>();
        int previous = -1;
        for (var action : input.actions()) {
            require(action != null, "actions cannot contain null");
            id(action.id(), "action id"); require(ids.add(action.id()), "action ids must be unique");
            bounded(action.timeMs(), MAX_TIME_MS, "timeMs");
            require(action.timeMs() >= previous, "actions must be ordered by timeMs");
            previous = action.timeMs();
            require(action.kind() != null, "action kind is required");
            boolean write = action.kind() == Kind.WRITE;
            boolean prefix = action.kind() == Kind.TRANSFER || action.kind() == Kind.APPLY;
            if (write) {
                id(action.writeId(), "writeId"); require(writes.add(action.writeId()), "writeIds must be unique");
                bounded(action.value(), MAX_VALUE, "write value");
            } else require(action.writeId() == null && action.value() == null, "write fields only apply to WRITE");
            if (prefix) id(action.throughWriteId(), "throughWriteId");
            else require(action.throughWriteId() == null, "throughWriteId only applies to TRANSFER/APPLY");
            require(action.kind() == Kind.READ ? action.target() != null : action.target() == null,
                    "target is required only for READ");
        }
        require(writes.size() <= MAX_WRITES, "at most 12 writes are allowed");
        for (var action : input.actions()) if (action.throughWriteId() != null)
            require(writes.contains(action.throughWriteId()), "throughWriteId must name an authored write");
    }
    private static void id(String value, String name) {
        require(value != null && value.matches(ID_PATTERN), name + " must be a supported identity");
    }
    private static void bounded(Integer value, int maximum, String name) {
        require(value != null && value >= 0 && value <= maximum, name + " is outside its finite bound");
    }
    private static void require(boolean value, String message) {
        if (!value) throw new IllegalArgumentException(message);
    }
}
