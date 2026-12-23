# Work item: HLD-CI-HARDENING — resilient Maven bootstrap and honest test timing

## Objective

Stop transient Maven distribution downloads and one-time test setup from failing CI, without
retrying builds or tests or weakening any assertion.

## Evidence

- On 2026-12-23 the Maven wrapper could not download
  `apache-maven-3.9.11-bin.zip` from `repo.maven.apache.org` in several runs (#95 Quality on
  `main`, and runs for #99 and #101). No dependency or Maven repository cache was configured,
  so every job in every run downloaded the distribution and all dependencies again.
- Local unit-test timeouts under load in five files (`atomicityClient`, `client.delivery`,
  `dataAccessClient`, `workshopClient` and `IdempotencyPage`, see HLD-22C) share one cause.
  The production code lazily `import()`s a compatibility module that compiles large Ajv
  schemas when first loaded. The first test in each file pays that one-time cost:
  - Measured before the change: 3,534 ms (`atomicityClient`) and 3,844 ms
    (`dataAccessClient`). `IdempotencyPage`'s first test took 6,517 ms and **failed** the
    default 5 s limit in an isolated local run.
  - Later tests in the same files take 2–23 ms.

## Changes

- `.github/workflows/ci.yaml`, in each of the three jobs that run `./mvnw`:
  - `setup-java` `cache: maven` keyed on `backend/pom.xml` (caches `~/.m2/repository`).
  - `actions/cache` for `~/.m2/wrapper`, keyed on `maven-wrapper.properties`.
  - A separate bootstrap step (`./mvnw -B -q --version`) with at most three attempts and
    15/30 s backoff. Only the distribution download is retried. Verify, package, the
    tests and the Playwright journeys still run exactly once.
- The five test files warm their compatibility module in `beforeAll(..., 30_000)`. The
  one-time schema compilation is legitimate slow setup, so it gets an explicit hook budget
  instead of being charged to one behavior test. Per-test timeouts and every assertion are
  unchanged.
  - Lazy-validation ordering tests still pass, because `await import()` of a cached module
    still yields.
  - After the change the slowest of those first tests took 623 ms (`IdempotencyPage`), and
    the four client files took under 100 ms per test (29/29 pass).

## Not changed

- `e2e/reservations.e2e.ts:274` timed out once at `locator.fill` in 312 tests on `main`.
  No trace or log of the failed attempt was available in the time box, and the test waits
  correctly through Playwright's auto-waiting locators. A cause was not identified, so no
  timeout or retry was added. Next step: collect the Playwright trace from a recurrence.
- No Playwright retries were added.

## Verification

| Check actually run                                                                     | Result                                             |
| -------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `npx vitest run` on the four client test files                                         | 29/29 pass; first tests no longer carry setup cost |
| `npx vitest run src/pages/IdempotencyPage.test.tsx` before and after                   | first test 6,517 ms (fail) → 623 ms (pass)         |
| `prettier --check` and `eslint` on the changed test files                              | pass                                               |
| `node scripts/validate-plan.mjs`                                                       | see PR                                             |
| CI on the PR (exercises the new cache and bootstrap steps)                             | see PR                                             |
