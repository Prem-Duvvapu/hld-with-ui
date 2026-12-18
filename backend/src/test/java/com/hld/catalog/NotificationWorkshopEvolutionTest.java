package com.hld.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import com.hld.api.RateLimiterController;
import com.hld.idempotency.IdempotencyPresets;
import com.hld.idempotency.IdempotencyResult;
import com.hld.idempotency.IdempotencySimulator;
import com.hld.ratelimit.BackendFailurePolicy;
import com.hld.ratelimit.CounterScope;
import com.hld.ratelimit.RateLimitOutcome;
import com.hld.ratelimit.RateLimiterInput;
import com.hld.ratelimit.RateLimiterSimulator;
import com.hld.retries.RetryPresets;
import com.hld.retries.RetryResult;
import com.hld.retries.RetrySimulator;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Authored policy checks and independent Java counterexamples, never a notification protocol execution. */
@SpringBootTest
class NotificationWorkshopEvolutionTest {
    @Autowired CatalogService catalog;
    @Autowired RateLimiterController limiterDescriptors;
    @Autowired ObjectMapper mapper;
    private final RateLimiterSimulator limiter = new RateLimiterSimulator();
    private final RetrySimulator retries = new RetrySimulator();
    private final IdempotencySimulator idempotency = new IdempotencySimulator();

    private Workshop.WorkshopStage stage(String id) {
        return catalog.caseStudy("notification-service").workshop().stages().stream()
                .filter(item -> item.id().equals(id)).findFirst().orElseThrow();
    }

    private Workshop.Walkthrough path(String stageId, String id) {
        return stage(stageId).walkthroughs().stream().filter(item -> item.id().equals(id))
                .findFirst().orElseThrow();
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

    private RateLimiterInput limiterPreset(String id) {
        return limiterDescriptors.descriptor().presets().stream().filter(item -> item.id().equals(id))
                .findFirst().orElseThrow().input();
    }

    private static RateLimiterInput limiterPolicy(RateLimiterInput input, CounterScope scope,
            BackendFailurePolicy failurePolicy) {
        return new RateLimiterInput(input.schemaVersion(), input.modelVersion(), input.algorithm(), scope,
                input.nodeCount(), input.limit(), input.windowMs(), input.refillTokensPerSecond(),
                input.counterBackendAvailable(), failurePolicy, input.arrivalTimesMs(), input.seed());
    }

    private RetryResult retry(String id) {
        return retries.run(RetryPresets.all().stream().filter(item -> item.id().equals(id))
                .findFirst().orElseThrow().input());
    }

    @Test void tenStageMetadataKeepsAllSixEarlierRubricIdentitiesAndNoNotificationRuntime() {
        var detail = catalog.caseStudy("notification-service");
        assertThat(detail.entry().status()).isEqualTo("draft");
        assertThat(detail.entry().contentVersion()).isEqualTo("1.4.0");
        assertThat(detail.workshop().contentVersion()).isEqualTo(detail.entry().contentVersion());
        assertThat(detail.workshop().stages()).extracting(Workshop.WorkshopStage::id)
                .containsExactly("requirements", "estimates", "api", "data", "baseline", "flows", "evolution", "failures", "operations", "defense");
        var previousRubrics = Map.of(
                "requirements", List.of("meaning", "identity", "preferences", "limits", "objectives", "explain"),
                "estimates", List.of("populations", "calculator", "storage", "boundary", "recovery", "explain"),
                "api", List.of("acceptance", "identity", "conflicts", "validation", "retention", "explain"),
                "data", List.of("records", "uniqueness", "access", "atomicity", "retention", "explain"),
                "baseline", List.of("authority", "acceptance", "send-boundary", "recovery", "evidence", "explain"),
                "flows", List.of("normal", "suppression", "uncertainty", "ownership", "evidence", "explain"));
        previousRubrics.forEach((id, expected) -> assertThat(stage(id).rubric())
                .extracting(Workshop.RubricCriterion::id).containsExactlyElementsOf(expected));
        assertThat(detail.entry().simulationIds()).isEmpty();
        assertThat(detail.entry().estimatorIds()).isEmpty();
        assertThat(detail.entry().capabilities()).containsExactly("case-study");
        assertThat(catalog.publishedTopics()).hasSize(4);
        assertThat(catalog.publishedCaseStudies()).isEmpty();
    }

    @Test void sixNewAuthoredPathsRetainClosedTypedParticipantsAndDecisionsWithoutExecutionFields() {
        assertThat(stage("evolution").walkthroughs()).extracting(Workshop.Walkthrough::id)
                .containsExactly("channel-isolation-and-fairness", "guarded-policy-migration");
        assertThat(stage("failures").walkthroughs()).extracting(Workshop.Walkthrough::id)
                .containsExactly("retry-known-no-effect", "unknown-reconciliation", "backlog-admission",
                        "decision-deadline-and-old-holder");
        assertThat(stage("evolution").rubric()).extracting(Workshop.RubricCriterion::id)
                .containsExactly("bottleneck", "admission", "scope", "frequency", "fairness", "migration");
        assertThat(stage("failures").rubric()).extracting(Workshop.RubricCriterion::id)
                .containsExactly("classification", "budget", "unknown", "overload", "history", "explain");
        var shapes = Map.of("channel-isolation-and-fairness", List.of(8, 14),
                "guarded-policy-migration", List.of(7, 12), "retry-known-no-effect", List.of(7, 16),
                "unknown-reconciliation", List.of(7, 18), "backlog-admission", List.of(8, 12),
                "decision-deadline-and-old-holder", List.of(6, 10));
        for (String stageId : List.of("evolution", "failures")) {
            assertThat(stage(stageId).rubric()).hasSize(6);
            for (var path : stage(stageId).walkthroughs()) {
                assertThat(path.summary()).isNotBlank();
                assertThat(path.nodes()).hasSize(shapes.get(path.id()).get(0));
                assertThat(path.steps()).hasSize(shapes.get(path.id()).get(1));
                assertThat(path.nodes()).extracting(Workshop.DiagramNode::id).doesNotHaveDuplicates();
                assertThat(path.steps()).extracting(Workshop.DiagramStep::id).doesNotHaveDuplicates();
                var nodeIds = path.nodes().stream().map(Workshop.DiagramNode::id).toList();
                assertThat(path.nodes()).allSatisfy(node -> {
                    assertThat(node.title()).isNotBlank();
                    assertThat(node.detail()).isNotBlank();
                });
                assertThat(path.steps()).allSatisfy(item -> {
                    assertThat(nodeIds).contains(item.from(), item.to());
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
    }

    @Test void isolationPreservesUnknownEmailWhilePushGetsOneCurrentRecipientTurn() {
        var path = path("evolution", "channel-isolation-and-fairness");
        assertThat(path.nodes()).hasSize(8);
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly(
                "slow-email", "preserve-unknown", "choose-push-recipient", "authorize-push", "call-push",
                "record-push", "advance-recipient", "choose-other-recipient", "offer-other-work",
                "keep-email-capped", "check-quota-scope", "read-original-group", "read-per-channel", "report-boundary");
        edge(path, "authorize-push", "push-worker", "store");
        edge(path, "call-push", "push-worker", "push-provider");
        assertThat(step(path, "preserve-unknown").detail()).contains("active/unresolved", "no provider cancellation");
        assertThat(step(path, "advance-recipient").detail()).contains("at most one authorization", "persist");
        assertThat(step(path, "choose-other-recipient").detail()).contains("user-8", "not a promised successful authorization");
        assertThat(step(path, "check-quota-scope").detail()).contains("shared parent", "not a physical arrival ceiling");
        assertThat(step(path, "read-per-channel").detail()).contains("active100", "refill1/min burst3");
        assertThat(stage("evolution").reference()).contains("50,000", "1,000/channel", "16 tasks/channel/process",
                "75 permits/s", "1 permit/minute", "not a frequency limit", "including retries",
                "not global provider concurrency", "not establish equal tenant service",
                "decisionTime >= current nextEligibleAt", "ineligible until", "clock/failover assumptions");
    }

    @Test void migrationDeniesNewStaleDecisionsButPreservesOldExternalAuthorityAndHistory() {
        var path = path("evolution", "guarded-policy-migration");
        assertThat(path.nodes()).hasSize(7);
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly(
                "inventory", "prepare-current-counters", "gate-old-code", "reject-stale-decision",
                "preserve-old-call", "retain-late-evidence", "check-admission", "canary-safe-retries",
                "recheck-new-decision", "preserve-work-continuation", "rollback", "preserve-history");
        edge(path, "reject-stale-decision", "old-worker", "store");
        edge(path, "preserve-old-call", "old-worker", "provider");
        assertThat(step(path, "inventory").detail()).contains("Count retained", "rather than initializing");
        assertThat(step(path, "prepare-current-counters").detail()).contains("concurrent changes", "exceed");
        assertThat(step(path, "preserve-old-call").detail()).contains("already obtained", "does not make");
        assertThat(step(path, "canary-safe-retries").detail()).contains("definitive transient no-effect", "Keep unknown hold");
        assertThat(step(path, "rollback").detail()).contains("disable new E1", "not justify resetting");
        assertThat(step(path, "preserve-history").detail()).contains("ordinals", "not restarted", "no physical provider call is recalled");
    }

    @Test void retryUsesDefinitiveNoEffectEvidenceThenRechecksCurrentPreferenceAndAllBudgets() {
        var path = path("failures", "retry-known-no-effect");
        assertThat(path.nodes()).hasSize(7);
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly(
                "choose-work", "begin-first", "call-first", "definitive-refusal", "retain-refusal", "plan-retry",
                "current-preference", "wake-due", "begin-second", "call-second", "observe-acceptance",
                "retain-acceptance", "read-status", "read-current", "report-result", "retain-budget-boundary");
        edge(path, "definitive-refusal", "provider", "worker");
        edge(path, "begin-second", "worker", "store");
        edge(path, "call-second", "worker", "provider");
        assertThat(step(path, "definitive-refusal").detail()).contains("hypothetical documented contract", "cannot execute later");
        assertThat(step(path, "retain-refusal").detail()).contains("ordinal1 is never refunded", "ineligible", "conditional plan");
        assertThat(step(path, "plan-retry").detail()).contains("0.8seconds", "2seconds", "neither ordinal2");
        assertThat(step(path, "current-preference").detail()).contains("version8", "would suppress instead");
        assertThat(step(path, "begin-second").detail()).contains("no unresolved", "before the original cutoff", "charge together", "decisionTime >= nextEligibleAt", "early or duplicate hint");
        assertThat(step(path, "retain-acceptance").detail()).contains("a1 refusal", "Push-42", "receipt is unchanged");
        assertThat(stage("failures").reference()).contains("3 persisted BEGIN_SEND markers", "including the original",
                "[0, 1 second]", "[0, 2 seconds]", "equality closes the window", "Zero jitter is possible",
                "authoritative store decision time", "reuse the winning plan", "early or duplicate hint");
    }

    @Test void unknownObservationNeedsRealCorrelationAndNeverTurnsQueryBudgetIntoSendPermission() {
        var path = path("failures", "unknown-reconciliation");
        assertThat(path.nodes()).hasSize(7);
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly(
                "begin-uncertain", "provider-call", "reply-missing", "retain-unknown", "check-correlation",
                "reserve-observation-1", "query-1", "retain-inconclusive-1", "reserve-observation-2", "query-2",
                "retain-inconclusive-2", "reserve-observation-3", "query-3", "retain-unresolved", "choose-risk-policy",
                "read-status", "read-current", "report-unknown");
        for (int ordinal = 1; ordinal <= 3; ordinal++) {
            edge(path, "reserve-observation-" + ordinal, "reconciler", "store");
            edge(path, "query-" + ordinal, "reconciler", "provider");
        }
        assertThat(step(path, "check-correlation").detail()).contains("identifier are known", "lost reply is missing", "skip all queries");
        assertThat(step(path, "query-1").detail()).contains("bounded read-only query pool", "actual quota");
        assertThat(step(path, "retain-inconclusive-2").detail()).contains("uncertain commit acknowledgment", "not be replaced");
        assertThat(step(path, "retain-unresolved").detail()).contains("stop automatic queries and sends", "does not manufacture");
        assertThat(step(path, "choose-risk-policy").detail()).contains("can omit", "retains old attempts/evidence");
        assertThat(stage("failures").reference()).contains("5, 30 and 120 seconds", "zero", "invented queries",
                "Not found now", "hypothetical documented adapter contract", "seven-day");
    }

    @Test void backlogRefusalCommitsNoPartialGroupAndDoesNotDeleteIndependentAcceptedPush() {
        var path = path("failures", "backlog-admission");
        assertThat(path.nodes()).hasSize(8);
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly(
                "stalled-email", "preserve-active", "new-intake", "check-all-slots", "refuse-whole", "report-rejection",
                "choose-existing-push", "begin-push", "call-push", "observe-push", "retain-push", "preserve-histories");
        edge(path, "refuse-whole", "store", "api");
        edge(path, "begin-push", "push-worker", "store");
        assertThat(step(path, "preserve-active").detail()).contains("50,000", "Do not erase");
        assertThat(step(path, "refuse-whole").detail()).contains("whole new request", "No new receipt, protection");
        assertThat(step(path, "report-rejection").detail()).contains("different semantic request", "reconcile uncertain");
        assertThat(step(path, "choose-existing-push").detail()).contains("n42 push-42", "does not delete");
        assertThat(step(path, "preserve-histories").detail()).contains("do not prove an eventual-delivery");
    }

    @Test void deadlineClosesNewLocalMarkersWhileAnOlderAuthorizedCallCanArriveLater() {
        var path = path("failures", "decision-deadline-and-old-holder");
        assertThat(path.nodes()).hasSize(6);
        assertThat(path.steps()).extracting(Workshop.DiagramStep::id).containsExactly(
                "authorize-before-cutoff", "pause-before-call", "close-new-window", "deny-takeover", "resume-old-call",
                "observe-late-acceptance", "append-original", "read-status", "read-current", "report-boundary");
        edge(path, "pause-before-call", "worker", "worker");
        edge(path, "deny-takeover", "recovery", "store");
        edge(path, "resume-old-call", "worker", "provider");
        assertThat(step(path, "authorize-before-cutoff").detail()).contains("14minutes59seconds", "precedes network handoff", "spent ordinal1");
        assertThat(step(path, "close-new-window").detail()).contains("15minutes", "does not release");
        assertThat(step(path, "resume-old-call").detail()).contains("15minutes1second", "cannot make");
        assertThat(step(path, "append-original").detail()).contains("a1", "never borrow", "push");
        assertThat(step(path, "report-boundary").detail()).contains("did not cancel", "physical arrival deadline");
    }

    @Test void independentCounterScopeContrastKeepsTheSameTwelveArrivalsAndDoesNotModelRecipientFairness() {
        var sharedEight = limiter.run(limiterPreset("shared-window"));
        assertThat(sharedEight.metrics().allowed()).isEqualTo(5);
        assertThat(sharedEight.metrics().rejected()).isEqualTo(3);
        var localInput = limiterPreset("local-overshoot");
        var local = limiter.run(localInput);
        var sharedInput = limiterPolicy(localInput, CounterScope.SHARED, localInput.backendFailurePolicy());
        var sharedTwelve = limiter.run(sharedInput);
        assertThat(sharedInput.arrivalTimesMs()).isEqualTo(localInput.arrivalTimesMs());
        assertThat(local.metrics().allowed()).isEqualTo(12);
        assertThat(local.metrics().rejected()).isZero();
        assertThat(local.metrics().counters()).isEqualTo(3);
        assertThat(local.metrics().maximumAggregateAllowance()).isEqualTo(15);
        assertThat(sharedTwelve.metrics().allowed()).isEqualTo(5);
        assertThat(sharedTwelve.metrics().rejected()).isEqualTo(7);
        assertThat(sharedTwelve.metrics().counters()).isEqualTo(1);
        assertThat(sharedTwelve.assumptions()).contains("Every request belongs to one modeled identity and costs one token.");
    }

    @Test void independentCounterFailureChangesOnlyFailurePolicyAndBypassesAreNotKnownQuotaAllowance() {
        var input = limiterPreset("backend-outage");
        var open = limiter.run(input);
        var closedInput = limiterPolicy(input, input.counterScope(), BackendFailurePolicy.FAIL_CLOSED);
        var closed = limiter.run(closedInput);
        assertThat(closedInput.arrivalTimesMs()).isEqualTo(input.arrivalTimesMs());
        assertThat(open.metrics().allowed()).isZero();
        assertThat(open.metrics().bypassed()).isEqualTo(6);
        assertThat(open.metrics().rejected()).isZero();
        assertThat(closed.metrics().allowed()).isZero();
        assertThat(closed.metrics().bypassed()).isZero();
        assertThat(closed.metrics().rejected()).isEqualTo(6);
        assertThat(open.outcomes()).extracting(RateLimitOutcome::decision).containsOnly("BYPASSED");
        assertThat(closed.outcomes()).extracting(RateLimitOutcome::decision).containsOnly("REJECTED");
        assertThat(open.outcomes()).allSatisfy(item -> assertThat(item.retryAfterMs()).isNull());
        assertThat(closed.outcomes()).allSatisfy(item -> assertThat(item.retryAfterMs()).isNull());
    }

    @Test void independentBackoffReachesAnAuthoredRecoveryInsteadOfProvingProviderRetrySafety() {
        var immediate = retry("immediate-outage");
        assertThat(immediate.metrics().attemptsSent()).isEqualTo(3);
        assertThat(immediate.metrics().acceptedServerWork()).isZero();
        assertThat(immediate.metrics().finalTimeMs()).isZero();
        var delayed = retry("backoff-recovery");
        assertThat(delayed.finalState().attempts()).extracting(RetryResult.AttemptState::sentAtMs)
                .containsExactly(0, 40, 120);
        assertThat(delayed.events().stream().filter(item -> item.kind() == RetryResult.Kind.RETRY_SCHEDULED).toList())
                .extracting(RetryResult.Event::delayMs).containsExactly(40, 80);
        assertThat(delayed.metrics().succeededRequests()).isEqualTo(1);
        assertThat(delayed.metrics().attemptsSent()).isEqualTo(3);
        assertThat(delayed.metrics().retriesSent()).isEqualTo(2);
        assertThat(delayed.metrics().rejectedAttempts()).isEqualTo(2);
        assertThat(delayed.metrics().acceptedServerWork()).isEqualTo(1);
        assertThat(delayed.metrics().completedServerWork()).isEqualTo(1);
        assertThat(delayed.metrics().finalTimeMs()).isEqualTo(140);
    }

    @Test void independentDeadlineBlocksAProposalAtFortyButFailsAtTheActualHundredMillisecondDeadline() {
        var run = retry("deadline-before-retry");
        var blocked = run.events().stream().filter(item -> item.kind() == RetryResult.Kind.RETRY_BLOCKED_BY_DEADLINE)
                .findFirst().orElseThrow();
        assertThat(blocked.timeMs()).isEqualTo(40);
        assertThat(blocked.delayMs()).isEqualTo(80);
        assertThat(blocked.proposedRetryAtMs()).isEqualTo(120);
        assertThat(blocked.retryAtMs()).isNull();
        assertThat(blocked.postState().requests().get(0).phase()).isEqualTo(RetryResult.Phase.AWAITING_DEADLINE);
        assertThat(blocked.postState().requests().get(0).finishedAtMs()).isNull();
        assertThat(run.finalState().attempts()).extracting(RetryResult.AttemptState::sentAtMs).containsExactly(0, 40);
        assertThat(run.metrics().attemptsSent()).isEqualTo(2);
        assertThat(run.metrics().acceptedServerWork()).isZero();
        assertThat(run.metrics().finalTimeMs()).isEqualTo(100);
        assertThat(run.finalState().requests().get(0).failureReason()).isEqualTo(RetryResult.FailureReason.OVERALL_DEADLINE);
    }

    @Test void independentBatchBudgetIsStillAvailableWhileBothRetriesAreOnlyPlans() {
        var run = retry("retry-budget");
        var plans = run.events().stream().filter(item -> item.kind() == RetryResult.Kind.RETRY_SCHEDULED).toList();
        assertThat(plans).hasSize(2);
        assertThat(plans).allSatisfy(item -> assertThat(item.postState().retryBudgetRemaining()).isEqualTo(1));
        assertThat(run.finalState().attempts()).extracting(RetryResult.AttemptState::id)
                .containsExactly("a-a1", "b-a1", "a-a2");
        assertThat(run.metrics().retriesSent()).isEqualTo(1);
        assertThat(run.metrics().retryBudgetUsed()).isEqualTo(1);
        assertThat(run.finalState().retryBudgetRemaining()).isZero();
        assertThat(run.finalState().requests()).allSatisfy(item -> {
            assertThat(item.finishedAtMs()).isEqualTo(40);
            assertThat(item.failureReason()).isEqualTo(RetryResult.FailureReason.RETRY_BUDGET_EXHAUSTED);
        });
    }

    @Test void independentSeededJitterReplaysItsActualChoicesWithoutPromisingSpreadOrSuccess() {
        var input = RetryPresets.all().stream().filter(item -> item.id().equals("jittered-recovery"))
                .findFirst().orElseThrow().input();
        var run = retries.run(input);
        assertThat(retries.run(input)).isEqualTo(run);
        assertThat(run.events().stream().filter(item -> item.kind() == RetryResult.Kind.RETRY_SCHEDULED).toList())
                .extracting(RetryResult.Event::delayMs).containsExactly(7, 12, 27, 39, 65, 62);
        assertThat(run.metrics().originalRequests()).isEqualTo(2);
        assertThat(run.metrics().attemptsSent()).isEqualTo(8);
        assertThat(run.metrics().retriesSent()).isEqualTo(6);
        assertThat(run.metrics().acceptedServerWork()).isEqualTo(2);
        assertThat(run.metrics().completedServerWork()).isEqualTo(2);
        assertThat(run.metrics().finalTimeMs()).isEqualTo(139);
    }

    @Test void independentRetentionBoundaryReplaysBeforeExpiryAndPreservesHistoryWhenProtectionEndsAtEquality() {
        var input = IdempotencyPresets.all().stream().filter(item -> item.id().equals("retention-boundary"))
                .findFirst().orElseThrow().input();
        var run = idempotency.run(input);
        assertThat(run.finalState().effects()).extracting(IdempotencyResult.Effect::id)
                .containsExactly("effect-a", "effect-c");
        assertThat(run.finalState().calls().get(1).receipt()).isEqualTo(new IdempotencyResult.Receipt("effect-a", 1));
        assertThat(run.finalState().calls().get(1).resolution()).isEqualTo(IdempotencyResult.Resolution.REPLAYED);
        assertThat(run.finalState().calls().get(2).receipt()).isEqualTo(new IdempotencyResult.Receipt("effect-c", 1));
        assertThat(run.finalState().keyRecords().get(0).expiresAtMs()).isEqualTo(100);
        assertThat(run.finalState().keyRecords().get(0).status()).isEqualTo(IdempotencyResult.KeyStatus.EXPIRED);
        assertThat(run.metrics().publishedEffects()).isEqualTo(2);
        assertThat(run.metrics().replayedCalls()).isEqualTo(1);
        assertThat(run.metrics().finalTimeMs()).isEqualTo(100);
    }
}
