# Notification Service implementation handoff

## Outcome and boundary

Complete a ten-stage design workshop that a learner can explain in a project review or
interview. Use one transactional order update, email and push, per-recipient/channel intent,
preferences, provider isolation and bounded retries. Keep acceptance, provider evidence,
delivery evidence and unknown outcomes distinct. This is an authored workshop linked to
separate Java experiments, not a combined notification simulator or deployed service.

Canonical ID `notification-service`; prerequisites exactly `queues-delivery`, `idempotency`
and `distributed-rate-limiter`. Retry is an optional experiment reference. Development uses
implemented drafts; publication requires each prerequisite's independent release evidence.

## Contribution sequence

1. **HLD-20A — Requirements and working experiment links.** Add the first saved-answer stage
   and catalog-derived destinations for draft/published experiments. Prove this second
   consumer before extending content. See its work item for actual implementation/checks.
2. **HLD-20B — Estimates, API and Data.** Derive intent/attempt rates and backlog/storage with units and
   sensitivity. Specify accepted intake versus status queries, bounded payloads, stable
   identities, payload conflicts, retention and separate intent/attempt/provider-evidence
   records. [HLD-20B](work-items/HLD-20B.md) records the authored stages and actual independent
   Java/content/UI checks. Do not claim a real DB or compose these separate experiments into
   one notification execution.
3. **HLD-20C — Baseline and Flows.** Author inspectable topology and causal text walkthroughs for a
   normal send, suppressed channel and lost provider response. Identify the local atomic
   boundary, queue acknowledgment, provider handoff and outcome uncertainty. Verify every
   numerical reference against an appropriate existing Java model without composing a
   fictional cross-model execution. [HLD-20C](work-items/HLD-20C.md) records the six-stage
   draft's actual technical checks; [decision 0044](decisions/0044-notification-work-list-and-send-cutoff.md)
   fixes the conditional work-list/authorization/unknown-hold boundary.
4. **HLD-20D — Evolution and Failures.** Address bounded fan-out/backlog, provider isolation, quota
   scope, recipient fairness, retry budgets/deadlines and dead-letter/reconciliation policy.
   Include opt-out during waiting, duplicate delivery, replay beyond retention and provider
   acceptance with a lost response. Explain when failover can repeat a send. Outbox/CDC or
   durable delivery claims require their own prerequisite implementation or explicit limits.
   [HLD-20D](work-items/HLD-20D.md) records the eight-stage draft and actual checks;
   [decision 0045](decisions/0045-bounded-notification-evolution.md) fixes the illustrative E1
   budget/authorization/reconciliation policy and its migration limits.
5. **HLD-20E — Operations and Defense.** Define useful signals and observation windows, rollout and
   recovery/reconciliation checks, privacy/tenant boundaries, alternatives and migration.
   Include a concise interview pitch, deeper walkthrough, changed-condition prompts and
   self-review rubric. Complete all ten named stages before claiming the technical case is
   complete; Requirements alone is not the requested final coverage.
   [HLD-20E](work-items/HLD-20E.md) records the ten-stage draft, scoped accounting,
   guarded incident/recovery paths and interview discussion; consult its actual checks.
6. **Release review.** Check newcomer teach-back, keyboard/screen reader, themes/mobile/zoom,
   hosted artifact freshness, prerequisite publication and every case gate. Keep the case
   draft until the actual evidence permits publication.

Every contribution starts from updated main on a fresh branch, records actual verification,
passes required CI and squash merges before the next contribution begins.

## Frozen teaching choices for the first slice

One event `order-42` for tenant `shop-a`, recipient `user-7`, with email and push eligible,
describes two proposed channel intents. A repeated intake uses the same intent identities;
send attempts remain separate. Candidate key `(tenant,event,recipient,channel)` needs an
explicit payload and retention contract. Re-evaluate current channel eligibility before
dispatch under the proposed policy; an already handed-off message cannot be recalled by
changing a local preference. Treat an uncertain external outcome honestly. A local retained
receipt is not evidence that a provider sent or did not send a notification.

## Sources

Primary sources reopened 2026-12-07: [HTTP 202 semantics](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.3),
[SQS standard repeat delivery](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html),
[SES SendEmail](https://docs.aws.amazon.com/ses/latest/APIReference/API_SendEmail.html) and
[AWS idempotent APIs](https://d1.awsstatic.com/builderslibrary/pdfs/making-retries-safe-with-idempotent-apis-malcolm-featonby.pdf).
These support scoped technical claims; they do not mandate this workshop's product choices.
All explanation text is original. No source code, book pages or provider assets are copied.

## Intake and data choices carried into subsequent stages

The HLD-20B illustrative API uses `/design/v1/notification-events`; these paths do not exist
in the learning app. One request names one source event/recipient and at most two channels.
The tenant is authorized context. A stable tenant-scoped key identifies the original receipt;
a structured tenant/source-event/recipient/channel key defines separate business protection.
Any retained overlap rejects a fresh-key request as a whole. Proposed atomic local acceptance
must cover receipt, protection and intent records together; queue publication and external
provider calls remain separate boundaries with crash/uncertainty gaps.

Seven days from first acceptance protects receipt replay and business intent identity in
this proposed contract; replay does not extend it and equality ends protection. Operational
intent/attempt/evidence history has an independent lifecycle: expiry must not erase unknown
or pending work. After protection expires, repeated business work is possible. Reconciliation
and provider-supported evidence matter before replay or failover; local idempotency never
establishes what an external provider did.

Estimates distinguish one million daily source events, two million intended channel sends
and an assumed mean 2.5 million attempts, with explicit peak and retry-envelope assumptions.
Calculator requests are mapped to intent operations only, not intake HTTP calls. The raw
14 GB / three-copy 42 GB example budgets one 1 kB intent row for seven days; other records,
indexes, logs, unresolved holds and cleanup delay are excluded. Preserve these population
and unit boundaries when extending architecture, flows and operational objectives.

## Work authority and send cutoff carried forward

Baseline/Flows use a proposed persisted Intent work list as authority; optional queue
messages are advisory hints. A bounded sweep must revisit pending/no-marker work after
missing hints or failed publication. A hint ACK never deletes that work obligation. This
is not an implemented outbox/CDC or real database/broker protocol.

A known successful local BEGIN_SEND checks current Intent/ownership, authoritative
preference eligibility/version and no authorized unresolved attempt, then persists one
Attempt identity and send marker before the external call. The marker means the call may
have started. An old worker can resume after local ownership/lease changes; an unrelated
provider is not fenced by local records. An already-authorized call can start or finish
after a later opt-out. Never imply atomic preference/provider handoff or recall.

Default recovery holds marker-bearing/unknown work instead of resetting it to pending or
failing over automatically. A crash after the marker but before the call may therefore
omit a notification. Keep this liveness tradeoff explicit. Seek provider-supported evidence
or a stated risk decision before another attempt; neither lease expiry, queue redelivery,
not-found-now nor manual flag clearing alone proves that an old call cannot still arrive.
Append late evidence to its original Attempt and guard summary updates. The selected email
paths leave push independently pending, and provider acceptance remains distinct from
recipient delivery. Evolution/Failures must preserve these boundaries while adding bounded
admission, retry/reconciliation and provider-isolation policies.

## Primary book reference and evolved policy

Use Alex Xu’s System Design Interview, Volume 1, chapter 10 as the main teaching reference
for this notification case: identify the scope, start simply, expose a bottleneck, evolve
channel processing, and examine reliability and notification controls. The chapter was read
on 2026-12-15; [the source register](RESOURCES.md) records what was actually consulted.
E1 is the project’s original bounded design, not a copy of book figures or a provider claim.

Preserve the distinction between persisted send authorizations, actual calls and effects.
At most three markers, a 15-minute new-decision cutoff, shared provider/recipient buckets,
active/unresolved slots and fair recipient turns remain separate guards. Reconciliation
requires documented known correlation and separate bounded query admission; three consumed
observation authorizations do not create resend permission. The default keeps unknown
history and its capacity accounting. Operations/Defense must carry these same populations,
clock/old-holder limits, source claims and migration/rollback rules forward.

## Operations and explanation boundaries

Operations uses an original five-minute cohort and a separate current inspection. Its
1,000 HTTP attempts include 800 new two-channel groups; 1,600 Intents partition into
900 waiting, 400 observed provider acceptances, 100 permanent refusals, 50 suppressed and
150 unknown. Under the stated one-marker-per-attempted-Intent assumption, 650 markers
and 1,050 active cohort Intents do not establish actual calls, deliveries or whole-service
per-channel occupancy. Requirements still has no invented numeric SLO.

A separately arrived original a1 response needs a trustworthy source, known correlation,
deduplication and current summary guards. It creates no fourth lookup after the observation
budget. Incomplete restored marker history pauses affected new authorizations rather than
resetting work. Rollout/rollback preserves E1 eligibility, counters, original expiry and old
unknown authority. Defense teaches these boundaries with a short pitch, two-minute
scaffold, simpler poller alternative and changed-condition follow-ups. All ten stages remain
authored design discussion, separate from Java experiment execution and publication review.
