# HLD-22B: Freeze Replication replay contracts

## Objective

Contributors can consume exact Java snapshots of follower prefixes, caller receipts and
promotion evidence without inventing freshness, acknowledgments or retained writes. This is
the contract prerequisite for an interactive lesson about why a successful write response
and a fresh follower read are different promises.

## Preconditions

- HLD-22A merged through [PR #93](https://github.com/Prem-Duvvapu/hld-with-ui/pull/93),
  squash `396bf2e`; the status reconciliation PR #94 (`800bc72`) followed.
- Fresh branch `feat/replication-contracts` starts from that main. The owner checkout's
  unrelated `output/` stays untouched.
- Read the replication handoff, HLD-22A, decision 0049, the HLD-21B precedent and its actual
  schema/fixture/golden code, plus the architecture, simulation, content and learning rules.
- The Alex Xu Volume 1 / PostgreSQL consultation is recorded in HLD-22A and the handoff. This
  contract-only change adds no new book consultation or product-guarantee claim.

## Scope

Add closed standalone input/result JSON Schemas, 13 configured-Java input/result pairs,
ordinary non-writing golden verification and strict Node contract fixtures. Connect those
pairs to the canonical content check; document the staged handoff and update P3-02 evidence.

The nine canonical presets remain unchanged. Four extra contract fixtures (not public presets)
cover the remaining handoff evidence:

| Fixture | Evidence |
| --- | --- |
| `equal-time-loss-copy` | Reverses `equal-time-copy-loss`: the same-time copy now follows loss and is rejected, so promotion retains nothing and the caller stays uncertain. |
| `early-rejections` | Transfer, apply and promotion before their preconditions are rejected without changing prefixes; repeated transfer/apply are unchanged, not shortened. |
| `no-leader-reads` | A received-but-unapplied follower read with no leader reference, an unavailable-node read, a rejected no-leader write, repeated loss/promotion and post-promotion transfer/apply rejection. |
| `promoted-wait-then-loss` | An epoch 2 write waits forever under follower application, then loss of the promoted leader makes it uncertain; a later write is rejected. |

No production Java code, schema/model version, other model example, OpenAPI component,
generated API type, HTTP endpoint, catalog entry, UI or publication capability changes.

## Design

The result schema shares the input's local definitions and embeds the input shape exactly;
a fixture checks agreement. Input accepts omitted/null inapplicable action fields, while each
action kind requires its own fields (WRITE `writeId`/`value`, TRANSFER/APPLY `throughWriteId`,
READ `target`). At most 32 actions and 12 WRITE actions are enforced with `maxContains`.
Configured serialization omits null facts; the result schema rejects explicit null facts.

Local guards keep caller knowledge separate from copies: unstarted/rejected writes carry no
placement; waiting/uncertain writes carry placement but no acknowledgment time; acknowledged
writes carry both. Unavailable reads return no value; no-leader reads carry no reference;
behind reads name the leader's newer write. Promotion fixes epoch 2 and the follower as any
active leader; before it, missing-on-promotion evidence is empty. Rejected/unchanged actions
create no new caller knowledge; only WRITE/TRANSFER/APPLY acknowledge and only node loss
creates uncertainty.

Schemas validate parsed shape, local applicability and finite bounds. Java remains
responsible for unique identities, write references, nondecreasing time, prefix contents,
acknowledgment timing and accounting. Schemas do not establish duplicate raw JSON-key
rejection or integer token spelling; the later strict HTTP contribution must enforce those.

## Acceptance

1. All 26 actual configured-Java documents pass strict AJV 2020 validation; embedded input
   matches standalone input. Ordinary Java verification compares parsed JSON, round-trips
   records and checks exact repeated serialized replay without rewriting files.
2. Explicit opt-in authoring writes only this model's example files.
3. Reject unknown nested fields, unsupported versions/enums, coercions, fractional integers,
   malformed IDs, bounds and per-kind field mismatches; reject caller/read/state/event facts
   that are inapplicable at that boundary.
4. Actual pairs cover every action kind, outcome, caller status, read freshness and
   acknowledgment policy, plus each required handoff scenario.
5. Canonical content validation consumes all pairs and fails on separately corrupted input
   and result evidence.
6. Relevant local checks and required final-head CI precede squash delivery.

## Verification evidence

Local checks on 2026-12-23 (this branch):

| Check actually run | Result / scope |
| --- | --- |
| Explicit authoring | `./mvnw -B -Dtest=ReplicationGoldenTest -Dhld.writeReplicationGoldens=true test` passed; 13 pairs authored from configured Java, then Prettier-formatted. |
| Focused standalone fixtures | `node --test scripts/validate-replication-contract.fixtures.mjs` passed: 244 checks, zero failures/skips. Includes all 13 pairs, every action kind/outcome/caller status/freshness/policy, the required scenario evidence, prefix monotonicity, and field/bound/type/applicability negatives. One initial fixture expectation was wrong (a received-but-unapplied follower read was assumed to return 7); Java correctly returned 0, and the fixture now asserts 0 plus the post-promotion 7. |
| Full Java verification | `./mvnw -B verify` passed: 1,169 run, zero failures/errors, one existing opt-in skip. Includes ordinary non-writing `ReplicationGoldenTest` and the unchanged HLD-22A suites. |
| Canonical content | `node scripts/validate-content.mjs` passed; the two `canonical checker rejects malformed Replication` corruption fixtures passed. |
| Frontend gate | `npm run contracts:check` passed (generated types/schemas unchanged; all 2,531 contract fixtures passed), then typecheck and lint passed. `format:check` reported 466 untouched files only because this Windows checkout uses `core.autocrlf=true` (CRLF); `prettier --check` on every file this change adds or edits passed. CI's LF checkout is authoritative for the whole-repository format gate. A local `npm test` run was started but became invalid when unrelated follow-up work changed the shared worktree mid-run (two timeouts appeared in untouched Idempotency/DataAccess client tests under load); it was stopped and is not passing evidence. This change touches no frontend source, so the CI Quality job's `npm test`/`npm run build` on the final head is the authoritative frontend evidence. |
| Plan and hygiene | `node scripts/validate-plan.mjs` passed (155 docs, 837 local links, 59 curriculum IDs, 13 catalog identities); `bash -n start.sh` and `git diff --check` passed. |

Required final-head CI and squash-delivery evidence belong in the contribution PR. No UI,
HTTP, manual or hosted review is claimed.

## Handoff

Next: **HLD-22C** strict descriptor/run API plus a real Replication draft Playground, Study and
Practice using these exact Java types and catalog-derived capability registration; implement
raw JSON negatives before exposing a run endpoint. Guided/Architecture/sequence views follow
in HLD-22D. See [the handoff](../REPLICATION_IMPLEMENTATION_PLAN.md).

Four published topics, seven draft topics and two draft workshops remain unchanged.
Human, hosted, prerequisite and publication gates remain open.
