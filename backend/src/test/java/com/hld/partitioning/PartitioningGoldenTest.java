package com.hld.partitioning;

import static com.hld.partitioning.PartitioningInput.*;
import static com.hld.partitioning.PartitioningPresets.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.ObjectMapper;

/** Explicit authoring for this model only; ordinary checks never repair replay evidence. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class PartitioningGoldenTest {
    @Autowired ObjectMapper mapper;

    @Test void configuredJavaPairsCompareWithoutWritingUnlessAuthoringWasExplicitlyRequested() throws Exception {
        var simulator = new PartitioningSimulator();
        assertThat(all()).hasSize(9);
        var examples = new LinkedHashMap<String, PartitioningInput>();
        all().forEach(preset -> examples.put(preset.id(), preset.input()));
        // Contract-only fixtures, not public presets: an owner visited without a match, a layout
        // where broadcast cannot cross partitions, and a zero-load epoch followed by a hottest tie.
        examples.put("missing-key-owner", input(CUSTOMER_HASH, point("nobody", KeyField.CUSTOMER, 500, 3),
                scan("customer-range", KeyField.CUSTOMER, 0, 10, 2)));
        examples.put("single-partition", input(hash(KeyField.DAY, 1), point("by-customer", KeyField.CUSTOMER, 7, 4),
                scan("all-days", KeyField.DAY, 0, MAX_KEY, 2), insert("new-day", "order-13", 5, 400)));
        examples.put("idle-epoch-tie", input(DAY_HASH, reshard("to-ranges", DAY_RANGES),
                point("early", KeyField.DAY, 50, 5), point("middle", KeyField.DAY, 150, 5)));
        for (var example : examples.entrySet()) {
            var input = example.getValue();
            var result = simulator.run(input);
            assertThat(mapper.readValue(mapper.writeValueAsBytes(input), PartitioningInput.class)).isEqualTo(input);
            assertThat(mapper.readValue(mapper.writeValueAsBytes(result), PartitioningResult.class)).isEqualTo(result);
            assertThat(mapper.writeValueAsBytes(simulator.run(input))).isEqualTo(mapper.writeValueAsBytes(result));
            for (var kind : new String[]{"input", "result"}) {
                byte[] actual = mapper.writeValueAsBytes(kind.equals("input") ? input : result);
                var path = Path.of("../contracts/examples/partitioning-" + example.getKey() + "-" + kind + ".json");
                if (Boolean.getBoolean("hld.writePartitioningGoldens")) Files.write(path, actual);
                assertThat(path).exists();
                assertThat(mapper.readTree(Files.readAllBytes(path))).as(example.getKey() + " " + kind)
                        .isEqualTo(mapper.readTree(actual));
            }
        }
    }
}
