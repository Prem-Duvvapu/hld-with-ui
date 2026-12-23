# HLD-24A: Rate Limiter workshop catalog entry and Requirements

## Objective

A learner opens a draft Rate Limiter workshop, answers the Requirements stage (rule identity
and scope, server-side enforcement, decision classes, what a 429 promises, hard versus soft
limits, one objective and non-goals), compares with an original reference and opens three
real linked experiments that each name what they cannot show.

## Preconditions

- The owner accepted starting HLD-24A after HLD-22C (PR #100, squash `647975a`), resolving
  blocker 3 of [the handoff](../RATE_LIMITER_WORKSHOP_IMPLEMENTATION_PLAN.md). `replication`
  is a catalog draft with `simulation`. HLD-22D Guided/design views remain unfinished.
- Fresh branch `feat/rate-limiter-workshop-foundation` from that main. Followed the handoff
  "first step" and the Notification HLD-20A precedent (catalog-derived destinations,
  [decision 0043](../decisions/0043-catalog-derived-workshop-destinations.md)).
- No new source consultation: the Alex Xu chapter 4 entry records the HLD-24-PREP reading.
  The RFC entries reuse the published topic's records. All prose, rules and numbers are original.

## Scope

- Draft catalog row `rate-limiter-workshop` (kind `case-study`, order 15, capabilities
  `case-study`, no simulation/estimator IDs, content 1.0.0). Prerequisites are exactly
  `distributed-rate-limiter`, `scaling-state` and `replication`, per the coordinator's
  instruction and the handoff.
- `content/case-studies/rate-limiter-workshop/workshop.json` with the Requirements stage only
  (six self-checks, no walkthroughs) and `resources.json` with three entries.
- Experiment links (Java derives destinations from the catalog): `distributed-rate-limiter`
  (`shared-window`, `backend-outage`), `scaling-state` (`local-affinity-skew`,
  `external-any-node`) and `replication` (`local-ack-loss`). Each instruction names its
  presets and what the run does not establish. Preset values were not re-run for this
  item; the Java API test checks only that each named preset exists in the served descriptor.
- `RateLimiterWorkshopApiTest` (third case) and `e2e/rate-limiter-workshop.e2e.ts`.
- One-line HLD-22C work-item correction listing all five locally timed-out test files.

No Java production code, API shape, frontend source, simulation or publication change.

## Verification evidence

Before the final push on 2026-12-23: `node frontend/scripts/validate-content.mjs` passed
(15 catalog entries, 21 workshop stages, prerequisite DAG and capabilities);
`node scripts/validate-plan.mjs` passed (164 docs, 880 local links, 15 catalog identities);
Prettier and ESLint passed on every changed file. Under the session deadline, local full
Maven verification, the browser journeys and the full contract fixture run were still
executing at push time; their results and the required final-head CI are recorded in the PR
rather than claimed here.

## Limitations and next work

Nine stages remain (HLD-24B–E). No human, screen-reader, native-zoom, hosted, prerequisite
or publication review is claimed. Saved answer/backup/import/Home resume behavior relies on
the shared workshop implementation exercised by the existing Notification journeys; this
item adds no dedicated journey for it. Next: HLD-24B Estimates, API and Data.
