# Application architecture

Status: the foundation and four published modules (`request-flow`, `capacity-estimation`, `distributed-rate-limiter`, `cache-aside`) implement the defaults below except where a row or paragraph is marked **planned**. Record consequential changes in an architecture decision.

## 1. Stack and boundaries

| Area           | Default                                                                                                                                                                                                               | Reason                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Frontend       | React, TypeScript, Vite, React Router                                                                                                                                                                                 | Familiar repository family; typed UI contracts; browser application with separate Java API                                 |
| Styling        | CSS with semantic tokens and scoped component styles                                                                                                                                                                  | Consistent themes, visible focus, controlled dependencies                                                                  |
| Server data    | Typed fetch client initially; add a cache library if repeated data flows justify it                                                                                                                                   | Keep first slice small; centralize errors and cancellation                                                                 |
| Static content | Markdown with pinned GFM table support, structured JSON metadata/questions, code-native diagrams                                                                                                                      | Reviewable content and validation without a CMS                                                                            |
| Topology       | SVG for initial fixed topology; evaluate React Flow for later editing                                                                                                                                                 | Playback does not initially require a graph editor                                                                         |
| Backend        | Java 17 bytecode, Spring Boot 4, Maven Wrapper; CI on Java 21                                                                                                                                                         | Works with the owner's local Java 17 and remains tested on the newer CI LTS                                                |
| Execution      | Plain Java domain modules and deterministic discrete-event engine                                                                                                                                                     | Testable without Spring or external infrastructure                                                                         |
| Contracts      | OpenAPI 3.1 for HTTP/events; JSON Schema 2020-12 for authored data                                                                                                                                                    | Shared validation and generated TypeScript types; see [decision 0002](decisions/0002-contracts-generate-frontend-types.md) |
| Tests          | JUnit, Spring API tests; Vitest and React Testing Library; Playwright browser journeys against the packaged backend and production build (`npm run e2e`; real API journeys and explicitly mocked failure/retry cases) | Verify model semantics, integration, and actual learning journeys                                                          |
| Delivery       | One frontend build and one backend image; optional Docker Compose                                                                                                                                                     | Simple local and hosted deployment                                                                                         |

React's documentation describes Vite-based setups and their routing/data-fetching responsibilities. Spring Boot 4 supports the selected Java 17 baseline. See [official sources](RESOURCES.md#implementation-references) and [decision 0001](decisions/0001-java-runtime-baseline.md). Dependencies are pinned in the Maven build and npm lockfile.

## 2. Runtime shape

```mermaid
flowchart LR
    Browser[React application] -->|same-origin /api/v1| Proxy[Development or hosting proxy]
    Proxy --> API[Spring Boot API]
    API --> Catalog[Validated catalog and lesson resources]
    API --> Runner[Bounded simulation runner]
    Runner --> Models[Plain Java scenario models]
    Browser --> Local[Browser progress and design drafts]
    Sources[Markdown and JSON in Git] --> Build[Validation and resource packaging]
    Build --> Catalog
```

The application is a modular monolith. The systems drawn inside a simulation are modeled entities, not separate deployed services. Reading content and simulation execution have separate frontend routes and code chunks.

### Repository layout

Current layout:

```text
frontend/
  e2e/                    Playwright browser journeys (`*.e2e.ts`)
  src/app/                routing and application shell
  src/pages/              lazy module/workshop routes, home, not-found
  src/components/         ModuleShell, async states, shared controls
  src/features/learning/  Study and Practice views shared by topics
  src/features/<module>/  request-flow, capacity-estimation, rate-limiter, cache-aside
  src/hooks/              small shared hooks such as page titles
  src/api/                generated OpenAPI types, type aliases, API client
  scripts/                content and contract validation
backend/
  pom.xml, mvnw, .mvn/
  src/main/java/com/hld/  api, catalog, simulation (+ engine), cache, ratelimit, estimation, queues
  src/test/               model, engine, and API tests
content/
  catalog.json            canonical publication metadata
  learning-paths.json     bounded ordered references and editorial purposes
  topics/<id>/            lesson.md, questions.json, resources.json, checkpoints.json (guided)
  case-studies/<id>/      workshop.json, resources.json (authored draft workshops)
contracts/                OpenAPI, JSON Schemas, API examples
scripts/                  planning-document validation
docs/                     plans, decisions, work items, templates, evidence
```

**Planned** additions, created only when their work item needs them: workshop publication after release review (HLD-09C); shared Practice/Guided answer storage, import/reset, Continue learning, bookmarks, the first learning path and explicit completion marks are implemented in `features/learning/` and their lazy routes. Semantic fixtures currently live in backend tests rather than a top-level `fixtures/` directory.

Backend model packages are organized by capability, not one enormous controller or service per topic. Each model has its own typed event schema with a closed `kind` vocabulary. A shared model interface and renderer registry are **planned** only if a concrete second consumer needs them (see [SIMULATION_SPEC.md](SIMULATION_SPEC.md#3-proposed-java-interface)).

`queues/` contains a pure Java queue-capacity model with immutable typed state/events/outcomes
and a queue-local admission collector, registered through a small Spring configuration. Its
standard descriptor/run API supports the explicitly requested draft topic at
`/draft/topics/queues-tail-latency`. React selects returned snapshots without a second queue
engine. Standalone model schemas export deterministically into OpenAPI and generated types;
see [decision 0024](decisions/0024-draft-queue-experience.md). The queue draft now adds eight
Guided checkpoints and authored architecture/job-path views. Cache and queue adapters use
a small shared `GuidedSimulation` component for storage/reset/version/pending behavior;
concrete adapters own Java requests, semantic target selection and playback. Its target
union is cache-operation or queue-job ID, never array position; see
[decision 0025](decisions/0025-shared-guided-simulation.md).

## 3. Catalog and content

`content/catalog.json` is the single source for topic identity, prerequisites, order, level, publication state, and available capabilities. Frontend routes and backend lookup derive from it. Startup/build fails on duplicate IDs, unknown/self/duplicate prerequisite IDs, cycles, and published entries requiring unfinished prerequisites. [HLD-09C-C](work-items/HLD-09C-C.md) closes the Java startup gap; frontend content validation also checks this graph. Other resource/capability/source checks remain governed by the build and workshop validators.

Separate editorial status (`planned`, `draft`, `published`) from capabilities (`study`, `simulation`, `estimator`, `case-study`, `practice`). A published lesson may have no simulation; a declared simulation capability requires a registered, validated model. Public home navigation shows published topics and loads a separate published-case collection. Cases are sorted by canonical order, then ID; only startup-validated published case resources appear. An empty collection hides the workshop section, and its loading/error/retry state does not block foundation modules. The draft workshop is available only by explicit case URL; it is excluded from both discovery collections and topic endpoints. See [decision 0014](decisions/0014-published-case-discovery.md). Planned entries can appear only as clearly labeled roadmap information.

Workshops use `workshopPath` and `GET /api/v1/case-studies/{id}` with `{entry, workshop, experimentDestinations}`. Java loads a matching canonical case path at startup. Typed stages and related-experiment links are checked against the content and API contracts; incomplete cases fail the publication guard. See [decision 0010](decisions/0010-draft-workshop-content-and-answers.md). Optional authored walkthroughs carry bounded participants and ordered steps in the same resource; Java validates endpoint references and React renders manual selection plus a full text equivalent, with no execution claims. See [decision 0012](decisions/0012-authored-workshop-walkthroughs.md). [Decision 0016](decisions/0016-workshop-eligibility-clock-and-objective.md) clarifies the authored expiry clock/decision boundary and aligns Requirements with Operations; no simulation or HTTP contract changes.

Package validated lessons and metadata into the backend artifact during build; do not depend on the process working directory or fetch GitHub at runtime. The build must run from a clean checkout and Docker context with those resources included. Do not execute authored MDX or arbitrary HTML. Sanitize rendered content and SVGs; diagram generation must not permit script execution or uncontrolled file/network access.

Authored learning paths reference canonical module IDs rather than copying titles, prerequisites or publication state. Java checks prerequisite order and resolves published destinations and current answer identities at startup. Draft/planned steps remain labeled upcoming guidance with no runnable link; optional unpublished references are omitted. See [decision 0019](decisions/0019-catalog-derived-learning-path.md).

## 4. Initial API contract

The topic endpoints serve all four published topics. Simulation endpoints are implemented for `request-flow`, `distributed-rate-limiter`, `cache-aside`, and the draft `queues-tail-latency`; estimator endpoints for `capacity-estimation`. Case-study delivery serves the draft URL-shortener resource (Requirements through Defense) by explicit ID. Search is implemented over packaged published content; catalog stats remain **planned**.

| Endpoint                                    | Purpose and behavior                                                                                                                                                                                 |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/topics`                        | Published metadata with capabilities and prerequisite IDs                                                                                                                                            |
| `GET /api/v1/topics/{id}`                   | Lesson, structured questions/resources, declared experiment or estimator references                                                                                                                  |
| `GET /api/v1/draft/topics/{id}`             | Explicit draft topic lesson/questions; published, planned and case IDs return 404; no discovery collection                                                                                           |
| `GET /api/v1/simulations/{id}`              | Version, input schema, defaults, presets, limits, model assumptions                                                                                                                                  |
| `POST /api/v1/simulations/{id}/runs`        | Validate and execute one bounded simulation, returning a complete trace                                                                                                                              |
| `GET /api/v1/estimators/{id}`               | Read estimator defaults, presets, limits, and assumptions                                                                                                                                            |
| `POST /api/v1/estimators/{id}/calculations` | Return unit-aware calculations, intermediate values, assumptions, and sensitivity range                                                                                                              |
| `GET /api/v1/search?q=...`                  | Implemented: literal term search over published titles, summaries, lessons and workshop stage narratives; optional level/capability filters, 100-unit query bound, 20 results plus total match count |
| `GET /api/v1/case-studies`                  | Published validated case metadata, ordered by catalog order then ID; draft/planned entries omitted, empty array when none are published                                                              |
| `GET /api/v1/case-studies/{id}`             | Implemented: authored draft/published case metadata and versioned stages/rubrics; unknown/planned/topic IDs return 404                                                                               |
| `GET /api/v1/learning-paths/{id}`           | Ordered guidance with canonical published metadata and current answer identities; unavailable steps have no destination/activity metadata                                                            |
| `GET /api/v1/catalog/stats`                 | Generated counts by publication state and available capability                                                                                                                                       |

Unknown IDs and unknown routes return 404. Invalid parameters return 400 with field paths and readable explanations. HLD-11A adds request-byte errors (413), oversized simulation-result errors (422), and process-local simulation admission errors (503 with `Retry-After: 1`). Invalid model fields remain 400. These HTTP guards are separate from a modeled rate-limiter rejection, which is an outcome inside a successful simulation response. Responses use one structured problem format with `code`, `message`, `fieldErrors`, and `timestamp`. No stack traces in client errors.

Simulation input is a flat, per-model object with `schemaVersion`, `modelVersion`, `seed`, and model-specific fields (for example `arrivalTimesMs`, or cache `operations`); `request-flow` v1.1.1 adds a bounded optional `failureSchedule`. Unknown fields are rejected. Results include versions, seed, status, events, per-request outcomes, metrics, and assumptions; limited runs add truncation reason, last virtual time, and incomplete counts. Cache-aside results also carry `initialState` and each event's post-event key state, which the playback renders ([decision 0006](decisions/0006-cache-event-key-state.md)); The draft queue model also returns initial and post-event worker/queue snapshots; request flow and rate limiting have no state snapshots. See [SIMULATION_SPEC.md](SIMULATION_SPEC.md) for accepted versions and envelope details.

Do not retain runs on the server initially. Playback and backwards seek are local operations over the returned trace. A run ID is for correlation, not a promise that a retrieval URL exists. Long-running jobs, cancellation, SSE, and run storage require a later decision if bounded synchronous execution becomes inadequate.

### Published-content search

`SearchService` builds an in-memory document list from `CatalogService` at startup: one document per published topic lesson, and one per published workshop stage (including rubric and walkthrough narrative). Draft/planned content and learner answers are excluded. Case stage links preserve semantic IDs. Case publication remains subject to its independent review gates.

Queries are explicit GET requests, with 2–100 UTF-16 code units or blank text and optional level/capability enums. Unknown/repeated filters return the structured 400 problem. Every normalized literal term must match; title matches precede summary then body matches. Catalog order/ID break ties, preserving case stage order. At most 20 hits are returned with a total match count and bounded plain excerpts. No external search service, fuzzy matching, stemming or arbitrary HTML rendering. See [decision 0015](decisions/0015-published-content-search.md).

The lazy `/search` React route preserves submitted criteria in the URL for refresh/history. Editing controls does not silently replace submitted results; a notice asks the learner to apply changes. Older responses are ignored, controls keep focus across submission, and clear/error/retry/no-result states remain explicit. No search text or result is persisted as learning progress.

## 5. State and persistence

- Content belongs in Git; simulation state is request-local and discarded after response.
- **Module tabs (implemented).** `ModuleShell` mounts a tab's panel on its first visit and keeps it mounted but hidden afterwards, so draft inputs, submitted runs, results, playback position, and practice answers survive tab changes without re-fetching or re-running. Anything that runs on its own reads `usePanelActive()` and pauses while hidden; request-flow playback pauses and waits for the learner to resume. Selecting a tab adds a history entry, so Back and Forward move between views; the default view has no `?view=` parameter, and an unsupported value is replaced by the default without a history entry. Presets stay disabled while a run is pending, so an older response cannot replace a newly selected preset.
- **Refresh and leaving a module.** Shared Practice choices, explanations, and reference-view state are saved through a versioned local adapter (HLD-08A; [decision 0008](decisions/0008-local-practice-answers.md)). Old content-version answers stay visible and require a fresh comparison. Corrupt/unsupported data is preserved; storage failures keep new work in session memory with downloads and a clear warning. Guided predictions/tradeoff choices now persist with derived checkpoint activity IDs; traces still require an explicit Java run after reload. HLD-08B adds validated import/conflict preview, named module reset, and save retry ([decision 0009](decisions/0009-answer-import-and-guided-state.md)). Invalid/stale imports and failed writes preserve existing answers. Playground inputs/runs/playback remain transient. The selected Guided checkpoint now uses a stable URL selector (HLD-10B).
- **Workshop navigation.** HLD-09B1 uses stable `?stage=` URLs for the ordered authored stages. Selecting a stage adds history; one stage is visible at a time. Stage selection is presentation state, not completion evidence. See [decision 0011](decisions/0011-workshop-stage-navigation.md).
- **Continue learning.** HLD-10B derives one latest meaningful saved activity per module from the HLD-08 envelope, validates it against current Java content, and resumes the exact Practice question, Guided checkpoint or workshop stage. Old/removed content is explicit; saved drafts remain labeled and outside published discovery. No visit/completion state or automatic model run is added. Practice uses `?view=practice&question=`, Guided uses `?view=guided&checkpoint=`, and workshops retain `?stage=`. See [decision 0017](decisions/0017-resume-recorded-learning.md).
- **Module bookmarks.** HLD-10C uses a separate strict, bounded navigation envelope and lazy `/bookmarks` route. Published entries share Save module; current Java topic/case collections validate titles, publication and destinations independently. Unavailable references stay in backups without guessed links. Bookmark export/import/reset is expressly separate from answers, with session fallback, preserved previous data and revision-bound preview. No completion evidence or answer migration is added. See [decision 0018](decisions/0018-local-module-bookmarks.md).
- **Workshop answers.** HLD-09A reuses the existing answer envelope for `<stage>-attempt`, `<stage>-revision`, and `<stage>-check-<criterion>` records. Original and revised reasoning remain distinct; a viewed reference or self-check does not imply completion. Older versions require fresh review. Shared backups/import/reset/recovery apply without a schema migration.
- **Explicit completion marks.** HLD-10E adds self-reported reading and exact-answer practice reviews to published core steps on the learning path. A separate bounded `hld-completion-v1` envelope preserves answer/bookmark compatibility. Visits, reference reveals and answer saves never mark completion; edits/version changes/removed activities invalidate counted reviews. Backups contain reviewed answer copies; explicit previewed replacement imports affect completion only, with corrupt-data preservation, stale/other-tab guards and session recovery. No whole-module/path mastery claim is made. See [decision 0020](decisions/0020-explicit-local-completion.md).
- Small preferences/progress use localStorage through a versioned adapter. Large experiment exports are downloaded, not silently stored without limits.
- Store topic IDs, activity states, bookmarks, local answers, and content versions. Avoid marking a topic mastered because the page was opened or scrolled.
- Export/import includes `schemaVersion`; validate size and shape, preview conflicts, and preserve existing completion by default; HLD-10E permits replacement only after an explicit completion-only preview and confirmation. User-authored answer conflicts need an explicit choice.
- Handle denied/quota-exhausted storage gracefully with in-memory use and an export option.
- Shareable scenario links may encode small validated parameters; large traces use files. Never put free-text personal notes into a URL automatically.
- Accounts, PostgreSQL persistence, and cross-device sync remain deferred until a concrete requirement justifies migrations, authorization, and maintenance.

## 6. Resource and security boundaries

Only built-in model IDs execute. No user Java compilation, arbitrary URLs, remote request probes, or shell execution. Required safeguards include request size, numeric bounds, node/request/event counts, concurrent-run limits, and response size. Current code validates bounded model inputs and per-run budgets. [HLD-11A](work-items/HLD-11A.md) adds independent API POST body limits, whole simulation-response byte limits, and process-local concurrent-run admission outside the models.

Implemented defaults: `request-flow` accepts at most 100 requests and 8 nodes; the rate limiter at most 500 requests; the shared runner allows 10,000 events, an estimated 2 MiB trace, 60 seconds of virtual time, and a 10-second wall-clock deadline checked cooperatively. The wall-clock deadline is an execution guard, not modeled behavior, so a run it stops is censored and not promised to replay identically. The byte budget covers the emitted events array and structured state, excluding the rest of the response. [HLD-04C](work-items/HLD-04C.md) verifies actual serialization and concurrent HTTP isolation. Its 26-call isolation fixture explicitly permits 32 simultaneous runs; production admission defaults to 2. These checks do not establish production capacity.

HTTP defaults are 262,144 request bytes, 4,194,304 complete simulation JSON bytes, and 2 admitted synchronous runs per Java process. A filter reads at most request cap + 1 bytes before JSON parsing, including unknown-length/chunked bodies and trailing whitespace. Admission happens before body reading and is held through response writing; excess runs receive 503 immediately without queuing. GET content/health/descriptors do not consume permits. The controllers serialize once into a bounded UTF-8 buffer; overflow produces a 422 problem before any successful-result bytes are sent. This result cap does not apply to general ApiErrors, GET content/descriptors or estimator results. Limits are inclusive. Startup rejects invalid configuration; see [decision 0021](decisions/0021-http-simulation-resource-guards.md) for ranges and rationale.

This is not a JVM heap ceiling, throughput benchmark, global quota, or slow-client defense. Input/result objects, JSON buffers, server threads and proxy/network resources also need deployment budgets. Slow body reads or response writes can hold permits; asynchronous execution is not supported by this filter lifecycle. Tune from hosted measurements and record changes. Model/schema versions and deterministic replay of admitted, serializable runs are unchanged.

Use same-origin API routing; configure allowed origins explicitly for any separate hosting. Log request IDs, model/version, duration, limit outcomes, and errors; avoid logging user notes or entire imported files. Hosted deployment must bound aggregate concurrent memory, not only each run.

## 7. Delivery and performance

The local workflow uses wrapper-backed Java startup, locked frontend dependencies, and a root launcher with cleanup, environment-overridable ports, and printed URLs. Defaults are frontend 5173 and backend 8080. An occupied port causes the corresponding service to fail and the launcher stops its sibling process.

First hosted workflow: build frontend assets and backend image, proxy `/api`, support deep-link refresh, configure health checks and resource limits. No provider or free-tier guarantee is assumed.

Read pages must not eagerly load topology editors or all simulation assets. Measure initial compressed JS, lesson render time, trace generation, and playback on a documented machine/browser before setting budgets. Virtualize long event logs, avoid rendering off-screen events, and show when displayed samples omit data. Metrics always use the defined full observation set.

[HLD-11C](work-items/HLD-11C.md) adds opt-in evidence over real Java models/configured Jackson
and the production browser. [PERFORMANCE_REVIEW.md](PERFORMANCE_REVIEW.md) records separate
generation/serialization, local proxy HTTP, semantic readiness/frame and Chromium costs, with
actual fixture counts and declared machine/sampling boundaries. CI preserves full reports;
local archived samples retain their provenance. [HLD-11D](work-items/HLD-11D.md) adds fresh/primed
reading-load evidence and a bounded real-HTTP process-memory exercise with complete replay
and ownership/failure checks ([methods](LOADING_AND_MEMORY_REVIEW.md)). Used-heap peaks,
sustained/hosted load, network/thread budgets and measured rendering changes remain release work.

### Delivery model and explicit draft registration

[HLD-14A](work-items/HLD-14A.md) adds a pure `com.hld.delivery` model with independent
broker, consumer, lease, effect and ACK state; typed event changes reconstruct the presentation
from immutable initial state. A local phased scheduler stages complete transition batches before
committing state, ledger, future actions or reached faults. Shared `SimulationContext` supplies
only its external cooperative guard. [Decision 0026](decisions/0026-atomic-delivery-transition-batches.md)
records the rules. [HLD-14B](work-items/HLD-14B.md) registers the bean, strict descriptor/run
endpoints and one canonical draft topic with a lazy React Playground/Study/Practice renderer.
Canonical input/result/descriptor validation loads through the delivery API compatibility chunk.
Java remains authoritative; complete changed records replace prior records during playback,
including omitted nullable pointers. [Decision 0027](decisions/0027-delivery-draft-experience.md)
records this boundary. [HLD-14C](work-items/HLD-14C.md) adds a paired message/attempt Guided
target family and a delivery adapter over the shared saved-answer lifecycle. Eight checkpoints
select actual Java evidence; authored Architecture/Message sequence views explain ownership
and three causal paths without running the model. [Decision 0028](decisions/0028-delivery-guided-message-attempt-targets.md)
records selector compatibility. Published discovery and learning paths remain unchanged.

## Draft access-pattern analysis

`com.hld.dataaccess` contains a finite, request-local Java analysis of sequential reads and
inserts over at most twenty initial records and ten operations. The explicitly scoped draft
`data-access-models` topic uses strict descriptor/run endpoints under the existing simulation
namespace. Its result is labeled `analysis` and has ordered operation outcomes rather than
invented timed events. Input bounds constrain all work; existing HTTP body, admission and
serialized-response guards remain applicable. No new service or dependency is required.

Canonical standalone input/result schemas export to OpenAPI and generated TypeScript. The
descriptor validation subset is generated from reachable OpenAPI definitions and drift-checked.
The lazy client validates closed shapes, captured inputs and evidence identity/invariants;
React selects Java outcomes and displays counts without evaluating queries or producing metrics.
Study and Practice explain storage-family decisions. Eight Guided checkpoints select actual
Java outcomes by stable operation ID and kind, with no fabricated event timing. Their adapter
reuses the shared saved-answer lifecycle and selected-operation evidence. Authored Architecture
and three Operation sequence paths have complete text equivalents and make no simulation call.
[Decision 0030](decisions/0030-guided-data-access-outcome-targets.md) records the fourth
selector family; [HLD-15B](work-items/HLD-15B.md) records verification.
See [decision 0029](decisions/0029-finite-data-access-analysis.md) and
[HLD-15A](work-items/HLD-15A.md).

## Reservation analysis foundation

The pure `com.hld.transactions` analysis accepts a finite ordering of READ and
ATTEMPT_RESERVE actions for two through four reservations. Java owns stock, allocations,
local observations and invariant evidence. Complete immutable snapshots need no shared
scheduler, timing or generic state patches. [HLD-16B](work-items/HLD-16B.md) adds strict descriptor/run endpoints, canonical HTTP 1.7
exports and a single catalog-owned draft with Playground/Study/Practice. Internal stable form
keys preserve editable actor links; only semantic IDs cross the API. Lazy guards correlate
captured inputs and Java-reported references. React manually selects complete snapshots and
keeps prefix flags separate from history metrics. Existing shared guards bound requests,
results and admission. No simulation behavior is duplicated in the renderer. [Decision 0031](decisions/0031-reservation-interleavings-and-invariants.md)
and [HLD-16A](work-items/HLD-16A.md) record its scoped behavior and verification.

## Guided reservation evidence

[HLD-16C](work-items/HLD-16C.md) adds a fifth closed stepId/kind/occurrence1 target family
while preserving the four legacy families and Java constructors. Canonical capability checks
resolve actual ReservationOutcome references and its three kinds. Guided renders only the
selected postState through the shared ReservationEvidence, without whole-run metrics.
Eight checkpoints reuse five Java presets and the existing explicit saved-answer lifecycle.
Authored Architecture/Operation sequence views are separate untimed illustrations sending no
run. See [decision 0033](decisions/0033-guided-reservation-step-targets.md).

## Transaction atomicity foundation

[HLD-17A](work-items/HLD-17A.md) implements a separate pure `com.hld.atomicity` analysis,
`transaction-atomicity` schema 1.0 / model 1.0.0. At its delivery, this foundation added no HTTP/OpenAPI path,
Spring registration, catalog simulation ID or frontend integration. HLD-17B integrates those
artifacts as a second experiment without changing the model. Its actual
verification remains in the work item; the existing reservation experiment is unchanged.

One through three complete transaction programs interleave within at most twelve untimed
steps. `SPLIT_WRITES` publishes stock and allocation separately; its abort does not undo
those effects. `STAGED_VERSION_CHECK` keeps both changes private and publishes them together
only after validating the BEGIN-captured visible-data revision. Abort/conflict clears only
that actor's workspace, retaining base history and other actors' published work. Every
declared step has an immutable complete post-state, including explicit skipped work after
an insufficient-stock decision. Validation precedes all transitions.

Java separately reports published inventory/allocations/revision, private work, actor phase,
applied stock units and four invariant flags. Visible allocation totals include split-aborted
records. Conservation alone does not establish that aborted effects disappeared, and a later
consistent final state cannot erase an earlier exposed breach. No frontend transition engine,
SQL isolation-level guarantee, persistent recovery, retries, idempotency, acknowledgements
or external effects are introduced. [Decision 0034](decisions/0034-transaction-atomicity-model.md)
records this original local publication/discard boundary. A later verified API/UI slice can
expose a second named experiment inside the existing draft topic; its old Guided coverage
does not automatically extend to this new model.

## Two transaction experiments

[HLD-17B](work-items/HLD-17B.md) connects `transaction-atomicity` to a strict direct descriptor/
run namespace under HTTP 1.9. AtomicityDescriptor exposes seven Java-derived limits and eight
canonical inputs. Whole request/response and shared admission guards keep their existing
400/413/422/503/error semantics; valid abort/conflict is a complete 200 analysis.

The single `transactions-isolation` draft catalog row now references both simulation IDs,
content 1.3.0 and sixteen Practice questions. TransactionExperiments offers a URL-selected
choice, keeps visited panels mounted and loads the new descriptor/renderer lazily. Missing,
unknown and failed atomicity states require an explicit choice/retry, while reservation work
remains available. [HLD-17C](work-items/HLD-17C.md) adds eight atomicity Guided checkpoints and authored design
views. A topic-scoped lazy descriptor serves both Playground and Guided. Model-filtered
adapters have separate run caches even when preset IDs overlap, and share only canonical
topic answer storage. Experiment choice persists across four views; authored checkpoint
resume identifies its model. Reading Architecture/Sequence starts no descriptor or run.

Canonical schemas own model types; the exporter generates the closed reachable descriptor
and HTTP components. Client capture happens before its first asynchronous yield. Compatibility
checks validate shape, static program/identity/reference relationships and reported equality;
React does not execute stock rules or recompute Java flags/counters. Initial and post-step
snapshots separate published data, private workspace and retained base history. Selected
flags and whole-history metrics remain distinct. [Decision 0035](decisions/0035-two-transaction-experiments.md)
records ownership, migration and scope. Actual gates remain in HLD-17B.

HTTP1.10 expands the existing step target family to the nine actual atomicity kinds while
content capability checks enforce each simulationId's own closed outcome vocabulary.
Original reservation targets and all legacy families remain supported. See
[decision0036](decisions/0036-atomicity-guided-sessions.md) for migration and verification.

## Caller retries and accepted server work

[HLD-18A](work-items/HLD-18A.md) implements a separate pure `com.hld.retries` foundation.
`RetryInput` owns finite bounds, `RetryValidator` rejects the whole malformed workload,
`RetrySimulator` owns one invocation's scheduler/random stream and `RetryResult` owns
immutable initial/event/final snapshots. `RetryPresets` is the single source for its eight
future teaching inputs. HLD-18A added no Spring model registration, API, catalog row or renderer; HLD-18B integration is recorded below.

One caller's timeout/deadline is separate from queued/running dependency work. A run-local
priority queue orders completion, overall deadline, attempt timeout, original send and retry
send, with stable input/attempt/insertion ties. Accepted work drains; stale timers and late
responses cannot revive a caller or cancel a sibling. Retry plans do not reserve batch budget;
only actual dispatch consumes it. One recorded seeded stream chooses inclusive FULL jitter.

The complete finite run asserts 60 attempts, 192 callbacks, 384 events and 80000 virtual ms
as proven ceilings, rather than silently truncating. Standalone schemas and actual configured
Java serialization protect the future contract; Java checks semantic relationships and metrics.
This foundation changes no existing OpenAPI/model/schema versions or published capabilities.
See [decision 0037](decisions/0037-retry-caller-and-server-work.md) and the
[staged handoff](TIMEOUTS_RETRIES_IMPLEMENTATION_PLAN.md) for integration and limits.

## Runnable retry draft

[HLD-18B](work-items/HLD-18B.md) integrates the unchanged retry foundation through
GET `/api/v1/simulations/timeouts-retries` and POST `/api/v1/simulations/timeouts-retries/runs`.
RetryConfiguration owns framework registration; RetryController performs closed byte-input
parsing and delegates policy to Java. RetryLimits exposes thirteen bounds derived from
RetryInput. Descriptor presets remain the pure model's eight inputs, with default ID
`late-work` (the baseline golden filename is not a preset identity).

Existing request-byte, shared admission and whole-response guards apply. Legal caller failure
is a completed 200 simulation; transport/model-resource failures remain 400/413/422/503/500.
No truncated trace substitutes for a rejected whole response. HTTP 1.11.0 exports canonical
schemas and generates types plus only five reachable descriptor definitions. The client
captures input before asynchronous loading, then checks shape/reference/reported-history
consistency; it does not recalculate policy, random choices, work or metrics.

At HLD-18B, the new catalog topic was draft, content 1.0.0, with Study/Simulation/Practice.
Its lazy explicit route renders real editable controls and initial/post-event playback.
Caller and server-work states are independently inspectable; selected Java IDs highlight
cards and complete-run metrics remain separate. Shared ModuleShell and Practice storage
preserve history, drafts and saved answers. No Guided selector family is widened here.
[Decision 0038](decisions/0038-retry-api-and-playback.md) records boundaries and migration.
Human/hosted/prerequisite review, Guided/design and publication remain separate gates.

## Retry Guided and authored design

[HLD-18C](work-items/HLD-18C.md) extends the shared checkpoint union with a separate
request identity family. Three request-level retry kinds omit attempt identity; eight
attempt-level kinds require the actual associated attempt. Closed schemas and exporter
capability checks agree with the Java enum, content validator and React resolver. Existing
target constructors and wire shapes remain supported; HTTP is 1.12.0, retry content 1.1.0.
Model/schema replay versions and the four input/result golden pairs are unchanged.

The retry adapter uses shared Guided answer/reset/version behavior and selects an actual
event post-state without future events or final metrics. Explicit reveal is the only run
action; reload restores reasoning without a trace. Inspectable Architecture and three manual
Request sequences describe the bounded model with complete text equivalents. Their authored
facts are checked against the actual Java goldens, not recomputed by React. The six-view
topic remains draft; human/hosted/prerequisite/publication gates remain separate. See
[decision 0039](decisions/0039-retry-guided-semantic-targets.md).

## Idempotency foundation

HLD-19A introduces pure `com.hld.idempotency` input, validator, result, simulator and presets.
HLD-19A registered no Spring bean, HTTP endpoint, catalog entry or React capability;
HLD-19B supplies the integration below.
Standalone schemas and actual configured Java examples are separate from existing OpenAPI.
See [the frozen plan](IDEMPOTENCY_IMPLEMENTATION_PLAN.md) and
[decision 0040](decisions/0040-idempotency-effect-and-result-boundary.md).

The same finite authored program compares unprotected writes, split effect/result publication
and one atomic current-key recheck plus joint publication. Server identity is a typed tenant/key
tuple; operation identity is audit-only. Append-only effects, active/expired result history,
private preparation and caller response visibility remain distinct. One immutable outcome
captures each step; virtual time and equal-time order come from the validated schedule.
No randomness, real network, SQL transaction, storage persistence or process recovery is implied.
HLD-19B connects this foundation to strict APIs and the draft learning workbench.

## Runnable idempotency draft

[HLD-19B](work-items/HLD-19B.md) connects GET `/api/v1/simulations/idempotency` and
POST `/api/v1/simulations/idempotency/runs` to the unchanged model. Descriptor limits derive
from Java constants; its nine presets use the existing pure source. Strict byte parsing and
shared request, result and admission guards preserve 400/413/422/503 semantics; modeled
conflicts, response loss and handler crashes are completed 200 simulation evidence.

HTTP 1.13 adds canonical schema exports and generated/lazy validation. The draft catalog
initially advertised Study/Simulation/Practice. React captures input before asynchronous loading,
then selects initialState or an actual step postState. It renders private work, public ledger,
key history and caller observations separately. Whole-run metrics stay distinct from selected
prefix evidence. See [decision 0041](decisions/0041-idempotency-api-and-playback.md).
HLD-19C extends the existing step selector with idempotency outcome kinds and adds eight
Guided checkpoints. Its adapter selects only an actual outcome post-state; original
Architecture and three manual Call sequences are independently labeled. Java tests compare
all 27 manual states with the corresponding programs. Content 1.1.0 and HTTP 1.14.0 preserve
model replay versions and prior activity identities. See [decision 0042](decisions/0042-idempotency-guided-prefixes.md).
Human/hosted/prerequisite review and publication remain separate gates.


## Catalog-derived workshop destinations

HLD-20A adds required `experimentDestinations` to case detail, derived from canonical topic
metadata once in first-reference order. Draft workshops may reference actual draft or
published experiments; published workshops still require published targets. React uses
validated delivered routes and labels drafts. A missing destination is unavailable rather
than inferred. HTTP 1.15.0 preserves canonical Workshop schema 1 and existing content/answer
identities. See [decision 0043](decisions/0043-catalog-derived-workshop-destinations.md) and
[HLD-20A](work-items/HLD-20A.md) for actual verification. Notification is an authored workshop,
not a new simulation or deployed notification system.

## Unregistered scaling-state Java core

[HLD-21A](work-items/HLD-21A.md) adds `com.hld.scaling`: pure input/result records,
whole-input validation, nine presets and request-local execution. No Spring bean,
controller, catalog topic, OpenAPI component or frontend capability is registered. The
completed-only bounded core owns application/store workers, FIFO queues, state placement,
affinity, failure transitions, knowledge and metrics. [Decision 0046](decisions/0046-scaling-state-ownership-and-failure.md)
fixes ordering and ownership; [the handoff](SCALING_STATE_IMPLEMENTATION_PLAN.md) keeps
actual API/UI integration as subsequent gates. [HLD-21B](work-items/HLD-21B.md) adds closed
standalone schemas and 13 configured-Java input/result pairs without HTTP/OpenAPI registration.
The content gate checks every pair; Java verifies exact parsed replay without writing, while
strict Node fixtures check nested types, absence, modes and local state/event applicability.
Cross-array references, schedules, causality and accounting remain Java responsibilities.

## Scaling & State draft integration

[HLD-21C](work-items/HLD-21C.md) connects the unchanged schema1.0/model1.0.0 behavior to
strict descriptor/run APIs, shared execution guards and HTTP1.16.0 generated types. One
canonical draft topic offers Playground, Study and Practice at `/draft/topics/scaling-state`.
React validates compatible evidence and renders Java snapshots; it runs no routing or
scheduler and computes no displayed outcome metrics. Optional null input fields compare
canonically with Java's omitted-null echo. Atomic failure membership and historical worker/
lookup facts remain explicit. [Decision 0047](decisions/0047-scaling-state-draft-integration.md)
records the boundary. Historical core-only descriptions above do not describe current
availability. Guided/design and human/hosted/publication gates remain separate.

### Scaling & State Guided and design

[HLD-21D](work-items/HLD-21D.md) adds eight Java-targeted Guided checkpoints, inspectable Architecture
and three authored Request sequences. The direct draft now has six views. Scheduled
faults select the complete transition by schedule identity; request events use direct
request identity. Twenty-five manual states are checked against actual Java without
rewriting evidence. Consult actual checks in its work item; human/hosted/publication gates remain.

## Unregistered replication foundation

[HLD-22A](work-items/HLD-22A.md) adds a separate pure Java authored-prefix model. Local
acceptance, follower receipt, follower application, caller acknowledgment and retained
promotion evidence remain distinct. At most one explicit promotion replays the received
prefix after original leader loss. Earlier snapshots and inputs own their collections.
No catalog/API/UI capability is registered. See [decision0049](decisions/0049-replication-prefix-and-caller-evidence.md)
and [the handoff](REPLICATION_IMPLEMENTATION_PLAN.md); actual verification is recorded in its work item.
[HLD-22B](work-items/HLD-22B.md) adds closed standalone schemas and 13 configured-Java pairs
without HTTP/OpenAPI registration; the content gate checks every pair.
[HLD-22C](work-items/HLD-22C.md) registers strict descriptor/run endpoints (HTTP 1.18.0)
behind the shared resource guards and one catalog-derived draft route. React renders Java
snapshots and validates them against the canonical schemas; it computes no outcome.
