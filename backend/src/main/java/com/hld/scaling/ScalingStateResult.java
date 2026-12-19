package com.hld.scaling;

import com.hld.scaling.ScalingStateInput.Session;
import com.hld.scaling.ScalingStateInput.Theme;
import java.util.List;

/** Immutable logical evidence. Theme lookup, returned page and retained state are separate facts. */
public record ScalingStateResult(String simulationId, String schemaVersion, String modelVersion,
        String kind, String status, ScalingStateInput input, State initialState, List<Event> events,
        State finalState, List<Outcome> outcomes, Metrics metrics, List<String> assumptions) {
    public ScalingStateResult {
        events = List.copyOf(events);
        outcomes = List.copyOf(outcomes);
        assumptions = List.copyOf(assumptions);
    }

    public record State(int timeMs, List<NodeState> nodes, List<Binding> bindings,
            StoreState store, List<RequestState> requests) {
        public State { nodes = List.copyOf(nodes); bindings = List.copyOf(bindings); requests = List.copyOf(requests); }
    }
    public record NodeState(String id, boolean available, List<WebWorkerState> workers,
            List<String> queuedRequestIds, List<Session> localSessions) {
        public NodeState { workers = List.copyOf(workers); queuedRequestIds = List.copyOf(queuedRequestIds); localSessions = List.copyOf(localSessions); }
    }
    public record WebWorkerState(String id, String requestId, WorkerPhase phase, Integer scheduledFinishAtMs) {}
    public record Binding(String sessionId, String nodeId) {}
    public record StoreState(boolean available, List<Session> sessions, List<ReadWorkerState> workers,
            List<String> queuedReadIds, List<ReadState> reads, int outstandingOrphanReads) {
        public StoreState { sessions = List.copyOf(sessions); workers = List.copyOf(workers); queuedReadIds = List.copyOf(queuedReadIds); reads = List.copyOf(reads); }
    }
    public record ReadWorkerState(String id, String readId, Integer scheduledFinishAtMs) {}
    public record ReadState(String id, String requestId, String nodeId, String sessionId, ReadPhase phase,
            int offeredAtMs, Integer admittedAtMs, Integer startedAtMs, Integer finishedAtMs,
            int queueWaitMs, LookupResult lookupResult, Theme observedTheme, FailureReason reason,
            boolean callerWaiting, boolean everOrphanedByNodeLoss, Integer orphanedAtMs) {}
    public record RequestState(String id, int arrivalTimeMs, Phase phase, String nodeId,
            String workerId, Integer webStartedAtMs, String readId, Integer appStartedAtMs,
            Integer finishedAtMs, int webQueueWaitMs, int storeQueueWaitMs, int appWorkElapsedMs,
            LookupResult lookupResult, Theme resolvedTheme, Theme returnedTheme, FailureReason reason) {}
    public record Outcome(String requestId, String nodeId, OutcomeKind outcome, FailureReason reason,
            int arrivalTimeMs, Integer webStartedAtMs, int finishedAtMs, int durationMs,
            int webQueueWaitMs, int storeQueueWaitMs, int appWorkMs, Theme resolvedTheme, Theme returnedTheme) {}
    public record Event(int sequence, int timeMs, Kind kind, String requestId, String nodeId,
            String sessionId, String readId, String workerId, String scheduleId,
            List<String> affectedRequestIds, List<String> affectedReadIds, List<String> erasedSessionIds,
            FailureReason reason, String explanation, State postState) {
        public Event {
            affectedRequestIds = affectedRequestIds == null ? null : List.copyOf(affectedRequestIds);
            affectedReadIds = affectedReadIds == null ? null : List.copyOf(affectedReadIds);
            erasedSessionIds = erasedSessionIds == null ? null : List.copyOf(erasedSessionIds);
        }
    }
    public record Metrics(int offeredRequests, int succeededRequests, int failedRequests,
            int unfinishedRequests, FailureCounts failures, int sessionHits, int sessionMisses,
            int lostLocalSessions, int lastRequestFinishedAtMs, int finalTraceTimeMs,
            Double meanSuccessfulLatencyMs, Integer maxSuccessfulLatencyMs,
            Double meanFailureDurationMs, Integer maxFailureDurationMs,
            List<NodeMetrics> nodes, StoreMetrics store) {
        public Metrics { nodes = List.copyOf(nodes); }
    }
    public record FailureCounts(int sessionMissing, int noHealthyNode, int webQueueFull,
            int storeQueueFull, int storeUnavailable, int nodeLost) {}
    public record NodeMetrics(String id, int peakQueue, int appWorkMs, int occupiedWorkerMs,
            int idleWorkerMs, int upWorkerMs, int downWorkerMs) {}
    public record StoreMetrics(int offeredReads, int admittedReads, int completedReads,
            int failedReads, int refusedUnavailable, int refusedFull, int foundReads,
            int missingReads, int peakRunning, int peakQueue, int readsOrphanedByNodeLoss,
            int readWorkerMs, int idleWorkerMs, int upWorkerMs, int downWorkerMs) {}

    public enum Phase { NOT_ARRIVED, READY, WEB_QUEUED, WAITING_FOR_STORE, READ_RESPONSE_READY, APP_WORK, SUCCEEDED, FAILED }
    public enum WorkerPhase { IDLE, STARTING, WAITING_FOR_STORE, READ_RESPONSE_READY, APP_WORK }
    public enum ReadPhase { QUEUED, RUNNING, COMPLETED, FAILED, REFUSED }
    public enum LookupResult { SUPPLIED, FOUND, MISSING }
    public enum OutcomeKind { SUCCESS, FAILED }
    public enum FailureReason { SESSION_MISSING, NO_HEALTHY_NODE, WEB_QUEUE_FULL, STORE_QUEUE_FULL, STORE_UNAVAILABLE, NODE_LOST }
    public enum Kind {
        REQUEST_ARRIVED, REQUEST_ROUTED, WEB_QUEUED, WEB_STARTED, SESSION_RESOLVED,
        STORE_READ_QUEUED, STORE_READ_STARTED, STORE_READ_COMPLETED, APP_WORK_STARTED,
        REQUEST_SUCCEEDED, REQUEST_FAILED, NODE_FAILED, NODE_RECOVERED, STORE_DOWN, STORE_UP
    }
}
