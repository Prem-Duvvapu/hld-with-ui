package com.hld.scaling;

import static com.hld.scaling.ScalingStateInput.*;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Whole-input structural and relational checks before any mutable execution state exists. */
public final class ScalingStateValidator {
    private ScalingStateValidator() {}

    public static void validate(ScalingStateInput input) {
        if (input == null) throw invalid("input is required");
        require(SCHEMA_VERSION.equals(input.schemaVersion()), "unsupported schemaVersion");
        require(MODEL_VERSION.equals(input.modelVersion()), "unsupported modelVersion");
        require(input.placement() != null && input.routing() != null, "placement and routing are required");
        list(input.nodes(), 1, MAX_NODES, "nodes");
        var nodeIds = new HashSet<String>();
        for (var node : input.nodes()) {
            require(node != null, "nodes cannot contain null");
            unique(node.id(), nodeIds, "node");
            require(!STORE_ID.equals(node.id()), "node id reserves session-store for the external store");
            bounded(node.workers(), 1, MAX_WORKERS, "node workers");
            bounded(node.queueCapacity(), 0, MAX_QUEUE_CAPACITY, "node queueCapacity");
        }
        list(input.initialSessions(), 0, MAX_SESSIONS, "initialSessions");
        var sessionIds = new HashSet<String>();
        for (var session : input.initialSessions()) {
            require(session != null, "initialSessions cannot contain null");
            unique(session.id(), sessionIds, "session");
            require(session.theme() != null, "session theme is required");
            require(input.placement() == Placement.NODE_LOCAL ? nodeIds.contains(session.ownerId())
                    : input.placement() == Placement.EXTERNAL && STORE_ID.equals(session.ownerId()),
                    "session owner must match the placement and a known node/store");
        }
        if (input.placement() == Placement.REQUEST_INPUT) {
            require(input.initialSessions().isEmpty(), "REQUEST_INPUT has no session rows");
            require(input.routing() == Routing.ROUND_ROBIN, "REQUEST_INPUT requires ROUND_ROBIN");
        }
        if (input.placement() == Placement.EXTERNAL) {
            require(input.store() != null, "EXTERNAL requires store");
            bounded(input.store().workers(), 1, MAX_STORE_WORKERS, "store workers");
            bounded(input.store().queueCapacity(), 0, MAX_QUEUE_CAPACITY, "store queueCapacity");
            bounded(input.store().readTimeMs(), 1, MAX_READ_TIME_MS, "store readTimeMs");
        } else require(input.store() == null, "store is inapplicable outside EXTERNAL");
        list(input.requests(), 1, MAX_REQUESTS, "requests");
        var requestIds = new HashSet<String>();
        int previous = -1;
        for (var request : input.requests()) {
            require(request != null, "requests cannot contain null");
            unique(request.id(), requestIds, "request");
            bounded(request.arrivalTimeMs(), 0, MAX_INPUT_TIME_MS, "arrivalTimeMs");
            bounded(request.appTimeMs(), 1, MAX_APP_TIME_MS, "appTimeMs");
            require(request.arrivalTimeMs() >= previous, "arrivals must be in nondecreasing input order");
            previous = request.arrivalTimeMs();
            if (input.placement() == Placement.REQUEST_INPUT) {
                require(request.sessionId() == null && request.suppliedTheme() != null,
                        "REQUEST_INPUT requires suppliedTheme and no sessionId");
            } else require(identifier(request.sessionId()) && request.suppliedTheme() == null,
                    "session placements require sessionId and no suppliedTheme");
        }
        list(input.nodeFailures(), 0, MAX_NODES, "nodeFailures");
        var failureIds = new HashSet<String>();
        var failedNodes = new HashSet<String>();
        for (var failure : input.nodeFailures()) {
            require(failure != null, "nodeFailures cannot contain null");
            unique(failure.id(), failureIds, "failure");
            require(nodeIds.contains(failure.nodeId()) && failedNodes.add(failure.nodeId()),
                    "node failures require known distinct nodes");
            interval(failure.failAtMs(), failure.recoverAtMs(), "node failure");
        }
        list(input.storeOutages(), 0, MAX_STORE_OUTAGES, "storeOutages");
        require(input.placement() == Placement.EXTERNAL || input.storeOutages().isEmpty(),
                "storeOutages are inapplicable outside EXTERNAL");
        var outageIds = new HashSet<String>();
        int lastUp = -1;
        for (var outage : input.storeOutages()) {
            require(outage != null, "storeOutages cannot contain null");
            unique(outage.id(), outageIds, "outage");
            interval(outage.downAtMs(), outage.upAtMs(), "store outage");
            require(outage.downAtMs() > lastUp, "store outages must be ordered and strictly separated");
            lastUp = outage.upAtMs();
        }
    }

    private static boolean identifier(String id) { return id != null && id.matches(ID_PATTERN); }
    private static void unique(String id, Set<String> seen, String label) {
        require(identifier(id) && seen.add(id), label + " IDs must be unique supported ASCII identities");
    }
    private static void list(List<?> values, int min, int max, String label) {
        require(values != null && values.size() >= min && values.size() <= max,
                label + " must contain " + min + ".." + max + " entries");
    }
    private static void interval(Integer start, Integer end, String label) {
        bounded(start, 0, MAX_INPUT_TIME_MS, label + " start");
        bounded(end, 0, MAX_INPUT_TIME_MS, label + " end");
        require(start < end, label + " must start before it ends");
    }
    private static void bounded(Integer value, int min, int max, String label) {
        require(value != null && value >= min && value <= max, label + " must be in " + min + ".." + max);
    }
    private static void require(boolean valid, String message) { if (!valid) throw invalid(message); }
    private static IllegalArgumentException invalid(String message) {
        return new IllegalArgumentException("Invalid scaling-state workload: " + message + ".");
    }
}
