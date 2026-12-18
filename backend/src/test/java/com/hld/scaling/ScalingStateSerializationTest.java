package com.hld.scaling;

import static com.hld.scaling.ScalingStateInput.*;
import static org.assertj.core.api.Assertions.assertThat;

import com.hld.api.HttpExecutionLimits;
import com.hld.scaling.ScalingStateResult.Kind;
import com.hld.scaling.ScalingStateResult.Phase;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.ObjectMapper;

/** Actual configured serialization; no external contract or golden is advertised by this core slice. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class ScalingStateSerializationTest {
    @Autowired ObjectMapper mapper;
    @Autowired HttpExecutionLimits limits;
    private final ScalingStateSimulator simulator = new ScalingStateSimulator();

    @Test void ninePresetsRoundTripCompleteSnapshotsAndCoverEveryEmittedKindAndPagePhase() {
        var kinds = EnumSet.noneOf(Kind.class);
        var phases = EnumSet.noneOf(Phase.class);
        assertThat(ScalingStatePresets.all()).hasSize(9);
        for (var preset : ScalingStatePresets.all()) {
            var input = preset.input();
            assertThat(mapper.readValue(mapper.writeValueAsBytes(input), ScalingStateInput.class)).isEqualTo(input);
            var result = simulator.run(input);
            byte[] json = mapper.writeValueAsBytes(result);
            assertThat(mapper.readValue(json, ScalingStateResult.class)).isEqualTo(result);
            assertThat(mapper.writeValueAsBytes(simulator.run(input))).isEqualTo(json);
            var tree = mapper.readTree(json);
            assertThat(tree.path("simulationId").asString()).isEqualTo("scaling-state");
            assertThat(tree.has("seed")).isFalse();
            result.initialState().requests().forEach(p -> phases.add(p.phase()));
            for (int i = 0; i < result.events().size(); i++) {
                var event = result.events().get(i);
                kinds.add(event.kind());
                event.postState().requests().forEach(p -> phases.add(p.phase()));
                assertThat(event.sequence()).isEqualTo(i + 1);
                assertThat(event.postState().timeMs()).isEqualTo(event.timeMs());
                if (i > 0) assertThat(event.timeMs()).isGreaterThanOrEqualTo(result.events().get(i - 1).timeMs());
                var wire = tree.path("events").get(i);
                assertThat(wire.path("postState")).isEqualTo(mapper.valueToTree(event.postState()));
                if (event.requestId() == null) assertThat(wire.has("requestId")).isFalse();
                if (event.affectedRequestIds() == null) assertThat(wire.has("affectedRequestIds")).isFalse();
            }
            assertThat(result.events().get(result.events().size() - 1).postState()).isEqualTo(result.finalState());
            if (input.placement() != Placement.EXTERNAL) {
                assertThat(tree.path("initialState").has("store")).isFalse();
                assertThat(tree.path("metrics").has("store")).isFalse();
            }
        }
        assertThat(kinds).containsExactlyInAnyOrder(Kind.values());
        assertThat(phases).containsExactlyInAnyOrder(Phase.values());
    }

    @Test void explicitMaximumCountLengthAndDurationFixturesStayInsideFiniteAndSerializedBounds() {
        for (var placement : Placement.values()) {
            var nodes = List.of(new Node("a".repeat(32), 3, 12), new Node("b".repeat(32), 3, 12), new Node("c".repeat(32), 3, 12));
            var sessions = new ArrayList<Session>();
            if (placement != Placement.REQUEST_INPUT) for (int i = 0; i < 8; i++)
                sessions.add(new Session("s".repeat(30) + String.format("%02d", i), Theme.BLUE,
                        placement == Placement.EXTERNAL ? STORE_ID : nodes.get(i % nodes.size()).id()));
            var requests = new ArrayList<Request>();
            for (int i = 0; i < 12; i++) requests.add(new Request("r".repeat(30) + String.format("%02d", i), 10_000, 1_000,
                    placement == Placement.REQUEST_INPUT ? null : sessions.get(i % sessions.size()).id(),
                    placement == Placement.REQUEST_INPUT ? Theme.GREEN : null));
            var input = new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, placement, Routing.ROUND_ROBIN,
                    nodes, sessions, placement == Placement.EXTERNAL ? new Store(1, 12, 500) : null, requests, List.of(), List.of());
            var result = simulator.run(input);
            byte[] inputBytes = mapper.writeValueAsBytes(input);
            byte[] resultBytes = mapper.writeValueAsBytes(result);
            assertThat(result.metrics().unfinishedRequests()).isZero();
            assertThat(result.metrics().succeededRequests() + result.metrics().failedRequests()).isEqualTo(12);
            assertThat(result.events().size()).isLessThanOrEqualTo(MAX_EVENTS);
            assertThat(result.metrics().finalTraceTimeMs()).isLessThanOrEqualTo(MAX_VIRTUAL_TIME_MS);
            assertThat(inputBytes.length).isLessThanOrEqualTo(limits.maxRequestBytes());
            assertThat(resultBytes.length).isLessThanOrEqualTo(limits.maxSimulationResponseBytes());
            assertThat(mapper.readValue(resultBytes, ScalingStateResult.class)).isEqualTo(result);
            assertThat(mapper.writeValueAsBytes(simulator.run(input))).isEqualTo(resultBytes);
            System.out.printf("SCALING_STATE_SERIALIZATION placement=%s inputBytes=%d responseBytes=%d events=%d finalTimeMs=%d%n",
                    placement, inputBytes.length, resultBytes.length, result.events().size(), result.metrics().finalTraceTimeMs());
        }
        // These fixtures are measurements, not universal byte-size, hosted-memory or capacity proofs.
    }
}
