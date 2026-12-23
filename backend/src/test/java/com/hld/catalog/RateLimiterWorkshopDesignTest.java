package com.hld.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import com.hld.estimation.CapacityEstimateInput;
import com.hld.estimation.CapacityEstimator;
import com.hld.ratelimit.BackendFailurePolicy;
import com.hld.ratelimit.CounterScope;
import com.hld.ratelimit.RateLimitAlgorithm;
import com.hld.ratelimit.RateLimiterInput;
import com.hld.ratelimit.RateLimiterSimulator;
import java.util.List;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/** Independent existing-model evidence for the authored rate-limiter Estimates/API/Data numbers. */
@SpringBootTest
class RateLimiterWorkshopDesignTest {
    @Autowired CatalogService catalog;
    @Autowired CapacityEstimator estimator;
    private final RateLimiterSimulator limiter = new RateLimiterSimulator();

    private String reference(String id) {
        return catalog.caseStudy("rate-limiter-workshop").workshop().stages().stream()
                .filter(stage -> stage.id().equals(id)).findFirst().orElseThrow().reference();
    }

    private static CapacityEstimateInput decisions(double peakFactor) {
        return new CapacityEstimateInput("1.0", 50_000, 2_000, peakFactor, 0, 0.2, 0.5, 1, 3, 1, 50);
    }

    private static String two(double value) {
        return String.format(Locale.ROOT, "%,.2f", value);
    }

    @Test void calculatorReproducesEveryAuthoredDecisionRate() {
        var metrics = estimator.calculate(decisions(6)).metrics();
        var text = reference("estimates");
        assertThat(text).contains("**" + String.format(Locale.ROOT, "%,.0f", metrics.dailyRequests()) + " decisions/day**");
        assertThat(text).contains("**" + two(metrics.averageRequestsPerSecond()) + " decisions/s**");
        assertThat(text).contains("**" + two(metrics.peakRequestsPerSecond()) + " decisions/s**");
        assertThat(text).contains("**" + two(metrics.peakRequestsWithHeadroom()) + " decisions/s**");
        assertThat(text).contains("**" + two(metrics.meanConcurrentRequests()) + " decisions**");
        assertThat(metrics.peakReadsPerSecond()).isZero();
        // The Calculator's accumulated-storage output is quoted only to say it does not apply.
        assertThat(text).contains("**" + two(metrics.rawStorageGigabytes()) + " GB**").contains("**does not apply**");
        var doubled = estimator.calculate(decisions(12)).metrics();
        assertThat(doubled.dailyRequests()).isEqualTo(metrics.dailyRequests());
        assertThat(text).contains("**" + two(doubled.peakRequestsPerSecond()) + " decisions/s**");
    }

    @Test void counterStateArithmeticIsExactAndIndependentOfTheStorageFormula() {
        long counters = 50_000 + 2_000;
        long bytes = counters * 200;
        assertThat(bytes).isEqualTo(10_400_000L);
        assertThat(bytes * 3).isEqualTo(31_200_000L);
        assertThat(1_000_000L * 200).isEqualTo(200_000_000L);
        assertThat(reference("estimates")).contains("**10.4 MB**", "**31.2 MB**", "about 200 MB");
    }

    @Test void retryAfterAndExpiryExamplesMatchTheRateLimiterModel() {
        // Shared fixed window: Request 6 of eight is the first rejection, delayed by the full window.
        var shared = limiter.run(new RateLimiterInput(RateLimiterInput.SCHEMA_VERSION, RateLimiterInput.MODEL_VERSION,
                RateLimitAlgorithm.FIXED_WINDOW, CounterScope.SHARED, 3, 5, 1_000, 2, true,
                BackendFailurePolicy.FAIL_CLOSED, List.of(0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L), 42));
        var sixth = shared.outcomes().get(5);
        assertThat(sixth.requestId()).isEqualTo("Request 6");
        assertThat(sixth.decision()).isEqualTo("REJECTED");
        assertThat(sixth.retryAfterMs()).isEqualTo(1_000L);
        // R1 as a token bucket: capacity 40, refill 20/s; the 41st immediate request waits 50 ms -> Retry-After: 1.
        var arrivals = new java.util.ArrayList<Long>();
        for (int i = 0; i < 41; i++) arrivals.add(0L);
        var bucket = limiter.run(new RateLimiterInput(RateLimiterInput.SCHEMA_VERSION, RateLimiterInput.MODEL_VERSION,
                RateLimitAlgorithm.TOKEN_BUCKET, CounterScope.SHARED, 1, 40, 1_000, 20, true,
                BackendFailurePolicy.FAIL_CLOSED, arrivals, 42));
        assertThat(bucket.metrics().allowed()).isEqualTo(40);
        var last = bucket.outcomes().get(40);
        assertThat(last.decision()).isEqualTo("REJECTED");
        assertThat(last.retryAfterMs()).isEqualTo(50L);
        assertThat((long) Math.ceil(last.retryAfterMs() / 1_000.0)).isEqualTo(1L);
        var api = reference("api");
        assertThat(api).contains("next token arrives after 50 ms", "`Retry-After: 1`", "a 250 ms wait becomes `Retry-After: 1`");
        assertThat((long) Math.ceil(250 / 1_000.0)).isEqualTo(1L);
        // Data: R1 expiry is the time to refill from empty to full; R2 expiry is one window.
        assertThat(40 / 20).isEqualTo(2);
        assertThat(reference("data")).contains("40 ÷ 20 = **2 s**", "**60 s** from its start", "**single atomic operation**");
    }
}
