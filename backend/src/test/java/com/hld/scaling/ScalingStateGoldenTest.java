package com.hld.scaling;

import static com.hld.scaling.ScalingStateInput.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.ObjectMapper;

/** Explicit authoring for this model only; ordinary checks never repair replay evidence. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class ScalingStateGoldenTest {
    @Autowired ObjectMapper mapper;

    @Test void configuredJavaPairsCompareWithoutWritingUnlessAuthoringWasExplicitlyRequested() throws Exception {
        var simulator = new ScalingStateSimulator();
        assertThat(ScalingStatePresets.all()).hasSize(9);
        var examples = new LinkedHashMap<String, ScalingStateInput>();
        ScalingStatePresets.all().forEach(preset -> examples.put(preset.id(), preset.input()));
        examples.put("zero-web-queue", input(Placement.REQUEST_INPUT, List.of(new Node("a", 1, 0)),
                List.of(new Request("r1", 0, 100, null, Theme.BLUE), new Request("r2", 0, 100, null, Theme.BLUE)),
                List.of(), List.of()));
        examples.put("recovery-arrival", input(Placement.REQUEST_INPUT, List.of(new Node("a", 1, 0)),
                List.of(new Request("r1", 0, 10, null, Theme.BLUE), new Request("r2", 20, 10, null, Theme.BLUE)),
                List.of(new NodeFailure("loss", "a", 0, 20)), List.of()));
        examples.put("orphan-running", input(Placement.EXTERNAL, List.of(new Node("a", 1, 12)),
                List.of(new Request("r1", 0, 10, "s", null)),
                List.of(new NodeFailure("loss", "a", 50, 200)), List.of(new Session("s", Theme.BLUE, STORE_ID))));
        examples.put("orphan-queued-missing", input(Placement.EXTERNAL,
                List.of(new Node("a", 1, 12), new Node("b", 1, 12)),
                List.of(new Request("r1", 0, 10, "s", null), new Request("r2", 0, 10, "s", null)),
                List.of(new NodeFailure("loss", "b", 50, 200)), List.of()));
        for (var example : examples.entrySet()) {
            var input = example.getValue();
            var result = simulator.run(input);
            assertThat(mapper.readValue(mapper.writeValueAsBytes(input), ScalingStateInput.class)).isEqualTo(input);
            assertThat(mapper.readValue(mapper.writeValueAsBytes(result), ScalingStateResult.class)).isEqualTo(result);
            assertThat(mapper.writeValueAsBytes(simulator.run(input))).isEqualTo(mapper.writeValueAsBytes(result));
            for (var kind : new String[]{"input", "result"}) {
                byte[] actual = mapper.writeValueAsBytes(kind.equals("input") ? input : result);
                var path = Path.of("../contracts/examples/scaling-state-" + example.getKey() + "-" + kind + ".json");
                if (Boolean.getBoolean("hld.writeScalingStateGoldens")) Files.write(path, actual);
                assertThat(path).exists();
                assertThat(mapper.readTree(Files.readAllBytes(path))).as(example.getKey() + " " + kind)
                        .isEqualTo(mapper.readTree(actual));
            }
        }
    }

    private ScalingStateInput input(Placement placement, List<Node> nodes, List<Request> requests,
            List<NodeFailure> failures, List<Session> sessions) {
        return new ScalingStateInput(SCHEMA_VERSION, MODEL_VERSION, placement, Routing.ROUND_ROBIN,
                nodes, sessions, placement == Placement.EXTERNAL ? new Store(1, 12, 100) : null,
                requests, failures, List.of());
    }
}
