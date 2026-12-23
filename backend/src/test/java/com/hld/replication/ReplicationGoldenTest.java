package com.hld.replication;

import static com.hld.replication.ReplicationInput.*;
import static com.hld.replication.ReplicationPresets.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.ObjectMapper;

/** Explicit authoring for this model only; ordinary checks never repair replay evidence. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class ReplicationGoldenTest {
    @Autowired ObjectMapper mapper;

    /** Contract-only programs beyond the nine canonical presets; they are not public presets. */
    static Map<String, ReplicationInput> examples() {
        var examples = new LinkedHashMap<String, ReplicationInput>();
        all().forEach(preset -> examples.put(preset.id(), preset.input()));
        examples.put("equal-time-loss-copy", input(AckPolicy.REPLICA_RECEIVED,
                write("w1", 0, 7), step("loss", 5, Kind.LOSE_LEADER), transfer("copy", 5, "w1"),
                step("promote", 10, Kind.PROMOTE), read("read-new", 15, NodeId.REPLICA)));
        examples.put("early-rejections", input(AckPolicy.LOCAL,
                transfer("copy-early", 0, "w1"), apply("apply-early", 0, "w1"),
                step("promote-early", 0, Kind.PROMOTE), write("w1", 5, 7), transfer("copy", 10, "w1"),
                transfer("copy-again", 10, "w1"), apply("apply", 15, "w1"), apply("apply-again", 15, "w1"),
                read("read-leader", 20, NodeId.LEADER)));
        examples.put("no-leader-reads", input(AckPolicy.LOCAL,
                write("w1", 0, 7), transfer("copy", 5, "w1"), step("loss", 10, Kind.LOSE_LEADER),
                read("read-follower", 15, NodeId.REPLICA), read("read-old-leader", 15, NodeId.LEADER),
                step("loss-again", 20, Kind.LOSE_LEADER), write("w2", 25, 9), step("promote", 30, Kind.PROMOTE),
                step("promote-again", 35, Kind.PROMOTE), transfer("copy-after", 40, "w1"),
                apply("apply-after", 40, "w1"), read("read-promoted", 45, NodeId.REPLICA)));
        examples.put("promoted-wait-then-loss", input(AckPolicy.REPLICA_APPLIED,
                write("w1", 0, 7), transfer("copy", 5, "w1"), apply("apply", 10, "w1"),
                step("loss", 15, Kind.LOSE_LEADER), step("promote", 20, Kind.PROMOTE), write("w2", 25, 9),
                read("read-promoted", 30, NodeId.REPLICA), step("promoted-loss", 35, Kind.LOSE_REPLICA),
                write("w3", 40, 11), read("read-none", 45, NodeId.REPLICA)));
        return examples;
    }

    @Test void configuredJavaPairsCompareWithoutWritingUnlessAuthoringWasExplicitlyRequested() throws Exception {
        var simulator = new ReplicationSimulator();
        assertThat(all()).hasSize(9);
        var examples = examples();
        assertThat(examples).hasSize(13);
        for (var example : examples.entrySet()) {
            var input = example.getValue();
            var result = simulator.run(input);
            assertThat(mapper.readValue(mapper.writeValueAsBytes(input), ReplicationInput.class)).isEqualTo(input);
            assertThat(mapper.readValue(mapper.writeValueAsBytes(result), ReplicationResult.class)).isEqualTo(result);
            assertThat(mapper.writeValueAsBytes(simulator.run(input))).isEqualTo(mapper.writeValueAsBytes(result));
            for (var kind : new String[]{"input", "result"}) {
                byte[] actual = mapper.writeValueAsBytes(kind.equals("input") ? input : result);
                var path = Path.of("../contracts/examples/replication-" + example.getKey() + "-" + kind + ".json");
                if (Boolean.getBoolean("hld.writeReplicationGoldens")) Files.write(path, actual);
                assertThat(path).exists();
                assertThat(mapper.readTree(Files.readAllBytes(path))).as(example.getKey() + " " + kind)
                        .isEqualTo(mapper.readTree(actual));
            }
        }
    }
}
