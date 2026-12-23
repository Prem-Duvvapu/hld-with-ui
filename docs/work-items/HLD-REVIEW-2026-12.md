# Work item: HLD-REVIEW-2026-12 — review of recent Scaling & State and related merges

## Objective

Independently review the most recent merged contributions (PRs #94–#89: Scaling & State
core, contracts, interactive draft and Guided/design views; #93 replication foundation; and,
as time allowed, #88–#84 Notification Service workshop) and fix only confirmed defects.

## Preconditions

- Base: `main` at `800bc72` (PR #94).
- Rules: `AGENTS.md`, `CONTRIBUTING.md`, `docs/SIMULATION_SPEC.md`,
  `docs/EXPERIENCE_AND_QUALITY.md`, `docs/LEARNING_STANDARD.md`.
- The replication package and replication docs were reviewed but intentionally not edited;
  another contribution is extending them concurrently.

## Scope

- Fix one learner-facing Guided label and two stale documentation statements.
- No Java model, version, contract, golden, content ID or catalog change.

## Review method and verification

| Check actually run                                                                                                                                                                                      | Result                                                                                                                    | Evidence                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Code reading of `ScalingStateSimulator`, validator, controller, presets and result records                                                                                                              | No defect confirmed                                                                                                       | Event ordering, ownership release, orphan reads, store outage and metrics match decision 0046 and `SIMULATION_SPEC.md` |
| Temporary (uncommitted) randomized Java run: 200,000 seeded valid inputs across all placements, routings, zero/positive queues, node failures and store outages                                         | 0 internal invariant failures; every run replayed identically; no negative duration, wait or worker-ms metric             | Scratch JUnit test, removed before commit                                                                              |
| Temporary (uncommitted) cross-check: 3,000 random results serialized by the configured Java mapper, validated by the frontend `assertScalingInput`/`assertScalingResult` (schema plus reference checks) | 3,000/3,000 accepted                                                                                                      | Scratch Vitest file, removed before commit                                                                             |
| Manual arithmetic of all ten Practice explanations and eight Guided explanations against the model rules and the 13 Java goldens                                                                        | All numeric claims agree (e.g. 110/220/330 ms pairs, 3 vs 4 admitted reads, 410 ms outage finish, orphan drain at 100 ms) | `content/topics/scaling-state/*.json`, `contracts/examples/scaling-state-*`                                            |
| Count claims in docs (13 contract pairs, 9 presets, 10 questions, 8 checkpoints, 25 authored sequence states, Notification 13 paths / 165 steps, content 1.4.0)                                         | All agree with files                                                                                                      | `contracts/examples`, `scalingAuthoredPaths.json`, `workshop.json`                                                     |
| Code reading of the replication core (`com.hld.replication`)                                                                                                                                            | No defect confirmed                                                                                                       | Reported to the coordinator only                                                                                       |

## Confirmed findings and fixes

1. **Guided store-fault label (PR #92, `frontend/src/features/scaling/ScalingGuided.tsx`).**
   Evidence for every scheduled fault rendered `Authored fault <id> · node <nodeId>`. For the
   `scaling-store-down` checkpoint Java's `nodeId` is `session-store`, so learners read
   "node session-store", contradicting the lesson's distinction between application nodes and
   the shared store. Fixed to "application node <id>" or "shared store session-store".
   Regression: the per-checkpoint test in `ScalingGuided.test.tsx` now asserts the label for
   each fault checkpoint; it fails on the previous code (3 failures) and passes after the fix.
2. **Stale simulation spec (PR #92, `docs/SIMULATION_SPEC.md`).** The Scaling & State
   integration section still said Guided/design gates "remain separate" after HLD-21D shipped
   them. Updated to record HLD-21D.
3. **Stale "current" handoff section (PR #89/#91, `docs/NEXT_IMPLEMENTATION_PLAN.md`).** The
   "Current scaling-state Java core" section still said strict API/frontend registration was
   the next contribution and that the topic was not available. Retitled as historical and
   pointed to the HLD-21C/D section below it.

## Deferred items (not changed here)

- `content/topics/scaling-state/lesson.md`, `resources.json`, the Notification
  `resources.json` and `docs/RESOURCES.md` link an owner-supplied "reading copy" PDF of Alex
  Xu's Volume 1 hosted in an unrelated third-party GitHub repository. The book is commercially
  published; `AGENTS.md` requires checking license and attribution. Learner-facing content
  should probably cite the official edition/ByteByteGo pages instead. This is an owner
  decision, so it is recorded rather than changed.

## Handoff

No model behavior, contract, catalog or content version changed. Human/hosted/prerequisite
and publication gates for Scaling & State remain pending as before.
