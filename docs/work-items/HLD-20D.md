# HLD-20D: Explain notification growth, isolation and bounded recovery

## Objective

A learner can evolve a simple notification design when one channel stalls, explain which
budget controls which population, and defend retry/reconciliation decisions using current
evidence instead of treating a timeout or queue ACK as proof of an external effect.

## Preconditions

- HLD-20C merged in PR #86 as `1c8aacf`; all three required CI jobs passed in run
  `47884594246`. A fresh branch `feat/notification-evolution-failures` starts from main.
- User requests two hours of parallel work, medium-sized commits and pushes; the full
  seven-area goal remains unchanged. The owner's unrelated `output/` is preserved.
- Alex Xu's books, Volumes 1 and 2, are now the primary content references. LLD with UI
  remains the product/interaction reference. Project, architecture, simulation, quality,
  content and learning documents plus the Notification handoff govern this contribution.

## Scope

Add Evolution and Failures after the existing six stages, content 1.3.0. Add two Evolution
and four Failure walkthroughs with original text/diagrams and complete textual equivalents.
Preserve earlier stage/rubric IDs, saved reasoning, seven experiment destinations, draft
visibility and all production model/schema versions. Add meaningful Java model contrasts
and eight-stage React/browser lifecycle coverage, without a new notification simulator.

Record the owner's primary-book preference in contributor guidance, the source register
and learning standard. No book PDF or copied chapter/figure is committed.

## Design

[Decision 0045](../decisions/0045-bounded-notification-evolution.md) fixes the illustrative
E1 policy and its limits. Separate intake active slots, unresolved markers, local call-wait
tasks, provider/recipient token budgets, fair turns, per-Intent authorization count and
read-only reconciliation. Persist the marker before the external call; default unknown
hold can omit a send. Current storage-side checks do not revoke old external authorizations.

Use a simple question and the existing `shop-a`/`order-42`/`user-7` example before the policy
details. The two channel intents remain independent. Provider acceptance is not recipient
delivery. Book-informed coverage does not imply that every possible notification feature
is implemented; Operations and Defense follow separately.

## Acceptance

1. Real API delivery has eight ordered stages and matching 1.3.0 metadata; canonical
   sources and seven real destinations reconcile. Draft publication guards stay enforced.
2. Six new typed manual paths preserve participant/step identity, endpoint references,
   complete text, causal/knowledge boundaries and schema limits. No fake execution fields.
3. E1 budgets have explicit units/scope; whole-intake admission, independent channel work,
   fair turns, safe migration and recipient frequency differ from provider arrival claims.
4. Retry classifications separate definitive no-effect from uncertainty; actual BEGIN_SEND
   consumes the marker after all current gates, while lookup budgets/expiry/old holders
   preserve honest uncertainty and original Attempt evidence.
5. Java executes independent limiter scope/outage, backoff/deadline/batch-budget/jitter and
   retention counterexamples. Their metrics are never added into an invented pipeline.
6. Eight-stage original/reference/check/revision/history/reload/backup/import/resume and
   old-version rereview work; manual paths retain positions and complete text equivalents.
7. Relevant local checks and final-head CI pass; actual responsive/theme/keyboard/reduced
   motion/native-zoom/runtime results are recorded before merge, with pending human and
   hosted gates reported truthfully.

## Verification evidence

Checks actually executed on 2026-12-15 and 2026-12-18 (final-head CI is recorded in the PR):

| Check | Result and scope |
| --- | --- |
| Plan, launcher syntax and whitespace | `node scripts/validate-plan.mjs`, `bash -n start.sh` and `git diff --check` passed: 141 documents, 753 local links, 59 curriculum IDs and 12 catalog identities before review captures. |
| Java | Complete `./mvnw -B verify` baseline passed: 1,059 discovered / 1,058 executed, zero failures/errors, one existing opt-in performance skip. Fifteen new tests cover typed/causal path contracts and independent limiter, retry and idempotency examples. |
| Contracts/content | `npm run contracts:generate`, generated-file diff check and `npm run contracts:validate` passed: all 1,090 fixtures and 12 entries, 76 questions, 64 checkpoints, 18 total workshop stages. Generated types/schemas/OpenAPI and original model examples remain unchanged. |
| Copied runtime | `python3 scripts/packaged-runtime-smoke.py --jar backend/target/hld-backend-0.1.0-SNAPSHOT.jar` passed: both exact workshop resources (Notification8, URL10), seven actual Notification destinations/model baselines, draft discovery/path guards and owned cleanup. |
| Reviewed content/API package | After the timing-contract review, `./mvnw -B -Dtest=NotificationWorkshopEvolutionTest,NotificationWorkshopApiTest,NotificationWorkshopFlowsTest,NotificationWorkshopDesignTest verify` passed all 54 cases and repackaged the exact final content. |
| Frontend gate | Typecheck, lint, formatting, all 995 tests in 93 files with `--maxWorkers=1`, and production build passed. After the reviewed prose clarification, the three affected workshop/page files passed all 36 cases. |
| Browser journeys | All 17 targeted checks passed in five completed groups: 13 functional, one responsive check per theme and one native-zoom check per theme. Functional coverage traverses all 131 authored decisions, semantic participants, keyboard controls, transcripts, saved answers, history and legacy versions. Layout checks cover 320/768/1440 widths in both themes with reduced motion; native Chromium 200% zoom covers all eight stages and walkthroughs at physical 1440/640 widths. Owned servers stopped and ports were released after each group. |
| Focused answer regression | All 15 `DesignWorkshop.test.tsx` cases passed after scoping the eight-stage test to the focused article. The same stage-heading focus and every original/revision/check persistence assertion remain, with the same five-second timeout. |

The initial full Java run found a new assertion expecting the word “before” while the
reference used “precedes.” It now binds the actual marker-before-handoff wording; final
complete Java verification passed. Some local verification commands were interrupted and
were not counted as passes; only completed reruns are reported here. The first complete
frontend run passed 994 cases and timed out in its eight-stage test. Scoping that test's
queries avoids scanning hidden revealed stages; this is a test-query change, not a
production performance benchmark. The subsequent full frontend gate passed all 995 cases.

Independent review found a missing learner-facing due-time guard. BEGIN_SEND now explicitly
rechecks authoritative decision time against current persisted nextEligibleAt. A temporary
no-effect result leaves work ineligible until its conditional retry plan publishes, and
recovery reuses that winning plan. Migration preserves planning/unknown states. The Java
checks bind these conditions; the reviewer found no remaining issue in the corrected
contract. A stale Requirements sentence now identifies only Operations/Defense as pending.
The completed browser groups passed without assertion failures. An earlier combined run was interrupted and is not counted as a successful run; the smaller completed groups provide the reported evidence. Final-head full CI and merge evidence are recorded in the PR.

Source review on 2026-12-15: the owner-provided Volume 1 copy was downloaded for reading
outside the repository. Chapter 10 occupies PDF pages 151–165 in that copy; scope, initial
and evolved design, reliability and notification controls were actually read. The author's
public volume comparison and companion links were reviewed. Full Volume 2 chapter text
was not inspected; its public chapter map informs future coverage only. All scenarios,
policy values, explanations and diagrams here are original project adaptations. Supporting
AWS retry/fairness articles and RFC 9110 Retry-After were checked for their narrow claims.

## Visual review

Selected walkthrough viewport captures were generated from the packaged Java API and production
frontend, inspected in both themes, and copied without image editing. Desktop captures show
the selected decision, controls and inspector; narrow captures show the vertical reading order
and bounded diagram region. Complete inspector/transcript content and all steps are covered
by the browser checks, rather than by these viewport crops.

- [Evolution, desktop light](../evidence/HLD-20D/notification-evolution-1440-light.png)
- [Evolution, mobile dark](../evidence/HLD-20D/notification-evolution-320-dark.png)
- [Failures, mobile light](../evidence/HLD-20D/notification-failures-320-light.png)
- [Failures, desktop dark](../evidence/HLD-20D/notification-failures-1440-dark.png)

These checks do not establish newcomer comprehension, a screen-reader walkthrough, hosted
backend identity or publication readiness. Those gates remain open.

## Handoff

Next: Notification Operations and Defense, then actual human/hosted/prerequisite/publication
reviews. Eight authored stages do not complete the ten-stage case or the full project goal.
Remaining requested cases and their prerequisites retain their roadmap gates.
