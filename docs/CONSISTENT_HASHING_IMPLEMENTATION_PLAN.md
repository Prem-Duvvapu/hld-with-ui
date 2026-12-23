# Consistent hashing: implementation handoff

Status: **planning only** (2026-12-23). No Java model, contract, catalog entry, API or view
for `consistent-hashing` exists. [HLD-25-PREP](work-items/HLD-25-PREP.md) records what was
reviewed and actually checked for this handoff.

## Learning outcome

A cache or key-value tier spreads one fixed set of keys across servers, and servers join and
leave. The learner predicts, for the same keys, how many keys change owner when one server is
added or removed under two schemes: `hash mod N` and a hash ring with virtual nodes. They then
inspect where the moved keys went and how unevenly keys and requests are spread.

After the module, a learner can explain in plain words:

- `hash mod N` ties every key to the server count, so changing the count moves most keys, not
  only those the change requires;
- on a ring, a server owns the arcs that end at its positions (tokens), so adding a server takes
  keys only for itself and removing one hands back only its own keys;
- one token per server gives arcs of very different sizes, so keys and load are uneven; more
  virtual nodes per server narrow the spread at the cost of more membership data;
- giving a server more virtual nodes gives it a larger expected share (heterogeneous capacity);
- with many virtual nodes, a removed server's keys spread over several survivors instead of
  landing on one neighbour;
- no placement splits the traffic of one very popular key; virtual nodes do not fix a hot key.

Canonical curriculum ID `consistent-hashing`, prerequisite exactly `partitioning`
([curriculum](CURRICULUM.md)). It unlocks `quorums-conflicts` and supports
`distributed-kv-store`. The outcome and experiment wording are the curriculum's: "Explain key
movement, virtual nodes, and load imbalance"; "Add/remove nodes and compare moved-key fraction
for the same key set".

## Relationship to partitioning

[Decision 0050](decisions/0050-partitioning-placement-and-fan-out.md) and
[the partitioning handoff](PARTITIONING_IMPLEMENTATION_PLAN.md) deliberately excluded rings,
tokens and virtual nodes; [HLD-23A](work-items/HLD-23A.md) implements that boundary. This
model starts where partitioning's `hash mod N` count change ends.

| Shared vocabulary (same meaning) | Partitioning only | Consistent hashing only |
| --- | --- | --- |
| Owner; a key moves exactly when its owner ID changes; stable IDs | Record attributes and key-field choice | One opaque integer key set; no attributes |
| `fmix32` unsigned hash; `HASH` = `fmix32(key) mod count` by list position | `RANGE` placement and split points | Ring tokens, arcs and virtual nodes |
| Epoch per membership/layout; `peakToEvenPermille` formula | Request routing, fan-out, scans | Add/remove one node at a time |
| Hot-key units as a separate population | Arbitrary reshard of a whole layout | Necessary versus extra moves; destination spread |

The two models stay separate packages, versions and contracts. Neither reads the other's
output. Consistent hashing has no queries, fan-out or range placement; partitioning gains no
ring. Replication preference lists (the next N distinct nodes), hinted handoff and quorums
belong to later modules.

## Source scope

Coverage reference: Alex Xu, System Design Interview Volume 1, chapter 5 "Design consistent
hashing", one-based PDF pages 71–86 of the owner-linked 269-page reading copy
([source register](RESOURCES.md)), read as extracted text on 2026-12-23. Page 84 extracted
empty (figure only). Embedded figures and tables were not reviewed. The partitioning handoff
had already read pages 71–81 and 85 for its boundary; this handoff read all of 71–86.

| Pages | Section | Used for |
| --- | --- | --- |
| 71–74 | Rehashing problem | `hash mod N` remaps most keys when a server leaves; cache-miss consequence |
| 75–78 | Hash space, ring, server lookup, add/remove a server | Clockwise owner rule; only a fraction of keys move |
| 79–80 | Two issues in the basic approach | Uneven arc sizes after membership change; non-uniform key spread |
| 80–83 | Virtual nodes; find affected keys | Many tokens per server; spread narrows with more tokens at a space cost; affected arc on add/remove |
| 85–86 | Wrap up; references | Benefits list and the systems/papers it cites |

Corrections the module must make: the wrap-up says consistent hashing mitigates the hotspot
**key** problem. It spreads many keys more evenly; it does not split one key's traffic.
Dynamo §6.2 (below) states the same limit. The book quotes a standard-deviation result from
an online experiment; the module reports its own Java values instead and makes no general
claim from that experiment. No book prose, figure, table or example is reused.

Precise primary source, opened 2026-12-23: DeCandia et al.,
[Dynamo](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf) (SOSP 2007),
section 4.2 (Partitioning Algorithm) and section 6.2 (Ensuring Uniform Load distribution,
Strategies 1–3), read as extracted text. Used for: the item is owned by the first node
position larger than its own, walking clockwise; arrival or departure affects only immediate
neighbours; random single positions give non-uniform load and ignore heterogeneity; virtual
nodes ("tokens") spread a departed node's load and allow capacity-based counts; uniform key
distribution gives uniform load only when access is not highly skewed; Strategy 1 couples
partitioning with placement, and Strategies 2–3 decouple them with fixed equal partitions.
The model implements only the Strategy-1-style ring as a teaching subset; it does not emulate
Dynamo. Karger et al. 1997, which the book names as the origin of the technique, was **not**
opened.

## Bounded model

Package `com.hld.consistenthashing`, schema `1.0`, model `1.0.0`, separate from every
existing model. The foundation stays unregistered until strict contracts, API and a real
renderer exist. No randomness, seed, time, concurrency or I/O.

**Positions.** Both schemes use the partitioning model's `fmix32` (MurmurHash3 finalizer,
public domain), as an unsigned 32-bit value. A key's position is `fmix32(key)`. Token `i` of a
node with authored `tokenSeed` s has position `fmix32(0x40000000 + 64·s + i)`. Keys are
0–999,999 and token inputs start at 0x40000000, so the input domains are disjoint. `fmix32`
is a bijection on 32-bit values, therefore every token position is distinct and no key ever
sits exactly on a token; the model needs no tie rule. A token seed stands in for "hash the
server's name" (book) or "random tokens" (Dynamo); re-adding a node with the same seed
reproduces its tokens.

**Schemes, evaluated side by side on the identical program.**

- `MOD_N`: owner = current node list at index `fmix32(key) mod N`. `ADD_NODE` appends;
  `REMOVE_NODE` deletes and shifts later nodes. Exactly the partitioning `HASH` rule.
- `RING`: owner = the node of the first token whose position is strictly greater than the key
  position; wrap to the smallest token. A node's virtual-node count is its token count.

**Input bounds.**

| Field | Rule |
| --- | --- |
| Keys | Contiguous `firstKey` 0–999,999 and `keyCount` 1–512, ending at most 999,999 |
| Hot keys | 0–4 unique keys inside the set, each with `requestUnits` 1–100,000; every other key costs 1 unit |
| Initial nodes | 1–8; IDs `[a-z][a-z0-9-]{0,15}`, unique; `tokenSeed` 0–4,095 unique among current nodes; `virtualNodes` 1–64 |
| Steps | 0–6, ordered; `ADD_NODE` (new current ID, seed, virtualNodes) or `REMOVE_NODE` (current ID) |
| Membership | Never more than 8 or fewer than 1 current nodes; at most 12 distinct IDs in a run; removed IDs may return |

Reject before execution: missing/unsupported versions, nulls, out-of-range values, unknown
fields, malformed or duplicate IDs, seed reuse among current nodes, fields that do not apply to
a step kind, removing an absent or the last node, adding a present node or exceeding limits.
Every accepted step executes; there are no temporal rejections.

**Evidence.** An initial snapshot and one snapshot after each step (one epoch each). Per
scheme: each key's owner; per node key count, request units and, for `RING`, token count and
arc share `floor(arc × 1000 / 2³²)` permille (floors may not sum to 1000); hottest node(s);
`peakToEvenPermille` for keys and separately for request units, with partitioning's formula;
total token count as the membership-data cost. Per step and scheme: every moved key with old
and new owner, moved count and `movedPermille = floor(moved × 1000 / keyCount)`, **necessary**
moves (to an added node or from a removed node), **extra** moves (all others) and the count
of moved keys per destination. `RING` must always report zero extra moves; that is the
property under test, not an assumption. Moves are counts, not transfer durations.

Out of scope: replica preference lists, quorums, hinted handoff, gossip/membership protocols,
bounded-load hashing, jump/rendezvous/Maglev hashing, Dynamo Strategies 2–3, cache contents
or miss storms, data transfer time, weighting other than token counts, and real products.
Mention alternatives in Study only as unmodeled.

## Required scenario evidence

Nine original presets over 200 contiguous keys 0–199 and nodes `a`–`e` with seeds 1–5. The
values below come from an **independent Python script** of the rules above (session scratch,
not committed); HLD-25A must derive them again independently and confirm them in Java before
freezing tests. A rule change invalidates them.

| Preset | Program | Expected evidence (script) |
| --- | --- | --- |
| `mod-n-add` | 4 nodes → add `e` | 161/200 moved: 36 necessary, 125 extra |
| `mod-n-remove` | 4 nodes → remove `b` | 156/200 moved: 53 necessary, 103 extra |
| `ring-one-token-add` | 1 token each → add `e` | 4/200 moved, all to `e`; 0 extra |
| `ring-one-token-imbalance` | 1 token each | `b` owns 665‰ of the ring and 131/200 keys; key peak-to-even 2620 |
| `ring-one-token-remove` | 1 token each → remove `b` | 131/200 moved, all to one successor `a`; 0 extra |
| `ring-vnodes-add` | 32 tokens each → add `e` | 37/200 moved, all to `e`; key peak-to-even 1200 → 1150 |
| `ring-vnodes-remove` | 32 tokens each → remove `b` | 42/200 moved to `d` 19, `c` 17, `a` 6; 0 extra |
| `ring-weighted` | `c` 48 tokens, others 16 | `c` owns 504‰ of the ring and 109/200 keys |
| `hot-key-stays` | 32 tokens each; one key 5,000 units | Request peak-to-even stays high; the key keeps one owner |

Also check: one node (no moves possible; everything on it); add then remove the same node
returns every key to its earlier owner; re-adding with a different seed differs; `MOD_N`
removal of the last list node versus a middle node; ring wrap-around ownership; arc floors;
moved/necessary/extra partition the moved keys; meaningful input changes; immutability;
replay equality; simultaneous-run isolation; actual configured serialization at maximum
bounds (512 keys, 8 nodes × 64 tokens, six steps, two schemes) below the existing byte limit.

## Contributions and gates

1. **HLD-25A — pure Java foundation.** Input, whole-program validator, immutable result,
   finite engine and the nine presets; exact owner, arc, moved/necessary/extra, destination,
   skew and hot-key tests derived independently of Java; rejection, immutability, replay,
   isolation and maximum-bound serialization. Record a decision (next free number) freezing
   positions, schemes and evidence. No catalog, API or UI capability.
2. **HLD-25B — standalone contracts.** Closed input/result JSON Schemas, actual configured
   Java pairs for every preset and strict negative fixtures; ordinary verification compares
   without rewriting; all prior goldens unchanged.
3. **HLD-25C — strict API and runnable draft.** Descriptor/run endpoints under existing
   resource guards and generated types; register one draft topic from the canonical catalog at
   `/draft/topics/consistent-hashing` with editable keys/nodes/steps, a ring drawing from
   Java-reported positions, snapshot playback, side-by-side scheme comparison, original Study
   and Practice. React never computes owners, arcs, moves or load.
4. **HLD-25D — Guided and design views.** Eight Java-targeted Guided checkpoints, inspectable
   Architecture and three manual sequences (lookup, add node, remove node) with complete text
   equivalents and keyboard-usable ring alternatives.

| Gate | Evidence | Current state |
| --- | --- | --- |
| Development ([decision 0022](decisions/0022-development-and-publication-gates.md)) | Prerequisite behavior and teaching artifacts implemented and reviewed | **Blocked**: `partitioning` has only the HLD-23A Java foundation |
| Catalog registration | Content validator accepts `prerequisites: ["partitioning"]` | Blocked until HLD-23C registers `partitioning` |
| Technical per contribution | `node scripts/validate-plan.mjs`, `./mvnw -B verify`, frontend contract/type/lint/format/test/build, `npm run e2e` incl. native zoom, packaged-runtime smoke, final-head CI | Not started |
| Human | Newcomer teach-back; real screen-reader pass of the ring view and its text equivalent | Open |
| Hosted | Content-bearing backend freshness ([incidents](INCIDENTS.md)) | Open |
| Prerequisite and publication | `partitioning` published through its own review; then canonical status change and real discovery/search | Not applied |

## Blockers and first step

Default sequence: start HLD-25A after partitioning is technically complete (HLD-23B–D merged
with passing CI), as the rate-limiter workshop waits for replication. The model shares only
the `fmix32` rule and vocabulary, so the owner may allow the unregistered HLD-25A earlier;
HLD-25C cannot register before `partitioning` is in the catalog.

First step when unblocked: from updated `main`, branch `feat/consistent-hashing-foundation`;
re-derive the nine presets with an independent script; add `com.hld.consistenthashing` input,
validator, engine, result and presets with tests; run `./mvnw -B verify` and
`node scripts/validate-plan.mjs`; record the decision and actual evidence in HLD-25A.
