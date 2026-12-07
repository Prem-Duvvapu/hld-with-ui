# 0044 — Separate notification work authority from send uncertainty

## Context

The draft Notification API/Data contract accepts related records locally but leaves a crash
gap before broker publication. A missing provider response also leaves an external effect
uncertain. Treating a broker ACK, lease expiry or local idempotency receipt as proof of a
provider outcome would teach a false guarantee.

## Decision

Author the Baseline/Flows case as a conditional persisted work-list design. Accepted Intent
rows remain the source of work; the optional broker carries advisory wake-up references.
Bounded store scans with revisits can recover missing hints while workers recheck current
records. A publish reply or hint ACK never deletes the authoritative work obligation.

A known successful local `BEGIN_SEND` decision checks current Intent/ownership, preference
eligibility/version and no authorized unresolved attempt, then records a stable Attempt and
send marker before an external call. These are requirements of the proposed real store,
not capabilities implemented by this learning app or proved by the existing Java models.
A stale preparation claim must fail this current-state decision. No cached/hint-only path
may authorize sending.

After the marker, the call may have happened. Hold an unknown attempt by default instead of
creating another send on lease expiry or redelivery. This can omit a send after a crash
between marker and call. A local fence cannot make an unrelated provider reject a paused
worker's later call. Explicit provider-supported evidence or a product risk decision is
needed for further action; a status lookup returning not-found now is not universal proof.
Disable implicit effectful transport retries in this unprotected proposed baseline.

Preference eligibility is decided locally at `BEGIN_SEND`. A later opt-out cannot revoke
that decision, and an authorized call may start or finish afterward. Append late evidence
to its original Attempt; guard current-summary updates and never borrow old evidence for
another attempt. Keep the original intake receipt separate from current status.

## Alternatives

- A store poller without a broker is a simpler viable starting point; hints can reduce
  wake-up delay at additional operational cost.
- Broker-owned acceptance or an outbox/CDC protocol needs its own explicit implementation,
  assumptions and prerequisites. This case adds neither.
- Synchronous provider calls still face lost-response uncertainty and couple intake waiting
  to provider availability.
- Automatically resending every expired claim confuses local ownership with external-effect
  cancellation and can duplicate a send.

## Consequences and migration

This is an authored design choice, not a new notification simulator, database, provider,
authentication or physical durability guarantee. Existing Java experiments remain separate
counterexamples with explicit subset limits. Four topics remain published. Notification
content becomes 1.2.0 with six stages and preserved earlier activity IDs; older notes stay,
while reference/self-check review must be renewed. Workshop schema 1, HTTP 1.15.0, model
versions and original examples remain unchanged.

## Verification

[HLD-20C](../work-items/HLD-20C.md) records actual checks: authored path identities/causal
boundaries, independent Java examples, strict resource delivery, saved-answer lifecycle,
manual diagrams/text equivalents, keyboard/themes/mobile/reduced motion/native zoom and
packaged runtime. Human, hosted, prerequisite and publication review remain separate.
