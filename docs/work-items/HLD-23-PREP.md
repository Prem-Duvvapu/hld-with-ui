# Work item: HLD-23-PREP — Prepare the partitioning foundation

## Objective and status

Freeze one small, predictable partitioning model so later contributions can implement it
without inventing behavior. **Planning only:** no Java model, contract, API, catalog entry,
learning content or frontend view is implemented by this item.

## Preconditions

Fresh `docs/partitioning-handoff` from `origin/main` at `800bc72` (PR #94). The canonical
prerequisites `data-access-models` and `capacity-estimation` have technical draft or
published coverage; their prerequisite/publication reviews remain separate. The owner's
untracked `output/` folder is excluded.

## Artifact and decisions

[The implementation plan](../PARTITIONING_IMPLEMENTATION_PLAN.md) defines the learning
outcome, actually consulted sources, bounds, routing/load/move semantics, nine required
scenarios and the HLD-23A–D sequence with separate manual gates.
[Decision 0050](../decisions/0050-partitioning-placement-and-fan-out.md) records stable
partition identities, the fixed `fmix32` hash, rule-based routing and per-epoch load.
Consistent hashing, virtual nodes and replication are explicitly excluded.

## Sources actually consulted (2026-12-23)

Alex Xu Volume 1 owner-linked PDF, one-based pages 28–30, 71–81, 85 and 93–94, read as
extracted text; figures were not reviewed. MongoDB ranged/hashed sharding pages and the
targeted-versus-broadcast section of the query-router page. Dynamo sections 4.2 and the
first part of 6.2. MurmurHash3 source header and `fmix32`. Details are in the plan.

## Verification

| Command/check | Actual result |
| --- | --- |
| `node scripts/validate-plan.mjs` | Passed: 157 docs, 839 local links, 59 curriculum IDs, 13 catalog identities |
| `git diff --cached --check` | Passed |

No model was executed; these are documentation checks only. Required CI results and merge
are recorded in the pull request.

## Next

HLD-23A: pure Java foundation in `com.hld.partitioning` on a fresh branch.
