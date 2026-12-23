# HLD-23C: Strict partitioning API and draft (in progress)

## Status

**In progress; not a complete contribution.** This branch contains only the first backend
slice: strict descriptor and run transport for the unchanged HLD-23A model. No catalog entry,
route, OpenAPI component, generated type, compatibility gate, React view, lesson, Practice or
browser journey exists yet, so no partitioning capability is advertised anywhere.

## Preconditions

HLD-23B merged through [PR #102](https://github.com/Prem-Duvvapu/hld-with-ui/pull/102),
squash `20a08e5`, after all required CI passed. Fresh branch `feat/partitioning-draft` from
that main. HLD-22C (#100) is the structural precedent. No new source was consulted.

## Implemented in this slice

- `PartitioningConfiguration` registers one stateless `PartitioningSimulator` bean.
- `PartitioningLimits.CURRENT` derives every descriptor bound from the validator constants.
- `PartitioningDescriptor` returns the actual nine Java presets, limits, versions and assumptions.
  Presets gain an authored prediction `question`; inputs, model/schema versions and all
  goldens are unchanged.
- `PartitioningController`: `GET /api/v1/simulations/partitioning` and
  `POST /api/v1/simulations/partitioning/runs`. Raw JSON is parsed strictly before the model
  runs: duplicate keys, trailing tokens, unknown or missing fields at every nesting level
  (input, record, layout, partition, step), string/boolean/fractional/exponent/overflowing
  integers and invalid enums return 400. Whole-program validation then runs before delegation.
  Responses use the shared `SimulationResponses` path and existing resource guards.
- `PartitioningApiTest`: descriptor equals the actual presets/limits; all 12 HLD-23B input
  files return exactly their committed result files over real HTTP; explicit nulls echo the
  canonical input; raw, nested and relational negatives never reach the simulator.

## Remaining for HLD-23C

1. `contracts/partitioning.descriptor.schema.json` and a committed descriptor example.
2. OpenAPI export in `frontend/scripts/sync-simulation-contracts.mjs`. The partitioning result
   schema nests input definitions under `$defs/input/$defs`, unlike replication's flat shared
   definitions, so the exporter needs an explicit name map for those nested references.
3. Regenerated `frontend/src/api/generated.ts`, an HTTP contract fixture file, a client
   compatibility gate and a dedicated HTTP-limits test.
4. Catalog entry and `content/topics/partitioning/` lesson, resources and Practice.
5. `/draft/topics/partitioning` page: editable records/layout/steps, Java snapshot playback
   (placement, fan-out, epoch loads, moves), Study and Practice; React computes nothing.
6. Browser journey (ports 18380/14373), packaged-runtime smoke entry, docs and roadmap.

## Verification evidence

| Check actually run | Result |
| --- | --- |
| `./mvnw -B -q test -Dtest='PartitioningApiTest,Partitioning*Test'` (on the HLD-23B tree plus this slice) | Passed: 6 API tests and 22 existing partitioning tests |
| Full `./mvnw -B verify` on this branch | Recorded in the draft PR |

No frontend, contract, content or browser check was run for this slice.
