# HLD-24B: Rate Limiter Estimates, API and Data

## Objective

A learner can size the limiter's own workload, specify what each decision returns, and define an
atomic, expiring counter per rule. They save and revise answers for Estimates, API and Data, and
they open the actual experiments, each of which says what it cannot show.

## Preconditions

- HLD-24A merged in PR #103 (Requirements stage, catalog row, third-case tests).
- Owner decisions recorded in [the handoff](../RATE_LIMITER_WORKSHOP_IMPLEMENTATION_PLAN.md):
  authored stages linking existing experiments; draft topics only as optional references.
- Fresh branch `feat/rate-limiter-workshop-design` from `origin/main` at `9bbf49b`. The owner's
  untracked `output/` folder is excluded.

## Scope

- `workshop.json` content 1.1.0: original Estimates, API and Data stages with rubrics and links.
- `resources.json`: two entries for sources opened in HLD-24-PREP (IETF RateLimit draft, Redis
  scripting). The catalog row's summary, outcomes, version and source IDs are updated.
- `RateLimiterWorkshopDesignTest` (new) and the existing API and browser tests are extended.
- No new simulator, endpoint, Redis, gateway or HTTP contract change. Prerequisites unchanged.

## Design

- **Estimates.** One Calculator request is one counter decision: 50,000 keys × 2,000 requests/day,
  peak factor 6, 50% headroom, 1 ms decisions. Java checks the daily, mean, peak, headroom and
  concurrency figures and the factor-12 change against `CapacityEstimator`. The Calculator's
  accumulated storage (20.00 GB) is quoted only to say it does not apply to overwritten counters.
  Live state (52,000 × 200 B = 10.4 MB, 31.2 MB with three copies) is checked as plain arithmetic.
- **API.** Allowed, rejected (429), unavailable (503) and bypassed responses; `Retry-After` rounded
  up to whole seconds; quota headers as advisory snapshots; jitter against synchronized retries.
  Java checks the `shared-window` 1,000 ms delay and a token bucket at R1's parameters whose 41st
  immediate request waits 50 ms (`Retry-After: 1`) in the real `RateLimiterSimulator`.
- **Data.** Rule configuration versus counter state; keys, values and expiry (2 s for R1, one
  window for R2); one atomic check-and-consume; one clock; rule-version effects.
- **Links.** Six catalog-derived destinations in first-reference order: the three from HLD-24A,
  then `capacity-estimation`, and the optional draft references `timeouts-retries` and
  `transactions-isolation`. Every instruction names presets the real descriptors serve and what
  the run cannot show. None of the optional references becomes a prerequisite.

## Acceptance

- The Java API delivers four ordered stages at 1.1.0 and six ordered destinations whose targets
  serve the named presets; the draft stays outside discovery, search and learning steps.
- Every authored decision-rate and Retry-After figure is reproduced by a Java model test.
- Each new stage keeps its own saved answer across stage navigation and reload in the browser;
  every destination opens its actual renderer (Calculator or Playground) without simulation POSTs.

## Verification evidence

See the PR for the final record. Local checks run on 2026-12-23 are listed below; anything not
listed was not run locally.

| Check | Result |
| --- | --- |
| `node frontend/scripts/validate-content.mjs` | Passed: 15 catalog entries, 24 workshop stages |
| `./mvnw -B -q test -Dtest='RateLimiterWorkshop*Test'` (in `backend/`) | Passed (exit 0): API and design tests |
| `npx eslint` and `npx prettier --write` on the browser test | Lint passed; formatted |
| `npx tsc -b --pretty false` (frontend typecheck) | Passed after replacing two `entries()` loops that the first run rejected |
| `node scripts/validate-plan.mjs` | Passed: 167 docs, 886 local links, 59 curriculum IDs, 15 catalog identities |

The full `./mvnw -B verify`, frontend unit tests, build and contract checks were not run locally
for lack of time; required CI runs them.

`E2E_BACKEND_PORT=18580 E2E_FRONTEND_PORT=14573 npx playwright test e2e/rate-limiter-workshop.e2e.ts
--project=chromium` against a jar packaged from this branch: all 6 passed (1.2 min). The other
browser files and the native-zoom project ran only in required CI.
Human teach-back, screen-reader, hosted and publication gates remain open.

## Handoff

Next: HLD-24C (Baseline and Flows) from the handoff. The Estimates numbers are illustrative
assumptions, not a store benchmark.
