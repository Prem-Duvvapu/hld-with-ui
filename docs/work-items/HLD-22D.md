# HLD-22D: Replication Guided checkpoints and design views

## Objective

A learner predicts one replication action at a time, then sees exactly that Java event and
its complete post-state: a stale follower read, receipt without visibility, acknowledgment at
application, an acknowledged write missing after promotion, a replayed received prefix, an
uncertain caller, a waiting caller after follower loss and a new-epoch write.

## Status: partial (Guided only), draft PR

Implemented in this branch:

- `contracts/checkpoints.schema.json` adds an `actionId` target family (replication action
  kinds, occurrence 1). `GuidedCheckpoint.Target` adds `actionId` with a compatibility
  constructor for existing ten-field callers and validation of ID, kind and occurrence.
  OpenAPI moves to 1.19.0 with regenerated types; HTTP fixture version assertions follow.
- `content/topics/replication/checkpoints.json`: eight original checkpoints with tradeoffs;
  catalog capability `guided`, content 1.1.0; the content validator resolves the replication
  kind enum and the `actionId` selector.
- `ReplicationGuidedCheckpointsTest`: each target selects exactly one Java event with the
  expected sequence, time and outcome; the explanation's time and the selected snapshot facts
  (prefixes, visible values, caller status, acknowledgment time, epoch, missing evidence)
  are checked; wrong identities match nothing; invalid targets are rejected.
- Frontend: `ReplicationGuided` on the shared Guided flow, an identity-only resolver, page tab
  and checkpoint compatibility checks. React selects the event; it computes no outcome.

Not implemented (remaining for HLD-22D completion): inspectable Architecture view, three
original manual Request/Write sequences with Java-verified state and text equivalents, their
tests, browser journeys for Guided/design and native-zoom checks.

## Verification evidence (local, 2026-12-23)

- `./mvnw -B -q "-Dtest=Replication*Test,*Guided*Test,*Checkpoint*Test" test` passed, including
  `ReplicationGuidedCheckpointsTest` (2 tests) and every existing Guided/checkpoint suite.
- `node frontend/scripts/validate-content.mjs` passed (80 checkpoints).
- `npm run contracts:generate` regenerated OpenAPI/types; `npm run typecheck` and ESLint on
  changed frontend files passed.
- Not run locally: full Maven verify, full contract fixtures, full `npm test`/build and
  browser journeys. CI results are recorded in the PR.

Human, hosted, prerequisite and publication gates remain pending.
