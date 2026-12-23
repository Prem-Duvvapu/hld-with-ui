# HLD-23B: Freeze partitioning replay contracts

## Objective

Later API and UI contributions can consume exact Java placement, fan-out, skew and move
evidence without inventing owners, routes or loads. This is the contract prerequisite for an
interactive lesson on choosing a partition key and counting the cost of resharding.

## Preconditions

- HLD-23A merged through [PR #97](https://github.com/Prem-Duvvapu/hld-with-ui/pull/97),
  squash `e038517`, after all required Quality, Browser journeys and Packaged runtime jobs.
- Fresh branch `feat/partitioning-contracts` from that main. The owner's `output/` folder is
  excluded. HLD-21B was the structural precedent (schemas, golden test, Node fixtures, wiring).
- No new source was consulted; the HLD-23-PREP/23A source record remains authoritative.

## Scope

Closed standalone input/result JSON Schemas, 12 configured-Java input/result pairs,
ordinary non-writing golden verification and strict Node contract fixtures, connected to the
canonical content check. The nine presets are unchanged. Three contract-only fixtures cover
an owner visited without a matching record, a one-partition layout where broadcasts cannot
cross partitions, and a zero-load epoch followed by a hottest-partition tie. No production
Java code, schema/model version, other model example, OpenAPI component, generated API type,
HTTP endpoint, catalog entry, UI or publication capability changes.

## Design

The parsed input is embedded in the result schema with local references; a fixture checks
exact agreement with the standalone input schema. Input permits inapplicable step fields to
be absent or null, while each step kind requires its applicable fields. Configured result
serialization omits absent facts (`non_null`), so the result schema rejects explicit nulls.

Strategy applicability: hash states require bucket positions and key hashes and forbid
range bounds; range states require inclusive bounds and forbid buckets/hashes. Reshard events
carry no route, fan-out, count or visits; request events must route to at least one partition
and carry no moves; inserts are targeted with exactly one matched record. A loaded epoch
requires a hottest partition and `peakToEvenPermille` 1000–6000; an idle epoch forbids both.

Schemas validate parsed shape, local applicability and finite bounds. Java remains
responsible for identity uniqueness, the shared insert namespace, ascending range bounds with
an unbounded last partition, placement, routing, arithmetic and moved records. Schemas do
not establish duplicate raw JSON-key rejection or integer token spelling; a later strict HTTP
contribution must enforce those. The schema files were authored once with a throwaway script
and formatted; the committed JSON files are canonical.

## Acceptance

1. All 24 configured-Java documents pass strict AJV 2020 validation; embedded input equals
   standalone input; events match input steps; per-event `visits = count × fanOut`.
2. Ordinary Java verification compares parsed JSON, round-trips records and checks repeated
   serialized replay without writing; explicit authoring writes only partitioning examples.
3. Reject unknown fields, versions, enums, coercions, fractional keys, malformed IDs and
   bounds; inapplicable step/state/event/epoch facts; explicit null result facts.
4. Actual pairs cover every step kind, routing value, strategy and key field, plus moves,
   cross-partition requests, ties, a closed epoch and a no-match owner visit.
5. The canonical content check validates every pair and fails on corrupted input and result.

## Verification evidence

Local checks on 2026-12-23:

| Check actually run | Result / scope |
| --- | --- |
| Explicit authoring | `./mvnw -B -Dtest=PartitioningGoldenTest -Dhld.writePartitioningGoldens=true test` passed; 12 pairs authored from configured Java, then formatted with prettier. |
| Focused standalone fixtures | `node --test scripts/validate-partitioning-contract.fixtures.mjs` passed: 89 tests, zero failures/skips (12 pair checks, embedded-input agreement, coverage and accept/reject fixtures). |
| Full Java verification | `./mvnw -B verify` (in `backend/`) passed: 1190 run, zero failures/errors, one existing opt-in performance skip. Includes the ordinary non-writing `PartitioningGoldenTest`. |
| Canonical contract gate | `npm run contracts:check` passed: no generated-contract drift; content validation passed; 2376 content/contract fixtures passed, including the two new partitioning corruption fixtures. |
| Plan and hygiene | `node scripts/validate-plan.mjs` passed after rebasing onto `d5a3f83` (#96, docs only): 161 docs, 866 local links, 59 curriculum IDs, 13 catalog identities; content validation and the 89 partitioning fixtures were rerun and passed. `git diff --cached --check` passed. |

After further rebases onto #99 (HLD-22B) and `647975a` (#100, HLD-22C replication draft), both replication
and partitioning registrations were kept in `validate-content.mjs`, `validate-content.fixtures.mjs`
and `contracts/README.md`; the post-rebase reruns are recorded in the pull request.
The full frontend typecheck/lint/unit/build gate and browser journeys were not run locally;
no frontend source or runtime behavior changed. Required CI results and merge are recorded
in the pull request. No UI/manual/hosted review is claimed.

## Handoff

Next unblocked contribution: **HLD-23C** strict descriptor/run API under existing resource
guards, generated types and one catalog-derived draft at `/draft/topics/partitioning` with
editable records/layout/steps, Java snapshot playback, original Study and Practice. Raw JSON
negatives precede exposing a run endpoint. HLD-23D adds Guided and design views. Four topics
remain published; draft topics/workshops are unchanged. Human/hosted/prerequisite/publication
gates remain open. See [the handoff](../PARTITIONING_IMPLEMENTATION_PLAN.md).
