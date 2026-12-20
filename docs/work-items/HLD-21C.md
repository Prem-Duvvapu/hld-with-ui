# HLD-21C: Locate state in a runnable draft

## Objective

A learner changes application capacity or state placement, runs Java, inspects exact
snapshots, and explains the resulting page outcome and first constrained resource.

## Preconditions

HLD-21B merged in PR90 as `7c6d88d`, all required CI green. Fresh branch
`feat/scaling-state-draft` starts from updated main. Unrelated owner `output/` is preserved.
Required project, architecture, quality, simulation and learning/content standards were read.

## Scope and design

Strict descriptor/run HTTP1.16.0; canonical descriptor and deterministic schema/type export;
shared resource guards; one catalog draft; editable bounded Playground, Study, ten Practice
questions and saved-question resume. Java remains authoritative. Input controls preserve
invalid drafts and references. Snapshot playback never posts another run. Whole-run metrics
and selected-event facts are distinct; zero samples are unavailable, rather than zero latency.
See [decision 0047](../decisions/0047-scaling-state-draft-integration.md).

Alex Xu Volume1 chapter1 text PDF6–10,20–22,26–27,32 was consulted Dec19 from the owner-linked
copy. No figures, whole chapter or Volume2 review is claimed. Four scoped resource entries
record the book first, then official locality/stickiness/overload checks. All teaching prose,
examples and diagrams are original. LLD shell/operations guide the product experience.

## Acceptance

- Actual Java descriptor and all 13 earlier input/result pairs interoperate over strict HTTP.
- Unknown fields/types, duplicate keys, trailing JSON, coercions, malformed IDs/modes,
  bounds, references and interval programs fail before execution.
- Known/chunked body limits, whole-response limits, shared admission, metadata availability
  and recovery after failure are checked.
- All nine presets and meaningful changed inputs render real initial/post-event/final state;
  local-state loss, store pressure/outage, lookup microsteps and orphan drainage stay distinct.
- Tabs preserve draft/prediction; errors retain inputs/prior result; keyboard, responsive,
  themes, reduced motion, loading/empty/error and publication boundaries are checked.
- Local checks and required final-head CI precede squash delivery.

## Verification evidence

Executed initial checks: Java compile; 17 targeted API/resource/teaching tests; 53 form/
playback/state tests; 23 client compatibility tests; 83 HTTP contract fixtures; generated
TypeScript typecheck; canonical content validation (13 entries,86 questions,64 checkpoints,
20 workshop stages). These passed. The full Maven gate passed: 1,140 discovered / 1,139 executed, zero failures/errors, one
existing opt-in performance skip. All 2,265 contract fixtures passed. Typecheck, lint and
formatting passed. The initial concurrent frontend run timed out in one existing Notification
workshop test; a serial full rerun passed all 1,075 tests in 97 files without changing that
test or its timeout. The production build passed.

All 11 targeted production-browser checks passed (nine standard plus two native 200% zoom
checks), including all nine presets, exact initial/intermediate/final facts, no playback POST,
prior-result preservation, tabs, keyboard, 320/768/1440 layouts, themes and reduced motion.
Browser testing found an implicit select-label mismatch; explicit label references fixed it,
and the same assertions passed. Four ordinary viewport screenshots at 320/1440 in both themes were captured and visually reviewed;
initial native-zoom full-page captures were discarded because Chromium clipped the images.
Independent final review found a request-filter gap for a store failure affecting only an
orphan read. Filtering now also follows affected read IDs through their request identity.
A subsequent real-API browser regression passed with read100ms, node loss50ms and store
outage75–150ms: affected live requests are empty, affected read is r1-read, and the failed
page remains NODE_LOST while its read fails. No Java behavior or goldens changed.
Copied-jar runtime smoke passed with all nine scaling presets and existing discovery guards.
The additional saved-question resume regression passed separately (one selected test, 37
unchanged cases skipped by name filter). Final type/lint/format checks passed. Plan validation
passed: 149 documents, 804 local links, 59 curriculum IDs and 13 catalog identities.
CI's browser job allowance is 25 minutes to retain all earlier journeys plus the additional
checks; no test assertion or per-case timeout was weakened. Final-head CI and delivery evidence
belong in the contribution PR. No human/newcomer or hosted review is claimed.

## Limitations and next work

Guided, Architecture and Request sequence remain unavailable. Four modules remain published,
with seven draft topics and two draft workshops outside discovery. Human/newcomer, hosted,
prerequisite and publication reviews remain pending. No actual authentication, session
library, networking, physical storage/recovery, replication or production benchmark is added.
The next bounded item is Guided/design coverage after delivery; consult the staged handoff.
