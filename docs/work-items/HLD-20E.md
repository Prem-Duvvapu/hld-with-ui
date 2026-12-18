# HLD-20E: Operate and explain the notification design

## Objective

A learner can diagnose a constrained notification channel using scoped evidence, preserve
unknown work through recovery, and explain the design and its tradeoffs simply in a project
review or interview.

## Preconditions

- HLD-20D merged in PR #87 with its required checks; this contribution starts from updated
  main on a fresh branch. Its eight authored stages and E1 policy remain the baseline.
- Alex Xu's Volume 1 notification chapter is the primary coverage reference, using the
  documented actual chapter review. LLD with UI supplies attempt/reveal/revise and shared
  module interaction principles. Supporting monitoring/SLO/security sources are recorded.
- Preserve unrelated owner output, existing production models, contracts and original
  examples, URL-shortener content and earlier answer/rubric identities.

## Scope

Append Operations and Defense, content 1.4.0, to the direct Notification draft. Add two
incident/recovery paths and one interview discussion path: 13 paths and 165 authored
choices across all ten stages. Keep four published topics, six draft topics and two draft
workshops; completing authored stages does not publish the case.

Operations connects signals, a small accounting exercise, guarded incident response,
late evidence, restore/rollout limits and private access/content lifecycle. Defense provides
an adaptable short pitch, two-minute scaffold, simpler alternatives and changed-condition
follow-ups. Existing Java examples remain separate; no combined notification engine,
monitoring service, authentication, restore system or provider is added.

## Design

Carry decision 0045 forward without changing E1. Count HTTP attempts, accepted groups,
Intents, markers and provider evidence separately. The invented five-minute cohort has
1,000 HTTP attempts, 800 new two-channel groups and 1,600 Intents. At its snapshot,
900 waiting + 400 observed provider acceptance + 100 permanent refusal + 50 suppressed +
150 unknown = 1,600. Exactly one marker per attempted Intent gives 650 markers, while
900 waiting + 150 unknown = 1,050 active cohort Intents. Neither figure is an actual-call,
recipient-delivery or whole-service/per-channel measurement.

Inspect an independently supplied original a1 response through a documented trustworthy
source; require known correlation, deduplication and current summary guards. This creates
no fourth provider query. Missing marker history after restore pauses affected new
authorizations; it does not prove that no call occurred. Preserve current eligibility,
unfinished retry planning, persisted due time, original cutoff, ordinals and retained unknown
history through rollback. A current local gate cannot recall an old authorized call.

## Acceptance

1. The Java API delivers ten ordered stages, version 1.4.0, with unchanged seven catalog
   destinations, prior eight stage/rubric IDs and draft discovery boundaries. Publication
   still rejects unpublished experiment targets/prerequisites, rather than missing stages.
2. All three new paths have complete typed participants, causal steps and text equivalents;
   manual selection does not imply Java execution or automated architectural grading.
3. Java checks the actual authored arithmetic and its populations, plus late-evidence,
   recovery, retry eligibility, privacy and interview contracts.
4. All ten stages preserve independent original/revised answers and self-checks through
   navigation/history, backup/reset/import/reload and Home resume. Older versions,
   including the eight-stage 1.3.0 draft, retain notes and require current review.
5. New walkthroughs work with keyboard and keep independent positions; all stages/paths
   remain usable at 320/768/1440 widths, both themes, reduced motion and native 200% zoom.
6. Relevant local checks, copied runtime and final-head required CI pass. Record actual
   results and review captures; keep human, screen-reader, hosted, prerequisite and
   publication gates open until their own evidence exists.

## Verification evidence

Checks actually executed on 2026-12-18:

| Check | Result and scope |
| --- | --- |
| Plan/content/launcher/whitespace | Plan validation passed: 142 documents, 766 local links, 59 curriculum IDs and 12 catalog identities. Current content validation passed: 12 entries, 76 questions, 64 checkpoints and 20 total workshop stages, including DAG/capability/source checks. `bash -n start.sh` and `git diff --check` passed. |
| Java | Full `./mvnw -B verify` passed: 1,069 discovered / 1,068 executed, zero failures/errors and one existing opt-in performance skip. Ten added authored-contract tests check actual lesson operands and recovery/identity/knowledge boundaries; the executable jar includes the ten-stage content. |
| Contracts | `npm run contracts:check` passed: deterministic generation, no generated-file drift and all 1,090 fixtures passed. Current source validation also passed after the review correction. |
| Reviewed Java package | After replacing the stale Failures-stage navigation sentence, the five affected Java/API test classes passed all 64 cases and repackaged the exact current content. After the mobile wording correction, those 64 cases passed again; the three affected UI files also passed all 40 cases. |
| Frontend | Typecheck, lint, formatting, all 999 tests in 93 files (`--maxWorkers=1`) and the production build passed. Ten-stage persistence retains every original/revision/check assertion and the original timeout. |
| Copied runtime | The final repackaged jar passed `python3 scripts/packaged-runtime-smoke.py --jar backend/target/hld-backend-0.1.0-SNAPSHOT.jar`: Notification10/URL10 exact canonical resources, seven real destinations, model baselines, discovery/path guards and owned cleanup. |
| Browser functional | Final corrected package: all 16 functional journeys passed in one completed run (2.5m), including exact Java/canonical delivery, all 165 decisions, 80 current stage records plus one URL answer through backup/reset/import/Home resume, direct/history routes, older 1.0/1.1/1.2/1.3 review, independent calculator transfer and metadata failure/retry. |
| Responsive layout | All six viewport/theme cases passed, covering all ten stages and thirteen paths at 320/768/1440 widths in both themes with reduced motion. Light widths took 44.9/30.4/51.7s; dark 50.1/29.0/47.9s. Complete transcript, bounded diagram/table scroll, keyboard focus and no page overflow were checked. Each case retains the original 120-second timeout. |
| Native zoom | Both actual Chromium extension 200% zoom cases passed: all ten stages/thirteen paths in light and dark at physical 1440/640 widths (CSS 720/320 with doubled DPR), with keyboard controls, related links and no page overflow. Each completed command took 1.7m. |
| Captures/cleanup | Four final raw viewport captures were inspected in both themes after browser verification. The final copied-runtime rerun passed the exact current canonical resources; all owned runtime/capture/browser servers stopped and their ports were released. |

Final-head required CI and squash-delivery evidence belong in the contribution PR; this
local verification record does not replace those gates.

Source review: the documented Volume 1 chapter 10 reading is carried forward; no new full
Volume 2 reading is claimed. The official SRE monitoring/SLO chapters and OWASP REST
Security guidance were opened on 2026-12-18. All diagrams, example arithmetic, incident and
interview paths are original. Supporting source IDs reuse the existing documents’ identities.
Independent review of the proposal found no substantive E1/cohort/recovery contradiction;
minor arithmetic/text spacing was corrected before integration.

Runtime review found and corrected two issues. The new history test had assumed heading
focus on browser Back/Forward, while the established renderer deliberately focuses only
explicit stage controls. The test now checks history URL/content/notes and retains the
strict keyboard-control focus checks; its corrected journey passed. A long slash-separated
review phrase in the Defense transcript caused 17px page overflow at 320px. It now uses a
plain-language list, with the Java authored-contract assertion updated. The initial layout
runs correctly failed on that overflow. A later complete three-width run reached the
existing 120-second test limit; responsive cases now separate each viewport/theme while
retaining all ten stages, paths, assertions and the same timeout. The final clean functional/layout/native-zoom runs reported above passed after these corrections.


## Visual review

These selected raw viewport captures show the current manual path, diagram, controls and
inspector. Narrow captures show the vertical reading order and bounded diagram region;
complete transcripts and offscreen inspector content are verified by the browser checks.
No image editing was applied.

- [Operations, desktop light](../evidence/HLD-20E/notification-operations-1440-light.png)
- [Operations, mobile dark](../evidence/HLD-20E/notification-operations-320-dark.png)
- [Defense, mobile light](../evidence/HLD-20E/notification-defense-320-light.png)
- [Defense, desktop dark](../evidence/HLD-20E/notification-defense-1440-dark.png)

These artifacts do not establish newcomer comprehension, a screen-reader walkthrough,
hosted backend freshness, prerequisite publication or release readiness.

## Handoff

Ten authored stages complete the proposed notification design journey, not production
implementation or publication. Next perform the remaining case/prerequisite release
reviews, then the `scaling-state` foundation in P3-01 and the other shared prerequisites
required for the Rate Limiter, Chat, News Feed and Booking workshops. Preserve the full seven-area goal.
