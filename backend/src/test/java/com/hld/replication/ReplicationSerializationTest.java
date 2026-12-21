package com.hld.replication;

import static com.hld.replication.ReplicationInput.*;
import static com.hld.replication.ReplicationPresets.*;
import static org.assertj.core.api.Assertions.*;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class ReplicationSerializationTest {
    @Autowired ObjectMapper mapper;
    @Test void configuredMapperRoundTripsAllOriginalProgramsAndResultsWithoutWritingFixtures() {
        for(var preset:all()) {
            var result=new ReplicationSimulator().run(preset.input());
            assertThat(mapper.readValue(mapper.writeValueAsBytes(preset.input()),ReplicationInput.class)).isEqualTo(preset.input());
            assertThat(mapper.readValue(mapper.writeValueAsBytes(result),ReplicationResult.class)).isEqualTo(result);
            assertThat(mapper.valueToTree(result).path("status").asString()).isEqualTo("completed");
        }
    }
    @Test void maximumProgramHasFiniteCompleteSnapshotsAndBoundedActualConfiguredBytes() {
        var actions=new ArrayList<Action>();
        for(int i=0;i<MAX_WRITES;i++) actions.add(write("w"+i,i,MAX_VALUE));
        actions.add(transfer("copy-all",12,"w11"));actions.add(apply("apply-all",13,"w11"));
        while(actions.size()<MAX_ACTIONS)actions.add(read("read-"+actions.size(),MAX_TIME_MS,NodeId.REPLICA));
        var result=new ReplicationSimulator().run(input(AckPolicy.REPLICA_APPLIED,actions.toArray(Action[]::new)));
        byte[] bytes=mapper.writeValueAsBytes(result);
        assertThat(bytes.length).isLessThan(2*1024*1024);
        assertThat(result.events()).hasSize(MAX_ACTIONS);
        assertThat(result.finalState().replica().applied()).hasSize(MAX_WRITES);
        assertThat(result.metrics().acknowledgedWrites()).isEqualTo(MAX_WRITES);
        assertThat(result.events().get(13).newlyAcknowledgedWriteIds()).hasSize(MAX_WRITES);
        System.out.printf("REPLICATION_SERIALIZATION actions=%d writes=%d inputBytes=%d resultBytes=%d%n",actions.size(),MAX_WRITES,mapper.writeValueAsBytes(result.input()).length,bytes.length);
    }
    @Test void simultaneousRunsOfTheSameSimulatorRemainExactlyIndependent() throws Exception {
        var simulator=new ReplicationSimulator();var presets=all();
        var expected=presets.stream().map(p->simulator.run(p.input())).toList();
        var executor=Executors.newFixedThreadPool(4);
        try {
            var tasks=new ArrayList<Callable<ReplicationResult>>();
            for(int i=0;i<36;i++) {var preset=presets.get(i%presets.size());tasks.add(()->simulator.run(preset.input()));}
            var futures=executor.invokeAll(tasks);
            for(int i=0;i<futures.size();i++)assertThat(futures.get(i).get(10,TimeUnit.SECONDS)).isEqualTo(expected.get(i%expected.size()));
        } finally {executor.shutdownNow();}
    }
    @Test void eachCompleteSnapshotPreservesPrefixAndReceiptInvariants() {
        for(var preset:all()) {
            var run=new ReplicationSimulator().run(preset.input());
            for(var event:run.events()) {
                var state=event.postState();
                for(var node:List.of(state.leader(),state.replica())) {
                    assertThat(node.received().subList(0,node.applied().size())).isEqualTo(node.applied());
                    for(int i=0;i<node.received().size();i++)assertThat(node.received().get(i).position()).isEqualTo(i+1);
                    assertThat(node.received()).extracting(ReplicationResult.Entry::writeId).doesNotHaveDuplicates();
                }
                for(var write:state.writes()) {
                    boolean acknowledged=write.callerStatus()==ReplicationResult.CallerStatus.ACKNOWLEDGED;
                    assertThat(write.acknowledgedAtMs()!=null).isEqualTo(acknowledged);
                    if(write.acceptedAtMs()!=null) {
                        assertThat(write.acceptedAtMs()).isLessThanOrEqualTo(state.timeMs());
                        assertThat(write.acceptingNode()).isNotNull();assertThat(write.epoch()).isNotNull();
                    }
                    if(acknowledged)assertThat(write.acknowledgedAtMs()).isBetween(write.acceptedAtMs(),state.timeMs());
                }
                if(state.activeLeader()!=null)assertThat(state.activeLeader()==NodeId.LEADER?state.leader().available():state.replica().available()).isTrue();
            }
        }
    }
}
