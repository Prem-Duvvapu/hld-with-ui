package com.hld.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.hld.scaling.ScalingStateResult.Kind;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.ObjectMapper;

/** Scalar schedule identity selects a whole atomic event; affected arrays never impersonate it. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class ScalingStateGuidedTargetTest {
    @Autowired ObjectMapper mapper;
    private static final Set<Kind> FAULTS = Set.of(Kind.NODE_FAILED, Kind.NODE_RECOVERED, Kind.STORE_DOWN, Kind.STORE_UP);
    private static GuidedCheckpoint.Target target(String request, String schedule, String kind, int occurrence) {
        return new GuidedCheckpoint.Target(null, null, null, null, null, null, request, schedule, kind, occurrence);
    }
    @Test void allActualScalingKindsSelectExactlyTheirDeclaredScalarCategoryAndRoundTrip() {
        for (Kind kind : Kind.values()) {
            boolean fault = FAULTS.contains(kind);
            var value = target(fault ? null : "r1", fault ? "fault-one" : null, kind.name(), 1);
            assertThat(mapper.readValue(mapper.writeValueAsBytes(value), GuidedCheckpoint.Target.class)).isEqualTo(value);
            assertThat(mapper.valueToTree(value).propertyNames()).containsExactlyInAnyOrder(fault ? "scheduleId" : "requestId", "kind", "occurrence");
            assertThatIllegalArgumentException().isThrownBy(() -> target(fault ? "r1" : null, fault ? null : "fault-one", kind.name(), 1));
            assertThatIllegalArgumentException().isThrownBy(() -> target("r1", "fault-one", kind.name(), 1));
        }
    }
    @Test void scheduleIdentifiersKindsOccurrencesAndMixedFamiliesFailClosed() {
        for (String id : new String[]{null, "", "A", "1a", "a\n", " a", "a ", "é", "a".repeat(33)})
            assertThatIllegalArgumentException().isThrownBy(() -> target(null, id, "NODE_FAILED", 1));
        for (String kind : new String[]{null, "", "UNKNOWN", "REQUEST_FAILED", "NODE_FAILED\n", "ATTEMPT_SENT", "cache.fill"})
            assertThatIllegalArgumentException().isThrownBy(() -> target(null, "fault-one", kind, 1));
        for (int occurrence : new int[]{-1, 0, 2, 256, 384})
            assertThatIllegalArgumentException().isThrownBy(() -> target(null, "fault-one", "NODE_FAILED", occurrence));
        assertThat(target(null, "a".repeat(32), "STORE_UP", 1).scheduleId()).hasSize(32);
        for (var fields : List.of(
                new Object[]{1, null, null, null, null, null, null},
                new Object[]{null, "job-1", null, null, null, null, null},
                new Object[]{null, null, "m1", "m1-a1", null, null, null},
                new Object[]{null, null, null, "r1-a1", null, null, null},
                new Object[]{null, null, null, null, "op1", null, null},
                new Object[]{null, null, null, null, null, "step1", null},
                new Object[]{null, null, null, null, null, null, "r1"}))
            assertThatIllegalArgumentException().isThrownBy(() -> new GuidedCheckpoint.Target(
                    (Integer) fields[0], (String) fields[1], (String) fields[2], (String) fields[3],
                    (String) fields[4], (String) fields[5], (String) fields[6], "fault-one", "NODE_FAILED", 1));
    }
    @Test void nineFieldAndAllEarlierSourceOverloadsKeepTheirWireShapes() {
        for (var value : List.of(new GuidedCheckpoint.Target(1, null, "cache.fill", 1),
                new GuidedCheckpoint.Target(null, "job-1", "job.started", 1),
                new GuidedCheckpoint.Target(null, null, "m1", "m1-a1", "ack.sent", 1),
                new GuidedCheckpoint.Target(null, null, null, null, "op1", "LOOKUP_ID", 1),
                new GuidedCheckpoint.Target(null, null, null, null, null, "step1", "READ_OBSERVED", 1),
                new GuidedCheckpoint.Target(null, null, null, null, null, null, "r1", "REQUEST_SUCCEEDED", 384),
                new GuidedCheckpoint.Target(null, null, null, "r1-a1", null, null, "r1", "ATTEMPT_SENT", 384))) {
            assertThat(value.scheduleId()).isNull();
            assertThat(mapper.valueToTree(value).has("scheduleId")).isFalse();
            assertThat(mapper.readValue(mapper.writeValueAsBytes(value), GuidedCheckpoint.Target.class)).isEqualTo(value);
        }
    }
    @Test void malformedScheduleWireCannotBecomeADifferentIdentityFamily() {
        for (String json : List.of(
                "{\"scheduleId\":null,\"kind\":\"NODE_FAILED\",\"occurrence\":1}",
                "{\"scheduleId\":[],\"kind\":\"NODE_FAILED\",\"occurrence\":1}",
                "{\"scheduleId\":{},\"kind\":\"NODE_FAILED\",\"occurrence\":1}",
                "{\"scheduleId\":\"fault-one\",\"kind\":\"REQUEST_FAILED\",\"occurrence\":1}",
                "{\"scheduleId\":\"fault-one\",\"kind\":\"NODE_FAILED\",\"occurrence\":2}",
                "{\"scheduleId\":\"fault-one\",\"kind\":\"NODE_FAILED\"}",
                "{\"scheduleId\":\"fault-one\",\"requestId\":\"r1\",\"kind\":\"NODE_FAILED\",\"occurrence\":1}",
                "{\"scheduleId\":\"fault-one\",\"kind\":\"NODE_FAILED\",\"occurrence\":1,\"unknown\":true}",
                "{\"affectedRequestIds\":[\"r1\"],\"kind\":\"NODE_FAILED\",\"occurrence\":1}"))
            assertThatThrownBy(() -> mapper.readValue(json, GuidedCheckpoint.Target.class)).as(json).isInstanceOf(RuntimeException.class);
    }
}
