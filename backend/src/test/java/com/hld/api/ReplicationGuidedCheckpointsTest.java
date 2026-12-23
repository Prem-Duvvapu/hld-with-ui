package com.hld.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.hld.catalog.CatalogService;
import com.hld.catalog.GuidedCheckpoint;
import com.hld.replication.ReplicationPresets;
import com.hld.replication.ReplicationResult;
import com.hld.replication.ReplicationResult.CallerStatus;
import com.hld.replication.ReplicationResult.Event;
import com.hld.replication.ReplicationResult.Outcome;
import com.hld.replication.ReplicationResult.Write;
import com.hld.replication.ReplicationSimulator;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/** Each authored target selects exactly one actual Java event; explanations match its snapshot. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class ReplicationGuidedCheckpointsTest {
    @Autowired CatalogService catalog;
    private final ReplicationSimulator simulator = new ReplicationSimulator();
    record Expected(String id, String preset, String action, String kind, int time, int sequence, Outcome outcome) {}
    private static final List<Expected> EXPECTED = List.of(
        new Expected("replication-stale-follower-read", "local-stale-read", "read-before", "READ", 5, 2, Outcome.EXECUTED),
        new Expected("replication-received-not-applied", "received-not-visible", "copy", "TRANSFER", 10, 2, Outcome.EXECUTED),
        new Expected("replication-wait-for-apply", "wait-for-apply", "apply", "APPLY", 20, 4, Outcome.EXECUTED),
        new Expected("replication-acknowledged-missing", "local-ack-loss", "promote", "PROMOTE", 10, 3, Outcome.EXECUTED),
        new Expected("replication-received-survives", "received-survives", "promote", "PROMOTE", 15, 4, Outcome.EXECUTED),
        new Expected("replication-uncertain-caller", "uncertain-retained", "loss", "LOSE_LEADER", 10, 3, Outcome.EXECUTED),
        new Expected("replication-follower-loss-waits", "replica-loss-waits", "copy", "TRANSFER", 10, 3, Outcome.REJECTED),
        new Expected("replication-new-epoch-write", "new-epoch-write", "write-w2", "WRITE", 15, 4, Outcome.EXECUTED));

    @Test void eightAuthoredTargetsSelectExactlyTheirOwnJavaEventAndObservedFacts() {
        var detail = catalog.draftTopic("replication");
        assertThat(detail.topic().capabilities()).contains("guided");
        assertThat(detail.checkpoints()).extracting(GuidedCheckpoint::id)
                .containsExactlyElementsOf(EXPECTED.stream().map(Expected::id).toList());
        for (var expected : EXPECTED) {
            var checkpoint = detail.checkpoints().stream().filter(c -> c.id().equals(expected.id())).findFirst().orElseThrow();
            var target = checkpoint.target();
            assertThat(checkpoint.simulationId()).isEqualTo("replication");
            assertThat(checkpoint.presetId()).isEqualTo(expected.preset());
            assertThat(target.actionId()).isEqualTo(expected.action());
            assertThat(target.kind()).isEqualTo(expected.kind());
            assertThat(target.occurrence()).isEqualTo(1);
            assertThat(target.requestId()).isNull(); assertThat(target.stepId()).isNull(); assertThat(target.scheduleId()).isNull();
            var input = ReplicationPresets.all().stream().filter(p -> p.id().equals(expected.preset())).findFirst().orElseThrow().input();
            var result = simulator.run(input);
            var matches = matches(result, target.actionId(), target.kind());
            assertThat(matches).as(expected.id()).hasSize(1);
            var event = matches.get(0);
            assertThat(event.sequence()).isEqualTo(expected.sequence());
            assertThat(event.timeMs()).isEqualTo(expected.time());
            assertThat(event.outcome()).isEqualTo(expected.outcome());
            assertThat(checkpoint.explanation()).contains(expected.time() + " ms");
            assertThat(checkpoint.tradeoff().options()).extracting(GuidedCheckpoint.Tradeoff.Option::id)
                    .doesNotHaveDuplicates().contains(checkpoint.tradeoff().recommendedOptionId());
            assertThat(detail.questions()).noneMatch(q -> q.id().equals(checkpoint.id() + "-prediction")
                    || q.id().equals(checkpoint.id() + "-tradeoff"));
            verifySelectedState(expected.id(), event);
            assertThat(matches(result, "not-authored", target.kind())).isEmpty();
        }
    }

    @Test void actionTargetsRejectOtherFamiliesUnsupportedKindsAndOccurrences() {
        assertThatThrownBy(() -> target("copy", "ELECT", 1)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> target("copy", "TRANSFER", 2)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> target("Copy", "TRANSFER", 1)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new GuidedCheckpoint.Target(null, null, null, null, null, "copy", null, null, "copy", "TRANSFER", 1))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(target("copy", "TRANSFER", 1).actionId()).isEqualTo("copy");
    }

    private static GuidedCheckpoint.Target target(String action, String kind, int occurrence) {
        return new GuidedCheckpoint.Target(null, null, null, null, null, null, null, null, action, kind, occurrence);
    }

    private static List<Event> matches(ReplicationResult result, String actionId, String kind) {
        return result.events().stream().filter(e -> e.actionId().equals(actionId) && e.kind().name().equals(kind)).toList();
    }

    private static Write write(Event event, String id) {
        return event.postState().writes().stream().filter(w -> w.id().equals(id)).findFirst().orElseThrow();
    }

    private static void verifySelectedState(String id, Event event) {
        var state = event.postState();
        switch (id) {
            case "replication-stale-follower-read" -> {
                var read = state.reads().get(state.reads().size() - 1);
                assertThat(read.value()).isZero();
                assertThat(read.freshness()).isEqualTo(ReplicationResult.Freshness.BEHIND_LEADER_PREFIX);
                assertThat(state.replica().received()).isEmpty();
                assertThat(write(event, "w1").acknowledgedAtMs()).isZero();
            }
            case "replication-received-not-applied" -> {
                assertThat(event.newlyAcknowledgedWriteIds()).containsExactly("w1");
                assertThat(write(event, "w1").acknowledgedAtMs()).isEqualTo(10);
                assertThat(state.replica().received()).hasSize(1);
                assertThat(state.replica().applied()).isEmpty();
                assertThat(state.replica().visibleValue()).isZero();
            }
            case "replication-wait-for-apply" -> {
                assertThat(event.newlyAcknowledgedWriteIds()).containsExactly("w1");
                assertThat(write(event, "w1").acknowledgedAtMs()).isEqualTo(20);
                assertThat(state.replica().visibleValue()).isEqualTo(7);
            }
            case "replication-acknowledged-missing" -> {
                assertThat(state.epoch()).isEqualTo(2);
                assertThat(state.activeLeader()).isEqualTo(com.hld.replication.ReplicationInput.NodeId.REPLICA);
                assertThat(state.replica().received()).isEmpty();
                assertThat(state.replica().visibleValue()).isZero();
                assertThat(state.acknowledgedMissingOnPromotion()).containsExactly("w1");
                assertThat(write(event, "w1").callerStatus()).isEqualTo(CallerStatus.ACKNOWLEDGED);
            }
            case "replication-received-survives" -> {
                assertThat(state.replica().applied()).isEqualTo(state.replica().received()).hasSize(1);
                assertThat(state.replica().visibleValue()).isEqualTo(7);
                assertThat(state.epoch()).isEqualTo(2);
                assertThat(state.acknowledgedMissingOnPromotion()).isEmpty();
                assertThat(write(event, "w1").acknowledgedAtMs()).isEqualTo(5);
            }
            case "replication-uncertain-caller" -> {
                assertThat(event.newlyUncertainWriteIds()).containsExactly("w1");
                assertThat(write(event, "w1").callerStatus()).isEqualTo(CallerStatus.UNCERTAIN);
                assertThat(state.activeLeader()).isNull();
                assertThat(state.replica().received()).hasSize(1);
            }
            case "replication-follower-loss-waits" -> {
                assertThat(state.replica().available()).isFalse();
                assertThat(state.replica().received()).isEmpty();
                assertThat(write(event, "w1").callerStatus()).isEqualTo(CallerStatus.WAITING);
                assertThat(state.leader().visibleValue()).isEqualTo(7);
            }
            case "replication-new-epoch-write" -> {
                var w2 = write(event, "w2");
                assertThat(w2.epoch()).isEqualTo(2);
                assertThat(w2.position()).isEqualTo(1);
                assertThat(w2.acknowledgedAtMs()).isEqualTo(15);
                assertThat(state.replica().visibleValue()).isEqualTo(9);
                assertThat(state.acknowledgedMissingOnPromotion()).containsExactly("w1");
                assertThat(write(event, "w1").epoch()).isEqualTo(1);
                assertThat(write(event, "w1").position()).isEqualTo(1);
            }
            default -> throw new AssertionError(id);
        }
    }
}
