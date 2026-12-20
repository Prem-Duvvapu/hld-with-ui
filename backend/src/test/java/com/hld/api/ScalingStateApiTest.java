package com.hld.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.hld.scaling.ScalingStateInput;
import com.hld.scaling.ScalingStateLimits;
import com.hld.scaling.ScalingStatePresets;
import com.hld.scaling.ScalingStateSimulator;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

/** Real HTTP parsing, unchanged model delegation and exact canonical Java evidence. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ScalingStateApiTest {
    private static final String MODEL = "/api/v1/simulations/scaling-state";
    private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    @LocalServerPort int port;
    @Autowired ObjectMapper mapper;
    @Autowired ScalingStateController controller;
    @MockitoSpyBean ScalingStateSimulator simulator;

    private HttpResponse<byte[]> get() throws Exception {
        return CLIENT.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + MODEL))
                .timeout(Duration.ofSeconds(15)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
    }
    private HttpResponse<byte[]> post(byte[] body) throws Exception {
        return CLIENT.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + MODEL + "/runs"))
                .timeout(Duration.ofSeconds(15)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofByteArray(body)).build(), HttpResponse.BodyHandlers.ofByteArray());
    }
    private void invalid(String body) throws Exception { invalid(body.getBytes(StandardCharsets.UTF_8)); }
    private void invalid(byte[] body) throws Exception {
        clearInvocations(simulator);
        var response = post(body);
        assertThat(response.statusCode()).as(new String(body, StandardCharsets.UTF_8)).isEqualTo(400);
        var problem = mapper.readTree(response.body());
        assertThat(problem.path("code").asString()).isEqualTo("invalid_input");
        assertThat(problem.path("message").asString()).isNotBlank();
        assertThat(problem.propertyNames()).containsExactlyInAnyOrder("code", "message", "fieldErrors", "timestamp");
        verify(simulator, never()).run(any());
    }
    private ObjectNode tree() { return (ObjectNode) mapper.valueToTree(preset("external-store-outage")); }
    private ScalingStateInput preset(String id) {
        return ScalingStatePresets.all().stream().filter(preset -> preset.id().equals(id)).findFirst().orElseThrow().input();
    }
    private ObjectNode row(ObjectNode root, String key) {
        return (ObjectNode) (key.equals("store") ? root.path(key) : root.path(key).get(0));
    }
    private void changed(Consumer<ObjectNode> change) throws Exception {
        var json = tree(); change.accept(json); invalid(mapper.writeValueAsBytes(json));
    }

    @Test void descriptorUsesTheActualJavaPresetsLimitsAndExplicitCanonicalFixture() throws Exception {
        var response = get();
        assertThat(response.statusCode()).isEqualTo(200);
        var json = mapper.readTree(response.body());
        assertThat(json).isEqualTo(mapper.valueToTree(controller.descriptor()));
        assertThat(json.path("presets")).isEqualTo(mapper.valueToTree(ScalingStatePresets.all()));
        assertThat(json.path("limits")).isEqualTo(mapper.valueToTree(ScalingStateLimits.CURRENT));
        assertThat(json.path("presets").size()).isEqualTo(9);
        var file = Path.of("../contracts/examples/scaling-state-descriptor.json");
        if (Boolean.getBoolean("hld.writeScalingStateDescriptor")) Files.write(file, response.body());
        assertThat(mapper.readTree(Files.readAllBytes(file))).isEqualTo(json);
    }

    @Test void allThirteenCanonicalPairsReturnExactlyTheExistingConfiguredJavaEvidence() throws Exception {
        for (String id : List.of("independent-one-node", "independent-two-nodes", "local-round-robin-miss", "local-affinity-skew",
                "external-any-node", "local-node-loss", "external-node-loss", "external-store-pressure", "external-store-outage",
                "zero-web-queue", "recovery-arrival", "orphan-running", "orphan-queued-missing")) {
            var base = "../contracts/examples/scaling-state-" + id;
            byte[] input = Files.readAllBytes(Path.of(base + "-input.json"));
            clearInvocations(simulator);
            var response = post(input);
            assertThat(response.statusCode()).as(id).isEqualTo(200);
            assertThat(response.headers().firstValue("Content-Type").orElseThrow()).startsWith("application/json");
            assertThat(mapper.readTree(response.body())).as(id).isEqualTo(mapper.readTree(Files.readAllBytes(Path.of(base + "-result.json"))));
            verify(simulator).run(mapper.readValue(input, ScalingStateInput.class));
        }
    }

    @Test void validInapplicableOptionalNullsAndOmissionsHaveTheSameCanonicalEcho() throws Exception {
        for (var preset : ScalingStatePresets.all()) {
            var json = (ObjectNode) mapper.valueToTree(preset.input());
            if (preset.input().store() == null) json.putNull("store");
            for (JsonNode request : json.path("requests")) {
                ((ObjectNode) request).putNull(preset.input().placement() == ScalingStateInput.Placement.REQUEST_INPUT ? "sessionId" : "suppliedTheme");
            }
            var response = post(mapper.writeValueAsBytes(json));
            assertThat(response.statusCode()).as(preset.id()).isEqualTo(200);
            assertThat(mapper.readTree(response.body()).path("input")).isEqualTo(mapper.valueToTree(preset.input()));
        }
    }

    @Test void rawMalformedDuplicateTrailingAndNonIntegralTokensNeverReachTheModel() throws Exception {
        String baseline = mapper.writeValueAsString(preset("external-store-outage"));
        for (String body : List.of("", "{", "null", "[]", "true", "1", "\"input\"", baseline + " {}", baseline + " null",
                baseline.replace("\"schemaVersion\":\"1.0\"", "\"schemaVersion\":\"1.0\",\"schemaVersion\":\"1.0\""),
                baseline.replace("\"id\":\"a\"", "\"id\":\"a\",\"id\":\"a\""),
                baseline.replace("\"workers\":1", "\"workers\":1,\"workers\":1"))) invalid(body);
        for (String key : List.of("workers", "queueCapacity", "readTimeMs", "arrivalTimeMs", "appTimeMs", "downAtMs", "upAtMs")) {
            String number = mapper.writeValueAsString(key) + ":";
            int start = baseline.indexOf(number) + number.length();
            assertThat(start).isGreaterThan(number.length() - 1);
            int end = start;
            while (end < baseline.length() && Character.isDigit(baseline.charAt(end))) end++;
            String original = baseline.substring(start, end);
            for (String token : List.of("\"" + original + "\"", "true", "null", original + ".0", original + "e0", "2147483648"))
                invalid(baseline.substring(0, start) + token + baseline.substring(end));
        }
    }

    @Test void allNestedUnknownMissingNullAndWrongContainerFieldsAreRejected() throws Exception {
        changed(json -> json.put("hiddenRetry", true));
        for (String key : List.of("schemaVersion", "modelVersion", "placement", "routing", "nodes", "initialSessions", "requests", "nodeFailures", "storeOutages")) {
            changed(json -> json.remove(key)); changed(json -> json.putNull(key));
        }
        for (String key : List.of("nodes", "initialSessions", "requests", "storeOutages")) {
            changed(json -> json.putObject(key));
            changed(json -> row(json, key).put("hiddenRetry", true));
            var fields = new ArrayList<>(row(tree(), key).propertyNames());
            for (String field : fields) {
                // request's sessionId is domain-required only in session placements; still invalid here.
                changed(json -> row(json, key).remove(field));
                changed(json -> row(json, key).putNull(field));
            }
        }
        changed(json -> json.put("store", true));
        changed(json -> row(json, "store").put("hiddenRetry", true));
        for (String field : List.of("workers", "queueCapacity", "readTimeMs")) {
            changed(json -> row(json, "store").remove(field)); changed(json -> row(json, "store").putNull(field));
        }
        var local = (ObjectNode) mapper.valueToTree(preset("local-node-loss"));
        var failure = (ObjectNode) local.path("nodeFailures").get(0);
        failure.put("hiddenRetry", true); invalid(mapper.writeValueAsBytes(local));
        for (String field : List.of("id", "nodeId", "failAtMs", "recoverAtMs")) {
            local = (ObjectNode) mapper.valueToTree(preset("local-node-loss"));
            ((ObjectNode) local.path("nodeFailures").get(0)).remove(field); invalid(mapper.writeValueAsBytes(local));
        }
    }

    @Test void relationalProgramsAndModeApplicabilityAreValidatedBeforeDelegation() throws Exception {
        changed(json -> json.put("schemaVersion", "2.0"));
        changed(json -> json.put("modelVersion", "2.0.0"));
        changed(json -> json.put("placement", "external"));
        changed(json -> json.put("routing", "UNKNOWN"));
        changed(json -> row(json, "initialSessions").put("theme", "PURPLE"));
        changed(json -> row(json, "initialSessions").put("ownerId", "a"));
        changed(json -> row(json, "requests").put("suppliedTheme", "BLUE"));
        changed(json -> row(json, "requests").put("id", "a\n"));
        changed(json -> ((ObjectNode) json.path("requests").get(1)).put("id", json.path("requests").get(0).path("id").asString()));
        changed(json -> row(json, "requests").put("arrivalTimeMs", 101));
        changed(json -> row(json, "requests").put("arrivalTimeMs", 10001));
        changed(json -> row(json, "requests").put("appTimeMs", 0));
        changed(json -> row(json, "store").put("workers", 3));
        changed(json -> row(json, "nodes").put("workers", 0));
        changed(json -> row(json, "nodes").put("queueCapacity", 13));
        changed(json -> row(json, "storeOutages").put("upAtMs", 50));
        changed(json -> json.putNull("store"));
        for (String key : List.of("nodes", "requests")) changed(json -> json.putArray(key));
        var local = (ObjectNode) mapper.valueToTree(preset("local-node-loss"));
        ((ObjectNode) local.path("nodeFailures").get(0)).put("nodeId", "missing"); invalid(mapper.writeValueAsBytes(local));
        local = (ObjectNode) mapper.valueToTree(preset("local-node-loss"));
        ((ObjectNode) local.path("nodeFailures").get(0)).put("recoverAtMs", 50); invalid(mapper.writeValueAsBytes(local));
        assertThat(post(mapper.writeValueAsBytes(preset("independent-one-node"))).statusCode()).isEqualTo(200);
    }
}
