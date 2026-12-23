# Replication

A user saves a new value and the API answers "saved". A moment later another request reads
from a second copy and still sees the old value. Nothing crashed. Learn to separate the
promise in a write response from the freshness of a later read, and decide what a caller
should wait for before hearing success.

This direct draft uses one logical leader, one logical follower and one small integer value.
Use Playground to edit an authored action list and replay exact Java snapshots. Study and
Practice help you explain the evidence. Guided offers eight prediction checkpoints, each
revealing one actual Java action and its snapshot. Architecture and sequence views are not
available yet. Human, hosted and publication review remain pending.

## Learning outcomes

- Predict the value a follower read returns from its applied prefix, not from the write response.
- Distinguish a received prefix from an applied prefix and explain why only the second is readable.
- Compare three acknowledgment conditions by when the caller hears success and what that success guarantees.
- Diagnose an acknowledged write that is missing after an explicit promotion of a lagging follower.
- Separate a caller left uncertain by leader loss from whether the write's effect survived.

## Explain it simply

The leader keeps a numbered list of changes. A follower copies that list in two steps: it
first **receives** a stretch of the list, then **applies** it so reads can see it. A read
on the follower shows the last change it has applied, whatever the leader already holds.

The write response is a separate decision. The service can answer as soon as the leader
has the change, after the follower has received it, or after the follower has applied it.
Waiting longer makes the answer slower and dependent on the follower; answering sooner
means a later follower read, or a promotion after leader loss, may not reflect the answer.

**Predict first:** With local acknowledgment, a write of 7 succeeds at 0 ms. A follower read
at 5 ms happens before any copy. What does it return? Run `local-stale-read` and check.

## Prerequisites

Use Data Models & Access Patterns for what a read and a write touch. Here, every action and
timestamp is authored; transfer and apply are explicit steps, not measured network delays.
No database product, disk flush, backup or production latency is modeled.

## Mental model

Each copy holds two **prefixes** of the leader's ordered change list:

| Prefix   | Meaning                                                    | Who can observe it   |
| -------- | ---------------------------------------------------------- | -------------------- |
| Received | Changes this copy holds, in order, starting from the first | Promotion replays it |
| Applied  | Changes reflected in this copy's visible value             | Reads                |

The applied prefix is always a starting part of the received prefix. Neither shrinks.

Each write also has an **original caller**. Its status is separate from any copy:
`WAITING` (accepted, no answer yet), `ACKNOWLEDGED` (answered success), `UNCERTAIN` (the
accepting leader was lost before answering), or `REJECTED` (no leader accepted it).

Architecture in text: the caller sends writes to the leader. The leader appends and applies
immediately. A TRANSFER action copies the leader's prefix through a named write into the
follower's received prefix. An APPLY action moves the follower's applied prefix forward
through an already received write. Reads go to the node the action names.

## How it works

1. **WRITE** appends a change at the next position of the active leader in the current
   epoch and applies it there. If no leader is active, the write is rejected and nothing is appended.
2. **TRANSFER** copies the original leader's prefix through the named write. It is rejected
   if the leader has not accepted that write, if either node is lost, or after promotion.
3. **APPLY** advances the follower's applied prefix through a write it has received.
4. **READ** returns the named node's visible value. It also labels freshness: the node's
   applied prefix equals the active leader's (current), is shorter (behind), or there is no
   active leader to compare with (no reference). An unavailable node returns nothing.
5. **LOSE_LEADER / LOSE_REPLICA** permanently removes a node. Writes still waiting for an
   answer from the lost leader become uncertain; that does not mean they took no effect.
6. **PROMOTE** is an explicit, one-time action after the original leader is lost. The
   follower replays its received prefix into its applied prefix and becomes leader in epoch 2.
   Previously acknowledged writes it never received are recorded as missing on promotion.

The acknowledgment condition decides when a waiting write becomes acknowledged:

| Condition        | Caller hears success when | A later follower read        | After leader loss and promotion   |
| ---------------- | ------------------------- | ---------------------------- | --------------------------------- |
| LOCAL            | The leader accepts it     | Can still be old             | Acknowledged write can be missing |
| REPLICA_RECEIVED | The follower received it  | Can still be old until apply | Promotion replays it              |
| REPLICA_APPLIED  | The follower applied it   | Shows it once acknowledged   | Promotion keeps it                |

Workload assumption for the table: one leader, one follower, one promotion at most, and no
other copies. Stronger conditions depend on the follower: if it is lost, waiting writes can
remain waiting until the authored action list ends. No fallback to a weaker condition exists.

## Worked example

Inputs: initial value 0, condition `REPLICA_RECEIVED`, actions `write w1=7 @0`, `copy @10`,
`read follower @15`, `apply @20`, `read follower @25` (preset `received-not-visible`).

| Time  | Action           | Leader received/applied | Follower received/applied | Caller                | Follower value |
| ----- | ---------------- | ----------------------- | ------------------------- | --------------------- | -------------- |
| 0 ms  | write w1         | 1 / 1                   | 0 / 0                     | WAITING               | 0              |
| 10 ms | copy through w1  | 1 / 1                   | 1 / 0                     | ACKNOWLEDGED at 10 ms | 0              |
| 15 ms | read follower    | 1 / 1                   | 1 / 0                     | ACKNOWLEDGED          | 0, behind      |
| 20 ms | apply through w1 | 1 / 1                   | 1 / 1                     | ACKNOWLEDGED          | 7              |
| 25 ms | read follower    | 1 / 1                   | 1 / 1                     | ACKNOWLEDGED          | 7, current     |

The caller heard success at 10 ms, but a follower read at 15 ms still returned 0. Under
`REPLICA_APPLIED` the same actions acknowledge only at 20 ms (`wait-for-apply`).

A tempting but wrong reading: "the caller was acknowledged, so every read now sees 7." The
response promised receipt, not visibility. Freshness comes from the applied prefix of the
node you read.

## Explore in the playground

Choose a preset, read its prediction question, and run it. Edit the acknowledgment
condition, initial value or any action, then run again. Every snapshot shown comes from the
Java result; the page never computes outcomes itself. Step through the initial state and
each post-action snapshot to see both prefixes, every caller's status, and each read.

Try these changes:

- In `local-ack-loss`, change the condition to `REPLICA_RECEIVED`. The write now waits, so
  leader loss makes the caller uncertain instead of creating a missing acknowledged write.
- In `equal-time-copy-loss`, swap the copy and the loss at 5 ms. The copy is rejected, so
  promotion has nothing to replay.
- **Transfer exercise:** build your own program with two writes, copy only the first, lose
  the leader and promote. Which write is missing, and which caller statuses explain why?

## Failures and tradeoffs

- **Acknowledged then lost.** With LOCAL, a write acknowledged before any copy is absent
  after promotion (`local-ack-loss`, `new-epoch-write`). Detection: the missing-on-promotion
  list. Mitigation: wait for receipt, accepting slower answers. Residual limit: receipt in
  this model is a logical copy, not a durable disk write.
- **Retained but unanswered.** Under REPLICA_APPLIED, a received write whose leader is lost
  before apply leaves the caller uncertain even though promotion retains 7 (`uncertain-retained`).
  A client that blindly retries could apply the change twice; see Idempotency.
- **Follower lost.** Stronger conditions keep waiting with no answer (`replica-loss-waits`).
  The leader still serves 7. Choosing to fall back to LOCAL is a policy decision this model
  does not make for you.
- **Equal-time order.** Actions with the same timestamp run in input order; reordering copy
  and loss changes what survives.

Alternatives: read your own writes from the leader when freshness matters, or wait for
application before answering when a later follower read must see the change. Both cost
leader load or latency. Choose LOCAL only when losing a recent acknowledged change is acceptable.

## In a real project

Databases expose settings that wait for different points, such as receipt, durable flush
or visibility on a standby. Read the product's own documentation for the exact guarantee of
each setting; names here are teaching conditions, not product configuration. Monitor
follower lag, decide which reads may tolerate it, and plan how promotion is triggered and
what happens to callers left without an answer. Real failover tools also need election,
fencing and rejoin rules, which this model does not implement.

## Interview practice

Two-minute answer scaffold:

1. Requirement: which reads must see a user's own write, and how much recent loss is acceptable.
2. Baseline: one leader, one follower, reads split by freshness need.
3. Promise: choose the acknowledgment condition and state what it guarantees and costs.
4. Failure: leader loss with a lagging follower; name what is missing and who is uncertain.
5. Follow-up: what changes with a second follower, or if the follower is lost?

## Teach it back

Explain to a teammate, using one preset: why did the caller hear success while a follower
read returned the old value? Name the prefix that decides the read and the condition that
decided the response. Then explain why an uncertain caller is not proof that the write failed.

## Further reading

The source list records exactly what was consulted: Alex Xu's Volume 1 database replication
pages motivate read/write placement and lagging promotion; PostgreSQL's synchronous
replication and `synchronous_commit` documentation distinguish receipt, flush and
visibility. This model emulates none of those product settings.
