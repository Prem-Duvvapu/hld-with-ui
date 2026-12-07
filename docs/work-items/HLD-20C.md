# HLD-20C: Inspect notification authority and uncertain send paths

## Objective

A learner can trace accepted work through a proposed architecture, explain why queue hints
are advisory, distinguish preference suppression from a provider attempt, and defend an
honest response to an uncertain send in a project review or interview.

## Preconditions

- HLD-20B merged as PR #85, squash `8116e3a`; required CI run `47874938268` passed.
- Fresh branch `feat/notification-baseline-flows` starts from updated origin/main.
- Preserve the owner's unrelated `output/` directory.
- Required project/architecture/simulation/content/quality/learning docs and the current
  notification handoff govern this contribution; reuse the shared workshop viewer.

## Scope

Add Baseline and Flows after the four existing Notification stages, content 1.2.0. Provide
one ownership walkthrough and three complete causal paths: normal send, preference
suppression and lost provider response. Preserve all earlier stage/rubric activity IDs,
original notes, the seven canonical experiment destinations and draft-only discovery.

No notification service, provider, database, broker, authentication, outbox/CDC or new
simulation is implemented. Paths are authored illustrations selected manually, with full
text equivalents; they are not executed Java histories. Independent existing Java model
examples support only their declared subsets. HTTP/schema/model versions and goldens stay.

The shared Markdown and walkthrough renderers now memoize unchanged authored inputs.
Answer-store updates still refresh the editable stage, while stable reference strings and
path arrays avoid redundant parsing/rendering. Viewer-owned selection state remains local.
The URL-shortener workshop uses the same renderer and is included in regression checks.

## Design

See [decision 0044](../decisions/0044-notification-work-list-and-send-cutoff.md). The record
store owns accepted work; a bounded revisiting sweep can recover missing advisory hints.
A known successful local current-state/preference `BEGIN_SEND` records an Attempt and
marker before network handoff. A marker means the call may have started. The default
unknown hold avoids an automatic resend but can omit a send after a pre-call crash.

An already-authorized call can start or finish after a later opt-out. Local lease/fence
changes cannot revoke an external call. Late evidence belongs to its original Attempt.
The email paths keep push independently pending and stop at observed provider evidence,
never an invented recipient-delivery result.

## Acceptance

1. Real case delivery has six ordered stages with matching 1.2.0 metadata and seven actual
   catalog-resolved destinations. The case remains draft and absent from published discovery.
2. Four typed paths obey schema limits and preserve participants/endpoints, causal order,
   complete transcript and clear authored/conditional labels without timing/metric fields.
3. Normal/suppressed/unknown cases distinguish current local decisions, provider ground
   truth, observed evidence, original receipts, independent channel work and recovery limits.
4. Exact referenced Java loss/race/lease/late-work facts are executed independently; their
   tests do not claim to execute the proposed notification protocol.
5. Manual selection, per-path positions, keyboard/focus, all-stage original/reference/check/
   revision/history/reload/backup/import/resume and prior-version review remain correct.
6. Desktop/mobile/both themes/reduced motion/native zoom keep diagrams locally scrollable,
   inspectors and complete text accessible, with no page overflow or automatic model POSTs.
7. Relevant local checks and all three final-head CI jobs pass before squash delivery;
   original model resources and the URL-shortener workshop remain unchanged.

## Verification evidence

Checks actually executed on 2026-12-07:

| Check | Result and scope |
| --- | --- |
| Plan, launcher syntax and whitespace | `node scripts/validate-plan.mjs`, `bash -n start.sh` and `git diff --check` passed: 139 documents, 741 local links, 59 curriculum IDs and 12 catalog identities after adding review captures. |
| Full Java verification | `./mvnw -B verify` passed: 1,044 discovered / 1,043 executed, zero failures/errors, one existing opt-in performance test skipped. Fifteen added cases check the typed paths, causal and knowledge boundaries, publication guard and separate actual delivery/idempotency/retry counterexamples. |
| Contracts and content | `npm run contracts:check` passed deterministic generation and all 1,090 fixtures. Canonical content validation covers 12 entries, 76 questions, 64 checkpoints and 16 total workshop stages, with prerequisite/capability/source checks. Generated contracts/types, original examples and all production Java models remain unchanged. |
| Frontend gate | Typecheck, lint, formatting, all 986 tests in 93 files with `--maxWorkers=1`, and the production build passed. The focused shared workshop/viewer run also passed all 24 tests. |
| Copied runtime | `python3 scripts/packaged-runtime-smoke.py --jar backend/target/hld-backend-0.1.0-SNAPSHOT.jar` passed: exact six-stage Notification and ten-stage URL-shortener resources, seven Notification experiment destinations, model baselines, draft discovery/path rules and cleanup. |
| Functional browser and shared regressions | All 34 selected checks passed in 5.7 minutes against packaged Java and the production frontend, one worker on isolated ports 18980/14973. These include 11 ordinary Notification journeys, 19 URL-shortener/discovery/shared-viewer journeys and four actual native-zoom checks. All owned test ports were released. |
| Notification interactions | All six stages preserve originals, revisions and all six criteria through reload, backup/reset/import and Home Flows resume. Retained 1.0.0/1.1.0 notes require current review. All seven links reach actual renderers; Calculator baseline/peak8 are two explicit Java requests. All four paths expose every participant and all 49 decisions with keyboard focus, inspector/transcript agreement and independent retained positions. Reading/manual navigation produces no automatic model POSTs. |
| Responsive and native zoom | Six stages at 320/768/1440 widths, both themes and reduced motion passed. Tables/diagrams scroll locally by keyboard; code and page widths remain bounded. Extension-set actual 200% zoom checks all six stages and all four paths at physical1440/640 → CSS720/320 in both themes with doubled DPR. Shared published flows and the ten-stage URL workshop also passed native zoom in both themes. |

The first full frontend run timed out in the six-stage answer test. An isolated reproduction
passed, while review found static Markdown and diagram trees rerendering on unrelated answer
changes. Memoizing unchanged authored inputs and scoping that test's queries to the selected
stage resolved the full-suite failure without increasing its timeout. The repeated full gate
and shared viewer/answer tests passed; this is not a production performance benchmark.

Intentional unaltered browser captures, reviewed for layout and theme consistency:
[Baseline desktop light](../evidence/HLD-20C/notification-baseline-state-and-hints-1440-light.png),
[Baseline mobile dark](../evidence/HLD-20C/notification-baseline-state-and-hints-320-dark.png),
[Normal flow mobile light](../evidence/HLD-20C/notification-flows-normal-send-320-light.png), and
[Unknown response desktop dark](../evidence/HLD-20C/notification-flows-provider-response-lost-1440-dark.png).
They retain the complete text equivalents and complement interaction checks; screenshots
do not prove learning or screen-reader accessibility.

Primary source claims were checked against the Chubby sequencer discussion, AWS idempotent
API guidance and SES/SQS documentation; all explanations and paths are original. The
sources support their narrow claims, not the proposed protocol or an external-effect
guarantee. No new dependencies, HTTP/schema/model versions or original goldens are added.

Required final-head CI (Quality, Packaged runtime and Browser journeys), PR and squash
results are recorded in the delivery PR. The scoped local run is not reported as a full
CI browser/performance/Docker run. Human teach-back, screen-reader, hosted freshness,
prerequisite and publication review remain separate pending gates.

## Handoff

Next: Evolution and Failures, then Operations and Defense, followed by actual release
reviews. Four final stages and human/hosted/prerequisite/publication gates remain pending.
Six authored stages do not complete Notification Service or the full seven-case goal.
