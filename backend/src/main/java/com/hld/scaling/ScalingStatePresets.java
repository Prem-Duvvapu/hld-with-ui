package com.hld.scaling;

import static com.hld.scaling.ScalingStateInput.*;

import java.util.List;
import java.util.stream.IntStream;

/** Small original workloads; these values are authored assumptions, not measured traffic. */
public final class ScalingStatePresets {
    private ScalingStatePresets() {}
    public record Preset(String id, String title, String question, ScalingStateInput input) {}
    public static List<Preset> all() {
        var twoNodes = List.of(new Node("a", 1, 12), new Node("b", 1, 12));
        var threePages = List.of(new Request("r1", 0, 100, "session-asha", null),
                new Request("r2", 200, 100, "session-asha", null), new Request("r3", 450, 100, "session-asha", null));
        var loss = List.of(new NodeFailure("lose-a", "a", 50, 400));
        return List.of(
                new Preset("independent-one-node", "One node, complete requests", "When does the sixth page finish?",
                        input(Placement.REQUEST_INPUT, Routing.ROUND_ROBIN, twoNodes.subList(0, 1), List.of(), null, burst(true, 100), List.of(), List.of())),
                new Preset("independent-two-nodes", "Two nodes, complete requests", "What changes when the same six pages can use either node?",
                        input(Placement.REQUEST_INPUT, Routing.ROUND_ROBIN, twoNodes, List.of(), null, burst(true, 100), List.of(), List.of())),
                new Preset("local-round-robin-miss", "The other node lacks the preference", "Are missing-state failures fast successful pages?",
                        input(Placement.NODE_LOCAL, Routing.ROUND_ROBIN, twoNodes, seed("a"), null, burst(false, 100), List.of(), List.of())),
                new Preset("local-affinity-skew", "One sticky session", "Can the second node parallelize this one binding?",
                        input(Placement.NODE_LOCAL, Routing.SESSION_AFFINITY, twoNodes, seed("a"), null, burst(false, 100), List.of(), List.of())),
                new Preset("external-any-node", "Either node can read shared state", "What cost and dependency did moving the preference introduce?",
                        input(Placement.EXTERNAL, Routing.ROUND_ROBIN, twoNodes, seed(STORE_ID), new Store(2, 12, 10), burst(false, 100), List.of(), List.of())),
                new Preset("local-node-loss", "Lose the local owner", "Does a recovered empty node restore the lost preference?",
                        input(Placement.NODE_LOCAL, Routing.SESSION_AFFINITY, twoNodes, seed("a"), null, threePages, loss, List.of())),
                new Preset("external-node-loss", "Retained state, failed in-flight page", "What survives the node loss, and what still fails?",
                        input(Placement.EXTERNAL, Routing.SESSION_AFFINITY, twoNodes, seed(STORE_ID), new Store(1, 12, 10), threePages, loss, List.of())),
                new Preset("external-store-pressure", "The shared store fills", "Can extra application workers create store slots?",
                        input(Placement.EXTERNAL, Routing.ROUND_ROBIN, List.of(new Node("a", 2, 12), new Node("b", 2, 12), new Node("c", 2, 12)),
                                seed(STORE_ID), new Store(1, 2, 100), burst(false, 10), List.of(), List.of())),
                new Preset("external-store-outage", "The shared read service is unavailable", "Are refused and admitted-but-failed reads the same population?",
                        input(Placement.EXTERNAL, Routing.ROUND_ROBIN, twoNodes, seed(STORE_ID), new Store(1, 12, 100),
                                List.of(new Request("r1", 0, 10, "session-asha", null), new Request("r2", 100, 10, "session-asha", null),
                                        new Request("r3", 300, 10, "session-asha", null)), List.of(), List.of(new StoreOutage("store-out", 50, 250)))));
    }

    private static List<Session> seed(String owner) { return List.of(new Session("session-asha", Theme.BLUE, owner)); }
    private static List<Request> burst(boolean complete, int appTime) {
        return IntStream.rangeClosed(1, 6).mapToObj(i -> new Request("r" + i, 0, appTime,
                complete ? null : "session-asha", complete ? Theme.BLUE : null)).toList();
    }
    private static ScalingStateInput input(Placement placement, Routing routing, List<Node> nodes,
            List<Session> sessions, Store store, List<Request> requests, List<NodeFailure> failures, List<StoreOutage> outages) {
        return new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, placement, routing, nodes, sessions, store, requests, failures, outages);
    }
}
