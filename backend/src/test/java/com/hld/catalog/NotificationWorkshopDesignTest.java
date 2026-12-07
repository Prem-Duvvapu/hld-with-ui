package com.hld.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import com.hld.dataaccess.DataAccessAnalyzer;
import com.hld.dataaccess.DataAccessInput;
import com.hld.dataaccess.DataAccessPresets;
import com.hld.dataaccess.DataAccessResult;
import com.hld.estimation.CapacityEstimateInput;
import com.hld.estimation.CapacityEstimator;
import com.hld.estimation.CapacityMetrics;
import com.hld.idempotency.IdempotencyInput;
import com.hld.idempotency.IdempotencyPresets;
import com.hld.idempotency.IdempotencyResult;
import com.hld.idempotency.IdempotencySimulator;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/** Independent existing-model evidence for the authored notification design, not a combined pipeline. */
@SpringBootTest
class NotificationWorkshopDesignTest {
    @Autowired CatalogService catalog;
    @Autowired CapacityEstimator estimator;
    private final IdempotencySimulator idempotency = new IdempotencySimulator();
    private final DataAccessAnalyzer access = new DataAccessAnalyzer();

    private Workshop.WorkshopStage stage(String id) {
        return catalog.caseStudy("notification-service").workshop().stages().stream()
                .filter(candidate -> candidate.id().equals(id)).findFirst().orElseThrow();
    }

    private static CapacityEstimateInput capacity(double channels, double peak, double recordKb) {
        return new CapacityEstimateInput("1.0", 1_000_000, channels, peak, 0,
                recordKb, 0.5, 7, 3, 200, 50);
    }

    private static String formatted(double value) {
        return String.format(Locale.ROOT, "%,.2f", value);
    }

    private static String whole(double value) {
        return String.format(Locale.ROOT, "%,.0f", value);
    }

    private String paragraph(String stageId, String marker) {
        return Arrays.stream(stage(stageId).reference().split("\\n\\n"))
                .filter(candidate -> candidate.contains(marker)).findFirst().orElseThrow();
    }

    private static void claim(String reference, double value, String unit) {
        assertThat(reference).contains("**" + formatted(value) + " " + unit + "**");
    }

    private static IdempotencyInput idempotencyPreset(String id) {
        return IdempotencyPresets.all().stream().filter(candidate -> candidate.id().equals(id))
                .findFirst().orElseThrow().input();
    }

    private static DataAccessInput accessPreset(String id) {
        return DataAccessPresets.all().stream().filter(candidate -> candidate.id().equals(id))
                .findFirst().orElseThrow().input();
    }

    private static IdempotencyResult.CallState call(IdempotencyResult.State state, String id) {
        return state.calls().stream().filter(candidate -> candidate.id().equals(id)).findFirst().orElseThrow();
    }

    private static IdempotencyResult.Outcome outcome(IdempotencyResult result, String stepId) {
        return result.outcomes().stream().filter(candidate -> candidate.stepId().equals(stepId)).findFirst().orElseThrow();
    }

    @Test void calculatorCountsChannelIntentsSeparatelyFromIntakeAndProviderAttempts() {
        var result = estimator.calculate(capacity(2, 4, 1));
        CapacityMetrics metrics = result.metrics();
        assertThat(result.status()).isEqualTo("estimated");
        assertThat(metrics.dailyRequests()).isEqualTo(2_000_000);
        assertThat(metrics.dailyWrites()).isEqualTo(2_000_000);
        assertThat(metrics.peakReadsPerSecond()).isZero();
        assertThat(metrics.peakWritesPerSecond()).isEqualTo(metrics.peakRequestsPerSecond());
        assertThat(metrics.rawStorageGigabytes()).isEqualTo(14);
        assertThat(metrics.replicatedStorageGigabytes()).isEqualTo(42);
        assertThat(metrics.dailyResponseGigabytes()).isEqualTo(1);
        assertThat(formatted(metrics.averageRequestsPerSecond())).isEqualTo("23.15");
        assertThat(formatted(metrics.peakRequestsPerSecond())).isEqualTo("92.59");
        assertThat(formatted(metrics.meanConcurrentRequests())).isEqualTo("18.52");
        assertThat(formatted(metrics.peakRequestsWithHeadroom())).isEqualTo("138.89");
        String reference = stage("estimates").reference();
        claim(reference, metrics.averageRequestsPerSecond(), "intents/s");
        claim(reference, metrics.peakRequestsPerSecond(), "intents/s");
        claim(reference, metrics.peakResponseMegabitsPerSecond(), "Mb/s");
        claim(reference, metrics.meanConcurrentRequests(), "intent operations");
        claim(reference, metrics.peakRequestsWithHeadroom(), "intents/s");
        assertThat(reference).contains("**" + whole(metrics.rawStorageGigabytes()) + " GB raw**",
                "**" + whole(metrics.replicatedStorageGigabytes()) + " GB**",
                "**" + whole(metrics.dailyResponseGigabytes()) + " GB/day**",
                "1 kB = 1,000 bytes", "1 GB = 1,000,000,000 bytes", "not 19 workers",
                "same stable observation boundary", "not an email/push bandwidth forecast",
                "There is no Notification preset", "one **intent operation**");
        assertThat(stage("estimates").experimentLinks()).extracting(Workshop.ExperimentLink::topicId)
                .containsExactly("capacity-estimation", "queues-tail-latency");
    }

    @Test void raisingPeakFactorChangesBusyPeriodQuantitiesWithoutInventingMoreDailyRecords() {
        var base = estimator.calculate(capacity(2, 4, 1)).metrics();
        var peak = estimator.calculate(capacity(2, 8, 1)).metrics();
        assertThat(peak.peakRequestsPerSecond()).isEqualTo(base.peakRequestsPerSecond() * 2);
        assertThat(peak.meanConcurrentRequests()).isEqualTo(base.meanConcurrentRequests() * 2);
        assertThat(peak.peakResponseMegabitsPerSecond()).isEqualTo(base.peakResponseMegabitsPerSecond() * 2);
        assertThat(peak.dailyRequests()).isEqualTo(base.dailyRequests());
        assertThat(peak.dailyWrites()).isEqualTo(base.dailyWrites());
        assertThat(peak.rawStorageGigabytes()).isEqualTo(base.rawStorageGigabytes());
        assertThat(peak.replicatedStorageGigabytes()).isEqualTo(base.replicatedStorageGigabytes());
        String reference = paragraph("estimates", "**Peak factor 8:**");
        claim(reference, peak.peakRequestsPerSecond(), "intents/s");
        claim(reference, peak.meanConcurrentRequests(), "intent operations");
        claim(reference, peak.peakRequestsWithHeadroom(), "intents/s");
        assertThat(reference).contains("**14 GB raw**", "**42 GB**", "stay fixed", "different population");
    }

    @Test void oneEligibleChannelHalvesIntentDemandButDoesNotHalveTheOriginalEventPopulation() {
        var two = estimator.calculate(capacity(2, 4, 1)).metrics();
        var one = estimator.calculate(capacity(1, 4, 1)).metrics();
        assertThat(one.dailyRequests()).isEqualTo(1_000_000);
        assertThat(one.dailyRequests()).isEqualTo(two.dailyRequests() / 2);
        assertThat(one.peakRequestsPerSecond()).isEqualTo(two.peakRequestsPerSecond() / 2);
        assertThat(one.rawStorageGigabytes()).isEqualTo(7);
        assertThat(one.replicatedStorageGigabytes()).isEqualTo(21);
        String reference = paragraph("estimates", "**One channel:**");
        claim(reference, one.peakRequestsPerSecond(), "intents/s");
        claim(reference, one.meanConcurrentRequests(), "intent operations");
        assertThat(reference).contains("**" + whole(one.dailyRequests()) + " intents/day**",
                "**7 GB raw**", "**21 GB**", "Intake events stay at 1,000,000/day");
    }

    @Test void largerIntentRecordsChangeRetainedBytesWithoutChangingTheAssumedResponsePayload() {
        var base = estimator.calculate(capacity(2, 4, 1)).metrics();
        var larger = estimator.calculate(capacity(2, 4, 2)).metrics();
        assertThat(larger.rawStorageGigabytes()).isEqualTo(28);
        assertThat(larger.replicatedStorageGigabytes()).isEqualTo(84);
        assertThat(larger.dailyRequests()).isEqualTo(base.dailyRequests());
        assertThat(larger.peakRequestsPerSecond()).isEqualTo(base.peakRequestsPerSecond());
        assertThat(larger.dailyResponseGigabytes()).isEqualTo(base.dailyResponseGigabytes());
        assertThat(larger.peakResponseMegabitsPerSecond()).isEqualTo(base.peakResponseMegabitsPerSecond());
        String reference = paragraph("estimates", "**Record size 2 kB:**");
        claim(reference, larger.peakRequestsPerSecond(), "intents/s");
        claim(reference, larger.peakResponseMegabitsPerSecond(), "Mb/s");
        assertThat(reference).contains("**28 GB raw**", "**84 GB**", "response size did not change");
    }

    @Test void assumedMeanAttemptsAndAttemptCapHaveDifferentDenominatorsAndBounds() {
        var metrics = estimator.calculate(capacity(2, 4, 1)).metrics();
        var dailyIntents = BigDecimal.valueOf(metrics.dailyRequests());
        var assumedAttempts = dailyIntents.multiply(new BigDecimal("1.25"));
        var cappedEnvelope = dailyIntents.multiply(new BigDecimal("3"));
        assertThat(assumedAttempts).isEqualByComparingTo("2500000");
        assertThat(cappedEnvelope).isEqualByComparingTo("6000000");
        assertThat(formatted(metrics.peakRequestsPerSecond() * 1.25)).isEqualTo("115.74");
        assertThat(formatted(metrics.peakRequestsPerSecond() * 3)).isEqualTo("277.78");
        assertThat(formatted(metrics.averageRequestsPerSecond() / 2)).isEqualTo("11.57");
        assertThat(formatted(metrics.peakRequestsPerSecond() / 2)).isEqualTo("46.30");
        String reference = stage("estimates").reference();
        claim(reference, metrics.peakRequestsPerSecond() / 2, "events/s");
        claim(reference, metrics.peakRequestsPerSecond() * 1.25, "attempts/s");
        claim(reference, metrics.peakRequestsPerSecond() * 3, "attempts/s");
        assertThat(reference).contains("**2,000,000 intents/day**", "**2,500,000 attempts/day**",
                "**6,000,000 attempts/day**", "That mean includes first attempts", "retry traffic shares that peak factor",
                "do not infer a burst bound from a daily mean", "one day's intent cohort",
                "not a calendar-day cap on all dispatched attempts");
    }

    @Test void fluidBacklogEstimateCountsNewArrivalsDuringRecoveryAndRequiresSpareCapacity() {
        int arrivalsPerSecond = 100;
        int outageServicePerSecond = 75;
        int degradedSeconds = 600;
        int recoveryServicePerSecond = 125;
        int backlog = Math.multiplyExact(arrivalsPerSecond - outageServicePerSecond, degradedSeconds);
        int sparePerSecond = recoveryServicePerSecond - arrivalsPerSecond;
        assertThat(backlog).isEqualTo(15_000);
        assertThat(sparePerSecond).isEqualTo(25);
        assertThat(backlog % sparePerSecond).isZero();
        assertThat(backlog / sparePerSecond).isEqualTo(600);
        assertThat(arrivalsPerSecond - arrivalsPerSecond).isZero();
        assertThat(outageServicePerSecond - arrivalsPerSecond).isNegative();
        String reference = stage("estimates").reference();
        assertThat(reference).contains("**" + whole(backlog) + " intents**",
                "**" + whole(backlog / sparePerSecond) + " seconds**", "100 new, unsent intents/s",
                "75 distinct intents/s", "125 distinct intents/s", "not a trace from the queue model",
                "At 100 there is no drain margin", "below 100 the backlog keeps growing", "retries consume allowance too");
    }

    @Test void lostResponseReplaysTheOriginalLocalReceiptWithoutProvingAnExternalSend() {
        var input = idempotencyPreset("atomic-response-loss");
        var protectedRun = idempotency.run(input);
        var unprotectedRun = idempotency.run(idempotencyPreset("unprotected-response-loss"));
        assertThat(protectedRun.finalState().effects()).extracting(IdempotencyResult.Effect::id)
                .containsExactly("effect-a");
        assertThat(protectedRun.finalState().keyRecords().get(0).receipt())
                .isEqualTo(new IdempotencyResult.Receipt("effect-a", 1));
        assertThat(call(protectedRun.finalState(), "a").phase()).isEqualTo(IdempotencyResult.Phase.RESPONSE_LOST);
        assertThat(call(protectedRun.finalState(), "b").receipt())
                .isEqualTo(protectedRun.finalState().keyRecords().get(0).receipt());
        assertThat(call(protectedRun.finalState(), "b").resolution()).isEqualTo(IdempotencyResult.Resolution.REPLAYED);
        assertThat(protectedRun.metrics().responsesLost()).isEqualTo(1);
        assertThat(protectedRun.metrics().publishedEffects()).isEqualTo(1);
        assertThat(unprotectedRun.metrics().publishedEffects()).isEqualTo(2);
        assertThat(unprotectedRun.input().calls()).isEqualTo(input.calls());
        assertThat(unprotectedRun.input().schedule()).isEqualTo(input.schedule());
        assertThat(stage("api").reference()).contains("`atomic-response-loss`", "original receipt",
                "only one local effect remains", "replaying intake cannot discover or undo an external send");
    }

    @Test void twoEarlierMissesDoNotPermitTwoProtectedPublications() {
        var run = idempotency.run(idempotencyPreset("atomic-race"));
        var prepared = outcome(run, "write-b").postState();
        assertThat(prepared.effects()).isEmpty();
        assertThat(prepared.keyRecords()).isEmpty();
        for (String actor : List.of("a", "b")) {
            assertThat(call(prepared, actor).lookupDisposition()).isEqualTo(IdempotencyResult.LookupDisposition.MISSING);
            assertThat(call(prepared, actor).pendingUnits()).isEqualTo(1);
        }
        var loser = outcome(run, "save-b");
        assertThat(loser.kind()).isEqualTo(IdempotencyResult.Kind.REPLAYED_AT_COMMIT);
        assertThat(loser.postState().effects()).extracting(IdempotencyResult.Effect::id).containsExactly("effect-a");
        assertThat(call(loser.postState(), "b").receipt()).isEqualTo(new IdempotencyResult.Receipt("effect-a", 1));
        assertThat(call(loser.postState(), "b").observedRecordId()).isNull();
        assertThat(call(loser.postState(), "b").resolvedRecordId()).isEqualTo("record-a");
        assertThat(stage("api").reference()).contains("`atomic-race`", "both calls can observe a missing key",
                "publication-time recheck leaves one effect");
    }

    @ParameterizedTest @ValueSource(strings = {"payload-conflict", "atomic-payload-race"})
    void aChangedModeledPayloadDoesNotOverwriteTheOriginalReceipt(String preset) {
        var run = idempotency.run(idempotencyPreset(preset));
        var rejected = call(run.finalState(), "b");
        assertThat(rejected.resolution()).isEqualTo(IdempotencyResult.Resolution.PAYLOAD_CONFLICT);
        assertThat(rejected.receipt()).isNull();
        assertThat(rejected.publishedEffectId()).isNull();
        assertThat(run.metrics().payloadConflicts()).isEqualTo(1);
        assertThat(run.finalState().effects()).extracting(IdempotencyResult.Effect::id).containsExactly("effect-a");
        assertThat(run.finalState().keyRecords().get(0).receipt()).isEqualTo(new IdempotencyResult.Receipt("effect-a", 1));
        assertThat(stage("api").reference()).contains("`payload-conflict`", "changed work under the same retained key conflicts",
                "The model's payload is units", "It does not execute this JSON contract");
    }

    @Test void expiryEqualityEndsNewLookupProtectionWithoutErasingTheFirstEffect() {
        var run = idempotency.run(idempotencyPreset("retention-boundary"));
        assertThat(run.input().retentionMs()).isEqualTo(100);
        var before = outcome(run, "lookup-b");
        assertThat(before.timeMs()).isEqualTo(99);
        assertThat(before.kind()).isEqualTo(IdempotencyResult.Kind.LOOKUP_REPLAYED);
        assertThat(call(before.postState(), "b").receipt()).isEqualTo(new IdempotencyResult.Receipt("effect-a", 1));
        var equal = outcome(run, "lookup-c");
        assertThat(equal.timeMs()).isEqualTo(100);
        assertThat(equal.kind()).isEqualTo(IdempotencyResult.Kind.LOOKUP_MISSED);
        assertThat(equal.postState().keyRecords().get(0).status()).isEqualTo(IdempotencyResult.KeyStatus.EXPIRED);
        assertThat(equal.postState().keyRecords().get(0).expiresAtMs()).isEqualTo(100);
        assertThat(run.finalState().effects()).extracting(IdempotencyResult.Effect::id).containsExactly("effect-a", "effect-c");
        assertThat(call(run.finalState(), "c").receipt()).isEqualTo(new IdempotencyResult.Receipt("effect-c", 1));
        assertThat(stage("api").reference()).contains("`retention-boundary`", "100 virtual ms",
                "retry at 99 ms replays", "call at 100 ms can create a second effect",
                "A replay does not extend that expiry", "At or after the expiry boundary");
    }

    @Test void aFreshRequestKeyDoesNotImplementBusinessIntentUniqueness() {
        var run = idempotency.run(idempotencyPreset("key-and-tenant-scope"));
        assertThat(run.input().calls().get(0).operationId()).isEqualTo(run.input().calls().get(1).operationId());
        assertThat(run.input().calls().get(0).tenantId()).isEqualTo(run.input().calls().get(1).tenantId());
        assertThat(run.input().calls().get(0).key()).isNotEqualTo(run.input().calls().get(1).key());
        assertThat(run.finalState().effects()).extracting(IdempotencyResult.Effect::id)
                .containsExactly("effect-a", "effect-b", "effect-c");
        assertThat(run.metrics().logicalOperations()).isEqualTo(2);
        assertThat(run.metrics().extraEffects()).isEqualTo(1);
        assertThat(run.finalState().keyRecords()).hasSize(3);
        assertThat(stage("api").reference()).contains("`key-and-tenant-scope`", "three effects",
                "fresh request key can bypass the model's protection", "audit operation is unchanged");
    }

    @Test void aNewPrimaryIdCannotBypassTheSeparateSequentialScopedBusinessRule() {
        var enforced = access.run(accessPreset("duplicate-key"));
        var unprotected = access.run(accessPreset("no-unique"));
        var rejected = enforced.outcomes().get(0);
        assertThat(rejected.accepted()).isFalse();
        assertThat(rejected.conflict()).isEqualTo(new DataAccessResult.Conflict(
                DataAccessResult.ConflictReason.DUPLICATE_BUSINESS_KEY, "b2"));
        assertThat(rejected.work().baseWrites()).isZero();
        assertThat(enforced.finalRows()).hasSize(12);
        assertThat(enforced.outcomes().get(1).returnedIds()).containsExactly("b2", "b3");
        assertThat(unprotected.outcomes().get(0).accepted()).isTrue();
        assertThat(unprotected.outcomes().get(0).work().baseWrites()).isEqualTo(1);
        assertThat(unprotected.finalRows()).hasSize(13);
        assertThat(unprotected.outcomes().get(1).returnedIds()).containsExactly("b2", "b5", "b3");
        assertThat(enforced.input().rows()).isEqualTo(unprotected.input().rows());
        assertThat(enforced.input().operations()).isEqualTo(unprotected.input().operations());
        assertThat(stage("data").reference()).contains("`duplicate-key`", "new primary ID `b5` with `beta/k2`",
                "rejected as `DUPLICATE_BUSINESS_KEY`", "`b2` already owns that pair",
                "population remains 12 records", "`no-unique`", "population becomes 13",
                "query returns `b2, b5, b3`");
    }

    @ParameterizedTest @ValueSource(strings = {"baseline", "time-first", "table-scan"})
    void indexOrderChangesAccessWorkWithoutChangingTenantQueryAnswers(String preset) {
        var result = access.run(accessPreset(preset));
        var query = result.outcomes().get(0);
        assertThat(query.returnedIds()).containsExactly("b2", "b3");
        assertThat(query.matchedIds()).containsExactly("b2", "b3");
        assertThat(result.finalRows()).hasSize(12);
        int indexEntries = switch (preset) { case "baseline" -> 2; case "time-first" -> 6; default -> 0; };
        int baseRows = preset.equals("table-scan") ? 12 : 2;
        assertThat(query.work().indexEntriesExamined()).isEqualTo(indexEntries);
        assertThat(query.work().baseRowsExamined()).isEqualTo(baseRows);
        assertThat(stage("data").reference()).contains("| `" + preset + "` | "
                + indexEntries + " | " + baseRows + " | `b2, b3` |",
                "Java logical counts, not physical disk reads or latency", "sequentially",
                "does not implement the proposed four-part notification tuple");
    }

    @Test void proposedIntakeDefinesWholeRequestConflictsAndKeepsReceiptAndCurrentStatusSeparate() {
        String reference = stage("api").reference();
        assertThat(reference).contains("not implemented by this learning app", "POST /design/v1/notification-events",
                "Idempotency-Key: intake-42-u7", "8 KiB", "one or two distinct channels",
                "tenant is derived from authenticated caller context", "Reject unknown fields, duplicate JSON fields",
                "normalize the channel set and JSON field order", "`409 Conflict` for the whole intake",
                "reject the entire new intake before any new intent publishes", "Replay the original `202` receipt",
                "`GET /design/v1/notification-events/n42`", "not rewritten to look like a current delivery report",
                "Distinguish unattempted work from a timed-out attempt", "seven days",
                "expiry is not permission to erase pending or unknown sends");
        assertThat(stage("api").experimentLinks()).extracting(Workshop.ExperimentLink::topicId)
                .containsExactly("idempotency");
        assertThat(stage("api").sourceIds()).contains("rfc-9110-http-semantics", "aws-safe-idempotent-apis");
    }

    @Test void proposedStorageSeparatesProtectionFromHistoryAndDoesNotHideTheBrokerPublicationGap() {
        String reference = stage("data").reference();
        assertThat(reference).contains("not an implemented notification database", "IntakeReceipt", "IntentProtection",
                "`(tenant, sourceEventId, recipientId, channel)`", "Attempt", "ProviderEvidence", "Preference",
                "non-null structured field", "a tenant column does not implement access control",
                "any retained overlap rejects the whole new intake", "at most two intents",
                "a tenant-status index alone does not answer this query", "reject the entire intake",
                "Do not send to a provider inside this proposed local transaction",
                "acceptance can be recorded before a broker receives the job", "no outbox, CDC, durable broker",
                "Do not delete unresolved work merely because a receipt expired",
                "A change after handoff cannot recall a provider operation");
        assertThat(stage("data").experimentLinks()).extracting(Workshop.ExperimentLink::topicId)
                .containsExactly("data-access-models", "idempotency");
        assertThat(stage("data").sourceIds()).contains("postgresql-19-unique-constraints", "aws-safe-idempotent-apis");
    }
}
