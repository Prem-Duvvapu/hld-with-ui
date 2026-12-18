# HLD-21A: Locate state before adding service nodes

## Objective

A learner can predict whether another service node can answer a page request, explain the
cost of sticky routing, and distinguish retained shared state from in-flight request survival.

## Preconditions

- HLD-20E merged in PR #88 as `56069a8`, CI run `50359531497`: all three jobs passed,
  including 1,068 executed Java tests (one existing skip), 999 frontend tests, 1,090 fixtures
  and 298 browser journeys. Owner main is updated; unrelated `output/` is preserved.
- Fresh branch `feat/scaling-state-foundation` starts from that main. This is the next
  `scaling-state` prerequisite for `rate-limiter-workshop`, under P3-01; its own prerequisite
  `capacity-estimation` is published. Replication is still required for the later workshop.
- Read the project, architecture, simulation, content, quality and learning standards.
  Alex Xu Volume 1 chapter 1 sections guide coverage; LLD with UI remains the product reference.

## Scope

One pure Java read-only preference model compares REQUEST_INPUT, NODE_LOCAL and EXTERNAL
state placement with round robin or session affinity. Nine small scenarios cover independent
capacity, missing state, sticky skew, node loss and a separate store's finite capacity/outage.
Return immutable initial/post-event/final snapshots, outcomes and scoped metrics. The user
requested merge of the work already in progress; this bounded delivery contains the Java
core and its semantic/validation/serialization evidence. Standalone closed schemas and
canonical goldens are the next contribution, before strict API/UI registration. No HTTP
registration, catalog capability or frontend route is added here.

## Design

[Decision 0046](../decisions/0046-scaling-state-ownership-and-failure.md) freezes the ownership,
callback phases, failure boundaries and response-ready microstep. The
[implementation handoff](../SCALING_STATE_IMPLEMENTATION_PLAN.md) defines subsequent API/UI,
Guided/design and release contributions. Timings are original virtual assumptions; neither
Spring Session nor Redis/ALB/SQL behavior is emulated.

## Acceptance

1. The same six complete requests finish at 100..600ms on one node and in pairs by300ms
   on two nodes. Local round robin yields three misses; affinity preserves the six local
   lookups while leaving the second node idle. Failure is not a fast successful response.
2. External placement shares immutable preference knowledge with explicit lookup cost,
   finite store capacity and a separate availability boundary. No hidden migration/retry.
3. Node/store failures are whole transitions. Late read work cannot revive a failed page;
   cumulative orphan history differs from the current outstanding gauge.
4. Callback tie ordering, completion equality, FIFO promotion, empty recovery, no-health,
   zero queues, missing IDs, outage boundaries and late orphan drainage are tested.
5. Inputs and snapshots own their nested lists; repeated and parallel calls are isolated.
   Reject malformed modes, bounds, references, duplicate identities and interval programs.
6. Actual configured Java serialization round-trips, deterministic repeated serialization
   and maximum-count/length/duration fixtures are checked. Standalone schemas, raw JSON
   negative fixtures and canonical golden pairs remain explicitly pending.
7. Measure legal-boundary execution/serialization, preserve all existing models/examples,
   run relevant local/required CI gates, then squash merge the bounded foundation PR.

## Verification evidence

Checks actually executed on 2026-12-18:

| Check | Result and scope |
| --- | --- |
| Initial Java compile | `./mvnw -B -DskipTests compile` passed on Java 17 bytecode. |
| Core semantic/validation | All 51 core semantic/validation cases passed in the final full gate: 18 hand-calculated semantic/failure/tie/immutability/parallel-isolation tests and 33 whole-input rejection cases. |
| Full Java verification | `./mvnw -B verify` passed: 1,122 discovered / 1,121 executed, zero failures/errors, one existing opt-in performance skip. Two configured-mapper tests round-trip all nine presets, cover every emitted kind/page phase, compare repeated serialized replay and measure explicit boundary fixtures. |
| Boundary serialization | The explicit fixtures below fit existing configured request/whole-response caps. They do not prove universal byte or hosted-memory bounds. |

| Placement | Input bytes | Response bytes | Events | Final virtual time (ms) |
| --- | ---: | ---: | ---: | ---: |
| REQUEST_INPUT | 1,657 | 378,473 | 75 | 12,000 |
| NODE_LOCAL | 2,745 | 409,165 | 70 | 11,000 |
| EXTERNAL | 2,649 | 1,073,692 | 110 | 17,000 |

Local plan validation passed: 145 documents, 786 local links, 59 curriculum IDs and 12 catalog
identities. `bash -n start.sh`, `git diff --check` and current content/DAG/capability/source
validation passed (12 entries, 76 questions, 64 checkpoints, 20 workshop stages). The copied
executable jar passed the full packaged-runtime smoke, including exact earlier resources,
all required model baselines, discovery/path guards and owned process/port cleanup.
Review fixed atomic store-failure affected-read IDs to follow request input order, while
retaining actual read-history offer order. A targeted reversed-offer-order regression passed
in the final full Java gate.

Required final-head Quality/Packaged-runtime/Browser CI and squash-delivery evidence belong
in the contribution PR. No new UI check or schema/golden execution is claimed for this core.

## Handoff

This core is not an available UI module. Next complete standalone schema/golden contract
evidence, then strict HTTP and a real draft Playground/Study/Practice contribution; Guided,
Architecture and Request sequence follow. Four published topics,
six draft topics and two draft workshops remain unchanged until an actual integration
contribution supplies the declared capabilities. Human/hosted/publication review stays open.
