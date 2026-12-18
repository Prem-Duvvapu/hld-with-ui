# 0045 — Bound notification growth and retry decisions separately

## Context

The draft Notification baseline keeps accepted work in authoritative Intent records and
holds ambiguous external sends. A learner still needs to decide how growth, channel
failure, recipient contention and retries change that design. Alex Xu's Volume 1 chapter
10 is the primary coverage reference; the exact policies below are original illustrative
choices, not book prescriptions or an implemented notification service.

## Decision

Author an evolved policy, E1, in Evolution/Failures while preserving the one-recipient,
one-or-two-channel intake and seven-day first-acceptance protection. Keep queue messages
as optional hints; every new authorization needs the current authoritative store decision.

Separate the budgets and their units:

- At intake, atomically reserve all requested channel/recipient active slots with the
  receipt, protection and Intent records. Illustrate 50,000 active intents/channel and
  100 active intents/recipient/channel. A full requested channel rejects the whole intake.
- At BEGIN_SEND, atomically recheck current preference/version, Intent/ownership,
  policy version, due time, deadline and remaining marker budget; reserve an unresolved
  slot and provider/recipient decision tokens before recording the new Attempt marker.
- Illustrate 1,000 unresolved authorizations/channel, a shared provider/channel bucket
  refilling 75 tokens/s with burst 75, and a recipient/channel bucket refilling one
  token/minute with burst three. The example assumes independent email/push quota scopes;
  a shared provider account needs a shared parent budget. Counter uncertainty defers a
  new decision. These are required conditional store semantics, not an atomic transaction
  with another service or a proven database isolation level.
- Isolate local email/push call-wait resources, 16 tasks per pool/process. Use bounded
  recipient turns and persistent continuation, at most one authorization per eligible
  recipient/channel turn. An active cap, frequency bucket and fair turn solve different
  problems; recipient fairness alone does not establish tenant fairness.

Count at most three persisted BEGIN_SEND authorizations per Intent, including the original.
Consume an ordinal before its external call, even if a crash prevents that call. Never
refund/reset it after timeout, lease expiry, migration or a new hint. Scheduling a retry
does not reserve an ordinal. Allow new authorizations only strictly before first acceptance
plus 15 minutes, using the proposed authoritative decision clock and its required clock
assumptions. Closing that local window cannot revoke an old authorized call.

Only a documented definitive transient no-effect result makes automatic retry eligible.
For the two retries, choose and persist full-jitter delays from [0, 1 s] and [0, 2 s], also
respecting any documented provider minimum wait. Recheck every gate at the actual decision.
New work is initially eligible at acceptance. A temporary no-effect outcome leaves the
Intent ineligible until a conditional update publishes retry-wait and its chosen
`nextEligibleAt`; recover unfinished planning and reuse the winning plan. BEGIN_SEND
rechecks authoritative decision time against that current persisted due time, even for
early or duplicate hints.

Permanent rejection closes retry eligibility. Generic HTTP status, timeout, a missing
response, uncertain local marker acknowledgment or not-found-now cannot prove no effect.

Unknown work remains inspectable. If the provider documents a usable correlation/lookup
contract and the necessary identifier is available, allow at most three persisted read-only
query authorizations, due at 5/30/120 seconds after the marker. A late start does not require
issuing overdue queries together. Queries have a separate resource/rate budget, never use
a send token, and never authorize a resend merely by exhausting their budget. Missing
lookup support/identity skips queries; inconclusive results retain unresolved review/hold.
An explicit product choice can accept duplicate risk, but cannot reset history, caps or
deadlines, nor make an old call disappear. Late verified evidence belongs to its original
Attempt and guarded current-summary update.

Marker counts bound authorized application invocations only under the stated one-call per
marker/no implicit effectful-retry contract. They do not count actual calls or provider
effects. Decision buckets do not enforce physical provider arrival windows: paused workers
can resume later. Local call-wait pools do not cancel accepted provider work. Active caps
do not bound all retained history or prove delivery latency.

## Alternatives

- Keep the simpler baseline when workload and resource bounds permit it; do not introduce
  multiple deployed services just because a diagram has separate roles.
- Unknown hold can omit a send after a marker-before-call crash. A product may instead
  accept duplicate risk or adopt verified provider idempotency/cancellation semantics;
  local replay, operator flag clearing or a lease is not that stronger contract.
- A shared queue/pool is simpler but exposes cross-channel contention. Isolated pools
  still share storage and other resources unless separately bounded.
- A global rate limit can be correct while one recipient monopolizes it; a separate
  scheduling policy is needed. Strong tenant fairness needs further tenant-level scope.

## Consequences and migration

Content becomes 1.3.0 with eight stages; previous six stage/rubric identities and seven
catalog-resolved destinations remain. Notes survive, with fresh reference/check review.
Preserve original markers and backfill/count current populations before enabling E1.
Reject stale new local decisions at storage; migration cannot revoke earlier external
authorizations. Canary only the documented no-effect retry class. Rollback disables new
decisions without deleting evidence, resetting ordinals or requeueing unknown attempts.

No Java notification simulator, provider, storage, broker, authentication, new dependency
or HTTP/model/schema version is added. Independent existing Java experiments demonstrate
their own subsets and counterexamples. Operations/Defense and release review remain.

## Verification

[HLD-20D](../work-items/HLD-20D.md) records actual content, Java, contract, frontend,
browser/layout/runtime and final-head CI evidence. Chosen E1 numbers are labeled assumptions;
tests of existing simulators do not prove this proposed protocol.
