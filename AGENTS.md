# Agent contribution instructions

## Current state

The React/TypeScript frontend and Java backend implement request flow, capacity estimation, rate limiting, and cache-aside. A draft URL-shortener workshop with Requirements through Defense (ten authored stages) is available by direct case-study route and remains outside published topic discovery. A draft Queues & Tail Latency topic provides Java experiments, snapshot playback, eight Guided checkpoints, Architecture, Job sequence, Study and Practice at `/draft/topics/queues-tail-latency`; it remains outside published discovery and does not model durable delivery or retries. The draft Delivery, ACKs & Duplicate Work topic at `/draft/topics/queues-delivery` connects the Java model to strict APIs, editable broker-consumer-ledger playback, eight Java-verified Guided checkpoints, Architecture, Message sequence, Study and eight Practice questions. Both queue topics remain outside published discovery. A draft Data Models & Access Patterns topic at `/draft/topics/data-access-models` offers a bounded Java access analysis, seven scenarios, editable queries and records, Study and eight Practice questions. Eight Java-verified Guided checkpoints, inspectable Architecture and three authored Operation sequence paths complete its six draft views. Human/hosted review and publication remain pending. It models logical access work and sequential uniqueness, with no physical database, concurrency, durability or idempotency guarantee; it remains outside published discovery. A draft Transactions & Isolation topic at `/draft/topics/transactions-isolation` connects the bounded Java reservation model to strict APIs, eight editable scenarios, initial/post-step snapshot playback, Study and eight Practice questions. Eight Java-verified Guided checkpoints, inspectable Architecture and three authored manual Operation sequences complete its six core draft views. These are technical draft artifacts; human/hosted/publication gates remain pending. The same draft now includes a second Atomicity & abort Playground at `?experiment=atomicity`, with eight Java scenarios, private/published snapshots, Study extensions and eight added Practice questions (sixteen total). Each experiment now has eight Java-targeted Guided checkpoints, inspectable Architecture and three manual Operation sequence paths, selected by the same experiment choice. Human/hosted/publication gates remain pending. The first model compares stale-read assignment with an atomic current-stock reservation. The second compares split writes with private preparation and revision-checked publication/discard, reporting conservation and aborted-effect history separately. No SQL isolation modes, real database rollback/recovery, retries, durability or idempotency are modeled. It remains outside published discovery. Consult the roadmap and actual code for remaining release gates. Do not describe planned features or unperformed checks as implemented.

The draft Timeouts & Retries topic at `/draft/topics/timeouts-retries` connects the separate Java model to strict APIs, eight editable scenarios, caller/queue/worker/attempt snapshot playback, Study and eight Practice questions. [HLD-18A](docs/work-items/HLD-18A.md) records the merged foundation; [HLD-18B](docs/work-items/HLD-18B.md) records actual integration verification. HLD-18C adds eight Java-targeted Guided checkpoints, inspectable Architecture and three manual Request sequences, completing its six core draft views; consult its work item for actual checks. Targets distinguish original request identity from actual attempt identity. Human/hosted/prerequisite review and publication remain pending. It models bounded backoff, seeded jitter, overall deadlines and a finite batch retry budget, with no cancellation, business-effect ledger, idempotency, actual network or durability guarantee. It remains outside published discovery; four modules remain published. Follow [the retry handoff](docs/TIMEOUTS_RETRIES_IMPLEMENTATION_PLAN.md) for the next contribution.

HLD-19A adds the separate pure Java `idempotency` foundation: nine scenarios compare unprotected writes, split effect/result writes and atomic current-key publication. It retains immutable call/private-work/ledger/key-history snapshots and reports lost responses, crash gaps, races, payload conflicts, expiry and tenant/key scope. Standalone contracts and configured Java examples are checked separately; consult [HLD-19A](docs/work-items/HLD-19A.md) for actual evidence. [HLD-19B](docs/work-items/HLD-19B.md) integrates strict APIs and a direct draft
Playground, Study and nine Practice questions at `/draft/topics/idempotency`. Nine editable
scenarios and initial/post-step snapshots separate private work, ledger effects, retained
key history, original receipts and caller observations. [HLD-19C](docs/work-items/HLD-19C.md) adds eight Java-targeted Guided checkpoints, inspectable Architecture and three manual Call sequences. Consult its work item for actual checks; human/hosted/prerequisite/publication gates remain pending. Four modules remain published. Physical durability, SQL isolation and external provider guarantees remain unmodeled. Follow [the idempotency handoff](docs/IDEMPOTENCY_IMPLEMENTATION_PLAN.md) for the bounded model and subsequent composition work.

[HLD-20A](docs/work-items/HLD-20A.md) establishes the Notification Service workshop and
catalog-derived experiment destinations. [HLD-20B](docs/work-items/HLD-20B.md) adds
Estimates/API/Data; [HLD-20C](docs/work-items/HLD-20C.md) adds Baseline/Flows.
[HLD-20D](docs/work-items/HLD-20D.md) adds Evolution/Failures;
[HLD-20E](docs/work-items/HLD-20E.md) adds Operations/Defense, completing ten authored
stages at `/case-studies/notification-service`, content 1.4.0. Thirteen manually selected
paths contain 165 authored decisions with complete text equivalents. Alex Xu’s Volume 1
notification chapter guides coverage; all examples and E1 budgets are original conditional
choices. Operations separates intake/cohort/marker/evidence populations, scoped signals,
guarded incident response and late original evidence. Defense supplies a concise pitch,
interview scaffold, simpler alternatives and changed-condition follow-ups.
Preserve active/unresolved accounting, persisted due time and unfinished retry planning,
original cutoff, marker/lookup budgets and source-correlated history through recovery.
A marker precedes the call; unknown hold can omit a pre-call-crash send, and a local cutoff
cannot recall an already-authorized provider call. Independent Java examples do not execute
this notification protocol. Older notes/IDs remain with current review required.
Human/hosted/prerequisite/publication gates remain pending; consult actual checks in each
work item, [decision 0045](docs/decisions/0045-bounded-notification-evolution.md) and
[the handoff](docs/NOTIFICATION_IMPLEMENTATION_PLAN.md). Four topics remain published;
seven draft topics and two draft workshops stay outside discovery. URL-shortener content/IDs,
all production Java models/versions and original examples remain unchanged. No notification
provider, pipeline simulator, authentication, physical database or external-effect guarantee is added.

[HLD-21A](docs/work-items/HLD-21A.md) adds an unregistered pure Java `scaling-state`
core with nine read-only preference scenarios, immutable snapshots and explicit routing,
worker/FIFO, node-loss and external-store semantics. It models no authentication, real
session library, database, replication or production measurements. See the work item for
actual checks and [the handoff](docs/SCALING_STATE_IMPLEMENTATION_PLAN.md) for remaining
strict API/UI, Guided/design and release gates. [HLD-21B](docs/work-items/HLD-21B.md) adds
closed standalone input/result schemas, 13 configured-Java pairs and strict structural fixtures.
Ordinary Java verification compares without rewriting; opt-in authoring touches only this model.
Schemas validate parsed shape and local applicability; Java validates relational/temporal behavior.
Those foundation contributions did not register HTTP or UI capabilities; the current
integration and availability are described next.

[HLD-21C](docs/work-items/HLD-21C.md) integrates strict descriptor/run APIs and the direct
Scaling & State draft at `/draft/topics/scaling-state`. Nine editable Java scenarios,
initial/post-event playback, Study and ten Practice questions are implemented. The earlier
core/contract-only boundaries above are historical; HLD-21C capabilities were study,
simulation and practice. HLD-21D adds Guided, Architecture and Request sequence as described
below; human/hosted/publication gates remain pending.
Four topics remain published; seven draft topics and two workshops stay outside discovery.

The owner considers **lld-with-ui the best existing project**. Use it as the primary product reference: shared module shell, hands-on operations, guided simulation, architecture/sequence diagrams, and design details. Other sibling repositories are secondary references. Their repository-specific agent rules do not automatically govern this repository.

The owner selects **Alex Xu's System Design Interview, Volumes 1 and 2** as the primary
content references (Volume 2 is coauthored with Sahn Lam). Start with the relevant book
chapter for coverage, a simple baseline, bottlenecks and design tradeoffs; make the result
understandable and explainable in the UI. Use official documentation and original papers
to check precise mechanisms and current product guarantees. Record which sections were
actually consulted; a contents page is coverage evidence, not a completed chapter review.
Write original explanations, examples and diagrams. See [the source register](docs/RESOURCES.md).


## Read before working

1. Read `README.md`, `docs/PROJECT_PLAN.md`, and the current phase in `docs/ROADMAP.md`.
2. Read `docs/ARCHITECTURE.md` for code work; also read `docs/SIMULATION_SPEC.md` for experiments.
   Read `docs/EXPERIENCE_AND_QUALITY.md` for any frontend, API, or module work.
3. Read `content/CONTENT_SPEC.md` for lessons, questions, and case studies.
   Follow `docs/LEARNING_STANDARD.md` so each module can be understood and explained simply.
   Read `docs/RELEASE_ONE_BLUEPRINT.md` when changing a first-release module.
4. Inspect actual code, scripts, nearby tests, and `git status` before changing anything. The running implementation is evidence; resolve documentation drift explicitly.

## Work selection

- Follow the user's task. Otherwise choose the earliest unblocked roadmap item and complete its acceptance criteria.
- Make one bounded vertical contribution. Use `docs/templates/WORK_ITEM.md` when a task needs a written handoff.
- A lesson, simulator, API, and renderer must agree on IDs and capabilities. Missing capabilities must remain visibly unavailable.
- Add shared abstractions only when a concrete module needs them. The first slice must validate the architecture before bulk content production.
- Update the relevant roadmap row with status and evidence. `done` requires working artifacts and the applicable checks, not just scaffolding.
- Record consequential architecture changes in `docs/decisions/NNNN-short-title.md`: context, decision, alternatives, consequences, migration, verification. Create that directory when the first decision is recorded.

## Git workflow

- Create a fresh branch from current `main` for every distinct change or work item; never commit directly to `main`.
- Keep a PR focused, push the branch, and open a pull request targeting `main`.
- Run relevant local checks and wait for required CI checks to pass before merging. Address review feedback on the same branch.
- Squash merge completed PRs and delete their branches. Then update local `main` before starting the next change.
- Follow [CONTRIBUTING.md](CONTRIBUTING.md) for commands, PR content, and current checks. User instructions about whether to publish or merge a specific change still govern the task.

## Engineering rules

- Use stable semantic IDs, explicit schemas, and a single catalog source. Do not create separate hand-maintained frontend and backend topic lists.
- Java owns simulation behavior. React renders traces and controls playback; it must not manufacture outcomes or recompute authoritative metrics.
- Use virtual time and seeded randomness. No sleeping, wall-clock timing, external network calls, or shared mutable state inside a simulator.
- Label illustrative models and estimates. Never present a simulation as a measured production benchmark or claim to emulate a named database without specifying the modeled subset.
- Keep simulator inputs bounded and traces within declared limits. Reject unknown fields/types where they could silently change behavior.
- Preserve exact replay within a recorded model version. Do not promise replay across incompatible versions.
- Write original explanations and diagrams; cite primary sources for technical claims. Check license and attribution before copying any code or assets.
- Keep lessons usable with keyboard, mobile layouts, both themes, reduced motion, and a textual equivalent of diagrams.
- Keep secrets, generated build outputs, local IDE settings, and unrelated user work out of contributions.
- No new services, authentication, paid dependencies, cloud infrastructure, or AI tutor by default. Follow the documented phase and justify additions with a real requirement.

## Verification and handoff

Run the actual relevant commands once available. Required gates are listed in `docs/ROADMAP.md`; never report a proposed command as executed. Test simulator semantics and meaningful input changes, including failure conditions. Content checks must validate references, prerequisites, and publication capabilities, not just heading counts.

For UI changes, check the primary user flow, responsive behavior, focus, reduced motion, and loading/error/empty states. Report any verification you could not perform.

Finish with: what changed, which learning outcome it supports, checks and results, limitations, and the next unblocked work item. Update docs in the same change when contracts or behavior change. Commit, push, publish, and deployment follow the user's requested scope.

[HLD-21D](docs/work-items/HLD-21D.md) adds eight Java-targeted Guided checkpoints, inspectable
Architecture and three manual Request sequences to Scaling & State. Consult its actual verification evidence. Whole scheduled faults use schedule identity; Java models/versions and existing
goldens remain unchanged. Human/hosted/prerequisite/publication gates remain pending.

[HLD-22A](docs/work-items/HLD-22A.md) adds a separate unregistered pure Java replication
foundation: nine authored programs distinguish received/applied prefixes, three logical
acknowledgment conditions, caller uncertainty and explicit one-time promotion. Consult actual verification in its work item. No new catalog/API/frontend capability or publication is introduced; prior
models/versions/goldens remain unchanged. Follow [the handoff](docs/REPLICATION_IMPLEMENTATION_PLAN.md).
[HLD-22B](docs/work-items/HLD-22B.md) adds closed standalone replication input/result schemas,
13 configured-Java pairs and strict structural fixtures in the canonical content check. Ordinary
Java verification compares without rewriting; no HTTP, catalog or UI capability is claimed.

[HLD-23A](docs/work-items/HLD-23A.md) adds a separate unregistered pure Java partitioning
foundation: nine original presets compare hash/range placement over stable partition IDs,
targeted versus broadcast fan-out, per-epoch skew, hot-key units and moved records on reshard.
Consistent hashing and virtual nodes remain the next topic. No catalog/API/frontend capability
or publication is introduced. [HLD-23B](docs/work-items/HLD-23B.md) adds closed standalone schemas,
12 configured-Java pairs and strict fixtures; ordinary verification compares without rewriting.
Follow [the handoff](docs/PARTITIONING_IMPLEMENTATION_PLAN.md).

[HLD-24-PREP](docs/work-items/HLD-24-PREP.md) adds a planning-only handoff for the integrated
`rate-limiter-workshop` case: ten stages guided by Alex Xu Volume 1 chapter 4, experiment
links with explicit non-proofs, HLD-24A–E acceptance and separate gates. No catalog entry,
content or code exists. HLD-22C has registered replication's interactive draft, so HLD-24A
may start (owner decision); follow [the handoff](docs/RATE_LIMITER_WORKSHOP_IMPLEMENTATION_PLAN.md).

[HLD-22C](docs/work-items/HLD-22C.md) integrates strict replication descriptor/run APIs (HTTP
1.18.0) and the direct draft `/draft/topics/replication`: nine editable Java presets with
snapshot playback, Study and eight Practice questions. Guided/Architecture/sequence (HLD-22D)
and human/hosted/prerequisite/publication gates remain pending. Four topics remain published.

[HLD-24A](docs/work-items/HLD-24A.md) adds the draft `rate-limiter-workshop` case (Requirements
only, content 1.0.0) with catalog-derived links to `distributed-rate-limiter`, `scaling-state`
and `replication`. It stays outside discovery; nine stages and all review gates remain.
