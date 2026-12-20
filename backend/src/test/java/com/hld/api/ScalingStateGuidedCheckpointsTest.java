package com.hld.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.hld.catalog.CatalogService;
import com.hld.catalog.GuidedCheckpoint;
import com.hld.scaling.ScalingStatePresets;
import com.hld.scaling.ScalingStateResult;
import com.hld.scaling.ScalingStateResult.*;
import com.hld.scaling.ScalingStateSimulator;
import java.util.List;
import java.util.Objects;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/** Targets resolve selected Java snapshots, never affected-array scalar identities or later totals. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class ScalingStateGuidedCheckpointsTest {
    @Autowired CatalogService catalog;
    private final ScalingStateSimulator simulator = new ScalingStateSimulator();
    record Expected(String id, String preset, String request, String schedule, Kind kind, int time, int sequence) {}
    private static final List<Expected> EXPECTED = List.of(
        new Expected("scaling-one-node-finish", "independent-one-node", "r6", null, Kind.REQUEST_SUCCEEDED, 600, 41),
        new Expected("scaling-two-node-finish", "independent-two-nodes", "r6", null, Kind.REQUEST_SUCCEEDED, 300, 40),
        new Expected("scaling-local-miss", "local-round-robin-miss", "r2", null, Kind.REQUEST_FAILED, 0, 10),
        new Expected("scaling-affinity-skew", "local-affinity-skew", "r6", null, Kind.REQUEST_SUCCEEDED, 600, 41),
        new Expected("scaling-read-ready", "external-any-node", "r1", null, Kind.STORE_READ_COMPLETED, 10, 21),
        new Expected("scaling-local-loss", "local-node-loss", null, "lose-a", Kind.NODE_FAILED, 50, 6),
        new Expected("scaling-external-loss", "external-node-loss", null, "lose-a", Kind.NODE_FAILED, 50, 8),
        new Expected("scaling-store-down", "external-store-outage", null, "store-out", Kind.STORE_DOWN, 50, 5));

    @Test void eightAuthoredTargetsSelectExactlyTheirOwnJavaEventAndObservedFacts() {
        var detail = catalog.draftTopic("scaling-state");
        assertThat(detail.checkpoints()).extracting(GuidedCheckpoint::id)
                .containsExactlyElementsOf(EXPECTED.stream().map(Expected::id).toList());
        assertThat(detail.topic().capabilities()).contains("guided");
        assertThat(detail.topic().contentVersion()).isEqualTo("1.1.0");
        for (var expected : EXPECTED) {
            var checkpoint = detail.checkpoints().stream().filter(c -> c.id().equals(expected.id())).findFirst().orElseThrow();
            var target = checkpoint.target();
            assertThat(checkpoint.simulationId()).isEqualTo("scaling-state");
            assertThat(checkpoint.presetId()).isEqualTo(expected.preset());
            assertThat(target.requestId()).isEqualTo(expected.request());
            assertThat(target.scheduleId()).isEqualTo(expected.schedule());
            assertThat(target.kind()).isEqualTo(expected.kind().name());
            assertThat(target.occurrence()).isEqualTo(1);
            assertThat(target.attemptId()).isNull(); assertThat(target.messageId()).isNull();
            assertThat(target.operation()).isNull(); assertThat(target.jobId()).isNull();
            assertThat(target.operationId()).isNull(); assertThat(target.stepId()).isNull();
            var input = ScalingStatePresets.all().stream().filter(p -> p.id().equals(expected.preset())).findFirst().orElseThrow().input();
            if (target.scheduleId() != null) {
                var authoredIds = java.util.stream.Stream.concat(input.nodeFailures().stream().map(f -> f.id()), input.storeOutages().stream().map(o -> o.id())).toList();
                assertThat(authoredIds).contains(target.scheduleId());
            } else assertThat(input.requests()).extracting(r -> r.id()).contains(target.requestId());
            var result = simulator.run(input);
            var matches = matches(result, target);
            assertThat(matches).as(expected.id()).hasSize(1);
            var event = matches.get(0);
            assertThat(event.sequence()).isEqualTo(expected.sequence());
            assertThat(event.timeMs()).isEqualTo(expected.time());
            assertThat(event.postState().timeMs()).isEqualTo(expected.time());
            assertThat(checkpoint.explanation()).contains(String.valueOf(expected.time()));
            assertThat(result.schemaVersion()).isEqualTo("1.0");
            assertThat(result.modelVersion()).isEqualTo("1.0.0");
            assertThat(detail.questions()).noneMatch(q -> q.id().equals(checkpoint.id() + "-prediction") || q.id().equals(checkpoint.id() + "-tradeoff"));
            assertThat(checkpoint.tradeoff().options()).extracting(GuidedCheckpoint.Tradeoff.Option::id).doesNotHaveDuplicates().contains(checkpoint.tradeoff().recommendedOptionId());
            verifySelectedState(expected.id(), event, result);
            var wrongIdentity = new GuidedCheckpoint.Target(null, null, null, null, null, null,
                    target.requestId() == null ? null : "not-authored", target.scheduleId() == null ? null : "not-authored", target.kind(), 1);
            assertThat(matches(result, wrongIdentity)).isEmpty();
        }
    }

    private static List<Event> matches(ScalingStateResult result, GuidedCheckpoint.Target target) {
        return result.events().stream().filter(event -> event.kind().name().equals(target.kind())
                && Objects.equals(event.requestId(), target.requestId())
                && Objects.equals(event.scheduleId(), target.scheduleId())).toList();
    }
    private static RequestState request(State state, String id) {
        return state.requests().stream().filter(r -> r.id().equals(id)).findFirst().orElseThrow();
    }
    private static void verifySelectedState(String id, Event event, ScalingStateResult result) {
        var state = event.postState();
        switch (id) {
            case "scaling-one-node-finish", "scaling-two-node-finish", "scaling-affinity-skew" -> {
                assertThat(request(state, "r6").phase()).isEqualTo(Phase.SUCCEEDED);
                assertThat(request(state, "r6").finishedAtMs()).isEqualTo(event.timeMs());
                assertThat(request(state, "r6").appWorkElapsedMs()).isEqualTo(100);
                assertThat(request(state, "r6").webQueueWaitMs()).isEqualTo(id.equals("scaling-two-node-finish") ? 200 : 500);
                if (id.equals("scaling-two-node-finish")) {
                    assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(100, 100, 200, 200, 300, 300);
                    assertThat(result.metrics().nodes()).extracting(NodeMetrics::appWorkMs).containsExactly(300, 300);
                }
                assertThat(result.input().requests()).hasSize(6).allSatisfy(r -> assertThat(r.appTimeMs()).isEqualTo(100));
                if (id.equals("scaling-affinity-skew")) {
                    assertThat(state.bindings()).containsExactly(new Binding("session-asha", "a"));
                    assertThat(state.nodes().get(1).workers()).allSatisfy(w -> assertThat(w.phase()).isEqualTo(WorkerPhase.IDLE));
                    assertThat(result.metrics().nodes().get(1).appWorkMs()).isZero();
                }
            }
            case "scaling-local-miss" -> {
                assertThat(request(state, "r2").reason()).isEqualTo(FailureReason.SESSION_MISSING);
                assertThat(request(state, "r2").phase()).isEqualTo(Phase.FAILED);
                assertThat(request(state, "r2").returnedTheme()).isNull();
                assertThat(request(state, "r2").appWorkElapsedMs()).isZero();
                assertThat(state.requests().subList(2, 6)).allSatisfy(r -> assertThat(r.phase()).isEqualTo(Phase.NOT_ARRIVED));
            }
            case "scaling-read-ready" -> {
                assertThat(request(state, "r1").phase()).isEqualTo(Phase.READ_RESPONSE_READY);
                assertThat(request(state, "r1").returnedTheme()).isNull();
                assertThat(request(state, "r1").appStartedAtMs()).isNull();
                var read = state.store().reads().stream().filter(r -> r.requestId().equals("r1")).findFirst().orElseThrow();
                assertThat(read.phase()).isEqualTo(ReadPhase.COMPLETED);
                assertThat(read.callerWaiting()).isFalse();
                assertThat(read.observedTheme()).isEqualTo(com.hld.scaling.ScalingStateInput.Theme.BLUE);
                assertThat(request(state, "r1").resolvedTheme()).isEqualTo(com.hld.scaling.ScalingStateInput.Theme.BLUE);
                assertThat(state.store().reads().stream().filter(r -> r.requestId().equals("r2")).findFirst().orElseThrow().phase()).isEqualTo(ReadPhase.RUNNING);
                assertThat(read.finishedAtMs()).isEqualTo(10);
                assertThat(result.outcomes().get(0).finishedAtMs()).isEqualTo(110);
            }
            case "scaling-local-loss", "scaling-external-loss" -> {
                assertThat(event.requestId()).isNull();
                assertThat(event.affectedRequestIds()).containsExactly("r1");
                assertThat(state.nodes().get(0).available()).isFalse();
                assertThat(request(state, "r1").reason()).isEqualTo(FailureReason.NODE_LOST);
                assertThat(request(state, "r2").phase()).isEqualTo(Phase.NOT_ARRIVED);
                assertThat(request(state, "r3").phase()).isEqualTo(Phase.NOT_ARRIVED);
                if (id.equals("scaling-local-loss")) {
                    assertThat(event.erasedSessionIds()).containsExactly("session-asha");
                    assertThat(state.nodes().get(0).localSessions()).isEmpty();
                    assertThat(request(state, "r1").appWorkElapsedMs()).isEqualTo(50);
                    assertThat(state.bindings()).containsExactly(new Binding("session-asha", "a"));
                } else {
                    assertThat(event.erasedSessionIds()).isEmpty();
                    assertThat(event.affectedReadIds()).isEmpty();
                    assertThat(state.store().reads().get(0).everOrphanedByNodeLoss()).isFalse();
                    assertThat(state.store().sessions()).hasSize(1);
                    assertThat(request(state, "r1").appWorkElapsedMs()).isEqualTo(40);
                    assertThat(state.store().reads().get(0).finishedAtMs()).isEqualTo(10);
                    assertThat(state.store().outstandingOrphanReads()).isZero();
                    assertThat(result.metrics().store().readsOrphanedByNodeLoss()).isZero();
                }
            }
            case "scaling-store-down" -> {
                assertThat(event.requestId()).isNull();
                assertThat(event.affectedRequestIds()).containsExactly("r1");
                assertThat(event.affectedReadIds()).containsExactly("r1-read");
                assertThat(state.store().available()).isFalse();
                assertThat(request(state, "r1").appWorkElapsedMs()).isZero();
                assertThat(state.store().sessions()).hasSize(1);
                assertThat(state.store().reads().get(0).phase()).isEqualTo(ReadPhase.FAILED);
                assertThat(request(state, "r1").reason()).isEqualTo(FailureReason.STORE_UNAVAILABLE);
                assertThat(request(state, "r2").phase()).isEqualTo(Phase.NOT_ARRIVED);
                assertThat(request(state, "r3").phase()).isEqualTo(Phase.NOT_ARRIVED);
            }
            default -> throw new AssertionError(id);
        }
    }
}
