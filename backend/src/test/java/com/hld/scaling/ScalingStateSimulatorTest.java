package com.hld.scaling;

import static com.hld.scaling.ScalingStateInput.*;
import static com.hld.scaling.ScalingStateResult.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

class ScalingStateSimulatorTest {
    private final ScalingStateSimulator simulator = new ScalingStateSimulator();
    private ScalingStateInput preset(String id) {
        return ScalingStatePresets.all().stream().filter(p -> p.id().equals(id)).findFirst().orElseThrow().input();
    }
    private ScalingStateResult run(String id) { return simulator.run(preset(id)); }
    private ScalingStateInput input(Placement placement, Routing routing, List<Node> nodes, Store store,
            List<Request> requests, List<NodeFailure> failures, List<StoreOutage> outages) {
        return new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, placement, routing, nodes,
                placement == Placement.REQUEST_INPUT ? List.of() : List.of(new Session("s", Theme.BLUE,
                        placement == Placement.EXTERNAL ? STORE_ID : nodes.get(0).id())), store, requests, failures, outages);
    }
    private Request page(String id, int arrival, int app, boolean complete) {
        return new Request(id, arrival, app, complete ? null : "s", complete ? Theme.BLUE : null);
    }
    private ScalingStateInput external(List<Node> nodes, List<Request> requests,
            List<NodeFailure> failures, List<StoreOutage> outages) {
        return input(Placement.EXTERNAL, Routing.ROUND_ROBIN, nodes, new Store(1, 12, 100), requests, failures, outages);
    }
    private Event event(ScalingStateResult result, Kind kind) {
        return result.events().stream().filter(e -> e.kind() == kind).findFirst().orElseThrow();
    }

    @Test void sixCompleteRequestsUseAddedCapacityWithoutChangingTotalAuthoredWork() {
        var one = run("independent-one-node");
        var two = run("independent-two-nodes");
        assertThat(one.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(100, 200, 300, 400, 500, 600);
        assertThat(two.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(100, 100, 200, 200, 300, 300);
        assertThat(two.outcomes()).extracting(Outcome::nodeId).containsExactly("a", "b", "a", "b", "a", "b");
        assertThat(one.metrics().meanSuccessfulLatencyMs()).isEqualTo(350.0);
        assertThat(two.metrics().meanSuccessfulLatencyMs()).isEqualTo(200.0);
        assertThat(one.metrics().nodes().get(0).appWorkMs()).isEqualTo(600);
        assertThat(two.metrics().nodes()).extracting(NodeMetrics::appWorkMs).containsExactly(300, 300);
        assertThat(two.metrics().nodes()).extracting(NodeMetrics::peakQueue).containsExactly(2, 2);
        assertThat(two.metrics().store()).isNull();
        assertThat(two.metrics().sessionHits()).isZero();
        assertThat(two.finalState().nodes()).allSatisfy(n -> assertThat(n.localSessions()).isEmpty());
    }

    @Test void missingLocalPreferencesAreFailuresRatherThanFastSuccessfulSamples() {
        var result = run("local-round-robin-miss");
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(100, 0, 200, 0, 300, 0);
        assertThat(result.metrics().succeededRequests()).isEqualTo(3);
        assertThat(result.metrics().failures().sessionMissing()).isEqualTo(3);
        assertThat(result.metrics().sessionHits()).isEqualTo(3);
        assertThat(result.metrics().sessionMisses()).isEqualTo(3);
        assertThat(result.metrics().meanSuccessfulLatencyMs()).isEqualTo(200.0);
        assertThat(result.metrics().meanFailureDurationMs()).isZero();
        assertThat(result.metrics().nodes().get(1).appWorkMs()).isZero();
        assertThat(result.outcomes().stream().filter(o -> o.reason() == FailureReason.SESSION_MISSING))
                .allSatisfy(o -> assertThat(o.returnedTheme()).isNull());
    }

    @Test void affinityBindsOneSessionWithoutDiscoveringOrParallelizingItsState() {
        var result = run("local-affinity-skew");
        assertThat(result.outcomes()).extracting(Outcome::nodeId).containsOnly("a");
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(100, 200, 300, 400, 500, 600);
        assertThat(result.finalState().bindings()).containsExactly(new Binding("session-asha", "a"));
        assertThat(result.metrics().nodes().get(1).idleWorkerMs()).isEqualTo(600);
        assertThat(result.metrics().nodes().get(0).peakQueue()).isEqualTo(5);
        var original = preset("local-affinity-skew");
        var wrongOwner = new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, original.placement(), original.routing(),
                original.nodes(), List.of(new Session("session-asha", Theme.BLUE, "b")), null,
                original.requests(), List.of(), List.of());
        assertThat(simulator.run(wrongOwner).metrics().failures().sessionMissing()).isEqualTo(6);
    }

    @Test void externalPlacementAddsPositiveReadCostAndSharesTheSameImmutablePreference() {
        var result = run("external-any-node");
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(110, 110, 220, 220, 330, 330);
        assertThat(result.outcomes()).extracting(Outcome::returnedTheme).containsOnly(Theme.BLUE);
        assertThat(result.metrics().store().completedReads()).isEqualTo(6);
        assertThat(result.metrics().store().readWorkerMs()).isEqualTo(60);
        assertThat(result.metrics().store().peakQueue()).isZero();
        assertThat(result.finalState().store().sessions()).hasSize(1);
        var response = event(result, Kind.STORE_READ_COMPLETED);
        var page = response.postState().requests().get(0);
        assertThat(page.phase()).isEqualTo(Phase.READ_RESPONSE_READY);
        assertThat(page.appStartedAtMs()).isNull();
        assertThat(page.returnedTheme()).isNull();
        assertThat(response.postState().store().reads().get(0).callerWaiting()).isFalse();
        assertThat(response.postState().nodes().get(0).workers().get(0).phase()).isEqualTo(WorkerPhase.READ_RESPONSE_READY);
    }

    @Test void localNodeLossErasesOnlyItsRowsAndRecoveryDoesNotRestoreOrRebindThem() {
        var result = run("local-node-loss");
        assertThat(result.outcomes()).extracting(Outcome::reason)
                .containsExactly(FailureReason.NODE_LOST, FailureReason.SESSION_MISSING, FailureReason.SESSION_MISSING);
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(50, 200, 450);
        assertThat(result.metrics().meanSuccessfulLatencyMs()).isNull();
        assertThat(result.metrics().maxSuccessfulLatencyMs()).isNull();
        assertThat(result.metrics().lostLocalSessions()).isEqualTo(1);
        assertThat(result.initialState().nodes().get(0).localSessions()).hasSize(1);
        assertThat(result.finalState().nodes()).allSatisfy(n -> assertThat(n.localSessions()).isEmpty());
        assertThat(result.finalState().nodes().get(0).available()).isTrue();
        assertThat(result.finalState().bindings()).containsExactly(new Binding("session-asha", "b"));
    }

    @Test void externalStateSurvivesByAssumptionWhileAlreadyStartedApplicationWorkStillFails() {
        var result = run("external-node-loss");
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(50, 310, 560);
        assertThat(result.outcomes().get(0).resolvedTheme()).isEqualTo(Theme.BLUE);
        assertThat(result.outcomes().get(0).returnedTheme()).isNull();
        assertThat(result.outcomes().get(0).appWorkMs()).isEqualTo(40);
        assertThat(result.metrics().store().readsOrphanedByNodeLoss()).isZero();
        assertThat(result.metrics().store().foundReads()).isEqualTo(3);
        assertThat(result.metrics().nodes().get(0)).isEqualTo(new NodeMetrics("a", 0, 40, 50, 160, 210, 350));
        assertThat(result.metrics().nodes().get(1)).isEqualTo(new NodeMetrics("b", 0, 200, 220, 340, 560, 0));
        assertThat(result.finalState().store().sessions()).hasSize(1);
    }

    @Test void storePressureCountsAdmissionAndRefusalSeparatelyAndChangesWithOnlyStoreCapacity() {
        var original = preset("external-store-pressure");
        var result = simulator.run(original);
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(110, 210, 310, 0, 0, 0);
        assertThat(result.metrics().store().offeredReads()).isEqualTo(6);
        assertThat(result.metrics().store().admittedReads()).isEqualTo(3);
        assertThat(result.metrics().store().refusedFull()).isEqualTo(3);
        assertThat(result.metrics().store().peakQueue()).isEqualTo(2);
        var wider = new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, original.placement(), original.routing(),
                original.nodes(), original.initialSessions(), new Store(2, 2, 100), original.requests(), List.of(), List.of());
        var changed = simulator.run(wider);
        assertThat(changed.metrics().store().admittedReads()).isEqualTo(4);
        assertThat(changed.metrics().store().refusedFull()).isEqualTo(2);
        assertThat(changed.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(110, 110, 210, 210, 0, 0);
    }

    @Test void outageDistinguishesRefusedReadsFromAdmittedReadsThatFailedAndKeepsRows() {
        var result = run("external-store-outage");
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(50, 100, 410);
        assertThat(result.finalState().store().reads()).extracting(ReadState::phase)
                .containsExactly(ReadPhase.FAILED, ReadPhase.REFUSED, ReadPhase.COMPLETED);
        assertThat(result.metrics().store().offeredReads()).isEqualTo(3);
        assertThat(result.metrics().store().admittedReads()).isEqualTo(2);
        assertThat(result.metrics().store().failedReads()).isEqualTo(1);
        assertThat(result.metrics().store().refusedUnavailable()).isEqualTo(1);
        assertThat(result.metrics().store().readWorkerMs()).isEqualTo(150);
        assertThat(result.finalState().store().sessions()).isEqualTo(result.initialState().store().sessions());
    }

    @Test void zeroQueuesPermitAnIdleSlotButRejectAdditionalWorkWithoutRerouting() {
        var nodes = List.of(new Node("a", 1, 0));
        var result = simulator.run(input(Placement.REQUEST_INPUT, Routing.ROUND_ROBIN, nodes, null,
                List.of(page("r1", 0, 100, true), page("r2", 0, 100, true)), List.of(), List.of()));
        assertThat(result.metrics().succeededRequests()).isEqualTo(1);
        assertThat(result.metrics().failures().webQueueFull()).isEqualTo(1);
        var ext = preset("external-store-pressure");
        var zero = new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, ext.placement(), ext.routing(), ext.nodes(),
                ext.initialSessions(), new Store(1, 0, 100), ext.requests(), List.of(), List.of());
        assertThat(simulator.run(zero).metrics().store().admittedReads()).isEqualTo(1);
        assertThat(simulator.run(zero).metrics().store().refusedFull()).isEqualTo(5);
    }

    @Test void completionWinsEqualityButQueuedWorkCannotStartBeforeTheSameTimeFailure() {
        var result = simulator.run(input(Placement.REQUEST_INPUT, Routing.ROUND_ROBIN, List.of(new Node("a", 1, 12)), null,
                List.of(page("r1", 0, 100, true), page("r2", 0, 100, true)), List.of(new NodeFailure("loss", "a", 100, 200)), List.of()));
        assertThat(result.outcomes()).extracting(Outcome::outcome).containsExactly(OutcomeKind.SUCCESS, OutcomeKind.FAILED);
        assertThat(result.outcomes().get(1).webStartedAtMs()).isNull();
        assertThat(result.outcomes().get(1).webQueueWaitMs()).isEqualTo(100);
        assertThat(event(result, Kind.NODE_FAILED).affectedRequestIds()).containsExactly("r2");
        assertThat(result.finalState().nodes().get(0).available()).isFalse();
        assertThat(result.events()).noneMatch(e -> e.kind() == Kind.NODE_RECOVERED);
    }

    @Test void anArrivalAtRecoveryCanUseTheNodeButAFailedPageIsNeverRetried() {
        var result = simulator.run(input(Placement.REQUEST_INPUT, Routing.ROUND_ROBIN, List.of(new Node("a", 1, 0)), null,
                List.of(page("r1", 0, 10, true), page("r2", 20, 10, true)), List.of(new NodeFailure("loss", "a", 0, 20)), List.of()));
        assertThat(result.outcomes()).extracting(Outcome::reason).containsExactly(FailureReason.NO_HEALTHY_NODE, null);
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(0, 30);
        assertThat(result.events().stream().filter(e -> e.kind() == Kind.REQUEST_ROUTED)).hasSize(1);
    }

    @Test void runningOrphanDrainsAfterThePageFailsAndDoesNotObserveFutureRecovery() {
        var result = simulator.run(external(List.of(new Node("a", 1, 12)), List.of(page("r1", 0, 10, false)),
                List.of(new NodeFailure("loss", "a", 50, 200)), List.of()));
        assertThat(result.metrics().lastRequestFinishedAtMs()).isEqualTo(50);
        assertThat(result.metrics().finalTraceTimeMs()).isEqualTo(100);
        assertThat(result.metrics().store().readsOrphanedByNodeLoss()).isEqualTo(1);
        assertThat(result.metrics().sessionHits()).isEqualTo(1);
        assertThat(result.outcomes().get(0).resolvedTheme()).isNull();
        assertThat(event(result, Kind.NODE_FAILED).postState().store().outstandingOrphanReads()).isEqualTo(1);
        assertThat(result.finalState().store().outstandingOrphanReads()).isZero();
        assertThat(result.finalState().nodes().get(0).available()).isFalse();
        assertThat(result.events()).noneMatch(e -> e.kind() == Kind.APP_WORK_STARTED || e.kind() == Kind.REQUEST_SUCCEEDED);
    }

    @Test void queuedOrphanHasIndependentWaitHistoryAndSameTimeRecoveryIsObservedAfterDrain() {
        var result = simulator.run(external(List.of(new Node("a", 1, 12), new Node("b", 1, 12)),
                List.of(page("r1", 0, 10, false), page("r2", 0, 10, false)), List.of(new NodeFailure("loss", "b", 50, 200)), List.of()));
        assertThat(result.outcomes()).extracting(Outcome::finishedAtMs).containsExactly(110, 50);
        assertThat(result.outcomes().get(1).storeQueueWaitMs()).isEqualTo(50);
        assertThat(result.finalState().store().reads().get(1).queueWaitMs()).isEqualTo(100);
        assertThat(result.metrics().store().readsOrphanedByNodeLoss()).isEqualTo(1);
        assertThat(result.metrics().finalTraceTimeMs()).isEqualTo(200);
        assertThat(result.finalState().nodes().get(1).available()).isTrue();
        assertThat(result.metrics().store().readWorkerMs()).isEqualTo(200);
    }

    @Test void nodeThenStoreFailureRetainsOrphanHistoryWithoutOverwritingThePageReason() {
        var result = simulator.run(external(List.of(new Node("a", 1, 12)), List.of(page("r1", 0, 10, false)),
                List.of(new NodeFailure("loss", "a", 50, 200)), List.of(new StoreOutage("out", 50, 150))));
        assertThat(result.outcomes().get(0).reason()).isEqualTo(FailureReason.NODE_LOST);
        assertThat(result.finalState().store().reads().get(0).phase()).isEqualTo(ReadPhase.FAILED);
        assertThat(result.metrics().store().readsOrphanedByNodeLoss()).isEqualTo(1);
        assertThat(result.finalState().store().outstandingOrphanReads()).isZero();
        assertThat(result.metrics().finalTraceTimeMs()).isEqualTo(50);
        assertThat(event(result, Kind.STORE_DOWN).affectedRequestIds()).isEmpty();
        assertThat(event(result, Kind.STORE_DOWN).affectedReadIds()).containsExactly("r1-read");
    }

    @Test void aReadCompletingAtNodeLossResolvesBeforeZeroElapsedAppWorkFailsWithoutAnOrphan() {
        var result = simulator.run(external(List.of(new Node("a", 1, 12)), List.of(page("r1", 0, 10, false)),
                List.of(new NodeFailure("loss", "a", 100, 200)), List.of()));
        assertThat(result.outcomes().get(0).resolvedTheme()).isEqualTo(Theme.BLUE);
        assertThat(result.outcomes().get(0).appWorkMs()).isZero();
        assertThat(result.outcomes().get(0).returnedTheme()).isNull();
        assertThat(result.metrics().store().readsOrphanedByNodeLoss()).isZero();
        assertThat(event(result, Kind.NODE_FAILED).affectedReadIds()).isEmpty();
        assertThat(event(result, Kind.STORE_READ_COMPLETED).postState().requests().get(0).phase()).isEqualTo(Phase.READ_RESPONSE_READY);
    }

    @Test void completionTiesUseConfiguredNodeThenWorkerOrderRatherThanRequestOrLexicalOrder() {
        var result = simulator.run(input(Placement.REQUEST_INPUT, Routing.ROUND_ROBIN,
                List.of(new Node("node-b", 2, 0), new Node("node-a", 2, 0)), null,
                List.of(page("r1", 0, 50, true), page("r2", 0, 100, true), page("r3", 0, 100, true),
                        page("r4", 0, 100, true), page("r5", 50, 50, true)), List.of(), List.of()));
        assertThat(result.events().stream().filter(e -> e.kind() == Kind.REQUEST_SUCCEEDED && e.timeMs() == 100))
                .extracting(Event::requestId).containsExactly("r5", "r3", "r2", "r4");
    }

    @Test void atomicStoreFailureListsAffectedIdentitiesInInputOrderEvenWhenReadsWereOfferedLater() {
        var result = simulator.run(input(Placement.EXTERNAL, Routing.ROUND_ROBIN,
                List.of(new Node("a", 1, 12), new Node("b", 1, 12)), new Store(1, 12, 500),
                List.of(page("r1", 0, 600, false), page("r2", 0, 10, false),
                        page("r3", 0, 10, false), page("r4", 0, 10, false)),
                List.of(), List.of(new StoreOutage("out", 1200, 1500))));
        assertThat(result.finalState().store().reads()).extracting(ReadState::requestId)
                .containsExactly("r1", "r2", "r4", "r3");
        var failure = event(result, Kind.STORE_DOWN);
        assertThat(failure.affectedRequestIds()).containsExactly("r3", "r4");
        assertThat(failure.affectedReadIds()).containsExactly("r3-read", "r4-read");
        assertThat(failure.postState().store().reads().stream().filter(r -> r.phase() == ReadPhase.FAILED))
                .extracting(ReadState::requestId).containsExactly("r4", "r3");
        assertThat(result.metrics().store().completedReads()).isEqualTo(2);
        assertThat(result.metrics().store().failedReads()).isEqualTo(2);
    }

    @Test void snapshotsInputsAndNestedCollectionsOwnTheirDataAndRunsRemainIsolated() throws Exception {
        var requests = new ArrayList<>(List.of(page("r1", 0, 10, true)));
        var input = input(Placement.REQUEST_INPUT, Routing.ROUND_ROBIN, List.of(new Node("a", 1, 0)), null, requests, List.of(), List.of());
        requests.clear();
        assertThat(input.requests()).hasSize(1);
        var result = simulator.run(input);
        assertThatThrownBy(() -> result.events().clear()).isInstanceOf(UnsupportedOperationException.class);
        assertThatThrownBy(() -> result.initialState().nodes().clear()).isInstanceOf(UnsupportedOperationException.class);
        assertThatThrownBy(() -> result.initialState().nodes().get(0).workers().clear()).isInstanceOf(UnsupportedOperationException.class);
        assertThat(result.initialState().requests().get(0).phase()).isEqualTo(Phase.NOT_ARRIVED);
        assertThat(result.events().get(0).postState().requests().get(0).phase()).isEqualTo(Phase.READY);
        assertThat(result.events().get(result.events().size() - 1).postState()).isEqualTo(result.finalState());
        var pool = Executors.newFixedThreadPool(4);
        try {
            var tasks = new ArrayList<Callable<ScalingStateResult>>();
            for (var preset : ScalingStatePresets.all()) for (int i = 0; i < 3; i++) tasks.add(() -> simulator.run(preset.input()));
            var actual = pool.invokeAll(tasks);
            for (int i = 0; i < actual.size(); i++) assertThat(actual.get(i).get()).isEqualTo(simulator.run(ScalingStatePresets.all().get(i / 3).input()));
        } finally { pool.shutdownNow(); assertThat(pool.awaitTermination(10, TimeUnit.SECONDS)).isTrue(); }
    }
}
