package com.hld.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.hld.replication.ReplicationInput;
import com.hld.replication.ReplicationLimits;
import com.hld.replication.ReplicationPresets;
import com.hld.replication.ReplicationSimulator;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** Real HTTP parsing, unchanged model delegation and exact canonical Java evidence. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ReplicationApiTest {
    private static final String MODEL = "/api/v1/simulations/replication";
    private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private static final List<String> EXAMPLES = List.of("local-stale-read", "received-not-visible", "wait-for-apply",
            "local-ack-loss", "received-survives", "uncertain-retained", "replica-loss-waits", "new-epoch-write",
            "equal-time-copy-loss", "equal-time-loss-copy", "early-rejections", "no-leader-reads", "promoted-wait-then-loss");
    @LocalServerPort int port;
    @Autowired ObjectMapper mapper;
    @Autowired ReplicationController controller;
    @MockitoSpyBean ReplicationSimulator simulator;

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
    private ReplicationInput preset(String id) {
        return ReplicationPresets.all().stream().filter(preset -> preset.id().equals(id)).findFirst().orElseThrow().input();
    }
    /** received-not-visible: write w1, transfer, read, apply, read. */
    private ObjectNode tree() { return (ObjectNode) mapper.valueToTree(preset("received-not-visible")); }
    private ObjectNode action(ObjectNode root, int index) { return (ObjectNode) root.path("actions").get(index); }
    private void changed(Consumer<ObjectNode> change) throws Exception {
        var json = tree(); change.accept(json); invalid(mapper.writeValueAsBytes(json));
    }

    @Test void descriptorUsesTheActualJavaPresetsLimitsAndExplicitCanonicalFixture() throws Exception {
        var response = get();
        assertThat(response.statusCode()).isEqualTo(200);
        var json = mapper.readTree(response.body());
        assertThat(json).isEqualTo(mapper.valueToTree(controller.descriptor()));
        assertThat(json.path("presets")).isEqualTo(mapper.valueToTree(ReplicationPresets.all()));
        assertThat(json.path("limits")).isEqualTo(mapper.valueToTree(ReplicationLimits.CURRENT));
        assertThat(json.path("presets").size()).isEqualTo(9);
        var file = Path.of("../contracts/examples/replication-descriptor.json");
        if (Boolean.getBoolean("hld.writeReplicationDescriptor")) Files.write(file, response.body());
        assertThat(mapper.readTree(Files.readAllBytes(file))).isEqualTo(json);
    }

    @Test void allThirteenCanonicalPairsReturnExactlyTheExistingConfiguredJavaEvidence() throws Exception {
        for (String id : EXAMPLES) {
            var base = "../contracts/examples/replication-" + id;
            byte[] input = Files.readAllBytes(Path.of(base + "-input.json"));
            clearInvocations(simulator);
            var response = post(input);
            assertThat(response.statusCode()).as(id).isEqualTo(200);
            assertThat(response.headers().firstValue("Content-Type").orElseThrow()).startsWith("application/json");
            assertThat(mapper.readTree(response.body())).as(id)
                    .isEqualTo(mapper.readTree(Files.readAllBytes(Path.of(base + "-result.json"))));
            verify(simulator).run(mapper.readValue(input, ReplicationInput.class));
        }
    }

    @Test void explicitNullInapplicableActionFieldsHaveTheSameCanonicalEcho() throws Exception {
        for (var preset : ReplicationPresets.all()) {
            var json = (ObjectNode) mapper.valueToTree(preset.input());
            for (JsonNode action : json.path("actions"))
                for (String field : List.of("writeId", "value", "throughWriteId", "target"))
                    if (!action.has(field)) ((ObjectNode) action).putNull(field);
            var response = post(mapper.writeValueAsBytes(json));
            assertThat(response.statusCode()).as(preset.id()).isEqualTo(200);
            assertThat(mapper.readTree(response.body()).path("input")).isEqualTo(mapper.valueToTree(preset.input()));
        }
    }

    @Test void rawMalformedDuplicateTrailingAndNonIntegralTokensNeverReachTheModel() throws Exception {
        String baseline = mapper.writeValueAsString(preset("received-not-visible"));
        for (String body : List.of("", "{", "null", "[]", "true", "1", "\"input\"", baseline + " {}", baseline + " null",
                baseline.replace("\"schemaVersion\":\"1.0\"", "\"schemaVersion\":\"1.0\",\"schemaVersion\":\"1.0\""),
                baseline.replace("\"writeId\":\"w1\"", "\"writeId\":\"w1\",\"writeId\":\"w1\""),
                baseline.replace("\"kind\":\"APPLY\"", "\"kind\":\"APPLY\",\"kind\":\"APPLY\""))) invalid(body);
        for (String key : List.of("initialValue", "timeMs", "value")) {
            String number = mapper.writeValueAsString(key) + ":";
            int start = baseline.indexOf(number) + number.length();
            assertThat(start).isGreaterThan(number.length() - 1);
            int end = start;
            while (end < baseline.length() && Character.isDigit(baseline.charAt(end))) end++;
            String original = baseline.substring(start, end);
            for (String token : List.of("\"" + original + "\"", "true", original + ".0", original + "e0", "2147483648"))
                invalid(baseline.substring(0, start) + token + baseline.substring(end));
        }
    }

    @Test void nestedUnknownMissingNullAndWrongContainerFieldsAreRejected() throws Exception {
        changed(json -> json.put("hiddenRetry", true));
        for (String key : List.of("schemaVersion", "modelVersion", "ackPolicy", "initialValue", "actions")) {
            changed(json -> json.remove(key)); changed(json -> json.putNull(key));
        }
        changed(json -> json.putObject("actions"));
        changed(json -> json.putArray("actions"));
        changed(json -> action(json, 0).put("hiddenRetry", true));
        for (String field : List.of("id", "timeMs", "kind")) {
            changed(json -> action(json, 0).remove(field)); changed(json -> action(json, 0).putNull(field));
        }
        changed(json -> action(json, 0).remove("writeId"));
        changed(json -> action(json, 0).putNull("value"));
        changed(json -> action(json, 1).remove("throughWriteId"));
        changed(json -> action(json, 2).putNull("target"));
        changed(json -> ((ArrayNode) json.path("actions")).add("WRITE"));
    }

    @Test void relationalProgramsAndFieldApplicabilityAreValidatedBeforeDelegation() throws Exception {
        changed(json -> json.put("schemaVersion", "2.0"));
        changed(json -> json.put("modelVersion", "2.0.0"));
        changed(json -> json.put("ackPolicy", "local"));
        changed(json -> json.put("ackPolicy", "QUORUM"));
        changed(json -> json.put("initialValue", 101));
        changed(json -> action(json, 0).put("value", -1));
        changed(json -> action(json, 0).put("kind", "ELECT"));
        changed(json -> action(json, 2).put("target", "OBSERVER"));
        changed(json -> action(json, 0).put("id", "W1"));
        changed(json -> action(json, 0).put("writeId", "a\n"));
        changed(json -> action(json, 1).put("id", "write-w1"));
        changed(json -> action(json, 1).put("timeMs", 10001));
        changed(json -> action(json, 1).put("timeMs", 20));
        changed(json -> action(json, 1).put("throughWriteId", "missing"));
        changed(json -> action(json, 1).put("target", "REPLICA"));
        changed(json -> action(json, 2).put("writeId", "w9"));
        changed(json -> action(json, 0).put("throughWriteId", "w1"));
        var many = tree();
        var actions = (ArrayNode) many.path("actions");
        while (actions.size() <= ReplicationInput.MAX_ACTIONS) actions.add(action(tree(), 2).put("id", "read-" + actions.size()));
        invalid(mapper.writeValueAsBytes(many));
        var writes = tree();
        var list = (ArrayNode) writes.path("actions");
        list.removeAll();
        for (int i = 0; i <= ReplicationInput.MAX_WRITES; i++)
            list.add(action(tree(), 0).put("id", "write-w" + i).put("writeId", "w" + i));
        invalid(mapper.writeValueAsBytes(writes));
        assertThat(post(mapper.writeValueAsBytes(preset("local-stale-read"))).statusCode()).isEqualTo(200);
    }
}
