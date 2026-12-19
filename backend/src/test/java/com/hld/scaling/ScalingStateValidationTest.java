package com.hld.scaling;

import static com.hld.scaling.ScalingStateInput.*;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class ScalingStateValidationTest {
    private static ScalingStateInput base() { return ScalingStatePresets.all().get(4).input(); }
    private static ScalingStateInput change(List<Node> nodes, List<Session> sessions, Store store,
            List<Request> requests, List<NodeFailure> failures, List<StoreOutage> outages) {
        return new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, Placement.EXTERNAL, Routing.ROUND_ROBIN,
                nodes, sessions, store, requests, failures, outages);
    }
    private static Stream<Arguments> invalidInputs() {
        var b = base();
        var withNull = new ArrayList<>(b.requests());
        withNull.set(0, null);
        return Stream.of(
                Arguments.of("null input", null),
                Arguments.of("wrong schema", new ScalingStateInput("2.0", MODEL_VERSION, b.placement(), b.routing(), b.nodes(), b.initialSessions(), b.store(), b.requests(), b.nodeFailures(), b.storeOutages())),
                Arguments.of("wrong model", new ScalingStateInput(SCHEMA_VERSION, "2.0.0", b.placement(), b.routing(), b.nodes(), b.initialSessions(), b.store(), b.requests(), b.nodeFailures(), b.storeOutages())),
                Arguments.of("null placement", new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, null, b.routing(), b.nodes(), b.initialSessions(), b.store(), b.requests(), b.nodeFailures(), b.storeOutages())),
                Arguments.of("null routing", new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, b.placement(), null, b.nodes(), b.initialSessions(), b.store(), b.requests(), b.nodeFailures(), b.storeOutages())),
                Arguments.of("no nodes", change(List.of(), b.initialSessions(), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("duplicate nodes", change(List.of(b.nodes().get(0), b.nodes().get(0)), b.initialSessions(), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("reserved node", change(List.of(new Node(STORE_ID, 1, 0)), b.initialSessions(), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("invalid ASCII id", change(List.of(new Node("a\n", 1, 0)), b.initialSessions(), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("zero workers", change(List.of(new Node("a", 0, 0)), b.initialSessions(), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("excess workers", change(List.of(new Node("a", 4, 0)), b.initialSessions(), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("negative queue", change(List.of(new Node("a", 1, -1)), b.initialSessions(), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("duplicate session", change(b.nodes(), List.of(b.initialSessions().get(0), b.initialSessions().get(0)), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("wrong external owner", change(b.nodes(), List.of(new Session("s", Theme.BLUE, "a")), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("missing store", change(b.nodes(), b.initialSessions(), null, b.requests(), List.of(), List.of())),
                Arguments.of("zero read time", change(b.nodes(), b.initialSessions(), new Store(1, 0, 0), b.requests(), List.of(), List.of())),
                Arguments.of("excess store workers", change(b.nodes(), b.initialSessions(), new Store(3, 0, 1), b.requests(), List.of(), List.of())),
                Arguments.of("null requests", change(b.nodes(), b.initialSessions(), b.store(), null, List.of(), List.of())),
                Arguments.of("null request entry", change(b.nodes(), b.initialSessions(), b.store(), withNull, List.of(), List.of())),
                Arguments.of("no requests", change(b.nodes(), b.initialSessions(), b.store(), List.of(), List.of(), List.of())),
                Arguments.of("duplicate requests", change(b.nodes(), b.initialSessions(), b.store(), List.of(b.requests().get(0), b.requests().get(0)), List.of(), List.of())),
                Arguments.of("descending arrival", change(b.nodes(), b.initialSessions(), b.store(), List.of(new Request("r1", 1, 1, "s", null), new Request("r2", 0, 1, "s", null)), List.of(), List.of())),
                Arguments.of("null app time", change(b.nodes(), b.initialSessions(), b.store(), List.of(new Request("r1", 0, null, "s", null)), List.of(), List.of())),
                Arguments.of("inapplicable theme", change(b.nodes(), b.initialSessions(), b.store(), List.of(new Request("r1", 0, 1, "s", Theme.BLUE)), List.of(), List.of())),
                Arguments.of("unknown failure node", change(b.nodes(), b.initialSessions(), b.store(), b.requests(), List.of(new NodeFailure("loss", "missing", 0, 10)), List.of())),
                Arguments.of("repeated failure node", change(b.nodes(), b.initialSessions(), b.store(), b.requests(), List.of(new NodeFailure("loss1", "a", 0, 10), new NodeFailure("loss2", "a", 20, 30)), List.of())),
                Arguments.of("empty failure interval", change(b.nodes(), b.initialSessions(), b.store(), b.requests(), List.of(new NodeFailure("loss", "a", 10, 10)), List.of())),
                Arguments.of("touching outage intervals", change(b.nodes(), b.initialSessions(), b.store(), b.requests(), List.of(), List.of(new StoreOutage("out1", 0, 10), new StoreOutage("out2", 10, 20)))),
                Arguments.of("reversed outage interval", change(b.nodes(), b.initialSessions(), b.store(), b.requests(), List.of(), List.of(new StoreOutage("out", 10, 0)))),
                Arguments.of("unknown local owner", new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, Placement.NODE_LOCAL, Routing.ROUND_ROBIN, b.nodes(), List.of(new Session("s", Theme.BLUE, "missing")), null, b.requests(), List.of(), List.of())),
                Arguments.of("request input affinity", new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, Placement.REQUEST_INPUT, Routing.SESSION_AFFINITY, b.nodes(), List.of(), null, List.of(new Request("r1", 0, 1, null, Theme.BLUE)), List.of(), List.of())),
                Arguments.of("inapplicable store", new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, Placement.NODE_LOCAL, Routing.ROUND_ROBIN, b.nodes(), List.of(), b.store(), b.requests(), List.of(), List.of())),
                Arguments.of("inapplicable outage", new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, Placement.NODE_LOCAL, Routing.ROUND_ROBIN, b.nodes(), List.of(), null, b.requests(), List.of(), List.of(new StoreOutage("out", 1, 2)))));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidInputs")
    void rejectsTheWholeMalformedWorkloadBeforeExecution(String label, ScalingStateInput input) {
        assertThatThrownBy(() -> new ScalingStateSimulator().run(input)).as(label)
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Invalid scaling-state workload");
    }
}
