# HLD-23A: Partition placement, fan-out, skew and moved records

## Objective

Predict which partition owns each record, how many partitions a request must visit and which
partition does the most work; then reshard and count the records that actually move. Hash
and range placement, a hot key and a `hash mod N` count change are compared on one table.

## Preconditions

[HLD-23-PREP](HLD-23-PREP.md) merged the handoff, decision 0050 and the P3-02 roadmap entry.
This contribution uses fresh branch `feat/partitioning-foundation` from that main. Canonical
prerequisites `data-access-models` and `capacity-estimation` have technical coverage; their
publication review is separate. The owner's unrelated `output/` folder is excluded.

Sources are those recorded in [the handoff](../PARTITIONING_IMPLEMENTATION_PLAN.md), consulted
on 2026-12-23: Alex Xu Volume 1 PDF pages 28–30, 71–81, 85 and 93–94 (extracted text only),
MongoDB ranged/hashed sharding and targeted/broadcast routing pages, Dynamo sections 4.2 and
the first part of 6.2, and the public-domain MurmurHash3 `fmix32` finalizer. No additional
source was consulted for this item. No product behavior is emulated.

## Scope and design

Package `com.hld.partitioning` adds a pure input, a whole-program validator, an immutable
result, a finite simulator and nine original presets over an invented twelve-order table.
No catalog entry, route, HTTP endpoint, schema, golden, frontend view or dependency is added.

- Placement: `HASH` uses unsigned `fmix32(key) mod count`; `RANGE` uses ascending exclusive
  upper bounds with the last partition owning the rest through 999. Partition IDs are stable,
  so a record moves exactly when its owner ID changes.
- Routing is a declared rule: equality on the key field is targeted; a key-field range under
  `RANGE` visits intersecting ranges; everything else, including a key-field range under
  `HASH`, is a broadcast. The router never inspects stored records; an owner is visited even
  with no matching record.
- Each request instance costs one visit per routed partition. Load accumulates per layout
  epoch. A reshard reports every moved record, closes its epoch and starts the next at zero.
  Epoch summaries report per-partition visits/records, hottest partition(s), total and an
  integer `peakToEvenPermille`. Hot-key units are a separate population (targeted `POINT`
  and `INSERT` steps on the current key field).

A short example: with days split into four ranges, a query for days 120–180 visits only the
second partition, while a lookup by customer must ask all four. Hashing the same table on day
turns the same day query into a visit to all four partitions. With customers hashed over four
partitions, 600 lookups for customer 7 put 640 of 720 visits on one partition; resharding to
six moves 8 of 12 records and still leaves customer 7's 600 lookups on one partition.

See [decision 0050](../decisions/0050-partitioning-placement-and-fan-out.md) for the frozen
choices and the explicit omissions (consistent hashing, virtual nodes, replication, secondary
indexes, balancing, compound keys and cross-partition transactions).

## Acceptance

- Exact owners for the fixed hash and range bounds, including boundary keys.
- Range locality versus hash scatter for the same day query; targeted versus broadcast lookups.
- Monotonic inserts on the last range versus spread under hash, with exact peak-to-even values.
- Hot-key units and the hottest partition before and after resharding to more partitions.
- Exact moved records for a range split, a hash count change and a partition-key change.
- Owner visited without a match; one-partition layouts never cross; hottest ties; zero-load
  epochs; meaningful count/range/strategy changes.
- Structural/relational validation for versions, bounds, identities, layouts and field
  applicability; insert IDs share the record namespace; total record and reshard limits.
- Owned input and result collections; earlier snapshots equal prefix-program runs; replay and
  simultaneous-run isolation; configured serialization round trips and maximum-bound bytes.

## Verification evidence

Local checks on 2026-12-23:

| Command/check | Actual result |
| --- | --- |
| `./mvnw -B test -Dtest='Partitioning*Test'` (in `backend/`) | Passed: 21 tests (12 semantic, 5 validation, 4 configured serialization/isolation/invariant) |
| `./mvnw -B clean verify` (in `backend/`) | Passed: 1189 run, zero failures/errors, one existing opt-in performance skip |
| Configured maximum-bound sample | 24 steps, 32 records, 6 partitions, 4 reshards: 3885 input bytes and 129635 result bytes, below 2 MiB; no fixture was written |
| `node scripts/validate-plan.mjs` | Passed: 158 docs, 847 local links, 59 curriculum IDs, 13 catalog identities |
| `git diff --cached --check` | Passed |

The clean verify ran on code identical to the branch base `130a08a` plus this package (the
base differed only in documentation at that moment). Expected owners and counts in the tests
were derived independently from the documented `fmix32`/range rules with a separate script,
not copied from Java output. Frontend, contracts and runtime behavior are unchanged; required
Quality, Packaged runtime and Browser CI results and merge are recorded in the pull request.

## Handoff and limitations

No catalog, API, frontend, standalone schema or golden is advertised. Four topics remain
published; seven draft topics and two draft workshops are unchanged. Values are illustrative
counts, not throughput, latency or migration time. Next unblocked contribution: HLD-23B closed
standalone contracts with actual configured-Java pairs, then HLD-23C strict API/draft UI and
HLD-23D Guided/design views. Human/hosted/prerequisite/publication reviews remain open.
