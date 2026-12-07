# HLD-20B: Size notification work and define the intake/data boundary

## Objective

A learner can derive intake, intent and attempt demand separately; reproduce an intent-row
budget with Java; define a bounded retryable intake contract; and choose access keys while
keeping local acceptance separate from an external provider's unknown outcome. Estimates,
API and Data extend the existing Requirements stage without claiming a complete case.

## Preconditions

- HLD-20A merged in PR #84, squash `5ab9d38`; all three jobs in CI run `47850313261` passed.
- Fresh branch `feat/notification-estimates-api-data` starts at current origin/main.
- The owner's unrelated `output/` remains preserved in the main worktree.
- Existing catalog, Workshop schema 1, HTTP 1.15.0, navigation and answer storage supply the
  framework; Java estimators/analyses remain independent existing models.
- Follow the project, architecture, simulation, content, learning and experience standards
  and the [notification handoff](../NOTIFICATION_IMPLEMENTATION_PLAN.md).

## Scope

Add three original authored stages after Requirements at
`/case-studies/notification-service`: Estimates, API and Data, content 1.1.0. Preserve all
Requirements activity IDs and older answers; a content change requires fresh review.
Reuse the shared stage navigation, saved-answer lifecycle and Java-resolved experiment
links. Add canonical resources only for claims actually used. Keep four published topics,
six draft topics and two draft workshops; no new discovery or publication.

No notification endpoints, provider integration, combined pipeline simulator, database,
service or dependency is added. Proposed `/design/v1/...` endpoints are teaching examples,
not the app's `/api/v1` learning APIs. Existing models, schemas, versions, examples and the
URL-shortener resource remain unchanged.

## Design

One million daily recipients, one event each, two channels and explicit peak/attempt
assumptions distinguish source demand from fan-out and retry work. The actual Capacity
Estimator computes the intent-operation slice; changed peak, channel count and record size
exercise different dependencies. A separate constant-rate backlog calculation stays labeled
an estimate, not a trace or provider capacity claim.

The proposed intake contract separates a retained original receipt from current status.
A stable tenant-scoped key, payload equality, seven-day protection and a separate business
intent uniqueness boundary constrain local replay. Proposed receipt/intent/protection
publication is local and atomic; it cannot atomically send to a provider or close a queue
publication crash gap. Intent, attempt, provider evidence and preference histories have
different meanings. Logical Java idempotency and data-access exercises demonstrate their
stated subsets independently, with no composite execution or physical durability claim.

## Acceptance

1. The case API delivers exactly Requirements, Estimates, API and Data with matching catalog
   version 1.1.0; canonical resources and ordered destinations reconcile.
2. Real Java calculation and changed-input evidence match the authored rates, units, storage
   and mean-concurrency limits. Backlog growth/drain arithmetic states all assumptions.
3. API/Data define request bounds, tenant authorization, original-receipt replay, conflict,
   retention equality, business uniqueness, access patterns and an uncertain send honestly.
4. Independent actual Java idempotency/access analyses support their cited examples and
   counterexamples; no named database or provider guarantee is inferred.
5. Each stage supports keyboard navigation, direct links, Back/Forward, reload, independent
   original/revised answers and self-checks, backup/reset/import and Home resume. Old 1.0.0
   Requirements notes survive while current reference/check review is required.
6. References/tables/code remain usable at 320/768/1440 in both themes, reduced motion and
   actual 200% zoom. Reading and navigation start no automatic model POSTs.
7. Draft/publication/prerequisite guards, URL-shortener behavior, packaged resources and
   actual experiment APIs remain valid; required CI passes before squash merge.

## Verification evidence

Checks actually executed on 2026-12-07:

| Check | Result and scope |
| --- | --- |
| Plan, launcher syntax and whitespace | `node scripts/validate-plan.mjs`, `bash -n start.sh` and `git diff --check` passed; the final plan check validates 137 documents, 728 local links, 59 curriculum IDs and 12 catalog identities. |
| Full Java verification | `./mvnw -B verify`: 1,029 discovered / 1,028 executed, no failures/errors, one existing opt-in performance test skipped. Net 19 added cases: 18 model/content cases and one explicit proposed-endpoint 404 case. |
| Final semantic/API package | After clarifying daily intent cohorts versus calendar-day attempt traffic, `./mvnw -B -Dtest=NotificationWorkshopDesignTest,NotificationWorkshopApiTest verify` passed all 24 cases and rebuilt the final jar. |
| Contracts and content | `npm run contracts:check` passed deterministic generation, content/DAG/capability/source validation and all 1,090 fixtures. A final direct content check after the prose clarification passed: 12 entries, 76 questions, 64 checkpoints and 14 workshop stages. |
| Frontend gate | Typecheck, lint, formatting, all 981 tests in 92 files with `--maxWorkers=1`, and production build passed. Initial typechecking caught new browser-test iteration/library incompatibility with the existing Node tsconfig; array indexing/mapping corrected it without changing runtime targets. |
| Copied runtime | `python3 scripts/packaged-runtime-smoke.py --jar backend/target/hld-backend-0.1.0-SNAPSHOT.jar` passed before and after final packaging: both exact workshop resources, seven actual Notification experiment APIs, model baselines, visibility, path and cleanup. No test servers remain listening on the owned ports. |
| Functional browser | All 11 Notification checks passed against real Java and the production build. Nine ordinary journeys include all seven routes, independent four-stage attempts/revisions/all six criteria, backup/reset/import/Home Data resume, direct links/keyboard/history/reload, retained 1.0.0 notes with fresh review, explicit Calculator baseline and peak8 requests, and incompatible-metadata retry. Reading/navigation sends no automatic POSTs; the Calculator test sends exactly two explicit calculations. |
| Final layout/native zoom | After the cohort clarification, five selected checks passed: canonical Java detail plus both all-stage responsive themes and both native-zoom themes. Responsive covers four stages × 320/768/1440 × two themes, reduced motion, local table keyboard scrolling and bounded API code. Actual extension-set 200% zoom covers four stages × physical1440/640 to CSS720/320 × two themes, doubled DPR, reference and link focus, tables/code and no page overflow. |

Screenshot review found the first table could retain keyboard-scroll momentum in a capture.
The test now restores it with explicit instant scroll and an animation-frame check before
recording the initial view. Focused typecheck/lint and both all-stage responsive capture checks passed after this adjustment. This changes test capture state, not app behavior.

Intentional unaltered browser review captures:
[Estimates desktop light](../evidence/HLD-20B/notification-estimates-1440-light.png),
[Estimates mobile dark](../evidence/HLD-20B/notification-estimates-320-dark.png),
[API mobile light](../evidence/HLD-20B/notification-api-320-light.png), and
[Data desktop dark](../evidence/HLD-20B/notification-data-1440-dark.png).
These complement interaction checks; they do not prove learning or screen-reader accessibility.

Primary source claims were rechecked against the public Little abstract, AWS load-test
and idempotency guidance, RFC 9110, SES/SQS documentation and version-pinned PostgreSQL19
constraints. All prose/examples are original. Sources explain their narrow claims, not the
workshop's illustrative workload or chosen product policy. No dependency, production renderer/model,
HTTP/schema version, existing golden or URL-shortener content is changed.

Required final-head CI (Quality, Packaged runtime and Browser journeys), PR and squash
results are recorded in the delivery PR. Local scoped checks are not reported as a completed
full CI browser/performance/Docker run. Human teach-back, assistive-technology and hosted
review remain pending; draft development is separate from publication.

## Handoff

The next contribution is Notification Baseline and Flows with inspectable topology and
normal, suppressed and uncertain-provider paths. Evolution, Failures, Operations and
Defense follow. Human/newcomer/assistive-technology, hosted freshness, prerequisite release
and publication gates remain pending; this contribution does not complete the full goal.
