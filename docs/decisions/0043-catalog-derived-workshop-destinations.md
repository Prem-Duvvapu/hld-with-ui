# 0043 — Resolve workshop experiment destinations from the catalog

## Context

The second workshop needs the implemented delivery and idempotency drafts. Existing
validators require published targets and the renderer hardcodes `/topics/<id>`. Merely
relaxing validation would create links to routes that cannot serve those draft topics.

## Decision

Preserve authored Workshop schema 1 and its semantic topic references. Add required
`experimentDestinations` to the delivered case detail. Java derives unique rows in stable
first-reference order from the canonical catalog. Each closed row supplies `topicId`,
`status` (`published` or `draft`) and its matching local topic route. The list is defensive
and bounded by twenty stages with ten links each.

Only draft cases may reference draft experiments. Published workshops keep their published
target and prerequisite requirements. Planned/unknown/non-topic/non-experiment targets
remain invalid. The client validates exact destination coverage and route/status identity
before exposing a response. React renders those supplied routes with visible Draft labels;
missing destinations are unavailable, without a guessed fallback.

## Alternatives

- Authoring status/path flags would duplicate catalog metadata and invite drift.
- A frontend topic list would create a second publication authority.
- Trying one endpoint and falling back after a 404 would hide incompatibility and make link
  behavior depend on an avoidable request failure.
- Publishing prerequisites to make links work would bypass their independent release gates.

## Consequences and migration

HTTP advances to 1.15.0; frontend and backend must update together. Case details without the
new metadata fail visibly. Existing workshop content, versions, activity IDs and answer
format remain unchanged. Test fixtures explicitly supply destinations. A case-neutral draft
banner serves both workshops without claiming every draft has unfinished authored stages.
No new service or executable notification pipeline is introduced.

## Verification

See [HLD-20A](../work-items/HLD-20A.md) for checks actually run. Required evidence includes
Java resolution/order/ownership and eligibility, closed schemas and lazy client validation,
URL-shortener regressions, real case links and saved answers, responsive/keyboard/native
zoom checks and copied-runtime metadata/target agreement. Publication remains separate.
