package com.hld.replication;

import java.util.List;
import com.hld.replication.ReplicationInput.NodeId;

/** Every collection is owned; an observation never changes as a later action executes. */
public record ReplicationResult(String schemaVersion, String modelVersion, String simulationId, String status,
        ReplicationInput input, List<String> assumptions, State initialState, List<Event> events,
        State finalState, Metrics metrics) {
    public ReplicationResult { assumptions = List.copyOf(assumptions); events = List.copyOf(events); }
    public enum CallerStatus { NOT_STARTED, REJECTED, WAITING, ACKNOWLEDGED, UNCERTAIN }
    public enum Outcome { EXECUTED, NO_CHANGE, REJECTED }
    public enum Freshness { CURRENT_LEADER_PREFIX, BEHIND_LEADER_PREFIX, NO_LEADER_REFERENCE, UNAVAILABLE }
    public record Entry(String writeId, int epoch, int position, int value) {}
    public record Node(NodeId id, boolean available, List<Entry> received, List<Entry> applied, int visibleValue) {
        public Node { received = List.copyOf(received); applied = List.copyOf(applied); }
    }
    public record Write(String id, int value, CallerStatus callerStatus, Integer acceptedAtMs,
            Integer acknowledgedAtMs, NodeId acceptingNode, Integer epoch, Integer position) {}
    public record Read(String actionId, int timeMs, NodeId node, Integer value,
            String observedWriteId, String referenceWriteId, Freshness freshness) {}
    public record State(int timeMs, NodeId activeLeader, int epoch, boolean promoted,
            Node leader, Node replica, List<Write> writes, List<Read> reads,
            List<String> acknowledgedMissingOnPromotion) {
        public State { writes = List.copyOf(writes); reads = List.copyOf(reads);
            acknowledgedMissingOnPromotion = List.copyOf(acknowledgedMissingOnPromotion); }
    }
    public record Event(int sequence, String actionId, int timeMs, ReplicationInput.Kind kind,
            Outcome outcome, String explanation, List<String> newlyAcknowledgedWriteIds,
            List<String> newlyUncertainWriteIds, State postState) {
        public Event { newlyAcknowledgedWriteIds = List.copyOf(newlyAcknowledgedWriteIds);
            newlyUncertainWriteIds = List.copyOf(newlyUncertainWriteIds); }
    }
    public record Metrics(int authoredActions, int executedActions, int rejectedActions, int noChangeActions,
            int authoredWrites, int acknowledgedWrites, int waitingWrites, int uncertainWrites,
            int rejectedWrites, int successfulReads, int unavailableReads, int behindLeaderReads,
            List<String> acknowledgedMissingOnPromotion) {
        public Metrics { acknowledgedMissingOnPromotion = List.copyOf(acknowledgedMissingOnPromotion); }
    }
}
