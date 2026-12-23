# Work item: HLD-25-PREP — Prepare the consistent-hashing model

## Objective and status

Give the next contributor a bounded handoff for `consistent-hashing` that shares partitioning's
vocabulary but stays a separate model. **Planning only:** no Java, contract, catalog entry, API,
content or view is added.

## Preconditions

Fresh branch from `origin/main` at `d5a3f83` (PR #96), after the partitioning handoff and
decision 0050 (PR #95) and the HLD-23A Java foundation (PR #97). `partitioning` has only that
unregistered foundation; HLD-23B–D are pending. The owner's untracked `output/` was not touched.

## Artifact

[The implementation plan](../CONSISTENT_HASHING_IMPLEMENTATION_PLAN.md) freezes the outcome
(curriculum wording), a shared/distinct vocabulary table against partitioning, a source scope
with exact pages and the hotspot-claim correction, a bounded deterministic model (`MOD_N`
versus `RING` side by side on one program, authored token seeds, disjoint `fmix32` input
domains, necessary versus extra moves), input bounds, validation, nine presets with
script-derived expected values, HLD-25A–D, separate gates, blockers and the first step.

## What was reviewed

- `docs/PARTITIONING_IMPLEMENTATION_PLAN.md`, decision 0050, HLD-23A work item and the
  `fmix32` implementation in `PartitioningSimulator`; `docs/CURRICULUM.md` rows for
  `partitioning`, `consistent-hashing` and dependants; decision 0022; the HLD-16/23/24 prep
  precedents.

## Sources actually consulted (2026-12-23)

- Alex Xu, *System Design Interview* Volume 1, chapter 5, one-based PDF pages 71–86 of the
  owner-linked 269-page copy, text-extracted outside the repository (page 84 extracted empty;
  figures and tables not reviewed). No chapter 6 or Volume 2 reading for this item.
- DeCandia et al., Dynamo (SOSP 2007), sections 4.2 and 6.2, downloaded and text-extracted
  outside the repository. Karger et al. 1997 was **not** opened.

## Verification

| Check actually run | Result |
| --- | --- |
| Independent Python script of the proposed rules (scratch only, not committed) | Produced the nine-preset table values; also confirmed all token and key positions used are distinct |
| `node scripts/validate-plan.mjs` | Passed on 2026-12-23 after rebasing onto the Replication draft (#100): 165 docs, 889 local links, 59 curriculum IDs, 14 catalog identities |
| `git diff --cached --check` | Passed |

The bijection argument (distinct `fmix32` inputs give distinct positions) is reasoned from the
finalizer's invertible steps and spot-checked by the script; HLD-25A must test it on its presets.
No Java, frontend, browser or runtime check is claimed for this item.

## Limits and next work

The preset values are proposals from a script, not Java evidence. Next work is HLD-25A, by
default after partitioning HLD-23B–D; the owner may allow the unregistered foundation earlier.
