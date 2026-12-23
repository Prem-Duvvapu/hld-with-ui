# HLD-22C: Run replication programs in a direct draft

## Objective

A learner edits a small leader/follower program, runs Java, steps through exact snapshots,
and explains why a successful write response and a fresh follower read are different
promises, including what survives an explicit promotion after leader loss.

## Preconditions

- HLD-22B (standalone contracts and 13 configured-Java pairs) is the base of this branch;
  it must be squash-merged before this contribution merges.
- Read the replication handoff, HLD-22A/22B, the HLD-21C precedent (controller, limits,
  descriptor, compatibility, page, fixtures, smoke script) and the project standards.
- No new book or documentation consultation is claimed. Resources record the Alex Xu Volume 1
  replication pages and PostgreSQL sections exactly as consulted for HLD-22A on 2026-12-21.
  All lesson prose, examples and questions are original.

## Scope and design

- **Transport.** `GET /api/v1/simulations/replication` returns a descriptor built from the
  actual Java presets, `ReplicationLimits.CURRENT` (validator constants) and assumptions.
  `POST .../runs` reads raw bytes with duplicate-key and trailing-token rejection, accepts only
  known fields (inapplicable action fields may be omitted or null), requires JSON strings and
  in-range integral numbers, maps enums exactly, then runs the whole-program validator before
  the unchanged simulator. Shared byte, response-size and admission guards apply unchanged.
- **Presets.** `ReplicationPresets.Preset` gains a `question` prediction prompt. Inputs,
  model/schema versions and all goldens are unchanged.
- **Contracts.** Canonical `replication.descriptor.schema.json` plus the Java-authored
  `examples/replication-descriptor.json`. OpenAPI 1.18.0 exports components from the
  standalone schemas via `sync-simulation-contracts.mjs`; generated TypeScript follows.
- **Draft.** Catalog entry `replication` (draft, order 14, prerequisite `data-access-models`,
  capabilities study/simulation/practice) and route `/draft/topics/replication`. Playground:
  preset/prompt, optional prediction, acknowledgment condition, initial value and an editable,
  reorderable action list with field-level errors that keep the draft. Results: whole-run Java
  totals, a slider and buttons over initial plus every post-action snapshot, both nodes'
  received/applied prefixes, original callers, reads with freshness and missing-on-promotion
  evidence. Playback never posts another run; edits after a run label the result stale.
  The client validates descriptors/results against the canonical schemas and checks the
  echoed input and event order; React computes no outcome.
- **Learning content.** Original lesson in the required section order, eight Practice
  questions (prediction, recall, calculation, diagnosis, design decision), three resources.

## Acceptance

- Actual Java descriptor and all 13 HLD-22B pairs interoperate over strict HTTP.
- Unknown/missing/null required fields, wrong containers, duplicate keys, trailing JSON,
  coercions, fractional or overflowing integers, invalid enums, bounds, identities, ordering,
  references and field applicability fail before execution.
- Known/chunked body limits, whole-result limit, shared admission and recovery are checked.
- All nine presets render real initial/final snapshots without a playback POST; invalid input
  stays local and preserves the previous result; tabs preserve the draft.
- Local checks and required final-head CI precede squash delivery.

## Verification evidence

Local checks on 2026-12-23 (this branch, before its final rebase onto the merged HLD-22B):

| Check actually run | Result / scope |
| --- | --- |
| Descriptor authoring | `./mvnw -B -q "-Dtest=Replication*Test" -Dhld.writeReplicationDescriptor=true test` passed: `ReplicationApiTest` 6, `ReplicationHttpLimitsTest` 5, and the existing replication golden/serialization/simulator/validator suites (22 tests), zero failures. |
| Full Java verification | `./mvnw -B verify` passed: 1,201 run, zero failures/errors, one existing opt-in skip. |
| Contracts | `npm run contracts:check` passed with regenerated OpenAPI/types staged: all 2,554 contract fixtures passed, including the new replication HTTP fixtures. `node scripts/validate-content.mjs` validated 14 catalog entries and 94 questions. |
| Frontend static | `npm run typecheck` and `npm run lint` passed. New/edited files pass `prettier --check`; the whole-repository `format:check` is affected locally only by CRLF checkout of untouched files, so CI is authoritative. |
| Focused frontend tests | `vitest run` on `src/features/replication` (form round-trip of all nine presets, field errors that keep the draft, ordering/identity/reference/bounds checks, kind-applicable submission; snapshot stepping, behind reads, missing-on-promotion, uncertain caller, stale label) and `src/api/replicationCompatibility.test.ts`: 13 passed. `resumeLearning.test.ts` passed. |
| Full frontend tests | A full local `npm test` run under concurrent load reported 8 timeout failures in five untouched files (`atomicityClient`, `client.delivery`, `dataAccessClient`, `workshopClient` and `IdempotencyPage` tests); `dataAccessClient.test.ts` passed 7/7 when rerun alone. CI Quality on the final head is the authoritative full-suite and build evidence. |
| Browser journeys | `E2E_BACKEND_PORT=18280 E2E_FRONTEND_PORT=14273 npx playwright test e2e/replication.e2e.ts --project=chromium`: all three journeys passed against the packaged jar and production build (all nine presets with initial/final snapshot facts and no playback POST; stale label, Java run with REPLICA_APPLIED, local invalid input with no POST and preserved result, tab draft preservation; 320 px width without horizontal overflow and keyboard activation). The first attempt failed because an implicit `<label>` around the preset `<select>` includes option text in its label text; the test now selects by accessible role/name, and the same journey passed. |
| Packaged runtime | Local `packaged-runtime-smoke.py` stopped at the untouched `request-flow` lesson byte comparison because this Windows checkout stores CRLF; CI's LF checkout is authoritative for the smoke, which now also covers all nine replication presets. |
| Plan and hygiene | `node scripts/validate-plan.mjs` passed after the final rebase (163 docs, 876 local links, 59 curriculum IDs, 14 catalog identities); `bash -n start.sh` and whitespace diff check passed. |

No manual screen-reader, newcomer, native-zoom or hosted review is claimed. Required final-head
CI and squash-delivery evidence belong in the PR.

## Limitations and next work

Guided, Architecture and sequence views remain unavailable (HLD-22D). Four modules remain
published; eight draft topics and two draft workshops stay outside discovery. Human/newcomer,
screen-reader, hosted, prerequisite and publication reviews remain pending. No database
product, disk durability, election, fencing, rejoin, network or production timing is modeled.
