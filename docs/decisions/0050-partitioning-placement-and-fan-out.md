# 0050: Partition placement, fan-out and moved records

## Context

`partitioning` is an R2 prerequisite for consistent hashing, streams, news feed and
distributed IDs. Learners must see why the partition key decides both even distribution
and which requests stay on one partition, and why resharding has a cost. The model must
stay small enough to predict by hand and must not pre-empt the consistent-hashing topic.

## Decision

Add a separate pure Java model (schema 1.0, model 1.0.0) over a fixed table of records with
two integer attributes. A layout names one key field, `HASH` or `RANGE`, and 1–6 partitions
with stable IDs. Each partition is one logical storage location, so a record moves exactly
when its owning partition ID changes. This makes split-one-range and change-the-count
reshards comparable without renumbering artifacts.

Hashing uses the public-domain MurmurHash3 `fmix32` finalizer on the key value, unsigned,
modulo the partition count. It is fixed and seedless, so replay is exact; a plain
`key mod N` would hide the difference between hashing and range order for small keys.

Routing is a declared rule, not data inspection: an equality on the key field visits one
owner; a key-field range under range placement visits intersecting ranges; everything else
visits every partition. One request instance costs one visit per routed partition. Load
accumulates per layout epoch, and each reshard starts a new epoch. Skew is reported with
integer arithmetic only. Hot-key units are a separately labeled population.

## Alternatives

Positional partition numbers would count renumbered-but-unmoved data as movement. A ring
with tokens or virtual nodes is the next topic's subject. Narrowing fan-out by inspecting
stored records would teach a router that knows data it cannot know. Timed migration,
throughput or latency would imply measurements the model does not make.

## Consequences and migration

No existing model, version or golden changes. The foundation is unregistered: HTTP,
catalog capability, routes and publication require the later contributions listed in
[the handoff](../PARTITIONING_IMPLEMENTATION_PLAN.md). Secondary indexes, replication,
automatic balancing, compound keys and cross-partition transactions remain out of scope.

## Verification

[HLD-23A](../work-items/HLD-23A.md) records the executed placement, fan-out, skew, hot-key,
moved-record, rejection, immutability, replay, isolation and maximum-bound serialization checks.
