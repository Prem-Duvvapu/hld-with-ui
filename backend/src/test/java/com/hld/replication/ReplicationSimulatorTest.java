package com.hld.replication;

import static com.hld.replication.ReplicationInput.*;
import static com.hld.replication.ReplicationResult.*;
import static com.hld.replication.ReplicationPresets.*;
import static org.assertj.core.api.Assertions.*;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class ReplicationSimulatorTest {
    final ReplicationSimulator simulator = new ReplicationSimulator();
    ReplicationResult preset(String id) { return simulator.run(all().stream().filter(p -> p.id().equals(id)).findFirst().orElseThrow().input()); }
    Write only(State state) { return state.writes().get(0); }
    @Test void localAcknowledgmentDoesNotMakeAnUncopiedFollowerReadFresh() {
        var run=preset("local-stale-read");
        assertThat(only(run.events().get(0).postState()).acknowledgedAtMs()).isZero();
        assertThat(run.finalState().reads()).extracting(Read::value).containsExactly(0,7);
        assertThat(run.finalState().reads()).extracting(Read::freshness).containsExactly(Freshness.BEHIND_LEADER_PREFIX,Freshness.CURRENT_LEADER_PREFIX);
        assertThat(run.metrics().behindLeaderReads()).isEqualTo(1);
    }
    @Test void receivedAcknowledgmentAndAppliedVisibilityAreDifferentStates() {
        var run=preset("received-not-visible"); var copied=run.events().get(1).postState();
        assertThat(only(copied).acknowledgedAtMs()).isEqualTo(10);
        assertThat(copied.replica().received()).hasSize(1); assertThat(copied.replica().applied()).isEmpty();
        assertThat(copied.replica().visibleValue()).isZero();
        assertThat(run.finalState().reads()).extracting(Read::value).containsExactly(0,7);
    }
    @Test void waitingForApplicationEndsOnlyWhenThePrefixIsApplied() {
        var run=preset("wait-for-apply");
        assertThat(only(run.events().get(1).postState()).callerStatus()).isEqualTo(CallerStatus.WAITING);
        assertThat(only(run.finalState()).acknowledgedAtMs()).isEqualTo(20);
        assertThat(run.events().get(3).newlyAcknowledgedWriteIds()).containsExactly("w1");
    }
    @Test void stalePromotionSeparatesOriginalReceiptFromCurrentLogicalCopies() {
        var run=preset("local-ack-loss");
        assertThat(only(run.finalState()).callerStatus()).isEqualTo(CallerStatus.ACKNOWLEDGED);
        assertThat(run.metrics().acknowledgedMissingOnPromotion()).containsExactly("w1");
        assertThat(run.finalState().reads().get(0).value()).isZero();
        assertThat(run.finalState().leader().available()).isFalse();
        assertThat(run.finalState().leader().received()).extracting(Entry::writeId).containsExactly("w1");
        assertThat(run.finalState().replica().received()).isEmpty();
    }
    @Test void receivedPrefixSurvivesTheDeclaredPromotionReplay() {
        var run=preset("received-survives");
        assertThat(run.events().get(2).postState().replica().applied()).isEmpty();
        assertThat(run.finalState().replica().visibleValue()).isEqualTo(7);
        assertThat(run.finalState().acknowledgedMissingOnPromotion()).isEmpty();
        assertThat(only(run.finalState()).acknowledgedAtMs()).isEqualTo(5);
    }
    @Test void retainedEffectDoesNotResolveAnUncertainOriginalCaller() {
        var run=preset("uncertain-retained");
        assertThat(run.events().get(2).newlyUncertainWriteIds()).containsExactly("w1");
        assertThat(only(run.finalState()).callerStatus()).isEqualTo(CallerStatus.UNCERTAIN);
        assertThat(only(run.finalState()).acknowledgedAtMs()).isNull();
        assertThat(run.finalState().replica().visibleValue()).isEqualTo(7);
        assertThat(run.metrics().acknowledgedWrites()).isZero();
    }
    @Test void strongerConditionRemainsWaitingWithoutAFallbackOrInfiniteLoop() {
        var run=preset("replica-loss-waits");
        assertThat(only(run.finalState()).callerStatus()).isEqualTo(CallerStatus.WAITING);
        assertThat(run.events().get(2).outcome()).isEqualTo(Outcome.REJECTED);
        assertThat(run.finalState().timeMs()).isEqualTo(15);
        assertThat(run.finalState().reads().get(0).value()).isEqualTo(7);
    }
    @Test void newEpochCanReuseAPositionWithoutReusingAnOperationIdentity() {
        var run=preset("new-epoch-write");
        var old=run.finalState().leader().received().get(0); var current=run.finalState().replica().received().get(0);
        assertThat(old.position()).isEqualTo(current.position()); assertThat(old.epoch()).isEqualTo(1);
        assertThat(current.epoch()).isEqualTo(2); assertThat(current.writeId()).isEqualTo("w2");
        assertThat(run.finalState().acknowledgedMissingOnPromotion()).containsExactly("w1");
        assertThat(run.metrics().acknowledgedWrites()).isEqualTo(2);
    }
    @Test void equalTimeOrderingChangesWhatCanBeCopiedAndAcknowledged() {
        var before=preset("equal-time-copy-loss");
        var after=simulator.run(input(AckPolicy.REPLICA_RECEIVED,write("w1",0,7),step("loss",5,Kind.LOSE_LEADER),transfer("copy",5,"w1"),step("promote",10,Kind.PROMOTE)));
        assertThat(before.finalState().replica().visibleValue()).isEqualTo(7);
        assertThat(after.finalState().replica().visibleValue()).isZero();
        assertThat(only(after.finalState()).callerStatus()).isEqualTo(CallerStatus.UNCERTAIN);
        assertThat(after.events().get(2).outcome()).isEqualTo(Outcome.REJECTED);
    }
    @Test void temporalPreconditionsRejectWithoutInventingEffects() {
        var run=simulator.run(input(AckPolicy.LOCAL,transfer("early-copy",0,"w1"),apply("early-apply",0,"w1"),step("early-promote",0,Kind.PROMOTE),write("w1",1,7),step("loss",2,Kind.LOSE_LEADER),write("w2",3,9),read("no-reference",4,NodeId.REPLICA),read("offline",5,NodeId.LEADER)));
        assertThat(run.events().subList(0,3)).allMatch(e->e.outcome()==Outcome.REJECTED);
        assertThat(run.finalState().writes().get(1).callerStatus()).isEqualTo(CallerStatus.REJECTED);
        assertThat(run.finalState().reads()).extracting(Read::freshness).containsExactly(Freshness.NO_LEADER_REFERENCE,Freshness.UNAVAILABLE);
        assertThat(run.finalState().reads().get(1).value()).isNull();
    }
    @Test void repeatedPrefixesDoNotShrinkAndNoFollowerIsInventedAfterPromotion() {
        var run=simulator.run(input(AckPolicy.LOCAL,write("w1",0,1),write("w2",1,2),transfer("both",2,"w2"),apply("both-applied",3,"w2"),transfer("old",4,"w1"),apply("old-applied",5,"w1"),step("loss",6,Kind.LOSE_LEADER),step("promote",7,Kind.PROMOTE),transfer("no-follower",8,"w2")));
        assertThat(run.events().get(4).outcome()).isEqualTo(Outcome.NO_CHANGE);
        assertThat(run.events().get(5).outcome()).isEqualTo(Outcome.NO_CHANGE);
        assertThat(run.finalState().replica().applied()).hasSize(2);
        assertThat(run.events().get(8).outcome()).isEqualTo(Outcome.REJECTED);
    }
    @Test void snapshotsOwnCollectionsAndTheInputProgramCannotChangeAfterConstruction() {
        var actions=new ArrayList<>(List.of(write("w1",0,7),transfer("copy",1,"w1")));
        var input=new ReplicationInput(SCHEMA_VERSION,MODEL_VERSION,AckPolicy.LOCAL,0,actions); actions.clear();
        var run=simulator.run(input);
        assertThat(run.initialState().leader().received()).isEmpty();
        assertThat(run.events().get(0).postState().replica().received()).isEmpty();
        assertThat(run.finalState().replica().received()).hasSize(1);
        assertThatThrownBy(()->input.actions().clear()).isInstanceOf(UnsupportedOperationException.class);
        assertThatThrownBy(()->run.finalState().replica().received().clear()).isInstanceOf(UnsupportedOperationException.class);
        assertThatThrownBy(()->run.events().clear()).isInstanceOf(UnsupportedOperationException.class);
    }
    @Test void everyPresetReplaysAndReconcilesItsFinitePopulations() {
        assertThat(all()).hasSize(9);
        for(var preset:all()) {
            var first=simulator.run(preset.input()); assertThat(simulator.run(preset.input())).isEqualTo(first);
            assertThat(first.events()).hasSize(preset.input().actions().size());
            var m=first.metrics(); assertThat(m.authoredActions()).isEqualTo(m.executedActions()+m.rejectedActions()+m.noChangeActions());
            assertThat(m.authoredWrites()).isEqualTo(m.acknowledgedWrites()+m.waitingWrites()+m.uncertainWrites()+m.rejectedWrites());
        }
    }
    @Test void newLeaderLossAndStrongerPostPromotionWritesKeepTheirOwnCallerBoundaries() {
        for(var policy:List.of(AckPolicy.REPLICA_RECEIVED,AckPolicy.REPLICA_APPLIED)) {
            var run=simulator.run(input(policy,step("original-loss",0,Kind.LOSE_LEADER),step("promote",1,Kind.PROMOTE),write("w1",2,7),transfer("no-copy",3,"w1"),apply("no-apply",4,"w1"),step("new-leader-loss",5,Kind.LOSE_REPLICA),step("repeat-loss",6,Kind.LOSE_REPLICA),step("repeat-promotion",7,Kind.PROMOTE)));
            assertThat(only(run.events().get(2).postState()).callerStatus()).isEqualTo(CallerStatus.WAITING);
            assertThat(run.events().get(3).outcome()).isEqualTo(Outcome.REJECTED);
            assertThat(run.events().get(4).outcome()).isEqualTo(Outcome.REJECTED);
            assertThat(run.events().get(5).newlyUncertainWriteIds()).containsExactly("w1");
            assertThat(run.events().get(6).outcome()).isEqualTo(Outcome.NO_CHANGE);
            assertThat(run.events().get(7).outcome()).isEqualTo(Outcome.REJECTED);
            assertThat(run.finalState().activeLeader()).isNull();
            assertThat(only(run.finalState()).callerStatus()).isEqualTo(CallerStatus.UNCERTAIN);
        }
    }

}
