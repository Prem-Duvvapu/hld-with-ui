package com.hld.replication;

import static com.hld.replication.ReplicationInput.*;
import static com.hld.replication.ReplicationResult.*;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;

/** A finite authored history; every mutable object belongs to this invocation. */
public final class ReplicationSimulator {
    public static final String SIMULATION_ID = "replication";
    public static final List<String> ASSUMPTIONS = List.of(
            "Two logical nodes retain integer assignments in memory; no physical durability, database, backup or production timing is modeled.",
            "Completed means the finite authored program ended; writes can remain waiting or uncertain.",
            "Authored virtual timestamps execute in input order, including ties. Transfer and apply are explicit actions, not measured network delays.",
            "The leader appends/applies immediately. Transfer and apply extend contiguous received/applied prefixes without shrinking them.",
            "LOCAL, REPLICA_RECEIVED and REPLICA_APPLIED are logical response conditions, not named database configuration settings.",
            "Loss means permanent unavailability in this run; offline history remains inspectable but is not a serving or recoverable copy.",
            "Explicit promotion requires original leader loss, replays the follower's received prefix and creates epoch 2; no election, quorum, fencing or rejoin is implemented.",
            "After promotion no follower remains. Transfer/apply reject; new local writes work, while stronger acknowledgment conditions can remain waiting.",
            "Accepted writes without acknowledgments become uncertain when their accepting leader is lost. Promotion does not manufacture responses.",
            "Missing-on-promotion records previously acknowledged write identities absent from the promoted prefix, separately from current value and caller uncertainty.",
            "Reads have no comparable leader freshness reference while no leader is active. No retries, cancellation, autonomous catch-up or real network is modeled.");
    public ReplicationResult run(ReplicationInput input) {
        ReplicationValidator.validate(input);
        return new Execution(input).run();
    }
    private static final class Copy {
        final NodeId id; boolean available = true;
        final List<Entry> received = new ArrayList<>(), applied = new ArrayList<>();
        Copy(NodeId id) { this.id = id; }
    }
    private static final class Execution {
        final ReplicationInput input;
        final Copy leader = new Copy(NodeId.LEADER), replica = new Copy(NodeId.REPLICA);
        Copy active = leader;
        final LinkedHashMap<String, Write> writes = new LinkedHashMap<>();
        final List<Read> reads = new ArrayList<>(); final List<Event> events = new ArrayList<>();
        final List<String> missing = new ArrayList<>();
        int time, epoch = 1; boolean promoted;
        Execution(ReplicationInput input) {
            this.input = input;
            for (var action : input.actions()) if (action.kind() == Kind.WRITE)
                writes.put(action.writeId(), new Write(action.writeId(), action.value(), CallerStatus.NOT_STARTED,
                        null, null, null, null, null));
        }
        ReplicationResult run() {
            var initial = snapshot();
            for (var action : input.actions()) {
                time = action.timeMs(); var before = new LinkedHashMap<>(writes);
                var decision = execute(action);
                var acknowledgments = new ArrayList<String>(); var uncertain = new ArrayList<String>();
                for (var write : writes.values()) {
                    var prior = before.get(write.id());
                    if (write.callerStatus() == CallerStatus.ACKNOWLEDGED && prior.callerStatus() != CallerStatus.ACKNOWLEDGED) acknowledgments.add(write.id());
                    if (write.callerStatus() == CallerStatus.UNCERTAIN && prior.callerStatus() != CallerStatus.UNCERTAIN) uncertain.add(write.id());
                }
                events.add(new Event(events.size() + 1, action.id(), time, action.kind(), decision.outcome(),
                        decision.explanation(), acknowledgments, uncertain, snapshot()));
            }
            var metrics = new Metrics(events.size(), count(Outcome.EXECUTED), count(Outcome.REJECTED), count(Outcome.NO_CHANGE),
                    writes.size(), count(CallerStatus.ACKNOWLEDGED), count(CallerStatus.WAITING), count(CallerStatus.UNCERTAIN),
                    count(CallerStatus.REJECTED), (int) reads.stream().filter(r -> r.value() != null).count(),
                    (int) reads.stream().filter(r -> r.freshness() == Freshness.UNAVAILABLE).count(),
                    (int) reads.stream().filter(r -> r.freshness() == Freshness.BEHIND_LEADER_PREFIX).count(), missing);
            return new ReplicationResult(SCHEMA_VERSION, MODEL_VERSION, SIMULATION_ID, "completed", input, ASSUMPTIONS,
                    initial, events, snapshot(), metrics);
        }
        int count(Outcome value) { return (int) events.stream().filter(e -> e.outcome() == value).count(); }
        int count(CallerStatus value) { return (int) writes.values().stream().filter(w -> w.callerStatus() == value).count(); }
        record Decision(Outcome outcome, String explanation) {}
        Decision done(String text) { return new Decision(Outcome.EXECUTED, text); }
        Decision reject(String text) { return new Decision(Outcome.REJECTED, text); }
        Decision unchanged(String text) { return new Decision(Outcome.NO_CHANGE, text); }
        Decision execute(Action action) {
            return switch (action.kind()) {
                case WRITE -> write(action); case TRANSFER -> transfer(action); case APPLY -> apply(action);
                case READ -> read(action); case LOSE_LEADER -> lose(leader); case LOSE_REPLICA -> lose(replica);
                case PROMOTE -> promote();
            };
        }
        Decision write(Action action) {
            var old = writes.get(action.writeId());
            if (active == null) {
                writes.put(old.id(), new Write(old.id(), old.value(), CallerStatus.REJECTED, null, null, null, null, null));
                return reject("No active leader accepts " + old.id() + "; no effect was appended.");
            }
            var entry = new Entry(old.id(), epoch, active.received.size() + 1, old.value());
            active.received.add(entry); active.applied.add(entry);
            writes.put(old.id(), new Write(old.id(), old.value(), CallerStatus.WAITING, time, null, active.id, epoch, entry.position()));
            acknowledgeEligible();
            return done("Write " + old.id() + " sets " + old.value() + " on " + active.id + " in epoch " + epoch
                    + "; caller is " + writes.get(old.id()).callerStatus() + ".");
        }
        Decision transfer(Action action) {
            if (promoted || active != leader || !replica.available)
                return reject("Transfer requires the available original leader and its available follower; no copy was created.");
            int through = index(leader.received, action.throughWriteId());
            if (through < 0) return reject("The active leader has not accepted the named write; no prefix was transferred.");
            if (through < replica.received.size()) return unchanged("The follower already holds this prefix; it is not shortened.");
            replica.received.addAll(leader.received.subList(replica.received.size(), through + 1));
            acknowledgeEligible();
            return done("Follower received the prefix through " + action.throughWriteId() + "; visibility still follows its applied prefix.");
        }
        Decision apply(Action action) {
            if (promoted || !replica.available) return reject("No available unpromoted follower can apply this prefix.");
            int through = index(replica.received, action.throughWriteId());
            if (through < 0) return reject("The follower has not received the named write; nothing was applied.");
            if (through < replica.applied.size()) return unchanged("The follower already applied this prefix; it is not shortened.");
            replica.applied.addAll(replica.received.subList(replica.applied.size(), through + 1));
            acknowledgeEligible();
            return done("Follower applied through " + action.throughWriteId() + "; its visible value is " + visible(replica) + ".");
        }
        Decision read(Action action) {
            Copy node = action.target() == NodeId.LEADER ? leader : replica;
            Freshness freshness = !node.available ? Freshness.UNAVAILABLE : active == null ? Freshness.NO_LEADER_REFERENCE
                    : node.applied.equals(active.applied) ? Freshness.CURRENT_LEADER_PREFIX : Freshness.BEHIND_LEADER_PREFIX;
            reads.add(new Read(action.id(), time, node.id, node.available ? visible(node) : null,
                    node.available ? last(node.applied) : null, active == null ? null : last(active.applied), freshness));
            return node.available ? done("Read " + action.id() + " observes " + visible(node) + " from " + node.id + "; reference: " + freshness + ".")
                    : reject("The selected node is unavailable; no value was returned.");
        }
        Decision lose(Copy node) {
            if (!node.available) return unchanged("This node is already unavailable; no second loss is invented.");
            node.available = false;
            if (active == node) {
                active = null;
                for (var old : new ArrayList<>(writes.values())) if (old.callerStatus() == CallerStatus.WAITING && old.acceptingNode() == node.id)
                    writes.put(old.id(), withStatus(old, CallerStatus.UNCERTAIN, null));
            }
            return done("Node " + node.id + " is permanently unavailable. Offline history is audit evidence, not a serving copy.");
        }
        Decision promote() {
            if (promoted || leader.available || active != null || !replica.available)
                return reject("Promotion requires original leader loss, an available follower and no prior promotion; no election was performed.");
            replica.applied.clear(); replica.applied.addAll(replica.received);
            promoted = true; epoch = 2; active = replica;
            for (var write : writes.values()) if (write.callerStatus() == CallerStatus.ACKNOWLEDGED && index(replica.received, write.id()) < 0) missing.add(write.id());
            return done("Authored promotion replayed the received prefix. Previously acknowledged writes absent here: " + missing
                    + ". Uncertain original callers receive no invented response.");
        }
        void acknowledgeEligible() {
            for (var old : new ArrayList<>(writes.values())) {
                if (old.callerStatus() != CallerStatus.WAITING || active == null || old.acceptingNode() != active.id) continue;
                boolean eligible = switch (input.ackPolicy()) {
                    case LOCAL -> true;
                    case REPLICA_RECEIVED -> !promoted && replica.available && index(replica.received, old.id()) >= 0;
                    case REPLICA_APPLIED -> !promoted && replica.available && index(replica.applied, old.id()) >= 0;
                };
                if (eligible) writes.put(old.id(), withStatus(old, CallerStatus.ACKNOWLEDGED, time));
            }
        }
        Write withStatus(Write old, CallerStatus status, Integer ackTime) {
            return new Write(old.id(), old.value(), status, old.acceptedAtMs(), ackTime, old.acceptingNode(), old.epoch(), old.position());
        }
        int index(List<Entry> entries, String id) {
            for (int i = 0; i < entries.size(); i++) if (entries.get(i).writeId().equals(id)) return i;
            return -1;
        }
        String last(List<Entry> entries) { return entries.isEmpty() ? null : entries.get(entries.size() - 1).writeId(); }
        int visible(Copy node) { return node.applied.isEmpty() ? input.initialValue() : node.applied.get(node.applied.size() - 1).value(); }
        Node node(Copy copy) { return new Node(copy.id, copy.available, copy.received, copy.applied, visible(copy)); }
        State snapshot() { return new State(time, active == null ? null : active.id, epoch, promoted,
                node(leader), node(replica), new ArrayList<>(writes.values()), reads, missing); }
    }
}
