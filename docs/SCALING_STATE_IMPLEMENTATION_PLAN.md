# Scaling & State implementation handoff

## Outcome and current boundary

Teach one question: can another service node answer this request, and where does its needed
state live? The current Java core at `com.hld.scaling` uses read-only BLUE/GREEN preferences.
It is not an authentication/session library, mutable business store, ALB/Redis emulator,
physical database, replication or production sizing exercise.

Canonical curriculum ID is `scaling-state`, prerequisite `capacity-estimation`. It supports
the future `rate-limiter-workshop` alongside the still-pending replication prerequisite;
it does not add a prerequisite to the already published limiter concept.

[HLD-21A](work-items/HLD-21A.md) records the bounded Java core and actual checks. The user
requested delivery of the changes already in progress, so that contribution did not claim
standalone schemas/goldens, HTTP registration, catalog capability or a runnable frontend.
[HLD-21B](work-items/HLD-21B.md) adds the standalone schema/golden gate: 13 actual configured-Java
pairs and strict shape/applicability fixtures, with no model/version or HTTP/UI registration change.
[Decision 0046](decisions/0046-scaling-state-ownership-and-failure.md) freezes its semantics.
All later contributions begin from updated main on a fresh branch and retain their gates.

## Contribution sequence

1. **HLD-21A — Java core.** Input/result records, whole-input validator, nine original
   presets, deterministic execution, immutable snapshots, semantic/failure/tie/isolation
   tests and actual configured serialization/boundary measurements. Consult its work item
   for execution evidence; a Java core is not a complete available learning module.
2. **HLD-21B — standalone contract evidence.** Closed input/result JSON Schemas and 13
   configured-Java pairs cover all nine presets plus web-queue rejection, recovery/arrival
   and running/queued orphan drains (including a known missing lookup). Ordinary verification
   compares without writing; explicit authoring affects only this model. Strict fixtures check
   type/bounds/unknown-field/mode/absence/event applicability. Existing Java domain-reference
   and bounded serialization tests remain authoritative. Consult the work item for actual checks.
   No HTTP/capability is registered by this contribution.
3. **HLD-21C — strict API and runnable draft.** Connect descriptor/run endpoints to this unchanged
   core, existing byte/admission guards and generated frontend types. Register one draft
   topic from the canonical catalog. Build meaningful input controls, initial/post-event
   playback, Study and Practice; never compute routing, queues or metrics in React.
4. **Guided and design views.** Add Java-targeted checkpoints plus inspectable Architecture
   and authored Request sequences. Targets use actual stable identities/kinds and require
   exactly one match; atomic multi-actor transitions need explicit membership semantics.
5. **Release review.** Newcomer teach-back, keyboard/screen reader, mobile/themes/reduced
   motion/actual zoom, hosted artifact freshness and prerequisite/publication review remain
   independent gates. Draft technical coverage does not pass them automatically.

## Frozen Java input

Versions are schema `1.0`, model `1.0.0`. No randomness is used, so no seed is invented.
Input fields: schemaVersion, modelVersion, placement, routing, nodes, initialSessions,
store, requests, nodeFailures and storeOutages. Immutable list ownership preserves malformed
nulls for explicit validation before execution; no silent sorting or repair occurs.

| Configuration | Bound / rule |
| --- | --- |
| Placement | REQUEST_INPUT, NODE_LOCAL, EXTERNAL |
| Routing | ROUND_ROBIN or SESSION_AFFINITY; complete-input mode requires ROUND_ROBIN |
| Application nodes | 1–3; unique ASCII IDs, 1–3 workers each, 0–12 waiting slots |
| Initial preferences | 0–8 unique IDs, BLUE/GREEN, one known local owner or session-store; none in REQUEST_INPUT |
| Store | Absent/null outside EXTERNAL; EXTERNAL requires 1–2 read workers, 0–12 waiting slots, 1–500ms reads |
| Requests | 1–12, nondecreasing arrivals 0–10000ms, app work 1–1000ms, unique IDs |
| Request state | Complete-input mode requires suppliedTheme with no sessionId; other modes require sessionId with no suppliedTheme. An unknown session is a legitimate miss |
| Node failures | 0–3, at most one positive interval per known node, endpoints 0–10000ms |
| Store outages | 0–2, external only, positive intervals with ordered strictly separated endpoints 0–10000ms |
| IDs | Authored ASCII `[a-z][a-z0-9-]{0,31}`; reserve session-store from app-node IDs |
| Defensive bounds | 256 scheduled callbacks, 256 emitted events, 60000 virtual milliseconds; an internal breach throws instead of returning false completed evidence |

The standalone JSON contract accepts configured omission of inapplicable nulls while
requiring applicable fields, rejects non-null inapplicable fields and closes nested objects.
JSON Schema checks parsed shape/types/bounds/mode applicability; Java validates references,
unique identities, temporal programs and execution. Do not claim schemas alone establish
causality, duplicate JSON-key rejection or integer token spelling. Strict raw transport
belongs to the integration contribution.

## Execution and knowledge

One worker owns one page. External reads occupy that worker until a response/failure;
waiting capacities exclude running work. A zero waiting capacity still permits an idle
worker. Round robin selects the next available configured node and advances once; a full
selected queue rejects without searching another node. Affinity reuses an available binding
without advancing that cursor. Missing/down bindings select/rebind; neither policy discovers
which node has the preference. Recovery restores no rows or failed pages.

Each timestamp settles app completions, store completions, node DOWN, store DOWN, node UP,
store UP, deferred store then node FIFO promotions, and finally input-ordered arrivals.
Completion ties follow configured node/worker order, not lexical IDs or request order;
strict insertion is last. A queued page cannot start before the same-time failure. Complete
the whole timestamp before checking termination. Future recovery alone does not keep work
alive or appear as observed state.

Node failure atomically loses assigned pages/local rows but does not cancel admitted store
reads. Store failure atomically fails its reads and their live waiting callers, preserving
already-failed caller reasons. Its immutable rows survive availability changes by explicit
assumption. Every failure event carries whole post-state and affected IDs in input order.

Read completion moves a live bound page into READ_RESPONSE_READY before the immediate
local response step; the read is complete and callerWaiting is false. Then the page starts
app work or fails on a known missing value. An orphan completion cannot revive its page.
A completed lookup before app-node loss is not an orphan. A same-time lookup completion
can resolve the theme and begin app work before node loss, with zero app work elapsed.

## Snapshots and metrics

Initial/post-event/final snapshots own nested lists: node availability/workers/FIFO/local
rows, affinity bindings, optional store workers/FIFO/read history, and request knowledge.
Resolved theme is distinct from a returned successful page. Scheduled timestamps are plans;
future inputs are not observed completions. Worker states distinguish STARTING, waiting,
response-ready and APP_WORK. No arbitrary payload maps or narration parsing are needed.

Java returns per-request terminal reason, actual finish/duration, web/store waiting, partial
app work and returned/resolved themes. Successful latency and failure duration have separate
sample populations; no-success means absent mean/max, not an invented zero latency. Local
or store lookup observations can exist even when a page fails. A missing state is not fast
success. Node/store worker-ms are authored occupancy, not measured CPU. Idle and DOWN time
remain separate, using the returned final trace interval.

Store accounting separates offered/admitted/refused, completed/failed, found/missing and
its finite queue. readsOrphanedByNodeLoss is cumulative history. outstandingOrphanReads is
a current queued/running gauge that drains to zero. Page store-queue wait stops at its own
failure even if its independent read later waits longer. Last page termination can precede
the final read-drain timestamp. No whole-workload totals may masquerade as selected state.

## Nine small scenarios

| ID | Hand-checkable result |
| --- | --- |
| independent-one-node | Six complete requests at 0, app 100: finish 100/200/300/400/500/600ms |
| independent-two-nodes | Same work: finish 100/100/200/200/300/300ms; assignments alternate a/b |
| local-round-robin-miss | Local row on a: odd pages succeed 100/200/300; even pages miss at 0 on b |
| local-affinity-skew | All six use a, finish 100..600; b stays idle despite available capacity |
| external-any-node | Two read slots, read 10 / app 100: pairs finish 110/220/330; six returned BLUE themes |
| local-node-loss | a fails 50 / recovers 400; pages 0 / 200 / 450: one NODE_LOST and two misses; one erased row |
| external-node-loss | Same failure, read 10: first page fails 50 after lookup 10; later pages succeed 310 / 560; zero orphan reads |
| external-store-pressure | Six web workers, store 1 / read 100 / queue 2: three admitted/succeed110/210/310, three refused |
| external-store-outage | Store down 50 / up 250; pages 0 / 100 / 300, read 100 / app 10: admitted read fails 50, new read refused 100, last page succeeds 410 |

These original virtual examples do not establish production throughput. Preserve the same
workload when changing one capacity, placement or routing assumption. The tests also cover
running/queued orphans, simultaneous node/store failure, completion equality, empty recovery,
zero queues, missing owners, reversed completion ties, immutable ownership and parallel runs.

## Source consultation

Actual review on 2026-12-18: Alex Xu Volume 1 chapter 1 text, owner-linked reading copy
from [the primary source register](RESOURCES.md),
one-based PDF pages 6–10 (single server, database, scaling and balancer),20–22 (stateful/
stateless web tier),26–27 (observability and next bottlenecks),32 (scaling summary). This
is a section review; embedded figures and the entire chapter/book were not visually read.
No full Volume 2 reading is claimed. No book asset, text excerpt or figure is committed.

Supporting sources actually opened: [Spring Session reference](https://docs.spring.io/spring-session/reference/),
[ALB stickiness](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions)
and [Google SRE overload](https://sre.google/sre-book/handling-overload/). They support narrow
locality/affinity/resource questions; model timings, rules and illustrations are original.
No Spring Session dependency, real cookie protocol or provider behavior is implemented.

## Current integration evidence

[HLD-21C](work-items/HLD-21C.md) implements the third contribution: strict APIs and a direct
draft initially containing three real views. Consult actual check results there and in its
PR. HLD-21D below implements the subsequent Guided/design contribution.
Human/hosted/prerequisite/publication reviews remain.

## HLD-21D implementation

[HLD-21D](work-items/HLD-21D.md) adds Guided, Architecture and Request sequence to the
direct draft: eight Java-targeted checkpoints and 25 curated states in three manual paths.
Shared targets select a direct request or a whole scheduled fault, with exactly one match.
Technical checks are recorded in its work item; human/hosted/prerequisite/publication gates remain
pending. Earlier three-view descriptions record HLD-21C scope, not the current UI.
