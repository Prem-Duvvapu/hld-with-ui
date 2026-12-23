# Rate Limiter workshop implementation handoff

Status: **HLD-24A merged** (PR #103, 2026-12-23); HLD-24B is next. The owner accepted starting after HLD-22C.
[HLD-24A](work-items/HLD-24A.md) adds the draft catalog row and a Requirements-only workshop
with three catalog-derived experiment links. [HLD-24-PREP](work-items/HLD-24-PREP.md)
records what was reviewed and actually checked for this handoff.

## Learning outcome and boundary

A learner can design and defend a server-side rate limiter for a multi-tenant public API in
an interview or project review. They name the protected operation, identity and scope of
each rule; choose an algorithm per rule; place enforcement; make check-and-consume one
atomic decision; state an explicit overshoot bound for multiple nodes, regions and counter
failover; handle a hot identity; choose a failure policy per rule; and operate the result.

This is an authored ten-stage workshop linked to separate existing Java experiments. It is
not a rate-limiter gateway, Redis emulator, Lua script runner or multi-region simulator, and
it composes no cross-model execution. The workshop extends the published topic with
placement, identity, hot-identity and failure-policy design; it must not repeat the topic
lesson ([decision 0005](decisions/0005-rate-limiter-topic-and-workshop-ids.md)).

Canonical ID `rate-limiter-workshop`, kind `case-study`, route
`/case-studies/rate-limiter-workshop`. Prerequisites are exactly `distributed-rate-limiter`
(published), `scaling-state` (draft, six core views) and `replication` (Java foundation only,
HLD-22A). Other experiments below are optional references, not added prerequisites.

## Sources

Primary coverage reference: Alex Xu, *System Design Interview — An Insider's Guide*,
Volume 1, chapter 4 "Design a rate limiter", one-based PDF pages 51–70 of the owner-linked
269-page reading copy ([source register](RESOURCES.md)). Text was actually extracted and read
on 2026-12-23: opening benefits (51), scope dialogue and requirements (52), placement and
gateway guidance (53–54), the five algorithms (54–62), high-level counter architecture
(62–63), rules, exceeding the limit and headers (64), detailed design (65), race condition,
synchronization and sticky sessions (66–67), multi-data-center/eventual consistency and
monitoring (67–68), wrap-up (69) and reference list (70). Figures are images and were **not**
reviewed; no Volume 2 or chapter 6 consistency section was read for this plan.

The chapter guides coverage and order: clarify client versus server limiting and identity,
start with middleware plus one in-memory counter store, expose the read-then-increment race
and the multi-limiter synchronization problem, then discuss regions, monitoring and hard
versus soft limits. Where its simplified text conflicts with a precise mechanism, the
workshop follows the primary source below and says so:

| Book statement (paraphrased) | Precise check and workshop rule |
| --- | --- |
| Throttled callers receive `X-Ratelimit-*` headers, including a retry delay | [RFC 6585 §4](https://www.rfc-editor.org/rfc/rfc6585.html#section-4) defines 429 and leaves identity and counting unspecified. [RFC 9110 §10.2.3](https://www.rfc-editor.org/rfc/rfc9110.html#name-retry-after) defines `Retry-After` in seconds or a date. The IETF [RateLimit header draft](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/) (draft 12, 2026-11-20, not an RFC) defines fields including `RateLimit` and `RateLimit-Policy` and says clients must not treat quota values as a service guarantee. Teach `X-` names as an existing convention, not a standard. |
| Fetch the counter, forward if under the limit, then increment | Exactly the race the chapter later describes. The baseline uses one atomic check-and-consume. Redis [scripting](https://redis.io/docs/latest/develop/programmability/eval-intro/) documents atomic script execution and requires all accessed keys to be declared for clustered use. |
| Use Redis; synchronize data centers with eventual consistency | Redis [replication](https://redis.io/docs/latest/operate/oss_and_stack/management/replication/) is asynchronous by default; `WAIT` does not make it strongly consistent, and acknowledged writes can be lost on failover. Counter loss on promotion becomes extra allowance. |
| An API gateway is middleware that can rate limit | Envoy's [global rate limiting](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/other_features/global_rate_limiting) overview distinguishes local from global limits and recommends a local token bucket to absorb bursts before the global service. Its [HTTP filter](https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/rate_limit_filter) makes service-error behavior configurable (`failure_mode_deny`); its default was not confirmed here. |

Existing topic sources (RFC 6585, RFC 9110, Redis INCR pattern, AWS API Gateway throttling)
remain valid references. A source supports a mechanism; it never supplies this workshop's
workload, numbers or product policy. All explanations, names, numbers, diagrams and
dialogue must be original. No book text, figure, rule example or exercise is reproduced.

## Frozen teaching choices

Carry these forward unchanged unless a recorded decision replaces them.

- **Product.** `parts-api`, an original public REST API that tenants call with API keys.
  Tenant `t-blue` owns key `k-17`. Authentication resolves the key before any keyed limit.
- **Rule R1 `reads-per-key`.** `GET /v1/parts*`, scope API key, token bucket, capacity 40,
  refill 20 tokens/s: a sustained 20 requests/s with a burst of 40. One request costs one token.
- **Rule R2 `exports-per-tenant`.** `POST /v1/exports`, scope tenant, fixed one-minute
  window of 5. A boundary pair of windows can admit 10 in a rolling minute; this is
  acceptable only because export workers keep their own admission bound. Otherwise use a
  token bucket. Learners must state this, not discover it as a surprise.
- **Rule R0 `unauthenticated-per-prefix`** (introduced in Operations): coarse limit on
  requests that fail or lack authentication, keyed by client network prefix, so invalid keys
  cannot create unbounded keyed counters.
- **Decision classes.** Every request is exactly one of `allowed` (counted), `rejected`
  (counted, quota exhausted, 429), `bypassed` (not checked, fail-open) or `unavailable`
  (not checked, fail-closed, 503). Never report a bypass as an enforced allow or an outage
  rejection as quota exhaustion.
- **Invariant.** Within one declared enforcement scope, requests admitted under a rule never
  exceed its allowance plus that design's **declared overshoot bound**; every admitted
  request is either counted against exactly one rule state or recorded as bypassed.
- **Non-claims.** No production Redis consistency, exact global fairness, exact global
  limit across regions, distributed lock, billing-grade metering, DDoS protection at
  layers 3–4, authentication system or measured latency. Rate limiting is not the
  protected service's capacity plan.

## Ten stages

Stage IDs are the required publication-guard IDs: `requirements`, `estimates`, `api`,
`data`, `baseline`, `flows`, `evolution`, `failures`, `operations`, `defense`. Each stage has
a prompt, original reference, rubric (self-checks) and source IDs; walkthroughs follow the
existing 0–4 paths/1–8 nodes/1–20 steps contract with complete text equivalents.

1. **Requirements.** Server-side limiting for `parts-api`; why client-side limits cannot be
   trusted; R1/R2 identities and scopes; hard versus soft limits (overshoot tolerance as a
   product decision); what a 429 promises; non-goals listed above. One measurable objective
   (assumed: added decision latency at the gateway within a stated budget for included
   requests), with its observation point. No invented SLO numbers presented as measured.
2. **Estimates.** Original workload: 50,000 active API keys/day × 2,000 requests/key/day =
   100,000,000 decisions/day ≈ 1,157.4/s mean; peak factor 6 ≈ 6,944/s; 50% headroom ≈
   10,417/s; 1 ms mean decision ≈ 6.9 concurrent decisions. Counter state: 50,000 R1 + an
   assumed 2,000 R2 tenant counters = 52,000 × assumed 200 B = 10.4 MB, × 3 copies = 31.2 MB.
   Conclusion to teach: memory is not the first limit; operation rate, one hot key and the
   extra round trip are. Sensitivity: 1,000,000 abusive distinct identities × 200 B = 200 MB,
   so identity cardinality needs a bound. Map one Calculator request to one counter decision
   and state that its **storage output does not apply**: counters are overwritten in place,
   not accumulated per day.
3. **API.** 200/429/503 semantics; `Retry-After` as ceiling seconds from the decision's
   millisecond delay; optional `RateLimit`/`RateLimit-Policy` (draft) or legacy `X-` headers
   as advisory snapshots; omit or mark remaining quota when the decision was bypassed or
   unavailable. Explain why a shared `Retry-After` can synchronize retries, and why clients
   need jittered backoff. No real endpoint is added to the learning app.
4. **Data.** Versioned rule configuration (rule ID, version, route match, scope, algorithm,
   parameters, failure policy) loaded into gateway memory. Counter key
   `rl:{ruleId}:{scopeId}` with algorithm state (bucket tokens and last refill, or window
   start and count) and a TTL of at least the time to refill to full / one window. Decide
   whether a rule-version change resets counters. One clock authority for refill; gateway
   skew must not create tokens. All keys of one decision live on one shard.
5. **Baseline.** Client → edge/load balancer → gateway middleware (authenticate, match rules,
   decide) → `parts-api` service; gateway ↔ one shared counter store (primary plus async
   replica) synchronously per request; rules config pulled asynchronously. Enforcement after
   authentication and before expensive work. Sticky sessions with in-process counters are a
   rejected alternative. Label synchronous/asynchronous edges and who owns each state.
6. **Flows.** Four separate paths: (a) allowed R1 decision with headers; (b) exhausted R1
   rejected with 429 and `Retry-After`, never forwarded; (c) counter store timeout: R1
   degraded local bucket or bypass recorded, R2 fail-closed 503; (d) consume applied but its
   response lost: the gateway does not know, a blind retry double-consumes (false rejections,
   not overshoot), so it does not retry the consume and applies the rule's failure policy.
7. **Evolution.** Gateway scale-out: shared store, allocated local quotas (limit/N with
   stranded allowance under skew), or leased token batches (overshoot ≤ outstanding unused
   leases). Hot identity: one key's counter is one shard's ceiling; use a local pre-filter
   bucket, leases or sub-bucket allocation, each with its stated bound. Multi-region:
   region-scoped quota, home-region decisions for an identity (latency cost), or
   asynchronous reconciliation where R independent regional views can admit up to R ×
   capacity in a burst before reconciliation. Choose a declared bound, not "eventually exact".
8. **Failures.** Counter-store primary loss and async promotion (lost consumes become extra
   allowance; recovery cannot un-admit requests); store overload/latency; gateway node loss
   with local counters (reset allowance); counter TTL/eviction reset; bad rule push (limit 0
   rejects everyone; rollback path); clock skew; retry storms after 429/503.
9. **Operations and abuse.** Signals by bounded rule/class labels: allowed/rejected/bypassed/
   unavailable counts, gateway decision latency, store errors/timeouts, top-N hot counters,
   active counter cardinality and protected-service saturation. Never label metrics with raw
   API keys. Shadow (observe-only) rollout per rule, small scope, compare expected decisions,
   then enforce; per-tenant overrides with expiry. Abuse: invalid-key floods (R0), shared
   NAT false positives, IPv6 prefix aggregation, cost-weighted operations as an extension.
10. **Defense.** 30-second pitch, two-minute scaffold, credible alternatives (managed gateway
    versus own service; local-only limits; leaky-bucket shaping versus policing; sliding
    window log/counter), changed-condition follow-ups (billing-exact quota is metering, not
    rate limiting; 10× traffic; second region; hot tenant during a sale; store outage) and a
    rubric that accepts alternative reasoning.

## Experiment links

Each link supplies only `topicId`, label and instruction; Java derives destinations from the
catalog ([decision 0043](decisions/0043-catalog-derived-workshop-destinations.md)). Every
instruction must name its preset and say what the run does **not** establish.

| Stage | Topic and presets (actual IDs) | What it shows | What it does not prove |
| --- | --- | --- | --- |
| Requirements, API | `distributed-rate-limiter`: `shared-window`, `backend-outage` | One shared counter; exhausted versus outage decisions; `retryAfterMs` | One identity, one cost; the API returns decisions in a 200 response, never real 429 headers |
| Estimates | `capacity-estimation` Calculator | Decision rate, peak, headroom, mean concurrency | Counter memory (storage formula accumulates daily writes), hot-key ceiling, latency percentiles |
| Data, Baseline | `transactions-isolation`: `unsafe-baseline`, `protected-baseline`, `serial-control` | Stale read-then-write versus atomic current-state check, analogous to read-check-increment | Not a counter, Redis, Lua or TTL; reservation of stock units, not token refill |
| Baseline, Evolution | `scaling-state` ([draft](/draft/topics/scaling-state)): `local-affinity-skew`, `external-any-node`, `external-store-pressure` | Sticky binding cannot spread one identity; shared state adds a dependency; more app workers add no store slots | Read-only preferences, not counters; no consume, refill or overshoot |
| Evolution | `distributed-rate-limiter`: `local-overshoot`, plus edited shared/local runs | Independent full local quotas admit up to N × limit | Round-robin only, so no skew or stranded allowance; no leases, regions or hot keys |
| Flows, Failures | `scaling-state`: `external-store-outage`, `local-node-loss` | Refused versus admitted-but-failed store reads; lost local state on node loss | No fail-open/closed policy per rule; no counter semantics |
| Failures | `replication` (after HLD-22C): `local-ack-loss`, `received-survives`, `new-epoch-write`, `uncertain-retained` | An acknowledged write can be absent after promotion; caller uncertainty | One integer value set by writes, not increments; no TTL, Redis, `WAIT` or automatic failover |
| Failures, Operations | `queues-tail-latency`: `baseline`, `more-workers`, `larger-buffer` | A saturated shared dependency queues work and delays every decision | Not a counter store or network; no percentile from production |
| API, Failures | `timeouts-retries`: `immediate-outage`, `backoff-recovery`, `jittered-recovery`, `retry-budget` | Retry amplification and jitter after rejections or outage | No 429/`Retry-After` semantics; caller and server models only |

Before authoring each instruction, re-run the named preset through the real API and record
the observed values in that contribution's work item.

**Observed Evolution example** (run 2026-12-23 through `POST
/api/v1/simulations/distributed-rate-limiter/runs` on the packaged jar built from `d5a3f83`,
model 1.0.0; see [HLD-24-PREP](work-items/HLD-24-PREP.md)). Fixed window 1,000 ms, 3 nodes,
12 arrivals at 0 ms, backend available:

| Counter scope and limit | Allowed / rejected | Per-request evidence | `maximumAggregateAllowance` |
| --- | --- | --- | --- |
| `LOCAL_PER_NODE`, 2 per node | 6 / 6 | Requests 1–6 allowed (A, B, C, A, B, C; remaining 1, 1, 1, 0, 0, 0); 7–12 rejected, retry after 1,000 ms | 6 (3 counters) |
| `SHARED`, 6 | 6 / 6 | Requests 1–6 allowed (remaining 5 down to 0); 7–12 rejected, retry after 1,000 ms | 6 (1 counter) |

The totals match only because the model routes round-robin, so each node receives exactly
four arrivals. The model cannot show skew, so it cannot show allowance stranded on an idle
node. HLD-24D still owns that point as authored reasoning, and must re-run this example
against the then-current model before quoting it.

## Contribution sequence

Every contribution starts from updated `main` on a fresh branch, records actual verification
in its work item, passes required CI and squash-merges before the next begins. Content
versions start at 1.0.0 and increase per stage group, as Notification did.

1. **HLD-24A — Catalog entry, Requirements and working links.** Add the draft catalog row
   (prerequisites exactly as above, `capabilities: ["case-study"]`, empty simulation/
   estimator IDs), `workshop.json`/`resources.json` with Requirements only, the Volume 1
   chapter 4 resource entry, and links to `distributed-rate-limiter`, `scaling-state` and
   `replication`. Acceptance: Java delivers the stage and exact ordered destinations; draft
   stays outside discovery/search/paths; published-case rules still reject unpublished
   targets; saved answer/self-check/revision/backup/import/Home resume work; keyboard,
   320/768/1440 widths, both themes, reduced motion and native 200% zoom pass in browser tests.
2. **HLD-24B — Estimates, API and Data.** Java test checks every authored number and unit
   (pattern: the Notification design tests). Headers/status table and rule/counter schema with
   explicit TTL, clock and shard rules. No real endpoint or store.
3. **HLD-24C — Baseline and Flows.** Inspectable topology and the four Flow paths with complete
   text equivalents; manual selection never implies Java execution.
4. **HLD-24D — Evolution and Failures.** Record a decision (next free number) fixing the
   declared overshoot bounds, per-rule failure policy and promotion/eviction allowance
   limits. Verify each numeric example with actual runs or a Java arithmetic test.
5. **HLD-24E — Operations and Defense.** Complete all ten stages; signals with populations,
   rollout/rollback, abuse, pitch/scaffold/follow-ups/rubric. Ten stages does not publish.
6. **Release review.** Separate document like the URL-shortener review.

Run per contribution the commands in [CONTRIBUTING](../CONTRIBUTING.md):
`node scripts/validate-plan.mjs`; `./mvnw -B verify`; `npm run contracts:check`, `typecheck`,
`lint`, `format:check`, `test` and `build`; `npm run e2e` including `--project=native-zoom`;
`scripts/packaged-runtime-smoke.py` against a copied jar; then required CI on the final head.

## Gates

| Gate | Required evidence | Current state |
| --- | --- | --- |
| Development (decision 0022) | Prerequisite behavior implemented and reviewed; catalog/validators accept the entry | Unblocked by owner decision (a) once HLD-22C merged (PR #100, 2026-12-23) |
| Technical per contribution | Checks above plus final-head CI | Not started |
| Human | Newcomer teach-back and real screen-reader walkthrough, recorded with reviewer/date | Open |
| Hosted | Content-bearing backend freshness verified (see [incidents](INCIDENTS.md)) | Open |
| Prerequisite | `scaling-state` and `replication` published through their own release reviews; `distributed-rate-limiter` release review rows closed | Open |
| Publication | All above, then canonical status change and real discovery/search journeys | Not applied |

## Blockers

HLD-22C merged in PR #100 on 2026-12-23, registering `replication` as a draft topic. Items 1–3
are therefore satisfied on current `main`; item 4 must still be checked at HLD-24A start.

1. **Validator.** The content validator rejects a catalog entry whose prerequisite is not
   a catalog entry (`unknown prerequisite`). `replication` has no catalog entry until HLD-22C.
2. **Links.** Workshop destinations reject a topic that is not an implemented draft or
   published simulation/estimator. A `replication` link is impossible before HLD-22C registers
   it with a working route.
3. **Start point (owner decision a).** HLD-24A starts once HLD-22C is merged with passing
   CI: `replication` registered in the catalog with an interactive draft (strict API and
   Playground/Study/Practice). HLD-22D Guided/design views are not required to start.
4. **Preset IDs.** Recheck the replication preset IDs above against the registered descriptor.
   If they changed, update this table before authoring.

No blocker comes from `distributed-rate-limiter` (published) or `scaling-state` (draft).

## Owner decisions (2026-12-23)

These answer the open questions raised by HLD-24-PREP and replace them:

- **(a) Start point.** HLD-24A starts after HLD-22C (replication registered with an
  interactive draft), not after HLD-22D.
- **(b) No new model now.** The workshop is authored now, linking to existing experiments and
  naming what each cannot show. A dedicated multi-identity / hot-key / multi-region Java
  model is planned later as a separate contribution with its own model version, contracts and
  gates; HLD-24A–E do not wait for it or claim its evidence.
- **(c) Optional links.** As a draft workshop, it may link draft topics
  (`transactions-isolation`, `queues-tail-latency`, `timeouts-retries`) as optional
  references. They are not prerequisites and are not added to the catalog row. Publication
  still requires every linked target to be published, under decision 0043.

## First step after HLD-22C

Fetch `origin/main`, confirm HLD-22C is merged (owner decision a) and that the
catalog lists `replication` as a draft topic with `simulation`. Branch
`feat/rate-limiter-workshop-foundation`, add the `rate-limiter-workshop` catalog row and the
Requirements-only workshop/resources, run `npm run contracts:check` and `./mvnw -B verify`, and
extend the Notification workshop API/browser tests for a third case.
