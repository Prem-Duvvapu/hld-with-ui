# HLD-22A: Replication prefixes, acknowledgment and promotion

## Objective

Predict when a follower read remains old and which write evidence survives explicitly
promoting a lagging logical copy. Keep the original caller's knowledge separate from copies.

## Preconditions

Scaling Guided/design merged as PR #92 at `cb48af72332afcadb8b47764409f232ce211286a` after all
required CI passed. This contribution uses fresh branch `feat/replication-foundation` from
that main. The canonical prerequisite is `data-access-models`; its existing draft technical
coverage does not imply prerequisite publication. Owner's unrelated `output/` is excluded.

Read the project/roadmap, architecture, simulation, experience/quality and learning rules.
Alex Xu Volume 1 PDF pages 12–14 was consulted directly from the owner-linked cached PDF on
2026-12-21. This is the database replication part of Chapter 1, not a whole chapter or Volume 2
review. Official PostgreSQL replication/WAL documentation checks receipt/flush/visibility
terminology; no product behavior or storage guarantee is emulated.

## Scope and design

Separate pure input, whole-program validator, immutable result, finite Java execution and
nine original teaching presets. Copies retain received/applied prefixes. Original write IDs,
origin epochs/positions, caller receipts, reads and missing-on-promotion identities remain
inspectable independently. Same-time actions use input order. No app registration, route,
provider, database or new dependency is introduced.

A small example assigns 7 on the leader. With local acknowledgment, the follower can still
return 0. Transfer then application make 7 visible. Waiting for follower receipt acknowledges
before application; waiting for application acknowledges only after the applied transition.
If the original leader is lost before transfer, explicit promotion exposes 0 while retaining
an earlier successful receipt as missing-on-promotion evidence. If a write was copied but
not acknowledged, promotion can retain 7 while the original caller stays uncertain.

See [decision 0049](../decisions/0049-replication-prefix-and-caller-evidence.md) and
[the handoff](../REPLICATION_IMPLEMENTATION_PLAN.md). They define the one-promotion policy,
stronger-response waiting after promotion, rejected temporal actions and explicit omissions.

## Acceptance

- Exact stale/fresh reads, acknowledgment timing and selected complete prefixes.
- Promotion from a received-but-unapplied copy versus missing acknowledged writes.
- No fabricated response for uncertain callers or fallback when a stronger condition fails.
- New epoch identity, lost promoted leader, repeated loss/promotion, prefix monotonicity.
- Structural/relational validation and meaningful malformed/boundary programs.
- Immutable input and all earlier snapshots; deterministic replay and simultaneous isolation.
- Actual configured serialization/round trips and finite maximum-boundary evidence.
- Required checks and CI before branch/PR/squash delivery.

## Verification evidence

Local checks on 2026-12-21:

| Command/check | Actual result |
| --- | --- |
| `backend/./mvnw -B clean verify` | Passed: 1168 discovered, 1167 executed, one existing opt-in performance skip, zero failures/errors |
| New replication suites within that clean run | 21 passed: 14 semantic, three validation, four configured serialization/isolation/invariant checks |
| Configured maximum-count sample | 32 actions, 12 writes, 2273 input bytes and 159630 result bytes, below 2 MiB; no fixture was written |
| `node scripts/validate-plan.mjs` | Passed: 154 docs, 829 local links, 59 curriculum IDs, 13 catalog identities |
| `git diff --check` | Passed |

Two overlapping follow-up Maven invocations were stopped before the clean full verification;
those interrupted runs are not passing evidence. The clean run above is authoritative.
Frontend/contracts/runtime behavior is unchanged; required Quality, Packaged runtime and
Browser CI results and final merge are recorded in the contribution PR. No new UI or
HTTP support is claimed by these Java checks.

## Handoff and limitations

No catalog, API, frontend, standalone schema or new golden is advertised by this foundation.
Four topics remain published; seven draft topics and two draft workshops remain unchanged.
Next unblocked contribution: HLD-22B's closed standalone contracts and actual configured-Java
examples, followed by strict API/UI and Guided/design as separate bounded contributions.
Human/hosted/prerequisite/publication reviews remain open. The Rate Limiter workshop, Chat,
News Feed, Booking and their other prerequisites remain unfinished under the active goal.
