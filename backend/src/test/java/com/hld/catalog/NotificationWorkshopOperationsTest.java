package com.hld.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Authored operations/accounting contracts; this does not execute a notification service. */
@SpringBootTest
class NotificationWorkshopOperationsTest {
    @Autowired CatalogService catalog;
    @Autowired ObjectMapper mapper;

    private Workshop.WorkshopStage stage(String id) {
        return catalog.caseStudy("notification-service").workshop().stages().stream()
                .filter(item -> item.id().equals(id)).findFirst().orElseThrow();
    }

    private Workshop.Walkthrough path(String stage, String id) {
        return stage(stage).walkthroughs().stream().filter(item -> item.id().equals(id))
                .findFirst().orElseThrow();
    }

    private static Workshop.DiagramStep step(Workshop.Walkthrough path, String id) {
        return path.steps().stream().filter(item -> item.id().equals(id)).findFirst().orElseThrow();
    }

    private static void edge(Workshop.Walkthrough path, String id, String from, String to) {
        assertThat(step(path, id).from()).isEqualTo(from);
        assertThat(step(path, id).to()).isEqualTo(to);
    }

    /** Read numeric operands from the actual lesson; do not verify arithmetic using constants alone. */
    private static List<Integer> numbers(String authored, String expression) {
        var matcher = Pattern.compile(expression).matcher(authored.replace("**", ""));
        assertThat(matcher.find()).as("Authored numerical claim matching %s", expression).isTrue();
        return java.util.stream.IntStream.rangeClosed(1, matcher.groupCount())
                .mapToObj(index -> Integer.parseInt(matcher.group(index).replace(",", ""))).toList();
    }

    @Test void tenStageDraftPreservesEarlierAnswerIdentitiesAndDoesNotAdvertiseANotificationEngine() {
        var detail = catalog.caseStudy("notification-service");
        assertThat(detail.entry().status()).isEqualTo("draft");
        assertThat(detail.entry().contentVersion()).isEqualTo("1.4.0");
        assertThat(detail.workshop().contentVersion()).isEqualTo(detail.entry().contentVersion());
        assertThat(detail.workshop().stages()).extracting(Workshop.WorkshopStage::id).containsExactly(
                "requirements", "estimates", "api", "data", "baseline", "flows", "evolution", "failures", "operations", "defense");
        var earlierRubrics = Map.of(
                "requirements", List.of("meaning", "identity", "preferences", "limits", "objectives", "explain"),
                "estimates", List.of("populations", "calculator", "storage", "boundary", "recovery", "explain"),
                "api", List.of("acceptance", "identity", "conflicts", "validation", "retention", "explain"),
                "data", List.of("records", "uniqueness", "access", "atomicity", "retention", "explain"),
                "baseline", List.of("authority", "acceptance", "send-boundary", "recovery", "evidence", "explain"),
                "flows", List.of("normal", "suppression", "uncertainty", "ownership", "evidence", "explain"),
                "evolution", List.of("bottleneck", "admission", "scope", "frequency", "fairness", "migration"),
                "failures", List.of("classification", "budget", "unknown", "overload", "history", "explain"));
        earlierRubrics.forEach((id, expected) -> assertThat(stage(id).rubric())
                .extracting(Workshop.RubricCriterion::id).containsExactlyElementsOf(expected));
        assertThat(stage("operations").rubric()).extracting(Workshop.RubricCriterion::id)
                .containsExactly("populations", "signals", "incident", "recovery", "privacy", "explain");
        assertThat(stage("defense").rubric()).extracting(Workshop.RubricCriterion::id)
                .containsExactly("scope", "baseline", "flow", "scale", "failure", "explain");
        var paths = detail.workshop().stages().stream().flatMap(item -> item.walkthroughs().stream()).toList();
        assertThat(paths).hasSize(13);
        assertThat(paths.stream().mapToInt(item -> item.steps().size()).sum()).isEqualTo(165);
        assertThat(detail.entry().capabilities()).containsExactly("case-study");
        assertThat(detail.entry().simulationIds()).isEmpty();
        assertThat(detail.entry().estimatorIds()).isEmpty();
        assertThat(catalog.publishedTopics()).hasSize(4);
        assertThat(catalog.publishedCaseStudies()).isEmpty();
    }

    @Test void threeManualPathsHaveClosedTypedParticipantsAndCompleteImmutableDecisions() {
        assertThat(stage("operations").walkthroughs()).extracting(Workshop.Walkthrough::id)
                .containsExactly("diagnose-channel-pressure", "reconcile-late-evidence");
        assertThat(stage("defense").walkthroughs()).extracting(Workshop.Walkthrough::id)
                .containsExactly("interview-tradeoff-review");
        var shapes = Map.of("diagnose-channel-pressure", List.of(7, 12),
                "reconcile-late-evidence", List.of(7, 12), "interview-tradeoff-review", List.of(6, 10));
        for (String id : List.of("operations", "defense")) {
            for (var path : stage(id).walkthroughs()) {
                assertThat(path.nodes()).hasSize(shapes.get(path.id()).get(0));
                assertThat(path.steps()).hasSize(shapes.get(path.id()).get(1));
                assertThat(path.nodes()).extracting(Workshop.DiagramNode::id).doesNotHaveDuplicates();
                assertThat(path.steps()).extracting(Workshop.DiagramStep::id).doesNotHaveDuplicates();
                assertThat(path.summary()).isNotBlank();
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
                for (JsonNode node : encoded.path("nodes"))
                    assertThat(node.propertyNames()).containsExactlyInAnyOrder("id", "title", "detail");
                for (JsonNode item : encoded.path("steps"))
                    assertThat(item.propertyNames()).containsExactlyInAnyOrder("id", "title", "from", "to", "detail");
                assertThatThrownBy(() -> path.steps().clear()).isInstanceOf(UnsupportedOperationException.class);
            }
        }
    }

    @Test void intakeAccountingSeparatesHttpAttemptsNewGroupsAndTwoChannelIntents() {
        var reference = stage("operations").reference();
        var intake = numbers(reference, "([\\d,]+) new accepted groups \\+ ([\\d,]+) retained replays \\+ ([\\d,]+) conflicts \\+ ([\\d,]+) invalid requests \\+ ([\\d,]+) admission refusals = ([\\d,]+)");
        assertThat(intake).containsExactly(800, 100, 50, 30, 20, 1_000);
        assertThat(intake.subList(0, 5).stream().mapToInt(Integer::intValue).sum()).isEqualTo(intake.get(5));
        var intents = numbers(reference, "producing ([\\d,]+) new intents");
        assertThat(intents.get(0)).isEqualTo(2 * intake.get(0));
        var incident = path("operations", "diagnose-channel-pressure");
        edge(incident, "count-attempts", "caller", "intake");
        edge(incident, "identify-cohort", "intake", "store");
        assertThat(step(incident, "identify-cohort").detail()).contains("800", "1,600", "many recipients", "not the whole live backlog");
        assertThat(reference).contains("Replays return old receipts and are excluded from that new cohort", "no latency percentile");
    }

    @Test void snapshotEquationsCountMarkersAndActiveCohortWithoutClaimingCallsOrWholeBacklog() {
        var reference = stage("operations").reference();
        var states = numbers(reference, "([\\d,]+) never-authorized waiting \\+ ([\\d,]+) with observed provider acceptance \\+ ([\\d,]+) permanent refusals \\+ ([\\d,]+) suppressed before authorization \\+ ([\\d,]+) unknown = ([\\d,]+)");
        assertThat(states).containsExactly(900, 400, 100, 50, 150, 1_600);
        assertThat(states.subList(0, 5).stream().mapToInt(Integer::intValue).sum()).isEqualTo(states.get(5));
        var markers = numbers(reference, "([\\d,]+) \\+ ([\\d,]+) \\+ ([\\d,]+) = ([\\d,]+) markers");
        assertThat(markers.subList(0, 3)).containsExactly(states.get(1), states.get(2), states.get(4));
        assertThat(markers.subList(0, 3).stream().mapToInt(Integer::intValue).sum()).isEqualTo(markers.get(3));
        var active = numbers(reference, "([\\d,]+) \\+ ([\\d,]+) = ([\\d,]+) active cohort intents");
        assertThat(active.subList(0, 2)).containsExactly(states.get(0), states.get(4));
        assertThat(active.get(2)).isEqualTo(active.get(0) + active.get(1));
        assertThat(reference).contains("exactly one marker for each attempted intent", "not the entire service backlog or a per-channel total",
                "do not establish actual provider invocations");
        var incident = path("operations", "diagnose-channel-pressure");
        assertThat(step(incident, "count-markers").detail()).contains("650", "not a count of actual calls or deliveries");
        assertThat(step(incident, "measure-active").detail()).contains("1,050", "Query actual per-channel totals");
    }

    @Test void emailPressurePreservesUnknownAccountingAndOnlyGuardedIndependentPushCanProgress() {
        var incident = path("operations", "diagnose-channel-pressure");
        edge(incident, "retain-unknown", "worker", "store");
        edge(incident, "mitigate-guardedly", "operator", "store");
        edge(incident, "preserve-push", "store", "worker");
        assertThat(step(incident, "retain-unknown").detail()).contains("active/unresolved accounting", "Do not erase", "refund ordinals");
        assertThat(step(incident, "mitigate-guardedly").detail()).contains("current guards fail", "reject a new two-channel request wholly");
        assertThat(step(incident, "preserve-push").detail()).contains("due time", "shared provider/recipient budgets", "do not clone a shared account quota");
        assertThat(step(incident, "compare-observations").detail()).contains("source-correlated", "alone cannot establish");
    }

    @Test void lateOriginalEvidenceNeedsCorrelationDedupAndCurrentSummaryGuardsWithoutAFourthLookup() {
        var recovery = path("operations", "reconcile-late-evidence");
        edge(recovery, "receive-original", "provider", "inspector");
        edge(recovery, "append-original", "inspector", "store");
        edge(recovery, "guard-summary", "store", "store");
        assertThat(step(recovery, "receive-original").detail()).contains("original-call response", "email-42-a1", "documented trustworthy channel");
        assertThat(step(recovery, "verify-origin").detail()).contains("tenant/Intent/Attempt correlation", "no fourth lookup", "leaves the outcome unknown");
        assertThat(step(recovery, "append-original").detail()).contains("under a1", "deduplicate", "three consumed observation authorizations");
        assertThat(step(recovery, "guard-summary").detail()).contains("current guards", "once", "Do not borrow a1 evidence for a2", "newer risk choice");
    }

    @Test void incompleteRestorePausesNewAuthorityAndRollbackDoesNotEraseOrRecallOldWork() {
        var recovery = path("operations", "reconcile-late-evidence");
        edge(recovery, "pause-incomplete", "operator", "worker");
        assertThat(step(recovery, "check-restore").detail()).contains("missing a later marker cannot prove no call");
        assertThat(step(recovery, "pause-incomplete").detail()).contains("Pause affected new authorizations", "Do not reset work to fresh pending", "extend the original cutoff");
        assertThat(step(recovery, "retain-old-authority").detail()).contains("uncertainty", "cannot recall");
        assertThat(step(recovery, "rollback-safely").detail()).contains("keeping markers, counters, due work and evidence", "anchored to first acceptance");
        assertThat(step(recovery, "report-current").detail()).contains("no physical restore, recovery-time, data-loss or provider guarantee");
    }

    @Test void retryPlanningDueTimeAndOriginalCutoffRemainCurrentAuthoritativeGates() {
        var operations = stage("operations").reference();
        assertThat(operations).contains("ineligible until its conditional retry plan publishes", "authoritative store clock for due time and cutoff");
        var canary = step(path("operations", "reconcile-late-evidence"), "canary-compatible").detail();
        assertThat(canary).contains("persisted due time", "original 15-minute cutoff", "Unfinished retry planning stays ineligible");
        var defense = stage("defense").reference();
        assertThat(defense).contains("at or after its persisted `nextEligibleAt`", "strictly before the original 15-minute cutoff",
                "cannot recall an earlier authorized call");
    }

    @Test void privacyAndContentLifecycleAreConditionalDesignRequirementsRatherThanImplementedAuth() {
        var reference = stage("operations").reference();
        assertThat(reference).contains("tenant/recipient scope", "opaque ID or API key alone is not object authorization",
                "out of ordinary logs, metric labels and diagnostic links");
        assertThat(reference).contains("versioned template", "immutable accepted payload policy", "must not silently change the semantic request",
                "explicit product policy", "No authentication, template engine, provider callback or analytics pipeline is added");
        assertThat(stage("operations").sourceIds()).contains("owasp-rest-security");
    }

    @Test void interviewDefenseStartsSimplyAndExplainsTheRiskChoiceAndPendingEvidence() {
        var defense = path("defense", "interview-tradeoff-review");
        edge(defense, "clarify-scope", "interviewer", "candidate");
        edge(defense, "locate-external-gap", "worker", "provider");
        assertThat(step(defense, "clarify-scope").detail()).contains("no numeric SLO");
        assertThat(step(defense, "draw-baseline").detail()).contains("workers may poll it directly", "Optional hints", "no DB/broker/provider atomic commit");
        assertThat(step(defense, "defend-alternative").detail()).contains("possible omission", "simpler poller", "without clearing history");
        assertThat(step(defense, "recap-next").detail()).contains("human, hosted, prerequisite and publication", "not a hiring prediction");
        var reference = stage("defense").reference();
        assertThat(reference).contains("An opening pitch you can adapt", "Build a two-minute explanation", "instead of claiming exactly-once delivery",
                "not one composed notification run", "Seven-day expiry", "Protection expiry is neither cancellation");
    }
}
