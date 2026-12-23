# Contracts

This directory is the machine-readable boundary between authored content, the Java API, and the React application.

- `openapi.json` defines current HTTP requests, responses, errors, simulation events, and model data.
- `catalog.schema.json`, `questions.schema.json`, `resources.schema.json`, `checkpoints.schema.json`, `workshop.schema.json`, and `learning-paths.schema.json` define authored JSON.
- `examples/` contains inputs checked against OpenAPI plus explicitly named draft domain input/result examples checked against their standalone schemas.
- `frontend/src/api/generated.ts` is generated. Do not edit it directly.

Run contract generation and validation from `frontend/`:

```bash
npm run contracts:generate
npm run contracts:validate
npm run contracts:check
```

`contracts:check` exports canonical queue-capacity, delivery and data-access schemas into OpenAPI, regenerates the committed TypeScript and both delivery/data-access descriptor schema outputs and fails when these differ, then validates content shape and semantics. Semantic checks cover unique IDs, prerequisite references and cycles, content paths, lesson heading order, question ownership and answers, source references, capability-to-model references, and guided checkpoints (the `guided` capability requires `checkpointsPath`; each target's kind and semantic selector must exist in its simulation's actual event or outcome contract). Java tests run each checkpoint's preset and resolve its actual target evidence. Workshop checks validate stable stage/answer identities, versions, source references, published experiment links, and the full-journey publication guard. Isolated negative fixtures run as part of `contracts:validate`; Java separately validates packaged case resources and catalog prerequisite references, publication closure and cycles at startup, including Java-only builds. These checks do not establish manual release readiness.

## Case discovery

`GET /api/v1/case-studies` returns an array of `CatalogEntry` metadata for startup-validated, published workshops, sorted by catalog order then ID. Draft/planned cases are omitted; the current production catalog yields `[]`. Explicit authored draft detail routes stay available for review. This additive endpoint does not change workshop schemas, content/model versions, answer storage or the topic collection. See [the discovery decision](../docs/decisions/0014-published-case-discovery.md).

## Published search

`GET /api/v1/search` accepts one `q`, `level` and `capability` parameter each; unknown/repeated filters return 400. Blank queries return no results; nonblank queries use 2–100 UTF-16 code units with case/compatibility normalization and literal whitespace-separated terms. `SearchResponse` schema version 1 returns at most 20 `SearchHit` entries, total match count and plain excerpts of at most 222 Unicode code points. Optional stage ID/title are omitted for topics. All result routes derive from published catalog IDs. This additive contract does not change simulator versions or answer backups.

## Versioning

The HTTP contract version is the OpenAPI `info.version`. Each simulation request records `schemaVersion` and `modelVersion`; incompatible values are rejected. Increase the model version when behavior changes enough to alter replay. Increase the schema version when the request or trace shape becomes incompatible. Preserve examples for every supported version.

OpenAPI describes what the running server returns. JSON Schema establishes structural validity; Java tests remain responsible for model semantics, and human review remains responsible for technical and teaching quality.

## Draft queue capacity contract

`queue-capacity.input.schema.json` and `queue-capacity.result.schema.json` own the
`queues-tail-latency` shape (`1.0` schema, `1.0.0` model). The deterministic exporter in
`frontend/scripts/sync-simulation-contracts.mjs` derives its OpenAPI components with internal refs; the same exporter derives `GuidedCheckpoint` from
`checkpoints.schema.json`, with exactly one cache-operation or queue-job selector;
generated frontend types derive from OpenAPI. HTTP contract version `1.1.0` added explicit
`GET /api/v1/draft/topics/{id}` and queue descriptor/run endpoints. Draft topic lookup rejects
published/planned/case IDs; published collections and search exclude the queue topic.

Jobs have unique bounded ASCII IDs, nondecreasing arrivals and individual service durations.
JSON Schema checks parsed fields/types/ranges; Java additionally rejects duplicate keys,
trailing roots, nonintegral token spellings, repeated IDs and unordered arrivals. Missing/null
or coerced values cannot silently become defaults. Seed metadata uses signed JavaScript-safe
integers. Queue capacity counts waiting jobs only. Typed snapshots drive playback, and
completed metrics exclude rejected/unfinished jobs. The two baseline examples are validated
by the content gate and compared with actual Java serialization and packaged HTTP output.
See [decision 0024](../docs/decisions/0024-draft-queue-experience.md). HTTP version `1.2.0` adds
job-based guided targets without changing simulation versions; queue content `1.1.0` supplies
eight checkpoints. [Decision 0025](../docs/decisions/0025-shared-guided-simulation.md) records
selector narrowing and evidence/lifecycle boundaries.

Learning paths contain ordered canonical module references and purposes, with optional deeper
references. Shape/size/schema checks reject unsupported fields; semantic checks require unique
path/module IDs, existing catalog references, and every prerequisite earlier in the main/optional
order. Java repeats these checks at startup. The API resolves published entries and current answer
identities, hiding entry/activity metadata for draft/planned steps. Browser tests validate the
actual Java response against OpenAPI and separately assert the draft publication boundary.

## Draft queue delivery contract

`queue-delivery.input.schema.json` and `queue-delivery.result.schema.json` describe the
illustrative `queues-delivery` model (`1.0` schema, `1.0.0` model). HLD-14A supplied the
standalone Java model and schemas. HTTP version `1.3.0` adds its descriptor/run endpoints and
an explicit draft learning route with Playground, Study and Practice. Published topic/search
collections and learning paths continue to exclude the draft. HLD-14C adds eight Guided
checkpoints plus authored Architecture/Message sequence views under HTTP 1.4.0.
The deterministic exporter derives delivery components and generated frontend aliases from
these canonical schemas. It also generates the descriptor validation schema from only the
reachable OpenAPI components, with its own drift check.

Inputs use bounded ASCII identities, explicit enqueue/failure/lost-ACK schedules and signed
JavaScript-safe seeds. JSON Schema checks closed fields, types and bounds. Java additionally
checks unique identities, referenced schedule subjects, loss selectors, chronological
alternating crash/recovery actions and the ACK-before timing inequality. The schema accepts
parsed JSON values. The model-specific HTTP controller additionally rejects duplicate keys,
trailing roots, missing/null fields and numeric strings, fractions, exponents or booleans used
for integer fields.

Result events carry typed post-event entity changes. Each kind requires its applicable
message/attempt/consumer identities; only `effect.committed` carries a ledger append. Lease,
effect and ACK states remain separate, including transient crash and expiry states inside
atomic event batches. Java tests reconcile these changes with final state, outcomes and metrics.
Unavailable nullable fields may be omitted by the configured mapper. Limited runs require a
stop reason and leave `acknowledgedWithoutEffect` unavailable; empty ACK/effect populations
leave latency statistics unavailable. Neither ACK policy promises exactly-once business effects.

The baseline input and actual Java-serialized result in `examples/` are checked by
`contracts:validate`; the delivery fixture suite adds positive boundary and meaningful negative
checks. Its derived limited structural fixture is explicitly distinguished from an executed
limited simulation. Serialization comparison and causal semantics remain Java test responsibilities.
The delivery API methods load their Ajv validator and canonical schemas lazily; existing
published routes do not eagerly load that compiler. Compatibility checks reject unsupported
shapes, unsafe entity references and unordered traces, and correlate seed, initial workload
identities/times and fault selector metadata with the captured request. They validate evidence
without manufacturing outcomes or latency statistics. The existing pinned Ajv package is
classified as a production dependency; no separate validation vocabulary is maintained.
See the [delivery implementation handoff](../docs/QUEUE_DELIVERY_IMPLEMENTATION_PLAN.md).

## HTTP resource failures

Every API POST has a raw-body ceiling (default 256 KiB), including chunked/unknown-length
bodies. The five simulation run endpoints also have a complete serialized-result ceiling
(default 4 MiB) and share process-local synchronous admission (default 2, no queue).

- 413 `request_too_large`: reduce the workload before sending it again.
- 422 `result_too_large`: reduce the workload to obtain a complete deliverable result.
- 503 `simulation_busy`: keep inputs and retry explicitly; `Retry-After: 1` is a delay hint,
  not a promise of capacity after one second.

All use the closed `ApiError` shape: `code`, `message`, `fieldErrors`, and required ISO
`timestamp`. This timestamp was already emitted by Java; HLD-11A reconciles its omission
from OpenAPI. No successful-response shape, model/schema version, or answer backup changes.
An HTTP overload failure is distinct from a rate-limiter decision inside a simulated run.
See [decision 0021](../docs/decisions/0021-http-simulation-resource-guards.md) for configuration and limits.

## Delivery Guided targets

HTTP 1.4.0 extends canonical Guided targets with exactly one new closed family:
`messageId`, `attemptId`, `kind`, `occurrence`. IDs must agree with the bounded modeled attempt;
both fields are required together. New delivery occurrence is 1–10,000. Existing `operation`
and `jobId` targets preserve their JSON, kind grammar and positive occurrence rules.
The exporter verifies the delivery kind union against the actual event schema
required/non-null conditional capabilities, including `message.dead-lettered`; pure consumer
and enqueue events cannot claim an attempt selector. Java teaching fixtures resolve all eight
authored targets and source timelines. Model/schema remain 1.0.0/1.0.

## Draft data-access contract

HTTP `1.5.0` adds `data-access-models` descriptor/run delivery. Its canonical
`data-access.input.schema.json` and `data-access.result.schema.json` describe finite sequential
access analysis, schema `1.0`/model `1.0.0`. The result references the canonical input owner
for captured inputs and record identities; the exporter maps these references to normal
OpenAPI components. The descriptor validation subset is generated, lazy-loaded and drift-checked.

Inputs have four closed operation variants, inclusive ordering-key ranges, bounded ASCII IDs
and collections, and no seed or time field. Java checks initial ID/scoped-key uniqueness,
operation identity and range ordering; the strict controller also rejects duplicate keys,
trailing roots, mixed/unknown fields and coerced/nonintegral tokens. Results distinguish query
and insert outcomes, omit inapplicable nullable fields and keep index/base work separate.
The frontend validates captured-request and ID/invariant correlations, without computing
query matches or work counters. Actual Java baseline artifacts are checked by Node schemas,
Java serialization and copied-jar/container smoke. Every draft simulation needs an explicit
golden-fixture mapping; packaged checks fail rather than silently skip missing evidence.

The topic remains draft with Playground, Study and Practice. Published collections, search
and learning-path destinations exclude it. [HLD-15A](../docs/work-items/HLD-15A.md) records
applicable checks and remaining teaching/publication gates.

## Data-access Guided outcomes

HTTP `1.6.0` adds the fourth closed target family
`{operationId, kind, occurrence: 1}`. It selects an actual ordered data-access outcome,
with the canonical identifier grammar and four operation kinds. Unique operation IDs mean
occurrence two is invalid. Legacy event families and constructors preserve their behavior;
mixed families reject. Content checks resolve supported canonical scalar references and
validate against actual `outcomes`, rather than introducing an artificial `events` array.
Content `1.1.0` authors eight checkpoints over seven unchanged presets. Schema/model stay
`1.0`/`1.0.0`. See [decision 0030](../docs/decisions/0030-guided-data-access-outcome-targets.md).

## Standalone reservation evidence

The HLD-16A standalone `transactions-isolation.input.schema.json` and
`transactions-isolation.result.schema.json` define the Java analysis now exported through HTTP 1.7 reservation endpoints. Input owns shared identifiers and captured-input definitions; result references
that canonical owner. Compile/register input before result. Closed conditional shapes omit
inapplicable READ/attempt fields, retain observations in terminal actor states and require
firstViolationStepId exactly for a violated history. Unsafe allocated/accounted quantities
are allowed above initial stock so the teaching counterexample is representable.

Actual unsafe and protected examples are produced by the configured Java mapper and compared
without rewriting in ordinary verification. Isolated Node fixtures validate them and reject
wrong shapes. Java validates identity/order relations and computes behavior/invariants; schema
checks alone cannot prove those semantics. HTTP 1.7 exports the canonical input/result through GET `/api/v1/simulations/transactions-isolation`
and POST `/api/v1/simulations/transactions-isolation/runs`. Its closed descriptor supplies six
Java limits and eight presets whose prompt is `description`; default is `unsafe-baseline` by ID.
The generated reachable descriptor schema supports lazy runtime validation. The endpoint
requires integer JSON tokens and rejects decimal/exponent tokens, even when their numeric
value is integral; JSON Schema integer validation alone cannot distinguish those spellings.
Existing 400/413/422/503/500 guards apply; business rejection and unsafe invariant failure are
valid completed 200 analyses. [HLD-16B](../docs/work-items/HLD-16B.md) records integration. See [HLD-16A](../docs/work-items/HLD-16A.md).

HTTP `1.8.0` adds the fifth closed Guided target `{stepId, kind, occurrence: 1}` for actual
reservation outcomes. Its three kind names and scalar identifier owner are checked against
canonical ReservationOutcome capabilities. It does not widen the data-access operationId
family or three event families. Content associates each selector with its actual model family;
Java fixtures verify the named step exists in its preset. Legacy constructors, omitted-null
wire shapes and renderer matchers remain compatible. See [HLD-16C](../docs/work-items/HLD-16C.md).

## Atomicity Guided outcomes

HTTP `1.10.0` extends the fifth stepId family with the nine actual AtomicityOutcome kinds.
The schema union is checked against both canonical result definitions. Content validation
resolves each simulationId and rejects cross-model kinds, mixed selector families, missing
step IDs and occurrence other than one. No sixth target family or synthetic event clock is
introduced. Content `1.3.0` preserves the original eight reservation checkpoints and appends
eight atomicity checkpoints, each executed by its model's Java teaching fixture.
Both model/schema versions and goldens remain unchanged. See
[HLD-17C](../docs/work-items/HLD-17C.md) and
[decision0036](../docs/decisions/0036-atomicity-guided-sessions.md).

## Standalone timeouts and retries foundation

`timeouts-retries.input.schema.json` and `.result.schema.json` define the bounded,
completed-only Java caller/dependency experiment, schema 1.0/model 1.0.0. The four
`examples/timeouts-retries-{baseline,backoff,deadline,jitter}-{input,result}.json` pairs
are serialized from the actual Java model. They distinguish caller timeout, accepted
work that continues, bounded retry scheduling, backoff recovery, deadline-blocked proposals
and seeded jitter. The standalone schemas and Node fixtures validate closed shapes,
local state categories, event field capabilities and bounds. Java owns policy execution,
identity relationships, ordering, arithmetic, snapshot history and final metrics.

These standalone artifacts add no endpoint, OpenAPI component, catalog capability or
React renderer. They establish no business-effect deduplication, real network behavior,
server cancellation, database isolation or durable recovery guarantee.

## Retry HTTP and learning draft

HLD-18B connects the standalone foundation to HTTP 1.11.0 without changing model/schema
replay versions. GET `/api/v1/simulations/timeouts-retries` returns RetryDescriptor with
thirteen Java-derived limits and eight presets. POST `/runs` accepts the canonical input
and returns the complete RetryResult. Strict token/closed-field parsing, byte/admission
limits and existing structured errors apply. Legal caller failures are completed 200 results.

The exporter derives RetryInput, RetryResult and their definitions from canonical schemas;
generated TypeScript aliases expose them. The lazy `retry-descriptor.schema.json` includes
only its five reachable definitions. Actual Java descriptor and all four input/result pairs
are validated as evidence. Its named default is `late-work`; `baseline` is only a golden
artifact name. HLD-18B initially exposed Study, Simulation and Practice. See
[HLD-18B](../docs/work-items/HLD-18B.md) and
[decision 0038](../docs/decisions/0038-retry-api-and-playback.md) for actual gates and limits.

HLD-18C adds HTTP 1.12.0 checkpoint target branches for actual retry requests and attempts.
The three request-level kinds require `requestId`, `kind` and `occurrence`; eight attempt-level
kinds also require a matching `attemptId`. Each branch is closed and bounded to occurrence
1–384. Generation reconciles both kind partitions with the canonical result schema's actual
selector capabilities. Content checks enforce request/attempt association and model-specific
support; Java executes all eight authored checkpoint presets. Existing target families remain
unchanged. Retry content 1.1.0 declares Guided with its actual checkpoint resource. The model
and schema replay versions remain unchanged; the draft is not published. See
[HLD-18C](../docs/work-items/HLD-18C.md) and [decision 0039](../docs/decisions/0039-retry-guided-semantic-targets.md).

## Idempotency standalone foundation

`idempotency.input.schema.json` and `idempotency.result.schema.json` freeze the separate
schema 1.0 / model 1.0.0 foundation. Nine actual configured-Java input/result pairs compare
unprotected writes, split effect/result publication and atomic current-key recheck. These
artifacts do not register an HTTP endpoint, OpenAPI component, catalog topic or React view.

Input fields, enums, identities and bounds are closed. Result schemas distinguish private
preparation, published effects, active/expired retained-key history, stable receipts and
caller observation. Mode-specific capability rules prevent a split crash gap from masquerading
as atomic publication. Java owns complete program grammar, ordered time, scoped references,
payload/effect/receipt association, expiry, transitions, metrics and exact replay. JSON Schema
checks parsed values; strict HTTP token/body parsing is a later integration gate.

Ordinary Java verification compares all nine pairs without writing; the explicit authoring
command is in [CONTRIBUTING](../CONTRIBUTING.md#standalone-idempotency-examples). Maximum-boundary
serialization is measured without committing a giant trace. Consult
[HLD-19A](../docs/work-items/HLD-19A.md), [the staged plan](../docs/IDEMPOTENCY_IMPLEMENTATION_PLAN.md)
and [decision 0040](../docs/decisions/0040-idempotency-effect-and-result-boundary.md) for actual
checks and pending API/UI work. No real storage, provider or physical durability is claimed.

## Idempotency HTTP and learning draft

HLD-19B integrates the unchanged foundation through HTTP 1.13.0. GET
`/api/v1/simulations/idempotency` exposes eleven Java-derived limits, the explicit
`unprotected-response-loss` default and nine canonical presets. POST `/runs` accepts only
the complete closed input program. Unknown/null/coerced/duplicate/trailing tokens reject;
existing shared byte/result/admission guards retain their error/recovery semantics. Legal
conflict, response loss and handler crash remain 200 completed simulation evidence.

`idempotency.descriptor.schema.json` is the canonical descriptor source. The exporter
resolves its reachable definitions into OpenAPI and a small lazy descriptor subset; generated
TypeScript types are aliases over that HTTP contract. Input/result schemas and all nine model
pairs remain unchanged. React checks shape and static captured-input/reference/history
consistency, selects actual initial/post-step snapshots and displays Java metrics without
recomputing behavior. No checkpoint family is added in this contribution.

The actual GET descriptor example is authored only through the explicit method/flag in
[CONTRIBUTING](../CONTRIBUTING.md#standalone-idempotency-examples); ordinary checks compare
without writing. See [HLD-19B](../docs/work-items/HLD-19B.md) for actual integration checks.
HLD-19C advances HTTP to 1.14.0 and extends the existing closed step-selector family
with the sixteen actual idempotency outcome kinds. Old selector shapes remain valid;
content/client checks resolve model-specific capabilities. Eight new checkpoint activities
use content 1.1.0. The model pairs and reachable lazy descriptor schema remain unchanged.
See [HLD-19C](../docs/work-items/HLD-19C.md) for actual Guided/design verification.
Human/hosted/prerequisite release review and publication remain pending.

## Workshop experiment destinations

HTTP 1.15.0 adds a required immutable `experimentDestinations` array beside case entry and
workshop. Each closed row supplies `topicId`, `status` and the exact matching local topic
route. Java resolves canonical references; the lazy detail schema and client guard check
shape, coverage, uniqueness and status/path identity. Canonical Workshop schema 1, existing
URL-shortener content/version and simulation contracts remain unchanged. Draft eligibility
is separate from published workshop/prerequisite gates. See [HLD-20A](../docs/work-items/HLD-20A.md).

## Standalone Scaling & State contracts

`scaling-state.input.schema.json` and `.result.schema.json` describe the bounded read-only
preference model (schema `1.0`, model `1.0.0`). The 13 `examples/scaling-state-*-{input,result}.json`
pairs come from the configured Java mapper: nine canonical presets plus zero web waiting
capacity, recovery/arrival, running orphan and queued orphan/missing-lookup fixtures.
There is no HTTP endpoint, OpenAPI component, catalog capability or frontend renderer yet.

The content gate validates every pair. Strict Node fixtures check closed nested objects,
versions, enums, types and bounds; placement-specific fields; page/read/worker knowledge;
atomic failure membership fields; and population-specific latency availability. Store reads
that outlive a failed caller keep their own history without creating a returned page.
Input permits absent/null inapplicable fields; result serialization omits absent facts,
so an explicit null result fact is invalid. Embedded input shape is checked against the
standalone input schema. Schemas do not prove cross-array references, ordered schedules,
causality, arithmetic, duplicate JSON-key rejection or integer token spelling. Java domain
and semantic tests own relational/execution validation; raw transport is a later API gate.

Ordinary `ScalingStateGoldenTest` compares parsed JSON with actual Java serialization,
round-trips records and checks repeat replay; it never repairs examples. Intentional authoring:

```bash
(cd backend && ./mvnw -B -Dtest=ScalingStateGoldenTest -Dhld.writeScalingStateGoldens=true test)
(cd frontend && npx prettier --write '../contracts/examples/scaling-state-*.json')
```

Review those diffs before running ordinary verification. This flag touches only Scaling &
State examples. Production Java, other model goldens, versions and generated API types are
unchanged. See [HLD-21B](../docs/work-items/HLD-21B.md) and [the staged plan](../docs/SCALING_STATE_IMPLEMENTATION_PLAN.md).

## Scaling & State HTTP integration

HTTP1.16.0 adds `GET /api/v1/simulations/scaling-state` and `POST .../runs`. Closed raw parsing
rejects duplicate keys, trailing roots, coercions and nonintegral tokens before Java execution.
Existing request/whole-response/admission guards apply. The standalone descriptor and actual
Java example join the canonical input/result schemas; deterministic export retains embedded
input references and generates TypeScript. Ordinary descriptor verification compares without
writing; intentional authoring uses `-Dtest=ScalingStateApiTest -Dhld.writeScalingStateDescriptor=true`.
The direct draft advertises study/simulation/practice only; published discovery is unchanged.
See [HLD-21C](../docs/work-items/HLD-21C.md). Earlier standalone-only descriptions are historical.

## Scaling Guided targets (HLD-21D)

HTTP1.17.0 extends the shared checkpoint target with `scheduleId`, kind and occurrence1
for a whole Scaling node/store fault. Direct request events use `requestId`; Scaling never
combines the two identities or selects one affected member of an atomic fault. Canonical
kind applicability drives the generator/client. The shared request branch includes both
retry and Scaling kinds; model-aware validation preserves retry's prior capability/bounds
and requires Scaling occurrence1 and preset-owned request/schedule IDs. The Guided adapter
requires exactly one actual event before revealing explanations. Java model/schema versions
and prior serialized model examples remain unchanged.

## Standalone Replication contracts

`replication.input.schema.json` and `.result.schema.json` describe the bounded logical
leader/follower model (schema `1.0`, model `1.0.0`). The 13 `examples/replication-*-{input,result}.json`
pairs come from the configured Java mapper: nine canonical presets plus `equal-time-loss-copy`
(reversed equal-time order), `early-rejections` (copy/apply/promotion before their precondition
and unchanged repeats), `no-leader-reads` (no-reference and unavailable reads, rejected
no-leader write, repeated loss/promotion, post-promotion transfer/apply) and
`promoted-wait-then-loss` (an epoch 2 write waiting under follower application, then loss of the
promoted leader). These are contract fixtures, not public presets. There is no HTTP endpoint,
OpenAPI component, catalog capability or frontend renderer yet.

The content gate validates every pair. Strict Node fixtures check closed nested objects,
versions, enums, coercions and bounds (at most 32 actions and 12 WRITE actions); per-kind
action fields; caller-status placement/acknowledgment facts; read value/reference
availability by freshness; epoch/promotion/active-leader agreement; and which actions may
acknowledge, create uncertainty or be unchanged. Input permits absent/null inapplicable
fields; result serialization omits absent facts, so an explicit null result fact is invalid.
Schemas do not prove unique identities, write references, nondecreasing time, prefix
contents, acknowledgment timing, arithmetic, duplicate JSON-key rejection or integer token
spelling. Java owns those; raw transport is a later API gate.

Ordinary `ReplicationGoldenTest` compares parsed JSON with actual Java serialization,
round-trips records and checks repeat replay; it never repairs examples. Intentional authoring:

```bash
(cd backend && ./mvnw -B -Dtest=ReplicationGoldenTest -Dhld.writeReplicationGoldens=true test)
(cd frontend && npx prettier --write '../contracts/examples/replication-*.json')
```

Review those diffs before ordinary verification. This flag touches only replication examples.
Production Java, other goldens, versions and generated API types are unchanged. See
[HLD-22B](../docs/work-items/HLD-22B.md) and [the handoff](../docs/REPLICATION_IMPLEMENTATION_PLAN.md).

## Replication HTTP (1.18.0)

`GET /api/v1/simulations/replication` returns the canonical descriptor
(`replication.descriptor.schema.json`, example `examples/replication-descriptor.json`): the
nine actual Java presets with prediction prompts, limits derived from the validator
constants, versions and assumptions. `POST /api/v1/simulations/replication/runs` parses raw
JSON strictly (duplicate keys, trailing tokens, unknown/missing fields, string or fractional
integers and invalid enums are 400 before execution), then runs the unchanged Java model.
Shared byte, response-size and admission guards apply. OpenAPI components are exported from
the standalone schemas by `sync-simulation-contracts.mjs`; the frontend validates descriptors
and results with the same schemas. Model/schema versions and all goldens are unchanged. See
[HLD-22C](../docs/work-items/HLD-22C.md).

## Standalone partitioning contracts

`partitioning.input.schema.json` and `.result.schema.json` describe the bounded placement,
fan-out, skew and resharding model (schema `1.0`, model `1.0.0`). The 12
`examples/partitioning-*-{input,result}.json` pairs come from the configured Java mapper:
nine canonical presets plus three contract-only fixtures (an owner visited without a match,
a one-partition layout, and a zero-load epoch followed by a hottest tie). There is no HTTP
endpoint, OpenAPI component, catalog capability or frontend renderer yet.

The content gate validates every pair. Strict Node fixtures check closed nested objects,
versions, enums, types and bounds; step-kind applicability (applicable fields required,
inapplicable fields absent or null in input); hash/range state facts (bucket and key hash
versus inclusive bounds); request/insert/reshard event shapes; and loaded/idle epoch facts.
Result serialization omits absent facts, so an explicit null result fact is invalid. The
embedded input is checked against the standalone input schema. Schemas do not prove unique
identities, ascending range bounds, an unbounded last range, placement, routing, arithmetic,
moved records, duplicate JSON-key rejection or integer token spelling; Java owns those.

Ordinary `PartitioningGoldenTest` compares parsed JSON with actual Java serialization,
round-trips records and checks repeat replay; it never repairs examples. Intentional authoring:

```bash
(cd backend && ./mvnw -B -Dtest=PartitioningGoldenTest -Dhld.writePartitioningGoldens=true test)
(cd frontend && npx prettier --write '../contracts/examples/partitioning-*.json')
```

This flag touches only partitioning examples. See [HLD-23B](../docs/work-items/HLD-23B.md)
and [the staged plan](../docs/PARTITIONING_IMPLEMENTATION_PLAN.md).
