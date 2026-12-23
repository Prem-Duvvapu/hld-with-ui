# Replication: implementation handoff

## Learning outcome and source scope

A second copy can help reads and recovery, but a successful write response and a fresh read
are different promises. Start with one leader and one follower. Predict the visible value,
inspect the actual prefix held by each node, and explain the latency/availability cost of
waiting for a stronger acknowledgment condition.

Primary coverage reference: Alex Xu, System Design Interview Volume 1, Chapter 1 database
replication discussion, one-based PDF pages 12–14 in the owner-linked 269-page edition. Those pages
were actually consulted on2026-12-21. They motivate read/write placement and caution that a
promoted copy may lag. No whole Chapter 6, Volume 2 or consensus review is claimed.
Precise mechanism review: PostgreSQL 19 section 26.2.8 (Synchronous Replication) and
section 19.5.1 (`synchronous_commit`). Only the read-your-writes introductory paragraph
was seen; no full review of that section is claimed:

- https://www.postgresql.org/docs/19/warm-standby.html#SYNCHRONOUS-REPLICATION
- https://www.postgresql.org/docs/19/runtime-config-wal.html#GUC-SYNCHRONOUS-COMMIT

These distinguish replicated receipt, durable flush and query visibility. The educational
model below has logical in-memory copies and application only; it implements none of those
PostgreSQL durability settings. All examples, names and diagrams must be original.

## Bounded model

Canonical future topic ID `replication`, prerequisite `data-access-models`. Schema 1.0 and
model 1.0.0 are separate from every existing model. The foundation remains unregistered until
strict contracts/API and a real renderer exist.

Two fixed logical nodes: `leader` and `replica`. All writes set one small integer value.
The active leader appends/applies immediately. A follower holds a received contiguous prefix
and a separately applied prefix. Original write identities, origin epoch and prefix position
remain inspectable after failure; position alone is never a globally unique operation ID.

An input contains at most 32 authored actions, at most 12 writes, nondecreasing integer virtual
timestamps 0–10,000 ms and an initial value 0–100. Equal times execute in input order. Actions:

- WRITE: unique write ID/value. No leader rejects the write without appending.
- TRANSFER: copy the active original leader's prefix through a named accepted write.
- APPLY: apply an already received prefix through a named write.
- READ: inspect a named node's actual applied prefix; an unavailable node cannot answer.
- LOSE_LEADER / LOSE_REPLICA: permanently make that original node unavailable in this run.
- PROMOTE: only after the original leader is unavailable, promote an available replica and
  replay its received prefix before it serves as leader. This is an explicit authored policy,
  not election, fencing, consensus, automatic candidate selection or a real failover tool.

Only one promotion is supported. The old leader never rejoins. After promotion, writes may
append to the new leader's surviving prefix in epoch 2; no remaining follower exists.
TRANSFER/APPLY then reject rather than manufacturing replication. No hidden catch-up,
rollback, reconnection, retry, cancellation or durability mechanism is implied.

Three logical acknowledgment policies:

1. LOCAL: acknowledge accepted leader work immediately.
2. REPLICA_RECEIVED: wait until this write is in the available follower's received prefix.
3. REPLICA_APPLIED: wait until it is in that follower's applied prefix.

These are teaching conditions, not database product configuration names. Waiting can remain
unfinished at the end of the finite action list. Loss of the accepting leader turns its
unacknowledged writes into caller uncertainty; it does not prove they never took effect.
An acknowledged write can still be absent from the promoted prefix. Report original receipts,
current logical copies and missing-on-promotion evidence separately. A read with no active
leader has no comparable leader freshness reference; do not label it fresh automatically.

Reject malformed shape, versions, bounds, unknown IDs and invalid field applicability before
execution. Well-shaped actions whose temporal precondition is false produce explicit rejected
outcomes while leaving data prefixes unchanged; caller/read observations still record the
rejection. Prefix copy/apply never shrinks state. Snapshots, inputs and
results own their collections; all state is run-local. No random choice is used.

## Contributions and gates

1. HLD-22A: pure Java input/validator/result/engine and original presets; exact prefix,
   acknowledgment, uncertainty, explicit failover, immutability, replay, isolation and maximum
   bounds tests. No catalog/API/UI capability claimed by the foundation.
2. HLD-22B: closed standalone schemas, actual configured-Java pairs and negative structural
   fixtures; ordinary verification compares without rewriting. Preserve all prior goldens.
   Implemented in [HLD-22B](work-items/HLD-22B.md): nine presets plus `equal-time-loss-copy`,
   `early-rejections`, `no-leader-reads` and `promoted-wait-then-loss` contract fixtures.
3. HLD-22C: strict descriptor/run transport, resource guards and generated compatibility;
   register one direct draft only when editable Playground/Study/Practice genuinely work.
   Implemented in [HLD-22C](work-items/HLD-22C.md): HTTP 1.18.0, `/draft/topics/replication`,
   nine presets with prediction prompts, an original lesson and eight Practice questions.
4. HLD-22D: eight semantic Guided checkpoints, inspectable Architecture and three original
   manual sequences with complete Java-verified state and text equivalents.
5. Technical UI/accessibility/zoom checks, human teach-back/screen-reader, hosted artifact
   freshness and prerequisite/publication review remain distinct gates.

## Required scenario evidence

- Local acknowledgment then follower read before transfer: old value observed.
- Copy received but not applied: receipt can exist while follower reads remain old.
- Apply before acknowledgment under REPLICA_APPLIED: wait ends only at actual application.
- Local acknowledgment then leader loss before transfer: promoted prefix omits the write.
- Received prefix then leader loss: promotion replays it by the declared promotion policy.
- Leader loss before acknowledgment: caller remains uncertain even when promotion retains it.
- Replica loss: stronger policies can remain waiting; no fallback is invented.
- Stale promotion then a new epoch 2 write: original missing receipt stays in audit evidence.
- Equal-time action order: change copy/loss order and observe different retained evidence.

Check fresh/lagged reads, no-leader reads, early copy/apply/promotion rejection, duplicate
identity/bounds/null/field validation, no shrinking prefixes, independent runs, immutable
initial/earlier snapshots, and bounded actual serialization at the maximum input. Metrics
must come from Java and retain an explicit observation population.

The integrated Rate Limiter workshop follows this prerequisite's technical completion; its
publication also depends on the recorded prerequisite/release reviews. Chat, News Feed and
Booking retain their other canonical prerequisites and are not covered by this foundation.
