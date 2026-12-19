# HLD-21B: Freeze Scaling & State replay contracts

## Objective

Contributors can consume exact Java snapshots without inventing themes, responses, worker
ownership or failure results. This is the contract prerequisite for an interactive lesson
about adding application capacity while locating the state needed by each request.

## Preconditions

- HLD-21A merged through [PR #89](https://github.com/Prem-Duvvapu/hld-with-ui/pull/89),
  squash `c754345`; all required Quality, Browser journeys and Packaged runtime jobs passed.
- Fresh branch `feat/scaling-state-contracts` starts from that updated main. The owner main
  worktree's unrelated `output/` stays untouched.
- Read the current plans, architecture, simulation, content, learning and quality standards;
  reviewed actual records, validator, simulator, presets and nearby Java/Node contract tests.
- Alex Xu Volume 1 chapter 1 section consultation is recorded in HLD-21A/the handoff. This
  contract-only change adds no new product-guarantee claim or book consultation. LLD with UI
  remains the experience reference for the later runnable module.

## Scope

Add closed standalone input/result JSON Schemas, 13 configured-Java input/result pairs,
ordinary non-writing golden verification and strict Node contract fixtures. Connect those
pairs to the canonical content check; document the staged handoff and update P3-01 evidence.

The nine canonical presets remain unchanged. Four extra test fixtures cover zero web waiting
capacity, an arrival at recovery, a running orphan read and a queued orphan with a known
missing lookup. These are contract examples, not additional public presets. No production
Java code, schema/model version, other model example, OpenAPI component, generated API type,
HTTP endpoint, catalog entry, UI or publication capability changes.

## Design

The canonical parsed input is embedded in the standalone result with local references; a
fixture checks exact agreement. Input accepts omitted/null inapplicable fields, while modes
require the fields they use. Configured result serialization omits unknown/inapplicable
facts; the result schema rejects explicit null facts. All nested objects are closed.

State and event guards preserve the distinction between resolved preference and successful
page, scheduled and completed work, admitted/refused/failed reads, active waiting callers,
orphan history and current outstanding reads, and latency populations. Atomic node/store
failures carry the complete post-state and required affected-ID arrays. Placement applies
to initial/final state and every event snapshot, including store presence.

Schemas validate parsed shape, local applicability and finite bounds. Java remains
responsible for references, uniqueness, ordered/positive/separated intervals, causality,
accounting and actual execution. Schemas do not establish duplicate raw JSON-key rejection
or integer token spelling. A later strict HTTP contribution must enforce those transport
rules. No runtime code generator, remote schema fetch, new dependency or simulated production
guarantee is introduced.

## Acceptance

1. All 26 actual configured-Java documents pass strict AJV 2020 validation; embedded input
   matches standalone input. Ordinary Java verification compares existing parsed JSON,
   round-trips records and checks exact repeated serialized replay without rewriting files.
2. Explicit opt-in authoring writes only this model's example files. Other examples and all
   model versions/behavior remain unchanged.
3. Reject unknown nested fields, unsupported versions/enums, coercions, fractional integers,
   malformed IDs, bounds and mode/config mismatches. Require applicable facts and reject
   inapplicable or prematurely known facts at page/read/worker/event boundaries.
4. Actual Java pairs cover every event kind, page phase, worker phase, read phase and failure
   reason. Orphan work drains without reviving its caller or creating a returned theme.
5. Canonical content validation consumes all pairs and fails on separately corrupted input
   and result evidence. Existing discovery, prerequisites and capabilities remain intact.
6. Run relevant local checks and required final-head CI before squash delivery. Standalone
   contract evidence does not substitute for an actual frontend flow or publication review.

## Verification evidence

| Check actually run | Result / scope |
| --- | --- |
| Explicit authoring | `./mvnw -B -Dtest=ScalingStateGoldenTest -Dhld.writeScalingStateGoldens=true test` passed; new model pairs authored from configured Java, then formatted. |
| Focused standalone fixtures | `node --test scripts/validate-scaling-state-contract.fixtures.mjs` passed: 1,090 checks, zero failures/skips. Includes all 13 input/result pairs, every declared event/page/worker/read/failure category, field/bound/type/mode/absence negatives and orphan drainage. |
| Full Java verification | `./mvnw -B verify` passed: 1,123 discovered / 1,122 executed, zero failures/errors, one existing opt-in performance skip. Includes ordinary non-writing golden replay, existing domain/semantic tests and three placement serialization boundary fixtures. |
| Canonical corruption checks | The two targeted `canonical checker rejects malformed Scaling` fixtures passed; the unchanged suite was skipped by the explicit name filter. |
| Packaged runtime | `python3 scripts/packaged-runtime-smoke.py --jar backend/target/hld-backend-0.1.0-SNAPSHOT.jar` passed: copied executable jar, earlier model baselines, workshops, discovery/path guards and owned-process/port cleanup. |
| Full frontend gate | `npm run contracts:check && npm run typecheck && npm run lint && npm run format:check && npm test && npm run build` passed. The full contract run passed 2,180 fixtures; the two subsequently added corruption fixtures passed separately. All 999 frontend tests in 93 files passed; type/lint/format/production build and generated-contract drift checks passed. |
| Plan and hygiene | `node scripts/validate-plan.mjs` passed: 146 documents, 794 local links, 59 curriculum IDs and 12 catalog identities. `bash -n start.sh` and `git diff --check` passed. |

Required final-head CI and squash-delivery evidence belong in the contribution PR. No new
UI/manual/hosted review is claimed here.

## Handoff

The next unblocked contribution is **strict API plus a real Scaling & State draft Playground,
Study and Practice**, using these exact Java types/semantics and catalog-derived capability
registration. Preserve the existing response/admission guards and implement raw JSON negatives
before exposing a run endpoint. Guided checkpoints, inspectable Architecture and authored
Request sequences follow. See [the handoff](../SCALING_STATE_IMPLEMENTATION_PLAN.md).

Four published topics, six draft topics and two draft workshops remain unchanged. Replication
is still required alongside Scaling & State before the later Rate Limiter workshop. Human,
hosted, prerequisite and publication gates remain open for the broader objective.
