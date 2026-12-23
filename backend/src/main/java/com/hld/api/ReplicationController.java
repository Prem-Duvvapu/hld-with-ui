package com.hld.api;

import static com.hld.replication.ReplicationInput.*;

import com.hld.replication.ReplicationDescriptor;
import com.hld.replication.ReplicationInput;
import com.hld.replication.ReplicationLimits;
import com.hld.replication.ReplicationPresets;
import com.hld.replication.ReplicationSimulator;
import com.hld.replication.ReplicationValidator;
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

/** Closed raw transport parsing; prefix, acknowledgment and promotion behavior remain in Java. */
@RestController
@RequestMapping("/api/v1/simulations/replication")
public class ReplicationController {
    private static final Set<String> INPUT_FIELDS = Set.of("schemaVersion", "modelVersion", "ackPolicy",
            "initialValue", "actions");
    private static final Set<String> ACTION_REQUIRED = Set.of("id", "timeMs", "kind");
    private static final Set<String> ACTION_OPTIONAL = Set.of("writeId", "value", "throughWriteId", "target");
    private final ReplicationSimulator simulator;
    private final SimulationResponses responses;
    private final ObjectReader reader;

    public ReplicationController(ReplicationSimulator simulator, SimulationResponses responses, ObjectMapper mapper) {
        this.simulator = simulator;
        this.responses = responses;
        reader = mapper.readerFor(JsonNode.class).with(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
                .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    }

    @GetMapping
    public ReplicationDescriptor descriptor() {
        return new ReplicationDescriptor(ReplicationSimulator.SIMULATION_ID, "Replication", "simulation",
                SCHEMA_VERSION, MODEL_VERSION,
                "Write to one leader, copy its prefix to one follower and choose when the caller hears success. Compare stale follower reads, received versus applied prefixes and explicit promotion after leader loss. These are authored logical copies, not a database product, durability guarantee or production measurement.",
                "local-stale-read", ReplicationLimits.CURRENT, ReplicationPresets.all(), ReplicationSimulator.ASSUMPTIONS);
    }

    @PostMapping("/runs")
    public ResponseEntity<byte[]> run(@RequestBody byte[] body) {
        return responses.json(simulator.run(readInput(body)));
    }

    private ReplicationInput readInput(byte[] body) {
        try {
            JsonNode json = reader.readValue(body);
            fields(json, INPUT_FIELDS, Set.of(), "input");
            var entries = json.get("actions");
            if (!entries.isArray() || entries.isEmpty() || entries.size() > MAX_ACTIONS)
                throw new IllegalArgumentException("actions must contain 1.." + MAX_ACTIONS + " entries.");
            var actions = new ArrayList<Action>();
            for (var entry : entries) {
                fields(entry, ACTION_REQUIRED, ACTION_OPTIONAL, "action");
                String target = optionalText(entry, "target");
                actions.add(new Action(text(entry, "id"), integer(entry, "timeMs"),
                        choice(Kind.class, text(entry, "kind"), "kind"), optionalText(entry, "writeId"),
                        optionalInteger(entry, "value"), optionalText(entry, "throughWriteId"),
                        target == null ? null : choice(NodeId.class, target, "target")));
            }
            var input = new ReplicationInput(text(json, "schemaVersion"), text(json, "modelVersion"),
                    choice(AckPolicy.class, text(json, "ackPolicy"), "ackPolicy"), integer(json, "initialValue"), actions);
            ReplicationValidator.validate(input);
            return input;
        } catch (JacksonException exception) {
            throw new IllegalArgumentException("The request must contain one valid replication input JSON object.", exception);
        }
    }

    private static void fields(JsonNode value, Set<String> required, Set<String> optional, String label) {
        if (value == null || !value.isObject() || !value.propertyNames().containsAll(required)
                || value.propertyNames().stream().anyMatch(name -> !required.contains(name) && !optional.contains(name)))
            throw new IllegalArgumentException(label + " contains missing or unknown fields.");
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
    private static Integer optionalInteger(JsonNode value, String field) {
        var item = value.get(field);
        return item == null || item.isNull() ? null : integer(value, field);
    }
    private static <E extends Enum<E>> E choice(Class<E> type, String value, String label) {
        try { return Enum.valueOf(type, value); }
        catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException(label + " must be one of " + Arrays.toString(type.getEnumConstants()) + ".", exception);
        }
    }
}
