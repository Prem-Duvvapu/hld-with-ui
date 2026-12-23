# Work item: HLD-24-PREP — Prepare the Rate Limiter workshop

## Objective and status

Give the next contributor a handoff for `rate-limiter-workshop` that can start as soon as
replication is technically complete, without inventing behavior, duplicating catalog data or
overclaiming what existing experiments show. **Planning only:** no catalog entry, workshop
resource, Java test, API or frontend view is added.

## Preconditions

Fresh `docs/rate-limiter-workshop-handoff` from `origin/main` at `800bc72` (PR #94).
`distributed-rate-limiter` is published; `scaling-state` is a draft with six core views
(HLD-21D); replication has only the unregistered Java foundation (HLD-22A); its contracts,
API and UI are in progress in parallel. The owner worktree's untracked `output/` was not touched.

## Artifact

[The implementation plan](../RATE_LIMITER_WORKSHOP_IMPLEMENTATION_PLAN.md) freezes the
learning outcome, an original `parts-api` example with three rules and four decision classes,
an invariant with a declared overshoot bound, ten stage outlines, per-stage experiment links
with explicit non-proofs, contributions HLD-24A–E with acceptance criteria, separate
development/technical/human/hosted/prerequisite/publication gates, precise replication
blockers and the exact first implementation step.

## What was reviewed

- Project rules and plans: `AGENTS.md`, `CONTRIBUTING.md`, `docs/RESOURCES.md`,
  `docs/CURRICULUM.md`, `docs/ROADMAP.md` (P3-06), `docs/SDE2_INTERVIEW_PRIORITY.md`,
  `content/CONTENT_SPEC.md` §3–4, decisions 0005, 0022 and 0043.
- Precedents: `docs/NOTIFICATION_IMPLEMENTATION_PLAN.md`, HLD-20A and HLD-20E work items, the
  Notification catalog row, `workshop.json` stage/link shape and Alex Xu resource entry,
  `docs/URL_SHORTENER_PUBLICATION_REVIEW.md` gate table, HLD-16-PREP format.
- Code: `com.hld.ratelimit` simulator/input/enums and `RateLimiterController` presets
  (`shared-window`, `local-overshoot`, `backend-outage`); the topic lesson, seven question IDs
  and resources; `ReplicationPresets` (nine IDs); `ScalingStatePresets` (nine IDs); preset IDs
  of transactions-isolation, queues-tail-latency and timeouts-retries; `CapacityEstimator`
  formulas and bounds; `CatalogService` workshop path rule; `validate-content.mjs`
  prerequisite checks; `validate-plan.mjs` draft-route link checks.

Findings that shaped the plan: the rate-limiter model uses one identity, round-robin routing,
an atomic zero-latency shared counter and whole-run backend availability, so it cannot show
skew, races, hot keys, regions or partial outages. The Calculator's storage output accumulates
daily writes and does not describe overwritten counters. A catalog prerequisite or experiment
link to `replication` is rejected until that topic is registered.

## Sources actually consulted (2026-12-23)

- Alex Xu, *System Design Interview* Volume 1, chapter 4, one-based PDF pages 51–70 of the
  owner-linked 269-page reading copy, downloaded to a session scratch directory outside the
  repository and text-extracted. Figures are images and were not reviewed. No Volume 2 or
  chapter 6 reading is claimed. No book text or figure is copied.
- RFC 6585 §4; Redis "Scripting with Lua" and "Redis replication" pages; IETF
  `draft-ietf-httpapi-ratelimit-headers` datatracker page (draft 12); Envoy global rate
  limiting overview and HTTP rate limit filter pages. Envoy's default `failure_mode_deny` value
  was not confirmed and is not claimed. RFC 9110 §10.2.3 is cited from the existing
  topic resource (reviewed 2026-10-07), not reopened here.

## Verification

| Check actually run | Result |
| --- | --- |
| `node scripts/validate-plan.mjs` | Passed on 2026-12-23 after rebasing onto HLD-23A (#97): 160 docs, 862 local links, 59 curriculum IDs, 13 catalog identities |
| `git diff --cached --check` | Passed (no whitespace errors) |
| Arithmetic in the plan (decision rate, peak, headroom, concurrency, counter memory) | Checked by hand; HLD-24B must add a Java test |
| Expected `distributed-rate-limiter` 3-node/limit-2 result | Derived from the simulator source, **not run**; HLD-24D must run it |

No Java, frontend, browser or runtime check is claimed: this contribution changes only docs.

## Limits and next work

No new simulator is proposed. Leases, regional reconciliation, hot-key sharding and races are
taught as authored reasoning with explicit bounds, linked to analogous experiments that do not
execute them. Next work is HLD-24A, blocked until replication reaches the cut-off in the
plan's Blockers section.
