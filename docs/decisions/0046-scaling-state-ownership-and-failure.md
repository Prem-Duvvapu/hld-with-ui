# 0046: Read-only state ownership and service-node scaling

## Context

The later Rate Limiter workshop requires `scaling-state`. More application nodes do not
help a request whose only state copy lives on one unavailable or sticky owner. A shared
state service changes that accessibility while adding its own work and failure boundary.
A small Java experiment must expose those facts without implying an actual session library,
authentication, mutable business records, replication or production throughput measurements.

## Decision

Use preloaded BLUE/GREEN page preferences, complete authored requests, 1..3 application
nodes and a separate optional store. REQUEST_INPUT carries its own non-sensitive theme;
NODE_LOCAL looks only on the selected node; EXTERNAL reads one logical immutable map.
The model has no randomness and no unused seed. Scope mutable objects to one invocation.

Workers synchronously hold a page while its external read waits/runs. FIFO capacities
exclude active work; an idle slot can start with queue capacity zero. Affinity bindings
are separate from preference ownership and do not search for or migrate a missing row.
Routing skips immediately known-down nodes, without a health-probe or retry protocol.

Node failure atomically fails assigned running/queued pages and clears local rows; recovery
restores empty workers/maps. It does not cancel independent admitted store reads. Store
failure atomically fails admitted reads and their live waiting pages, retaining already
failed callers. Store data survives this availability toggle by an explicit assumption,
not physical crash recovery. A failed page cannot return a later successful theme.

At each virtual millisecond: app completions, store-read completions, configured node DOWN,
store DOWN, node UP, store UP, deferred store FIFO then node FIFO promotion, then authored
request arrivals. Configured node/worker order precedes request input order for completion
ties; stable insertion is last. Do not promote another request recursively before a
same-time failure. Completion equality wins, but an old queue cannot escape that failure.

An external completion moves a live bound page to READ_RESPONSE_READY before its immediate
local response/application step. Its read is complete and callerWaiting is false; do not
show an impossible still-active read. An orphan completion leaves its failed page unchanged.
A completed lookup before later app loss is not an orphan. Count readsOrphanedByNodeLoss
cumulatively and outstandingOrphanReads as a current snapshot gauge, retaining both meanings.

Finish after the whole current timestamp settles and all pages plus admitted reads drain.
No-op future callbacks or future recovery alone do not extend the trace. Return actual
partial work/occupancy intervals at failure, separate successful latency from failure
duration, and distinguish last-page completion from later orphan drainage.

Only fully completed bounded results return. Defensive event/callback/time assertions
throw on an internal bug rather than fabricate a completed or partially admitted trace.
The Java core declares schema 1.0 / model 1.0.0 and uses complete immutable snapshots. Closed
standalone JSON schemas and canonical goldens remain a subsequent contract-evidence gate.
Later HTTP byte/admission limits remain separate; this core adds no transport or generic
simulator framework.

## Alternatives

Extending request-flow would change its replay and resource contract before state ownership
was validated. A read-only standalone model keeps that baseline stable. Actual Redis or
Spring Session introduces deployment, network and security requirements unrelated to the
first learning decision. Mutable sessions would require additional write/conflict semantics;
those are deliberately separate from this first experiment. Sticky routing alone cannot
recreate a lost preference or create shared-service capacity.

## Consequences and migration

The model is a deliberately bounded teaching subset, not an ALB, Redis or database emulator.
The external map's retention and immediate health knowledge are visible assumptions. Existing
model versions, goldens, APIs and catalog remain unchanged. API/UI work needs its own B PR;
Guided/design views and publication need later gates. Freeze 1.0 schemas and examples only
after semantic review; incompatible future behavior requires a deliberate version decision.

## Verification

Use hand-calculated presets, altered inputs, failure/equality/orphan/tie fixtures, immutable
snapshots, repeat/parallel isolation, actual configured serialization and strict schemas.
Record executed commands/results in [HLD-21A](../work-items/HLD-21A.md); this decision alone
is not verification evidence or a claim that the new module is available.
