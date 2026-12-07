# HLD-20A: Define notification success and open the right experiment

## Objective

A learner can define notification intent, channel eligibility and success evidence before
choosing infrastructure. They can save and revise a Requirements answer, open the actual
delivery/idempotency/retry/rate-limit experiments, and distinguish a lost provider response
from a known failure. This is the first vertical slice of the Notification Service workshop.

## Preconditions

- HLD-19C merged in PR #83, squash `e1ed4bb`; its required CI run `44678526390` passed.
- Fresh branch `feat/notification-workshop-foundation` starts from current main.
- The owner worktree has unrelated `output/`; it is preserved.
- Follow the shared workshop shell, local answer lifecycle, learning standard and curriculum.

## Scope

One original Requirements stage at `/case-studies/notification-service`, sources and six
self-checks; Java-derived experiment destinations; strict client/HTTP compatibility;
draft-only link eligibility; shared case-neutral UI; content, browser and packaged-runtime
verification. Four topics remain published. Six draft topics and two draft workshops remain
outside discovery. Notification schema 1 / content 1.0.0 does not imply a complete case.

No notification simulator, actual provider, authentication, infrastructure or database is
introduced. Existing models, nine idempotency pairs, URL-shortener content/version/answer
IDs and canonical Workshop schema 1 remain unchanged.

## Design

Canonical stage links keep only topic IDs, labels and instructions. Java resolves each
referenced topic from the catalog, once in first-reference order, into the required immutable
`experimentDestinations` list. The closed row is `{topicId,status,path}`. Draft cases may
link implemented draft or published simulation/estimator topics. Published cases still
require published targets; planned, missing, case-study and non-experiment targets reject.
The client checks exact coverage, identities, versions, status and safe route correspondence.
The renderer uses supplied destinations and visibly labels drafts; it never guesses a route.
HTTP advances to 1.15.0. See decision 0043.

The teaching example creates email and push intents for one order event/recipient. Local
acceptance, provider acceptance and recipient evidence remain separate. An unknown provider
outcome stays unknown; the local idempotency model does not establish external send safety.

## Acceptance

- The real case API delivers exact authored content and four canonical destinations in order.
- Existing URL-shortener links still resolve to published topics with their original content.
- Draft eligibility does not weaken published prerequisite, discovery, search or path gates.
- Unknown/planned/non-experiment targets and malformed/missing/extra destination rows reject.
- Saved attempt/reference/self-check/revision, reload/history, backup/reset/import and Home
  resume stay independent per case and do not send simulation requests automatically.
- Keyboard, responsive themes, reduced motion, loading/error and actual native zoom work.
- A copied jar delivers both cases and resolves all experiment target APIs outside checkout.

## Verification evidence

Local checks executed on 2026-12-07:

- `node scripts/validate-plan.mjs` and `bash -n start.sh`: passed; 136 documents, 718 local links,
  59 curriculum IDs and 12 catalog identities after the evidence update.
- `./mvnw -B verify`: passed, 1,010 discovered / 1,009 executed, no failures or errors, one
  existing opt-in performance test skipped. Includes 13 added catalog/API/policy cases.
- `npm run contracts:check`: passed deterministic generation and all 1,090 fixtures.
  Content validation reports 12 catalog identities, 76 questions, 64 checkpoints and 11
  authored workshop stages. Original URL resources and existing model goldens have no diff.
- `npm run typecheck`, `npm run lint`, `npm run format:check`: passed. Typechecking caught
  the lazy assertion import annotation and two invalid Testing Library options; corrected
  before the passing gate. The final browser test edit also passed focused lint/format.
- `npm test -- --maxWorkers=1`: all 979 tests in 92 files passed. An earlier concurrent
  run had six timing-related failures; the serial rerun kept test limits unchanged.
- `npm run build`: passed against the verified sources.
- Copied-jar `packaged-runtime-smoke.py`: passed all existing model/content gates, both
  workshop resources and their real target APIs, draft visibility and owned cleanup.
  Full `test_packaged_runtime_smoke.py` harness: 15 passed.
- Notification browser file: all six passed against real Java and the production build.
  Covers all four actual related routes, no automatic POSTs, independent saved attempts,
  six self-checks, revision/reload/history, backup/reset/import, Home resume, incompatible
  metadata/retry, 320/768/1440 widths, both themes, reduced motion and keyboard table scroll.
  A new link test originally queried a generic heading before lazy navigation settled;
  it now waits for the exact destination title from that target's real API.
- Existing URL workshop: eight checks passed in the first combined run, including all-ten-
  stage answer lifecycle; its light responsive flow exceeded 30 seconds on the busy host.
  A scoped rerun with command-line `--timeout=60000` passed in 19.2 seconds. CI defaults
  remain unchanged. The combined runner ended with SIGTERM before native tests, so its
  complete suite is not claimed as passed; only its owned leftover servers were stopped.
- Scoped follow-up: the URL light responsive check plus both Notification native-zoom
  checks passed (three total). Actual extension-set 200% zoom verifies physical widths
  1440/640 to CSS widths 720/320 and doubled DPR, reference focus, table, draft-link focus
  and no page overflow. Owned profiles/servers were cleaned; test ports are released.

Intentional review captures (unaltered browser screenshots):
[mobile light](../evidence/HLD-20A/notification-320-light.png),
[desktop light](../evidence/HLD-20A/notification-1440-light.png),
[mobile dark](../evidence/HLD-20A/notification-320-dark.png), and
[desktop dark](../evidence/HLD-20A/notification-1440-dark.png).
Representative desktop-light/mobile-dark captures were visually inspected. The table's
local scroll position is restored after its keyboard check before capturing the default view.

Required CI and actual commit/PR/squash delivery are recorded in the PR before merge.
Docker/performance/full browser CI results are not inferred from local scoped checks.
Human newcomer teach-back, assistive-technology review, hosted freshness, prerequisite
publication and case publication remain pending. No real provider or durability claim is
established by these checks. The owner requested delivery of existing work followed by a
stop; no subsequent stage is started in this contribution.

## Handoff

Continue the full ten-stage workshop through Estimates/API/Data, Baseline/Flows, and
Evolution/Failures/Operations/Defense as specified in the notification handoff. Human,
hosted, prerequisite release and publication gates remain separate. Requirements alone
does not complete Notification Service or the wider project goal.
