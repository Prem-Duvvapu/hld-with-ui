package com.hld.api;

import static com.hld.partitioning.PartitioningInput.*;

import com.hld.partitioning.PartitioningDescriptor;
import com.hld.partitioning.PartitioningInput;
import com.hld.partitioning.PartitioningLimits;
import com.hld.partitioning.PartitioningPresets;
import com.hld.partitioning.PartitioningSimulator;
import com.hld.partitioning.PartitioningValidator;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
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

/** Closed raw transport parsing; placement, routing, load and move behavior remain in Java. */
@RestController
@RequestMapping("/api/v1/simulations/partitioning")
public class PartitioningController {
    private static final Set<String> INPUT_FIELDS = Set.of("schemaVersion", "modelVersion", "records", "layout", "steps");
    private static final Set<String> RECORD_FIELDS = Set.of("id", "customer", "day");
    private static final Set<String> LAYOUT_FIELDS = Set.of("keyField", "strategy", "partitions");
    private static final Set<String> PARTITION_REQUIRED = Set.of("id");
    private static final Set<String> PARTITION_OPTIONAL = Set.of("upperExclusive");
    private static final Set<String> STEP_REQUIRED = Set.of("id", "kind");
    private static final Set<String> STEP_OPTIONAL = Set.of("field", "value", "from", "to", "count", "record", "layout");
    private final PartitioningSimulator simulator;
    private final SimulationResponses responses;
    private final ObjectReader reader;

    public PartitioningController(PartitioningSimulator simulator, SimulationResponses responses, ObjectMapper mapper) {
        this.simulator = simulator;
        this.responses = responses;
        reader = mapper.readerFor(JsonNode.class).with(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
                .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    }

    @GetMapping
    public PartitioningDescriptor descriptor() {
        return new PartitioningDescriptor(PartitioningSimulator.SIMULATION_ID, "Partitioning", "simulation",
                SCHEMA_VERSION, MODEL_VERSION,
                "Split one small orders table across partitions by a chosen key and strategy. Predict each record's owner, how many partitions each request visits and which partition does the most work, then reshard and count the records that move. Counts are illustrative; no database product, throughput or migration time is modeled.",
                "range-day-locality", PartitioningLimits.CURRENT, PartitioningPresets.all(), PartitioningSimulator.ASSUMPTIONS);
    }

    @PostMapping("/runs")
    public ResponseEntity<byte[]> run(@RequestBody byte[] body) {
        return responses.json(simulator.run(readInput(body)));
    }

    private PartitioningInput readInput(byte[] body) {
        try {
            JsonNode json = reader.readValue(body);
            fields(json, INPUT_FIELDS, Set.of(), "input");
            var records = new ArrayList<RecordSpec>();
            for (var entry : array(json, "records", MAX_INITIAL_RECORDS)) records.add(record(entry));
            var steps = new ArrayList<Step>();
            for (var entry : array(json, "steps", MAX_STEPS)) {
                fields(entry, STEP_REQUIRED, STEP_OPTIONAL, "step");
                String field = optionalText(entry, "field");
                var record = entry.get("record");
                var layout = entry.get("layout");
                steps.add(new Step(text(entry, "id"), choice(StepKind.class, text(entry, "kind"), "kind"),
                        field == null ? null : choice(KeyField.class, field, "field"), optionalInteger(entry, "value"),
                        optionalInteger(entry, "from"), optionalInteger(entry, "to"), optionalInteger(entry, "count"),
                        record == null || record.isNull() ? null : record(record),
                        layout == null || layout.isNull() ? null : layout(layout)));
            }
            var input = new PartitioningInput(text(json, "schemaVersion"), text(json, "modelVersion"), records,
                    layout(json.get("layout")), steps);
            PartitioningValidator.validate(input);
            return input;
        } catch (JacksonException exception) {
            throw new IllegalArgumentException("The request must contain one valid partitioning input JSON object.", exception);
        }
    }

    private static RecordSpec record(JsonNode value) {
        fields(value, RECORD_FIELDS, Set.of(), "record");
        return new RecordSpec(text(value, "id"), integer(value, "customer"), integer(value, "day"));
    }

    private static Layout layout(JsonNode value) {
        fields(value, LAYOUT_FIELDS, Set.of(), "layout");
        var partitions = new ArrayList<PartitionSpec>();
        for (var entry : array(value, "partitions", MAX_PARTITIONS)) {
            fields(entry, PARTITION_REQUIRED, PARTITION_OPTIONAL, "partition");
            partitions.add(new PartitionSpec(text(entry, "id"), optionalInteger(entry, "upperExclusive")));
        }
        return new Layout(choice(KeyField.class, text(value, "keyField"), "keyField"),
                choice(Strategy.class, text(value, "strategy"), "strategy"), partitions);
    }

    private static List<JsonNode> array(JsonNode value, String field, int maximum) {
        var entries = value.get(field);
        if (entries == null || !entries.isArray() || entries.isEmpty() || entries.size() > maximum)
            throw new IllegalArgumentException(field + " must contain 1.." + maximum + " entries.");
        var items = new ArrayList<JsonNode>();
        entries.forEach(items::add);
        return items;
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
