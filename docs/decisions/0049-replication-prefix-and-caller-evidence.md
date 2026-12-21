# 0049: Separate logical replication prefixes from caller evidence

## Context

The integrated Rate Limiter workshop needs learners to understand how an acknowledged state
change can be absent after promoting a lagging copy. Replication is also a prerequisite for
Chat. The existing local/external rate-limiter counters do not execute a replication protocol.

## Decision

Add a separate pure Java model with one original leader, one follower and a finite authored
history. The leader applies accepted integer assignments immediately. Explicit transfer and
application extend contiguous follower prefixes. Three response conditions compare local
acceptance, follower receipt and follower application. They represent logical in-memory
conditions; none implies disk durability or emulates a database setting.

Original node identities remain fixed. At most one explicitly authored promotion is permitted,
after original leader loss; it replays the received prefix before the new leader serves. The
old leader never rejoins. New epoch 2 writes can append, but there is no remaining follower.
No election, quorum, fencing, automatic recovery, real network or backup is claimed.

A write identity remains distinct from its epoch/prefix position, caller status and current
copy membership. Accepted but unacknowledged work becomes uncertain when its accepting leader
is lost. Promotion does not fabricate a caller response. Missing-on-promotion retains the
previously acknowledged identities absent from the surviving prefix even if a new write
later sets the same value. Unavailable historical copies remain labeled audit evidence.

Equal timestamps execute in input order. The complete program is structurally/relationally
validated before execution. Temporal precondition failures record rejected outcomes without
changing data prefixes. Input bounds are 32 actions, 12 writes,10,000 virtual milliseconds and
values0–100. No randomness, timers or shared mutable state is used. Completed means authored
program exhaustion; individual writes may remain waiting or uncertain.

## Alternatives

Calling every copied write durable would hide a physical guarantee the model does not have.
Conflating receipt with application would teach stale reads incorrectly. Modeling election
or quorum safety without its protocol would add false confidence. An immediately available
former leader would require conflict resolution/rejoin and remains outside this first model.

## Consequences and migration

Schema 1.0/model 1.0.0 belong to the new model only. The foundation is unregistered: no HTTP,
frontend route, catalog capability or publication follows from adding Java classes. Prior
models, versions and golden pairs remain unchanged. Subsequent contributions must supply
closed standalone contracts, strict API/resource compatibility, editable React snapshots,
original teaching and actual verification before advertising capabilities.

## Verification

[HLD-22A](../work-items/HLD-22A.md) records executed checks. The
[implementation handoff](../REPLICATION_IMPLEMENTATION_PLAN.md) retains remaining coverage,
sources, publication gates and the full concept's React/Java learning outcome.
