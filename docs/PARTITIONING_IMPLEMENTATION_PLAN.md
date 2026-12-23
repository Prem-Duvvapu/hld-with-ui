# Partitioning: implementation handoff

## Learning outcome

One table outgrows one server, so its records are split across partitions. The learner picks
a partition key and a strategy, then predicts three things for the same small workload:
which partition holds each record, how many partitions each request must visit, and which
partition does the most work. They then reshard and count the records that actually move.

After the module, a learner can explain in plain words:

- a request that names the partition key goes to one partition; one that does not must ask
  every partition and merge the answers (fan-out);
- hash placement spreads neighbouring key values, so it evens out monotonic inserts but
  turns a key-range query into a visit to every partition;
- range placement keeps neighbouring keys together, so range queries stay local but
  monotonically increasing keys pile onto the last range;
- neither strategy splits the traffic of one very popular key value (a hot key); more
  partitions do not help that key;
- changing the partition count, a split point or the partition key moves records, and
  `hash mod N` moves most records when N changes. Reducing that movement is the next topic.

Canonical curriculum ID `partitioning`; prerequisites `data-access-models` and
`capacity-estimation` (both technically available; prerequisite publication review remains
open). It unlocks `consistent-hashing`, `streams-pubsub`, `news-feed`, `distributed-ids`,
`search-pipelines`, `metrics-platform` and `location-matching`.

## Source scope

Coverage reference: Alex Xu, System Design Interview Volume 1, the owner-linked 269-page
reading copy listed in [the source register](RESOURCES.md). One-based PDF pages actually
consulted on 2026-12-23 through extracted text (embedded figures were not reviewed):

| Pages | Section | Used for |
| --- | --- | --- |
| 28–30 | Chapter 1, Database scaling: horizontal scaling/sharding | Sharding key choice, even distribution, resharding, hotspot (celebrity) key, cross-shard joins |
| 71–81 | Chapter 5, rehashing problem, ring, add/remove server, two issues, start of virtual nodes | Boundary: `hash mod N` moves most keys; ring/virtual nodes belong to `consistent-hashing` |
| 85 | Chapter 5, wrap up | Boundary: hotspot mitigation claims for consistent hashing stay in the next topic |
| 93–94 | Chapter 6, Data partition and start of Data replication | Two partitioning goals: even distribution and minimal movement when nodes change |

No whole-chapter, Volume 2 or figure review is claimed. No book prose, figure, table or
example (including its named celebrity example) is reused; all examples here are original.

Precise mechanism checks, opened on 2026-12-23:

- MongoDB manual, [Ranged Sharding](https://www.mongodb.com/docs/manual/core/ranged-sharding/),
  [Hashed Sharding](https://www.mongodb.com/docs/manual/core/hashed-sharding/) and the
  "Targeted Operations vs. Broadcast Operations" section of
  [mongos query routing](https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/):
  close key values share a range; hashed placement gives up targeted range queries;
  equality on the shard key can be targeted; queries without the shard key are broadcast
  to all shards and merged. The model borrows only these general routing distinctions.
  It does not emulate chunks, the balancer, zones, compound keys or `mongos`.
- DeCandia et al., [Dynamo](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf),
  section 4.2 (partitioning algorithm) and the first part of section 6.2 (uniform load,
  Strategy 1): a uniform key distribution gives uniform load only when access is not highly
  skewed, and coupling partitioning with placement makes adding nodes move data. Ring
  positions, tokens and virtual nodes are deliberately left to `consistent-hashing`.
- Austin Appleby, [MurmurHash3 `fmix32`](https://github.com/aappleby/smhasher/blob/master/src/MurmurHash3.cpp)
  (public domain): the fixed integer finalizer used as the model's hash function.

## Bounded model

Schema `1.0` and model `1.0.0` belong only to this model. The foundation stays unregistered
until strict contracts, API and a real renderer exist. No randomness, seed, time or I/O.

**Records.** Each record has a unique ID and two integer attributes, `customer` and `day`,
each 0–999. An input has 1–24 initial records and at most 32 records including inserts.

**Layout.** One partition key field (`CUSTOMER` or `DAY`), one strategy and 1–6 partitions
with unique stable IDs. Each partition is one logical storage location; a record moves
exactly when its owning partition ID changes. Placement is computed from the layout alone:

- `HASH`: `fmix32(keyValue)` as an unsigned 32-bit value, modulo the partition count,
  selects the partition at that list position. Partitions carry no bounds.
- `RANGE`: partitions list ascending exclusive upper bounds within 1–999; the last
  partition has no upper bound and owns the rest of the key space through 999.

**Steps.** 1–24 ordered steps, at most four of them reshards. Step order is the only
ordering; there is no virtual clock, concurrency or latency.

| Step | Fields | Routed partitions |
| --- | --- | --- |
| `POINT` | field, value, count 1–1000 | Key field: the one owner partition, even with no matching record. Other field: all partitions |
| `RANGE_SCAN` | field, from ≤ to, count | Key field under `RANGE`: partitions whose ranges intersect; under `HASH`: all partitions. Other field: all |
| `INSERT` | new record ID, customer, day | Exactly the owner partition; count is fixed at one |
| `RESHARD` | complete new layout | Recomputes every record's owner and reports each move; may change key field, strategy, count, bounds or IDs |

Each request instance does one unit of work on every partition it visits, so one step adds
`count × fanOut` partition visits. Matching records are reported for explanation only; they
do not change the routing rule. The router never inspects stored data to narrow a fan-out.

**Evidence.** Per step: routed partition IDs, fan-out, single/cross-partition label, visits
and matching record IDs; for reshards, every moved record with old/new partition and the
moved/total count. Load is accumulated per layout epoch; a reshard closes the current epoch
and starts the next with zero load, so old and new layouts are never mixed. Each epoch keeps
per-partition visits and record counts, the hottest partition(s), total visits and an integer
`peakToEvenPermille = floor(hottest × partitionCount × 1000 / total)` (1000 means perfectly
even, absent when total is zero). Hot-key evidence is a separate population: units from
targeted `POINT`/`INSERT` steps on the current key field, grouped by key value.

Moving records is reported as a count, not a duration; the model does not copy data,
dual-write, block traffic or measure throughput. All values are illustrative workloads.

**Validation.** Reject before execution: missing/unsupported versions; nulls; bounds;
duplicate or malformed IDs (record, step, partition); duplicate partition IDs within a layout;
non-ascending or out-of-domain range bounds; bounds on hash layouts; missing or extra upper
bound on range layouts; `from > to`; fields that do not apply to the step kind; insert IDs
colliding with any record ID; more than 32 total records or four reshards. Every accepted
step executes; there are no temporal rejections in this model.

Explicitly out of scope: consistent hashing, ring positions, tokens and virtual nodes;
replication of partitions; automatic splitting or balancing; secondary indexes (global or
local); compound or hashed-prefix keys; joins and cross-partition transactions; request
routing caches; physical storage, migration duration, real databases and production numbers.

## Required scenario evidence

Nine original presets over a small orders table (customers and days are invented):

1. Range on `DAY`: a day-range query visits one partition; a customer lookup visits all.
2. The same data hashed on `DAY`: the same day-range query visits every partition.
3. Monotonic new days under range on `DAY`: every insert lands on the last partition.
4. The same inserts hashed on `DAY`: inserts spread; peak-to-even falls.
5. Hot customer hashed on `CUSTOMER`: one key value dominates one partition.
6. Hot customer after resharding to more hash partitions: the key still has one owner;
   the resharding moved-record count is reported.
7. Range split: adding one bound moves only records from the split range.
8. Hash count change `4 → 5`: most records move, motivating `consistent-hashing`.
9. Changing the partition key from `DAY` range to `CUSTOMER` hash: customer lookups become
   single-partition, day ranges become broadcasts; every moved record is listed.

Also check: point lookup with no matching record still visits its owner; single-partition
layouts; equal-load hottest ties; zero-load epochs; meaningful input changes (field, strategy,
bounds, counts); immutable input/snapshots; replay equality; simultaneous run isolation;
actual configured serialization at maximum bounds.

## Contributions and gates

1. **HLD-23A — pure Java foundation.** Package `com.hld.partitioning`: input, whole-program
   validator, immutable result, finite engine and the nine presets; exact placement, fan-out,
   skew, hot-key and moved-record tests; rejection, immutability, replay, isolation and
   maximum-bound serialization. No catalog, API or UI capability.
2. **HLD-23B — standalone contracts.** Closed input/result JSON Schemas, actual configured
   Java pairs for every preset and strict negative fixtures. Ordinary verification compares
   without rewriting; prior goldens unchanged.
3. **HLD-23C — strict API and runnable draft.** Descriptor/run endpoints under existing
   resource guards and generated types; register one draft topic from the canonical catalog
   at `/draft/topics/partitioning` with editable records/layout/steps, Java snapshot playback,
   original Study and Practice. React never computes placement, fan-out or load.
4. **HLD-23D — Guided and design views.** Eight Java-targeted Guided checkpoints, inspectable
   Architecture and three manual Request sequences with complete text equivalents.
5. **Manual gates (separate, not closed by technical checks).** Newcomer teach-back,
   keyboard/screen reader, mobile/themes/reduced motion/actual zoom, hosted artifact
   freshness, prerequisite publication review and publication itself.

See [decision 0050](decisions/0050-partitioning-placement-and-fan-out.md) for the frozen
model choices. [HLD-23A](work-items/HLD-23A.md) records the implemented Java foundation and
its actual checks. [HLD-23B](work-items/HLD-23B.md) adds closed standalone schemas, 12 configured-Java
pairs and strict structural fixtures (see `contracts/README.md`); HLD-23C is next.
