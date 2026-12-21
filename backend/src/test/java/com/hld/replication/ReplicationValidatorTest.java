package com.hld.replication;

import static com.hld.replication.ReplicationInput.*;
import static com.hld.replication.ReplicationPresets.*;
import static org.assertj.core.api.Assertions.*;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class ReplicationValidatorTest {
    void reject(ReplicationInput input) { assertThatIllegalArgumentException().isThrownBy(()->ReplicationValidator.validate(input)); }
    ReplicationInput program(List<Action> actions) { return new ReplicationInput(SCHEMA_VERSION,MODEL_VERSION,AckPolicy.LOCAL,0,actions); }
    @Test void malformedVersionsNullsAndBoundsFailBeforeExecution() {
        reject(null);
        for(String version:Arrays.asList(null,"","1.1","1.0.0")) reject(new ReplicationInput(version,MODEL_VERSION,AckPolicy.LOCAL,0,List.of(write("w1",0,1))));
        for(String version:Arrays.asList(null,"","1.0","2.0.0")) reject(new ReplicationInput(SCHEMA_VERSION,version,AckPolicy.LOCAL,0,List.of(write("w1",0,1))));
        reject(new ReplicationInput(SCHEMA_VERSION,MODEL_VERSION,null,0,List.of(write("w1",0,1))));
        for(Integer initial:Arrays.asList(null,-1,101,Integer.MAX_VALUE)) reject(new ReplicationInput(SCHEMA_VERSION,MODEL_VERSION,AckPolicy.LOCAL,initial,List.of(write("w1",0,1))));
        reject(program(null)); reject(program(List.of())); reject(program(Arrays.asList((Action)null)));
        var tooMany=new ArrayList<Action>(); for(int i=0;i<33;i++)tooMany.add(read("read-"+i,i,NodeId.LEADER)); reject(program(tooMany));
        var writes=new ArrayList<Action>(); for(int i=0;i<13;i++)writes.add(write("w"+i,i,1)); reject(program(writes));
    }
    @Test void identitiesCannotBeNullMalformedDuplicatedOrUnresolved() {
        for(String id:Arrays.asList(null,"","A","1a","a\n"," a","a ","é","a".repeat(33))) {
            reject(program(List.of(new Action(id,0,Kind.READ,null,null,null,NodeId.LEADER))));
            reject(program(List.of(new Action("write",0,Kind.WRITE,id,1,null,null))));
            reject(program(List.of(write("w1",0,1),new Action("transfer",1,Kind.TRANSFER,null,null,id,null))));
        }
        reject(program(List.of(read("duplicate",0,NodeId.LEADER),read("duplicate",1,NodeId.LEADER))));
        reject(program(List.of(write("w1",0,1),new Action("second",1,Kind.WRITE,"w1",2,null,null))));
        reject(program(List.of(transfer("unknown",0,"missing"),write("w1",1,1))));
        assertThatCode(()->ReplicationValidator.validate(program(List.of(new Action("a".repeat(32),0,Kind.READ,null,null,null,NodeId.LEADER))))).doesNotThrowAnyException();
    }
    @Test void timestampsValuesKindsAndFieldApplicabilityAreClosed() {
        for(Integer time:Arrays.asList(null,-1,10001,Integer.MAX_VALUE)) reject(program(List.of(new Action("read",time,Kind.READ,null,null,null,NodeId.LEADER))));
        reject(program(List.of(read("later",2,NodeId.LEADER),read("earlier",1,NodeId.LEADER))));
        for(Integer value:Arrays.asList(null,-1,101,Integer.MAX_VALUE)) reject(program(List.of(new Action("write",0,Kind.WRITE,"w1",value,null,null))));
        reject(program(List.of(new Action("unknown",0,null,null,null,null,null))));
        for(Kind kind:Kind.values()) {
            Action valid=switch(kind) {
                case WRITE -> write("w1",0,1); case READ -> read("read",0,NodeId.LEADER);
                case TRANSFER -> transfer("copy",0,"w1"); case APPLY -> apply("apply",0,"w1");
                default -> step("step",0,kind);
            };
            if(kind!=Kind.WRITE) reject(program(List.of(new Action(valid.id(),0,kind,"w1",1,valid.throughWriteId(),valid.target()))));
            if(kind!=Kind.TRANSFER && kind!=Kind.APPLY) reject(program(List.of(new Action(valid.id(),0,kind,valid.writeId(),valid.value(),"w1",valid.target()))));
            if(kind!=Kind.READ) reject(program(List.of(new Action(valid.id(),0,kind,valid.writeId(),valid.value(),valid.throughWriteId(),NodeId.LEADER))));
        }
        reject(program(List.of(new Action("read",0,Kind.READ,null,null,null,null))));
    }
}
