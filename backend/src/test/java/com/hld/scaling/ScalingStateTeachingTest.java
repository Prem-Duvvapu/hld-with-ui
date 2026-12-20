package com.hld.scaling;

import static com.hld.scaling.ScalingStateInput.*;
import static com.hld.scaling.ScalingStateResult.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/** Numerical evidence for the original Study/Practice examples, independent of UI narration. */
class ScalingStateTeachingTest {
    private final ScalingStateSimulator simulator = new ScalingStateSimulator();

    private ScalingStateInput preset(String id) {
        return ScalingStatePresets.all().stream().filter(p -> p.id().equals(id)).findFirst().orElseThrow().input();
    }

    private ScalingStateResult run(String id) { return simulator.run(preset(id)); }

    @Test void completeRequestWorkedExampleKeepsWorkAndChangesOverlap() {
        var one = run("independent-one-node");
        var two = run("independent-two-nodes");
        assertThat(one.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(100, 200, 300, 400, 500, 600);
        assertThat(two.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(100, 100, 200, 200, 300, 300);
        assertThat(one.metrics().meanSuccessfulLatencyMs()).isEqualTo(350.0);
        assertThat(two.metrics().meanSuccessfulLatencyMs()).isEqualTo(200.0);
        assertThat(one.metrics().nodes()).extracting(NodeMetrics::appWorkMs).containsExactly(600);
        assertThat(two.metrics().nodes()).extracting(NodeMetrics::appWorkMs).containsExactly(300, 300);
        assertThat(two.outcomes().get(4).webQueueWaitMs()).isEqualTo(200);
        assertThat(two.outcomes().get(4).appWorkMs()).isEqualTo(100);
    }

    @Test void localMissesAndStickySkewRequireDifferentExplanations() {
        var rr = run("local-round-robin-miss");
        assertThat(rr.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(100, 0, 200, 0, 300, 0);
        assertThat(rr.metrics().succeededRequests()).isEqualTo(3);
        assertThat(rr.metrics().failures().sessionMissing()).isEqualTo(3);
        assertThat(rr.metrics().meanSuccessfulLatencyMs()).isEqualTo(200.0);
        var sticky = run("local-affinity-skew");
        assertThat(sticky.outcomes()).extracting(Outcome::nodeId).containsOnly("a");
        assertThat(sticky.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(100, 200, 300, 400, 500, 600);
        assertThat(sticky.metrics().nodes().get(1).appWorkMs()).isZero();
        assertThat(sticky.metrics().nodes().get(1).idleWorkerMs()).isEqualTo(600);
        var p = preset("local-affinity-skew");
        var wrongOwner = new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, p.placement(), p.routing(),
                p.nodes(), List.of(new Session("session-asha", Theme.BLUE, "b")), null, p.requests(), List.of(), List.of());
        assertThat(simulator.run(wrongOwner).metrics().failures().sessionMissing()).isEqualTo(6);
    }

    @Test void synchronousReadExampleAndSelectedMicrostepDoNotImplyReturnedPage() {
        var result = run("external-any-node");
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(110, 110, 220, 220, 330, 330);
        assertThat(result.metrics().meanSuccessfulLatencyMs()).isEqualTo(220.0);
        assertThat(result.metrics().store().readWorkerMs()).isEqualTo(60);
        assertThat(result.metrics().store().peakQueue()).isZero();
        var read = result.events().stream().filter(e -> e.kind() == Kind.STORE_READ_COMPLETED).findFirst().orElseThrow();
        assertThat(read.timeMs()).isEqualTo(10);
        var selected = read.postState().requests().get(0);
        assertThat(selected.phase()).isEqualTo(Phase.READ_RESPONSE_READY);
        assertThat(selected.appStartedAtMs()).isNull();
        assertThat(selected.returnedTheme()).isNull();
        assertThat(read.postState().store().reads().get(0).callerWaiting()).isFalse();
        assertThat(result.metrics().succeededRequests()).isEqualTo(6);
    }

    @Test void nodeLossSeparatesRowRetentionFromCallerSuccessAndAbsentLatency() {
        var local = run("local-node-loss");
        assertThat(local.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(50, 200, 450);
        assertThat(local.outcomes()).extracting(Outcome::reason)
                .containsExactly(FailureReason.NODE_LOST, FailureReason.SESSION_MISSING, FailureReason.SESSION_MISSING);
        assertThat(local.metrics().lostLocalSessions()).isEqualTo(1);
        assertThat(local.metrics().meanSuccessfulLatencyMs()).isNull();
        assertThat(local.metrics().maxSuccessfulLatencyMs()).isNull();
        assertThat(local.finalState().nodes()).allSatisfy(n -> assertThat(n.localSessions()).isEmpty());
        var shared = run("external-node-loss");
        assertThat(shared.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(50, 310, 560);
        assertThat(shared.outcomes().get(0).resolvedTheme()).isEqualTo(Theme.BLUE);
        assertThat(shared.outcomes().get(0).returnedTheme()).isNull();
        assertThat(shared.outcomes().get(0).appWorkMs()).isEqualTo(40);
        assertThat(shared.metrics().store().readsOrphanedByNodeLoss()).isZero();
        assertThat(shared.finalState().store().sessions()).isEqualTo(shared.initialState().store().sessions());
    }

    @Test void changedStoreCapacityAndOutagePreserveAdmissionPopulations() {
        var p = preset("external-store-pressure");
        var pressure = simulator.run(p);
        assertThat(pressure.metrics().store().offeredReads()).isEqualTo(6);
        assertThat(pressure.metrics().store().admittedReads()).isEqualTo(3);
        assertThat(pressure.metrics().store().refusedFull()).isEqualTo(3);
        assertThat(pressure.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(110, 210, 310, 0, 0, 0);
        var wider = simulator.run(new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, p.placement(), p.routing(),
                p.nodes(), p.initialSessions(), new Store(2, 2, 100), p.requests(), p.nodeFailures(), p.storeOutages()));
        assertThat(wider.metrics().store().admittedReads()).isEqualTo(4);
        assertThat(wider.metrics().store().refusedFull()).isEqualTo(2);
        assertThat(wider.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(110, 110, 210, 210, 0, 0);
        var outage = run("external-store-outage");
        assertThat(outage.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(50, 100, 410);
        assertThat(outage.metrics().store().offeredReads()).isEqualTo(3);
        assertThat(outage.metrics().store().admittedReads()).isEqualTo(2);
        assertThat(outage.metrics().store().failedReads()).isEqualTo(1);
        assertThat(outage.metrics().store().refusedUnavailable()).isEqualTo(1);
        assertThat(outage.metrics().store().completedReads()).isEqualTo(1);
        assertThat(outage.finalState().store().sessions()).isEqualTo(outage.initialState().store().sessions());
    }

    @Test void modifiedOnePageExampleSeparatesHistoricalHitAndOrphanDrainFromFailedPage() {
        var result = simulator.run(new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION,
                Placement.EXTERNAL, Routing.SESSION_AFFINITY, List.of(new Node("a", 1, 12)),
                List.of(new Session("session-asha", Theme.BLUE, STORE_ID)), new Store(1, 12, 100),
                List.of(new Request("r1", 0, 10, "session-asha", null)),
                List.of(new NodeFailure("lose-a", "a", 50, 200)), List.of()));
        assertThat(result.metrics().lastRequestFinishedAtMs()).isEqualTo(50);
        assertThat(result.metrics().finalTraceTimeMs()).isEqualTo(100);
        assertThat(result.metrics().store().readsOrphanedByNodeLoss()).isEqualTo(1);
        assertThat(result.metrics().store().foundReads()).isEqualTo(1);
        assertThat(result.outcomes().get(0).reason()).isEqualTo(FailureReason.NODE_LOST);
        assertThat(result.outcomes().get(0).resolvedTheme()).isNull();
        assertThat(result.outcomes().get(0).returnedTheme()).isNull();
        assertThat(result.metrics().meanSuccessfulLatencyMs()).isNull();
        var loss = result.events().stream().filter(e -> e.kind() == Kind.NODE_FAILED).findFirst().orElseThrow();
        assertThat(loss.postState().store().outstandingOrphanReads()).isEqualTo(1);
        assertThat(result.finalState().store().outstandingOrphanReads()).isZero();
        assertThat(result.events()).noneMatch(e -> e.kind() == Kind.NODE_RECOVERED);
    }
}
