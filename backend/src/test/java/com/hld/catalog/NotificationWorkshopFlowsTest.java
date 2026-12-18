package com.hld.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.hld.api.DeliveryController;
import com.hld.delivery.DeliveryEvent;
import com.hld.delivery.DeliveryResult;
import com.hld.delivery.DeliverySimulator;
import com.hld.delivery.DeliveryState;
import com.hld.delivery.LedgerEntry;
import com.hld.idempotency.IdempotencyPresets;
import com.hld.idempotency.IdempotencyResult;
import com.hld.idempotency.IdempotencySimulator;
import com.hld.retries.RetryPresets;
import com.hld.retries.RetryResult;
import com.hld.retries.RetrySimulator;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Authored contract checks plus separate existing-model counterexamples; no notification engine is executed. */
@SpringBootTest
class NotificationWorkshopFlowsTest {
    @Autowired CatalogService catalog;
    @Autowired DeliveryController deliveryDescriptors;
    @Autowired ObjectMapper mapper;
    private final DeliverySimulator delivery = new DeliverySimulator();
    private final IdempotencySimulator idempotency = new IdempotencySimulator();
    private final RetrySimulator retries = new RetrySimulator();

    private CaseStudyDetail detail() { return catalog.caseStudy("notification-service"); }

    private Workshop.WorkshopStage stage(String id) {
        return detail().workshop().stages().stream().filter(item -> item.id().equals(id)).findFirst().orElseThrow();
    }

    private Workshop.Walkthrough path(String stageId, String id) {
        return stage(stageId).walkthroughs().stream().filter(item -> item.id().equals(id)).findFirst().orElseThrow();
    }

    private static Workshop.DiagramStep step(Workshop.Walkthrough path, String id) {
        return path.steps().stream().filter(item -> item.id().equals(id)).findFirst().orElseThrow();
    }

    private static void edge(Workshop.Walkthrough path, String id, String from, String to) {
        assertThat(step(path, id).from()).isEqualTo(from);
        assertThat(step(path, id).to()).isEqualTo(to);
    }

    private static String transcript(Workshop.Walkthrough path) {
        return path.summary() + "\n" + String.join("\n", path.nodes().stream()
                .map(node -> node.title() + ": " + node.detail()).toList()) + "\n"
                + String.join("\n", path.steps().stream().map(item -> item.title() + ": " + item.detail()).toList());
    }

    private DeliveryResult deliveryRun(String preset) {
        var input = deliveryDescriptors.descriptor().presets().stream()
                .filter(item -> item.id().equals(preset)).findFirst().orElseThrow().input();
        return delivery.run(input);
    }

    private static DeliveryEvent event(DeliveryResult result, DeliveryEvent.Kind kind, String attempt) {
        return result.events().stream().filter(item -> item.kind() == kind && attempt.equals(item.attemptId()))
                .findFirst().orElseThrow();
    }

    private IdempotencyResult idempotencyRun(String preset) {
        return idempotency.run(IdempotencyPresets.all().stream().filter(item -> item.id().equals(preset))
                .findFirst().orElseThrow().input());
    }

    @Test void theTenStageDraftPreservesEarlierAnswerIdentityAndStillRequiresPublishedExperimentTargets() {
        var original = detail();
        assertThat(original.entry().status()).isEqualTo("draft");
        assertThat(original.entry().contentVersion()).isEqualTo("1.4.0");
        assertThat(original.workshop().stages()).extracting(Workshop.WorkshopStage::id)
                .containsExactly("requirements", "estimates", "api", "data", "baseline", "flows", "evolution", "failures", "operations", "defense");
        var originalRubrics = Map.of(
                "requirements", List.of("meaning", "identity", "preferences", "limits", "objectives", "explain"),
                "estimates", List.of("populations", "calculator", "storage", "boundary", "recovery", "explain"),
                "api", List.of("acceptance", "identity", "conflicts", "validation", "retention", "explain"),
                "data", List.of("records", "uniqueness", "access", "atomicity", "retention", "explain"));
        originalRubrics.forEach((id, criteria) -> assertThat(stage(id).rubric()).extracting(Workshop.RubricCriterion::id)
                .containsExactlyElementsOf(criteria));
        var entry = original.entry();
        var published = new CatalogEntry(entry.id(), entry.kind(), entry.title(), entry.summary(), entry.category(),
                entry.level(), entry.order(), "published", entry.prerequisites(), entry.outcomes(), entry.capabilities(),
                entry.lessonPath(), entry.questionsPath(), entry.resourcesPath(), entry.checkpointsPath(), entry.workshopPath(),
                entry.simulationIds(), entry.estimatorIds(), entry.contentVersion(), entry.reviewedAt(), entry.sourceIds());
        assertThatThrownBy(() -> WorkshopValidator.validate(published, original.workshop(), catalog.publishedTopics()))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("published workshops require published targets");
    }

    @Test void fourTypedAuthoredPathsHaveCompleteParticipantAndStepTextWithoutExecutionFields() {
        assertThat(stage("baseline").walkthroughs()).extracting(Workshop.Walkthrough::id).containsExactly("state-and-hints");
        assertThat(stage("flows").walkthroughs()).extracting(Workshop.Walkthrough::id)
                .containsExactly("normal-send", "preference-suppressed", "provider-response-lost");
        for (String stageId : List.of("baseline", "flows")) {
            for (var path : stage(stageId).walkthroughs()) {
                assertThat(path.summary()).isNotBlank();
                assertThat(path.nodes()).hasSize(7);
                assertThat(path.nodes()).extracting(Workshop.DiagramNode::id).doesNotHaveDuplicates();
                assertThat(path.steps()).extracting(Workshop.DiagramStep::id).doesNotHaveDuplicates();
                var nodes = path.nodes().stream().map(Workshop.DiagramNode::id).toList();
                assertThat(path.nodes()).allSatisfy(node -> {
                    assertThat(node.title()).isNotBlank();
                    assertThat(node.detail()).isNotBlank();
                });
                assertThat(path.steps()).allSatisfy(item -> {
                    assertThat(nodes).contains(item.from(), item.to());
                    assertThat(item.title()).isNotBlank();
                    assertThat(item.detail()).isNotBlank();
                });
                JsonNode encoded = mapper.valueToTree(path);
                assertThat(encoded.propertyNames()).containsExactlyInAnyOrder("id", "title", "summary", "nodes", "steps");
                for (JsonNode node : encoded.path("nodes")) {
                    assertThat(node.propertyNames()).containsExactlyInAnyOrder("id", "title", "detail");
                }
                for (JsonNode item : encoded.path("steps")) {
                    assertThat(item.propertyNames()).containsExactlyInAnyOrder("id", "title", "from", "to", "detail");
                }
            }
        }
        assertThatThrownBy(() -> stage("flows").walkthroughs().clear()).isInstanceOf(UnsupportedOperationException.class);
        assertThatThrownBy(() -> path("flows", "normal-send").steps().clear()).isInstanceOf(UnsupportedOperationException.class);
    }

    @Test void normalEmailPathPublishesBothIntentsButAuthorizesAndObservesOnlyTheEmailAttempt() {
        var path = path("flows", "normal-send");
        assertThat(path.nodes()).extracting(Workshop.DiagramNode::id)
                .containsExactly("caller", "api", "store", "sweeper", "queue", "worker", "provider");
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly("submit", "accept", "receipt",
                "find-work", "hint", "wake", "begin-send", "provider-call", "provider-reply", "record-evidence",
                "ack-hint", "status", "read-summary", "report");
        edge(path, "accept", "api", "store");
        edge(path, "receipt", "api", "caller");
        edge(path, "begin-send", "worker", "store");
        edge(path, "provider-call", "worker", "provider");
        edge(path, "provider-reply", "provider", "worker");
        edge(path, "record-evidence", "worker", "store");
        edge(path, "ack-hint", "worker", "queue");
        edge(path, "read-summary", "api", "store");
        assertThat(step(path, "accept").detail()).contains("two pending intents", "together", "no broker or provider");
        assertThat(step(path, "begin-send").detail()).contains("BEGIN_SEND", "email-42-a1", "Preference version 7",
                "Failure means no provider call", "marker precedes network handoff");
        assertThat(step(path, "provider-call").detail()).contains("known successful BEGIN_SEND", "no implicit effectful retries",
                "outside the local transaction");
        assertThat(step(path, "record-evidence").detail()).contains("email-42-a1", "original n42 receipt is not rewritten",
                "Do not use the email evidence as push evidence");
        assertThat(step(path, "read-summary").detail()).contains("two accepted intents", "push remains pending",
                "Recipient delivery is still unobserved");
        assertThat(step(path, "report").detail()).contains("per-channel", "delivered boolean");
    }

    @Test void suppressionUsesTheCurrentPreferenceAndCannotManufactureAProviderCallFromAnOldHint() {
        var path = path("flows", "preference-suppressed");
        assertThat(path.nodes()).extracting(Workshop.DiagramNode::id)
                .containsExactly("caller", "api", "store", "sweeper", "queue", "worker", "preferences");
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly("find-work", "hint", "disable-email",
                "wake", "suppress", "ack-hint", "duplicate-hint", "read-suppression", "ack-duplicate",
                "status", "read-summary", "report");
        assertThat(path.steps()).noneMatch(item -> item.from().equals("provider") || item.to().equals("provider"));
        edge(path, "disable-email", "preferences", "store");
        edge(path, "suppress", "worker", "store");
        edge(path, "duplicate-hint", "queue", "worker");
        assertThat(step(path, "disable-email").detail()).contains("version 8", "before the final local send decision");
        assertThat(step(path, "suppress").detail()).contains("BEGIN_SEND", "current eligibility/version 8",
                "without a send marker or provider attempt", "stale claimant");
        assertThat(step(path, "read-suppression").detail()).contains("Do not allocate an Attempt", "call a provider",
                "re-opt-in is not automatic authority");
        assertThat(step(path, "read-summary").detail()).contains("Email is suppressed", "push remains independently pending");
        assertThat(step(path, "report").detail()).contains("before BEGIN_SEND", "later opt-out", "authorized external call");
    }

    @Test void lostProviderResponseSeparatesChosenExternalGroundTruthFromLocallyObservedEvidence() {
        var path = path("flows", "provider-response-lost");
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly("find-work", "hint", "wake",
                "begin-send", "provider-call", "provider-accepts", "response-lost", "record-unknown", "repeat-hint",
                "hold", "ack-hint", "revisit-unknown", "status", "read-summary", "report");
        edge(path, "begin-send", "worker", "store");
        edge(path, "provider-call", "worker", "provider");
        edge(path, "provider-accepts", "provider", "provider");
        edge(path, "record-unknown", "worker", "store");
        assertThat(step(path, "provider-accepts").detail()).contains("authored illustration only", "application has not observed",
                "not a fact it can put in its own accepted-evidence field");
        assertThat(step(path, "record-unknown").detail()).contains("needs-reconciliation", "email-42-a1",
                "without authorizing another send");
        assertThat(step(path, "read-summary").detail()).contains("needs-reconciliation/unknown", "email-42-a1",
                "push remains independently pending", "has not become locally observed evidence");
    }

    @Test void unknownAuthorizedWorkStaysHeldAndLateEvidenceKeepsItsOriginalAttemptIdentity() {
        var path = path("flows", "provider-response-lost");
        edge(path, "hold", "worker", "store");
        edge(path, "revisit-unknown", "sweeper", "store");
        assertThat(step(path, "begin-send").detail()).contains("known successful", "before any external call",
                "call may have happened");
        assertThat(step(path, "hold").detail()).contains("authorized unresolved attempt", "Do not reset it to pending",
                "allocate a new attempt", "lease expired", "former holder might still resume");
        assertThat(step(path, "ack-hint").detail()).contains("uncertainty/marker is preserved", "does not resolve provider uncertainty");
        assertThat(step(path, "revisit-unknown").detail()).contains("marker-bearing unknown work", "never-authorized pending work",
                "default holds", "may omit a send after a pre-call crash");
        assertThat(step(path, "report").detail()).contains("late evidence", "append it to email-42-a1",
                "current guards", "never borrow it for another attempt", "newer decision");
    }

    @Test void baselineMakesStoredWorkAuthoritativeAndLabelsTheBrokerAsAnOptionalHint() {
        var path = path("baseline", "state-and-hints");
        assertThat(path.nodes()).extracting(Workshop.DiagramNode::id)
                .containsExactly("caller", "api", "store", "sweeper", "queue", "worker", "provider");
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly("accept-locally", "return-receipt",
                "revisit-work", "offer-hint", "begin-send", "call-provider", "retain-evidence", "read-status");
        edge(path, "accept-locally", "api", "store");
        edge(path, "offer-hint", "sweeper", "queue");
        edge(path, "begin-send", "worker", "store");
        edge(path, "call-provider", "worker", "provider");
        edge(path, "retain-evidence", "worker", "store");
        assertThat(path.summary()).contains("ownership overview", "not a complete request sequence or Java trace");
        assertThat(step(path, "accept-locally").detail()).contains("both pending email/push intents",
                "rejects the whole intake", "does not include a broker or provider");
        assertThat(step(path, "offer-hint").detail()).contains("does not clear authoritative pending work",
                "advisory acceleration path", "not the durable authority");
        assertThat(step(path, "read-status").detail()).contains("both intents", "Queue ACKs only handle hints",
                "do not delete Intent history or mean delivered");
        assertThat(transcript(path)).contains("Local atomic/conditional behavior and failure survival are stated requirements",
                "not a running database or SQL guarantee", "Hints can be missing, duplicate, delayed or stale",
                "Acceptance is not recipient delivery/read evidence");
    }

    @Test void sweeperRecoveryRequiresRevisitsAndCurrentAuthorityInsteadOfAQueuedFlagOrCachedPermission() {
        var path = path("baseline", "state-and-hints");
        assertThat(step(path, "revisit-work").detail()).contains("bounded due-work query", "no send marker",
                "Revisit/wrap", "lost wake-up hint", "Push-42 is separate", "No sweep frequency or eventual-delivery guarantee");
        assertThat(step(path, "begin-send").detail()).contains("known successful BEGIN_SEND", "atomically check",
                "current authoritative preference/version", "ownership/revision", "no unresolved authorized attempt",
                "denied or uncertain decision means do not call", "Cached eligibility and stale claims cannot authorize");
        assertThat(stage("baseline").reference()).contains("Revisit skipped rows and wrap scans",
                "failed hint publication must not permanently mark an intent as queued", "Any hint cooldown must expire",
                "available storage", "bounded page limits one scan, not total backlog or delivery latency",
                "no particular SQL isolation level or database implementation is modeled");
    }

    @Test void authoredSendCutoffStatesItsOmissionCostPreferenceRaceAndExternalFencingLimit() {
        var baseline = stage("baseline").reference();
        assertThat(baseline).contains("known successful decision permits an external call", "**before** the network handoff",
                "**may have started**", "not proof that a message left the process", "A denied or uncertain decision means do not call",
                "authorized call may start or finish after a later opt-out", "lease expiry or fence cannot make an unrelated provider reject",
                "no implicit effectful transport/SDK retries", "reusing a local attempt ID does not deduplicate an external call",
                "crash after the marker but before the actual call", "**omission**", "no automatic resend/failover",
                "seven-day receipt/business protection anchored to first acceptance", "not a send deadline",
                "old source identity can be accepted again");
        assertThat(stage("flows").reference()).contains("Step selection changes the explanation, not a running system",
                "application does not observe that acceptance", "no provider attempt or send marker",
                "Receipt and business protection still expire seven days", "expiry is not cancellation or a send deadline",
                "no real SQL isolation, physical durability, authorization, broker, lease or provider guarantee is implemented");
        assertThat(stage("baseline").sourceIds()).contains("chubby-locks-sequencers", "aws-sqs-at-least-once");
        assertThat(stage("flows").sourceIds()).contains("chubby-locks-sequencers", "aws-ses-send-email");
    }

    @Test void independentLostAckModelRepeatsTheEffectWithoutUndoingTheFirstAppend() {
        var run = deliveryRun("lost-ack");
        assertThat(run.status()).isEqualTo("completed");
        assertThat(run.ledger()).extracting(LedgerEntry::committedAtMs).containsExactly(50L, 150L);
        assertThat(event(run, DeliveryEvent.Kind.ACK_LOST, "m1-a1").timeMs()).isEqualTo(55);
        assertThat(event(run, DeliveryEvent.Kind.DELIVERY_STARTED, "m1-a2").timeMs()).isEqualTo(100);
        assertThat(event(run, DeliveryEvent.Kind.ACK_ACCEPTED, "m1-a2").timeMs()).isEqualTo(155);
        assertThat(run.metrics().committedEffects()).isEqualTo(2);
        assertThat(run.metrics().extraEffects()).isEqualTo(1);
        assertThat(stage("baseline").reference()).contains("`lost-ack`", "**50 ms and 150 ms**", "**55 ms**",
                "**100 ms**", "**155 ms**", "two deliveries and two effects",
                "does not execute this hint/store design or send email");
    }

    @Test void independentLeaseDeadlineRejectsTheOldAckWithoutErasingAnEarlierEffect() {
        var run = deliveryRun("lease-boundary");
        assertThat(run.ledger()).extracting(LedgerEntry::committedAtMs).containsExactly(95L, 195L);
        assertThat(run.events().stream().filter(item -> item.timeMs() == 100).toList())
                .extracting(DeliveryEvent::kind).containsExactly(DeliveryEvent.Kind.LEASE_EXPIRED,
                        DeliveryEvent.Kind.MESSAGE_REQUEUED, DeliveryEvent.Kind.ACK_SENT,
                        DeliveryEvent.Kind.ACK_STALE, DeliveryEvent.Kind.DELIVERY_STARTED);
        assertThat(run.attemptOutcomes().get(0).effectStatus()).isEqualTo(DeliveryState.EffectStatus.COMMITTED);
        assertThat(run.attemptOutcomes().get(0).ackStatus()).isEqualTo(DeliveryState.AckStatus.STALE);
        assertThat(stage("baseline").reference()).contains("`lease-boundary`", "**95 ms**", "**100 ms**",
                "expiry/requeue precede the stale ACK", "under that model's explicit rules");
    }

    @Test void independentOverlappingAttemptsStillAppendAfterLeaseExpiryAndDeadLettering() {
        var run = deliveryRun("overlapping-attempts");
        assertThat(run.ledger()).extracting(LedgerEntry::committedAtMs).containsExactly(150L, 250L);
        var firstExpiry = event(run, DeliveryEvent.Kind.LEASE_EXPIRED, "m1-a1");
        var secondStart = event(run, DeliveryEvent.Kind.DELIVERY_STARTED, "m1-a2");
        assertThat(firstExpiry.timeMs()).isEqualTo(100);
        assertThat(secondStart.timeMs()).isEqualTo(100);
        assertThat(firstExpiry.sequence()).isLessThan(secondStart.sequence());
        var deadLetter = run.events().stream().filter(item -> item.kind() == DeliveryEvent.Kind.MESSAGE_DEAD_LETTERED)
                .findFirst().orElseThrow();
        assertThat(deadLetter.timeMs()).isEqualTo(200);
        assertThat(event(run, DeliveryEvent.Kind.EFFECT_COMMITTED, "m1-a2").timeMs()).isGreaterThan(deadLetter.timeMs());
        assertThat(run.attemptOutcomes()).allSatisfy(attempt -> {
            assertThat(attempt.leaseStatus()).isEqualTo(DeliveryState.LeaseStatus.EXPIRED);
            assertThat(attempt.effectStatus()).isEqualTo(DeliveryState.EffectStatus.COMMITTED);
        });
        assertThat(run.metrics().deadLetteredMessages()).isEqualTo(1);
        assertThat(run.metrics().committedEffects()).isEqualTo(2);
        assertThat(stage("baseline").reference()).contains("`overlapping-attempts`", "expired attempt can still commit",
                "including after dead-lettering", "not universal broker/provider schedules");
    }

    @ParameterizedTest @ValueSource(strings = {"atomic-response-loss", "atomic-race"})
    void independentLocalProtectionKeepsOneEffectAndTheOriginalReceipt(String preset) {
        var run = idempotencyRun(preset);
        assertThat(run.finalState().effects()).extracting(IdempotencyResult.Effect::id).containsExactly("effect-a");
        var second = run.finalState().calls().stream().filter(item -> item.id().equals("b")).findFirst().orElseThrow();
        assertThat(second.receipt()).isEqualTo(new IdempotencyResult.Receipt("effect-a", 1));
        assertThat(second.resolution()).isEqualTo(IdempotencyResult.Resolution.REPLAYED);
        if (preset.equals("atomic-race")) {
            var secondLookup = run.outcomes().stream().filter(item -> item.stepId().equals("lookup-b")).findFirst().orElseThrow();
            assertThat(secondLookup.kind()).isEqualTo(IdempotencyResult.Kind.LOOKUP_MISSED);
            var secondSave = run.outcomes().stream().filter(item -> item.stepId().equals("save-b")).findFirst().orElseThrow();
            assertThat(secondSave.kind()).isEqualTo(IdempotencyResult.Kind.REPLAYED_AT_COMMIT);
            assertThat(idempotencyRun("split-race").finalState().effects()).hasSize(2);
            var instructions = stage("baseline").experimentLinks().stream().filter(item -> item.topicId().equals("idempotency"))
                    .findFirst().orElseThrow().instruction();
            assertThat(instructions).contains("atomic-race", "split-race", "protected publication rechecks",
                    "not execution of the proposed BEGIN_SEND");
        } else {
            assertThat(run.metrics().responsesLost()).isEqualTo(1);
            assertThat(run.finalState().calls().get(0).phase()).isEqualTo(IdempotencyResult.Phase.RESPONSE_LOST);
            assertThat(stage("flows").reference()).contains("`atomic-response-loss`", "one local effect remains",
                    "original retained receipt", "does not resolve a provider's unknown outcome",
                    "Do not add counters across these models");
        }
    }

    @Test void independentRetryTimeoutDoesNotCancelEitherAcceptedServerWorkUnit() {
        var input = RetryPresets.all().stream().filter(item -> item.id().equals("late-work"))
                .findFirst().orElseThrow().input();
        var run = retries.run(input);
        assertThat(run.metrics().originalRequests()).isEqualTo(1);
        assertThat(run.metrics().failedRequests()).isEqualTo(1);
        assertThat(run.metrics().attemptsSent()).isEqualTo(2);
        assertThat(run.metrics().acceptedServerWork()).isEqualTo(2);
        assertThat(run.metrics().completedServerWork()).isEqualTo(2);
        assertThat(run.metrics().lateCompletions()).isEqualTo(2);
        assertThat(run.metrics().finalTimeMs()).isEqualTo(160);
        assertThat(run.finalState().attempts()).allSatisfy(attempt -> {
            assertThat(attempt.callerState()).isEqualTo(RetryResult.CallerState.TIMED_OUT);
            assertThat(attempt.workState()).isEqualTo(RetryResult.WorkState.COMPLETED);
        });
        assertThat(stage("flows").reference()).contains("`late-work`", "**two attempts**",
                "**two accepted and completed server-work units**", "**two late completions**", "**160 ms**",
                "original fails", "work units are not persisted business effects or provider sends");
    }
}
