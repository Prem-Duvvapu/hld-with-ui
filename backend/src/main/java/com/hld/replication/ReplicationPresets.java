package com.hld.replication;

import static com.hld.replication.ReplicationInput.*;
import java.util.List;

/** Original teaching programs; all timing is an authored condition. */
public final class ReplicationPresets {
    private ReplicationPresets() {}
    public record Preset(String id, String title, ReplicationInput input) {}
    public static List<Preset> all() {
        return List.of(
            preset("local-stale-read", "A successful write can precede a fresh follower read", AckPolicy.LOCAL,
                    write("w1",0,7), read("read-before",5,NodeId.REPLICA), transfer("copy",10,"w1"), apply("apply",20,"w1"), read("read-after",25,NodeId.REPLICA)),
            preset("received-not-visible", "Received is not yet readable", AckPolicy.REPLICA_RECEIVED,
                    write("w1",0,7), transfer("copy",10,"w1"), read("read-before",15,NodeId.REPLICA), apply("apply",20,"w1"), read("read-after",25,NodeId.REPLICA)),
            preset("wait-for-apply", "Wait for actual application", AckPolicy.REPLICA_APPLIED,
                    write("w1",0,7), transfer("copy",10,"w1"), read("read-before",15,NodeId.REPLICA), apply("apply",20,"w1")),
            preset("local-ack-loss", "Acknowledgment can outlive the surviving prefix", AckPolicy.LOCAL,
                    write("w1",0,7), step("loss",5,Kind.LOSE_LEADER), step("promote",10,Kind.PROMOTE), read("read-new",15,NodeId.REPLICA)),
            preset("received-survives", "Promotion replays a received prefix", AckPolicy.REPLICA_RECEIVED,
                    write("w1",0,7), transfer("copy",5,"w1"), step("loss",10,Kind.LOSE_LEADER), step("promote",15,Kind.PROMOTE), read("read-new",20,NodeId.REPLICA)),
            preset("uncertain-retained", "An uncertain caller can have a retained effect", AckPolicy.REPLICA_APPLIED,
                    write("w1",0,7), transfer("copy",5,"w1"), step("loss",10,Kind.LOSE_LEADER), step("promote",15,Kind.PROMOTE), read("read-new",20,NodeId.REPLICA)),
            preset("replica-loss-waits", "A stronger response condition can remain unfinished", AckPolicy.REPLICA_RECEIVED,
                    step("replica-loss",0,Kind.LOSE_REPLICA), write("w1",5,7), transfer("copy",10,"w1"), read("read-leader",15,NodeId.LEADER)),
            preset("new-epoch-write", "A new write does not repair the old receipt", AckPolicy.LOCAL,
                    write("w1",0,7), step("loss",5,Kind.LOSE_LEADER), step("promote",10,Kind.PROMOTE), write("w2",15,9), read("read-new",20,NodeId.REPLICA)),
            preset("equal-time-copy-loss", "Input order decides equal-time copy and loss", AckPolicy.REPLICA_RECEIVED,
                    write("w1",0,7), transfer("copy",5,"w1"), step("loss",5,Kind.LOSE_LEADER), step("promote",10,Kind.PROMOTE)));
    }
    public static ReplicationInput input(AckPolicy policy, Action... actions) {
        return new ReplicationInput(SCHEMA_VERSION, MODEL_VERSION, policy, 0, List.of(actions));
    }
    private static Preset preset(String id, String title, AckPolicy policy, Action... actions) {
        return new Preset(id,title,input(policy,actions));
    }
    public static Action write(String id,int time,int value) { return new Action("write-"+id,time,Kind.WRITE,id,value,null,null); }
    public static Action read(String id,int time,NodeId target) { return new Action(id,time,Kind.READ,null,null,null,target); }
    public static Action transfer(String id,int time,String through) { return new Action(id,time,Kind.TRANSFER,null,null,through,null); }
    public static Action apply(String id,int time,String through) { return new Action(id,time,Kind.APPLY,null,null,through,null); }
    public static Action step(String id,int time,Kind kind) { return new Action(id,time,kind,null,null,null,null); }
}
