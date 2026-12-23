package com.hld.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.hld.partitioning.PartitioningInput;
import com.hld.partitioning.PartitioningLimits;
import com.hld.partitioning.PartitioningPresets;
import com.hld.partitioning.PartitioningSimulator;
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
class PartitioningApiTest {
    private static final String MODEL = "/api/v1/simulations/partitioning";
    private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private static final List<String> EXAMPLES = List.of("range-day-locality", "hash-day-scatter", "range-new-days",
            "hash-new-days", "hot-customer", "hot-customer-more-partitions", "range-split", "hash-four-to-five",
            "change-partition-key", "missing-key-owner", "single-partition", "idle-epoch-tie");
    @LocalServerPort int port;
    @Autowired ObjectMapper mapper;
    @Autowired PartitioningController controller;
    @MockitoSpyBean PartitioningSimulator simulator;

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
        verify(simulator, never()).run(any());
    }
    /** range-split: scan, reshard (nested layout), scan. */
    private ObjectNode tree() { return (ObjectNode) mapper.valueToTree(PartitioningPresets.preset("range-split").input()); }
    private ObjectNode step(ObjectNode root, int index) { return (ObjectNode) root.path("steps").get(index); }
    private ObjectNode record(ObjectNode root, int index) { return (ObjectNode) root.path("records").get(index); }
    private ObjectNode partition(ObjectNode root, int index) {
        return (ObjectNode) root.path("layout").path("partitions").get(index);
    }
    private void changed(Consumer<ObjectNode> change) throws Exception {
        var json = tree(); change.accept(json); invalid(mapper.writeValueAsBytes(json));
    }

    @Test void descriptorUsesTheActualJavaPresetsAndLimits() throws Exception {
        var response = get();
        assertThat(response.statusCode()).isEqualTo(200);
        var json = mapper.readTree(response.body());
        assertThat(json).isEqualTo(mapper.valueToTree(controller.descriptor()));
        assertThat(json.path("presets")).isEqualTo(mapper.valueToTree(PartitioningPresets.all()));
        assertThat(json.path("limits")).isEqualTo(mapper.valueToTree(PartitioningLimits.CURRENT));
        assertThat(json.path("presets").size()).isEqualTo(9);
        for (JsonNode preset : json.path("presets")) assertThat(preset.path("question").asString()).isNotBlank();
    }

    @Test void allTwelveCanonicalPairsReturnExactlyTheExistingConfiguredJavaEvidence() throws Exception {
        for (String id : EXAMPLES) {
            var base = "../contracts/examples/partitioning-" + id;
            byte[] input = Files.readAllBytes(Path.of(base + "-input.json"));
            clearInvocations(simulator);
            var response = post(input);
            assertThat(response.statusCode()).as(id).isEqualTo(200);
            assertThat(response.headers().firstValue("Content-Type").orElseThrow()).startsWith("application/json");
            assertThat(mapper.readTree(response.body())).as(id)
                    .isEqualTo(mapper.readTree(Files.readAllBytes(Path.of(base + "-result.json"))));
            verify(simulator).run(mapper.readValue(input, PartitioningInput.class));
        }
    }

    @Test void explicitNullInapplicableFieldsHaveTheSameCanonicalEcho() throws Exception {
        for (var preset : PartitioningPresets.all()) {
            var json = (ObjectNode) mapper.valueToTree(preset.input());
            for (JsonNode step : json.path("steps"))
                for (String field : List.of("field", "value", "from", "to", "count", "record", "layout"))
                    if (!step.has(field)) ((ObjectNode) step).putNull(field);
            var response = post(mapper.writeValueAsBytes(json));
            assertThat(response.statusCode()).as(preset.id()).isEqualTo(200);
            assertThat(mapper.readTree(response.body()).path("input")).isEqualTo(mapper.valueToTree(preset.input()));
        }
    }

    @Test void rawMalformedDuplicateTrailingAndNonIntegralTokensNeverReachTheModel() throws Exception {
        String baseline = mapper.writeValueAsString(PartitioningPresets.preset("range-split").input());
        for (String body : List.of("", "{", "null", "[]", "true", "1", "\"input\"", baseline + " {}", baseline + " null",
                baseline.replace("\"schemaVersion\":\"1.0\"", "\"schemaVersion\":\"1.0\",\"schemaVersion\":\"1.0\""),
                baseline.replace("\"keyField\":\"DAY\"", "\"keyField\":\"DAY\",\"keyField\":\"DAY\""),
                baseline.replace("\"kind\":\"RESHARD\"", "\"kind\":\"RESHARD\",\"kind\":\"RESHARD\""))) invalid(body);
        for (String key : List.of("customer", "upperExclusive", "count")) {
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
        changed(json -> json.put("hiddenReplica", true));
        for (String key : List.of("schemaVersion", "modelVersion", "records", "layout", "steps")) {
            changed(json -> json.remove(key)); changed(json -> json.putNull(key));
        }
        changed(json -> json.putObject("steps"));
        changed(json -> json.putArray("steps"));
        changed(json -> json.putArray("records"));
        changed(json -> record(json, 0).put("region", "eu"));
        changed(json -> record(json, 0).remove("day"));
        changed(json -> partition(json, 0).put("node", "a"));
        changed(json -> partition(json, 0).remove("id"));
        changed(json -> ((ObjectNode) json.path("layout")).put("replicas", 3));
        changed(json -> step(json, 0).put("hiddenRetry", true));
        for (String field : List.of("id", "kind")) {
            changed(json -> step(json, 0).remove(field)); changed(json -> step(json, 0).putNull(field));
        }
        changed(json -> ((ObjectNode) step(json, 1).path("layout")).put("extra", 1));
        changed(json -> ((ArrayNode) json.path("steps")).add("POINT"));
    }

    @Test void relationalProgramsAndFieldApplicabilityAreValidatedBeforeDelegation() throws Exception {
        changed(json -> json.put("schemaVersion", "2.0"));
        changed(json -> json.put("modelVersion", "2.0.0"));
        changed(json -> ((ObjectNode) json.path("layout")).put("strategy", "LIST"));
        changed(json -> ((ObjectNode) json.path("layout")).put("keyField", "day"));
        changed(json -> partition(json, 0).put("upperExclusive", 1000));
        changed(json -> partition(json, 1).put("upperExclusive", 50));
        changed(json -> partition(json, 3).put("upperExclusive", 900));
        changed(json -> record(json, 0).put("day", -1));
        changed(json -> record(json, 1).put("id", "order-01"));
        changed(json -> step(json, 0).put("kind", "JOIN"));
        changed(json -> step(json, 0).put("from", 400));
        changed(json -> step(json, 0).put("value", 3));
        changed(json -> step(json, 0).put("count", 0));
        changed(json -> step(json, 1).put("count", 1));
        changed(json -> step(json, 2).put("id", "late-orders-before"));
        var many = tree();
        var steps = (ArrayNode) many.path("steps");
        while (steps.size() <= PartitioningInput.MAX_STEPS) steps.add(step(tree(), 0).put("id", "scan-" + steps.size()));
        invalid(mapper.writeValueAsBytes(many));
        assertThat(post(mapper.writeValueAsBytes(PartitioningPresets.preset("hot-customer").input())).statusCode())
                .isEqualTo(200);
    }
}
