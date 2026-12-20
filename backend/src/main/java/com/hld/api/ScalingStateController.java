package com.hld.api;

import static com.hld.scaling.ScalingStateInput.*;

import com.hld.scaling.ScalingStateDescriptor;
import com.hld.scaling.ScalingStateInput;
import com.hld.scaling.ScalingStateLimits;
import com.hld.scaling.ScalingStatePresets;
import com.hld.scaling.ScalingStateSimulator;
import com.hld.scaling.ScalingStateValidator;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Set;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.ObjectReader;

/** Closed raw transport parsing; execution and finite simulation behavior remain in Java. */
@RestController
@RequestMapping("/api/v1/simulations/scaling-state")
public class ScalingStateController {
    private static final Set<String> INPUT_REQUIRED = Set.of("schemaVersion", "modelVersion", "placement",
            "routing", "nodes", "initialSessions", "requests", "nodeFailures", "storeOutages");
    private static final Set<String> NODE_FIELDS = Set.of("id", "workers", "queueCapacity");
    private static final Set<String> SESSION_FIELDS = Set.of("id", "theme", "ownerId");
    private static final Set<String> STORE_FIELDS = Set.of("workers", "queueCapacity", "readTimeMs");
    private static final Set<String> REQUEST_REQUIRED = Set.of("id", "arrivalTimeMs", "appTimeMs");
    private static final Set<String> FAILURE_FIELDS = Set.of("id", "nodeId", "failAtMs", "recoverAtMs");
    private static final Set<String> OUTAGE_FIELDS = Set.of("id", "downAtMs", "upAtMs");
    private final ScalingStateSimulator simulator;
    private final SimulationResponses responses;
    private final ObjectReader reader;

    public ScalingStateController(ScalingStateSimulator simulator, SimulationResponses responses, ObjectMapper mapper) {
        this.simulator = simulator;
        this.responses = responses;
        reader = mapper.readerFor(JsonNode.class).with(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
                .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    }

    @GetMapping
    public ScalingStateDescriptor descriptor() {
        return new ScalingStateDescriptor(ScalingStateSimulator.SIMULATION_ID, "Scaling & State", "simulation",
                SCHEMA_VERSION, MODEL_VERSION,
                "Add application capacity while locating the preference needed by each request. Compare complete requests, local rows, sticky routing and an external read-only store with bounded queues and authored failures. These are virtual examples, not authentication, a database or production measurements.",
                "independent-one-node", ScalingStateLimits.CURRENT,
                ScalingStatePresets.all(), ScalingStateSimulator.ASSUMPTIONS);
    }

    @PostMapping("/runs")
    public ResponseEntity<byte[]> run(@RequestBody byte[] body) {
        return responses.json(simulator.run(readInput(body)));
    }

    private ScalingStateInput readInput(byte[] body) {
        try {
            JsonNode json = reader.readValue(body);
            fields(json, INPUT_REQUIRED, Set.of("store"), "input");
            var nodes = new ArrayList<Node>();
            for (var entry : array(json, "nodes", 1, MAX_NODES)) {
                fields(entry, NODE_FIELDS, Set.of(), "node");
                nodes.add(new Node(text(entry, "id"), integer(entry, "workers"), integer(entry, "queueCapacity")));
            }
            var sessions = new ArrayList<Session>();
            for (var entry : array(json, "initialSessions", 0, MAX_SESSIONS)) {
                fields(entry, SESSION_FIELDS, Set.of(), "preference row");
                sessions.add(new Session(text(entry, "id"), choice(Theme.class, text(entry, "theme"), "theme"), text(entry, "ownerId")));
            }
            Store store = null;
            var storeJson = json.get("store");
            if (storeJson != null && !storeJson.isNull()) {
                fields(storeJson, STORE_FIELDS, Set.of(), "store");
                store = new Store(integer(storeJson, "workers"), integer(storeJson, "queueCapacity"), integer(storeJson, "readTimeMs"));
            }
            var requests = new ArrayList<Request>();
            for (var entry : array(json, "requests", 1, MAX_REQUESTS)) {
                fields(entry, REQUEST_REQUIRED, Set.of("sessionId", "suppliedTheme"), "request");
                String theme = optionalText(entry, "suppliedTheme");
                requests.add(new Request(text(entry, "id"), integer(entry, "arrivalTimeMs"), integer(entry, "appTimeMs"),
                        optionalText(entry, "sessionId"), theme == null ? null : choice(Theme.class, theme, "suppliedTheme")));
            }
            var failures = new ArrayList<NodeFailure>();
            for (var entry : array(json, "nodeFailures", 0, MAX_NODES)) {
                fields(entry, FAILURE_FIELDS, Set.of(), "node failure");
                failures.add(new NodeFailure(text(entry, "id"), text(entry, "nodeId"), integer(entry, "failAtMs"), integer(entry, "recoverAtMs")));
            }
            var outages = new ArrayList<StoreOutage>();
            for (var entry : array(json, "storeOutages", 0, MAX_STORE_OUTAGES)) {
                fields(entry, OUTAGE_FIELDS, Set.of(), "store outage");
                outages.add(new StoreOutage(text(entry, "id"), integer(entry, "downAtMs"), integer(entry, "upAtMs")));
            }
            var input = new ScalingStateInput(text(json, "schemaVersion"), text(json, "modelVersion"),
                    choice(Placement.class, text(json, "placement"), "placement"),
                    choice(Routing.class, text(json, "routing"), "routing"), nodes, sessions, store, requests, failures, outages);
            ScalingStateValidator.validate(input);
            return input;
        } catch (JacksonException exception) {
            throw new IllegalArgumentException("The request must contain one valid scaling-state input JSON object.", exception);
        }
    }

    private static void fields(JsonNode value, Set<String> required, Set<String> optional, String label) {
        if (value == null || !value.isObject() || !value.propertyNames().containsAll(required)
                || value.propertyNames().stream().anyMatch(name -> !required.contains(name) && !optional.contains(name)))
            throw new IllegalArgumentException(label + " contains missing or unknown fields.");
    }
    private static JsonNode array(JsonNode value, String field, int minimum, int maximum) {
        var entries = value.get(field);
        if (entries == null || !entries.isArray() || entries.size() < minimum || entries.size() > maximum)
            throw new IllegalArgumentException(field + " must contain " + minimum + ".." + maximum + " entries.");
        return entries;
    }
    private static String text(JsonNode value, String field) {
        var item = value.get(field);
        if (item == null || !item.isString()) throw new IllegalArgumentException(field + " must be a JSON string.");
        return item.asString();
    }
    private static String optionalText(JsonNode value, String field) {
        var item = value.get(field);
        return item == null || item.isNull() ? null : text(value, field);
    }
    private static int integer(JsonNode value, String field) {
        var item = value.get(field);
        if (item == null || !item.isIntegralNumber() || !item.canConvertToInt())
            throw new IllegalArgumentException(field + " must be an integer JSON number in range.");
        return item.asInt();
    }
    private static <E extends Enum<E>> E choice(Class<E> type, String value, String label) {
        try { return Enum.valueOf(type, value); }
        catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException(label + " must be one of " + Arrays.toString(type.getEnumConstants()) + ".", exception);
        }
    }
}
