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

Implementation in progress. Record only checks actually executed and their final counts.

Source review on 2026-12-15: the owner-provided Volume 1 copy was downloaded for reading
outside the repository. Chapter 10 occupies PDF pages 151–165 in that copy; scope, initial
and evolved design, reliability and notification controls were actually read. The author's
public volume comparison and companion links were reviewed. Full Volume 2 chapter text
was not inspected; its public chapter map informs future coverage only. All scenarios,
policy values, explanations and diagrams here are original project adaptations. Supporting
AWS retry/fairness articles and RFC 9110 Retry-After were checked for their narrow claims.

## Handoff

Next: Notification Operations and Defense, then actual human/hosted/prerequisite/publication
reviews. Eight authored stages do not complete the ten-stage case or the full project goal.
Remaining requested cases and their prerequisites retain their roadmap gates.
