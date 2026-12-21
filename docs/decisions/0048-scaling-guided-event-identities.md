# 0048: Scaling Guided event identities

## Context

Scaling & State needs Guided and design views that explain capacity and state ownership
using the frozen Java model. Node/store faults affect several actors atomically; selecting
one affected request would misrepresent that transition as a request-local event.

## Decision

Extend the shared checkpoint target with `scheduleId`, kind and occurrence. Scaling targets
select either an actual direct request event or a whole scheduled fault. Both require exactly
one matching Java event and occurrence one. Existing Java target constructor overloads and
omitted-null wire shapes remain compatible. Shared kinds retain older models' bounds;
model-aware validation enforces Scaling's narrower selectors and preset-owned identities.

Derive client selector capabilities from the canonical event contract. React selects and
renders the complete recorded post-state without replaying Java scheduling or metrics.
Guided withholds explanations on errors or missing/ambiguous targets. Prediction activities
stay distinct even when a preset run is cached by the shared Guided component.

Architecture describes three state ownership alternatives through selectable responsibilities
and a text equivalent. Three manual paths contain 25 curated complete Java snapshots. Each
step names its preset; the boundary comparison explicitly resets between separate node and
store failure scenarios. Manual navigation makes no run request. Ordinary Java tests compare
these snapshots without rewriting them or the original model goldens.

## Alternatives

Array positions are brittle identities. Matching an affected-request array would confuse a
whole fault with a direct event. A second TypeScript simulator would compete with Java.
A diagram without inspectable state would omit the observations needed for a teach-back.

## Consequences and migration

HTTP contract becomes 1.17.0; Scaling content becomes 1.1.0. Java model/schema versions and
prior goldens stay unchanged. Existing Practice IDs remain valid. Guided adds eight activities;
capability registration follows the actual artifacts. The module remains a direct draft.
No physical persistence, real authentication, replication or production capacity is claimed.

## Verification

See [HLD-21D](../work-items/HLD-21D.md) for executed checks and remaining review gates.
