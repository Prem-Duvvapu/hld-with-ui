# Research notes and source register

Reviewed on 2026-09-22. This document records what informed the plan and where future authors should verify detailed claims. Links to external resources are references, not project dependencies.

## Primary product reference: LLD with UI

The project owner explicitly selected **LLD with UI as the best of the three related projects**. It is the primary product benchmark for this plan.

Reviewed revision: [`c62e0313925bc9355b4727c4d0aca17198b6077d`](https://github.com/Prem-Duvvapu/lld-with-ui/tree/c62e0313925bc9355b4727c4d0aca17198b6077d). Inspected the README, agent/contribution documentation, historical roadmap, frontend manifest, home page, shared page shell, design details, attempt/reveal components, and a representative notification page. This was a source/document review, not a running-application visual audit.

| Observed source pattern | HLD adaptation |
| --- | --- |
| [`LldPage.jsx`](https://github.com/Prem-Duvvapu/lld-with-ui/blob/c62e0313925bc9355b4727c4d0aca17198b6077d/frontend/src/components/LldPage.jsx) supplies shared navigation, tabs, diagrams, design details, and source links | One `HldModulePage` shell with capability-driven tabs and direct links to each view |
| [`NotificationPage.jsx`](https://github.com/Prem-Duvvapu/lld-with-ui/blob/c62e0313925bc9355b4727c4d0aca17198b6077d/frontend/src/lld/notification/NotificationPage.jsx) integrates operations, a guided scenario, failures, retries, deduplication, and event review | Every HLD module links user operations to state transitions, visible evidence, and design reasoning |
| [Repository conventions](https://github.com/Prem-Duvvapu/lld-with-ui/blob/c62e0313925bc9355b4727c4d0aca17198b6077d/AGENTS.md) place business behavior in Java and isolate simulation state | Plain Java models with request-local runs; React projects returned state |
| [Historical roadmap](https://github.com/Prem-Duvvapu/lld-with-ui/blob/c62e0313925bc9355b4727c4d0aca17198b6077d/ROADMAP.md) emphasizes complete modules and regression checks for shared integration points | Each module includes declared capabilities, content, routes, fixtures, UI, and review evidence |
| [`DesignDetails.jsx`](https://github.com/Prem-Duvvapu/lld-with-ui/blob/c62e0313925bc9355b4727c4d0aca17198b6077d/frontend/src/components/DesignDetails.jsx) and [`AttemptComparison.jsx`](https://github.com/Prem-Duvvapu/lld-with-ui/blob/c62e0313925bc9355b4727c4d0aca17198b6077d/frontend/src/components/AttemptComparison.jsx) let learners form an answer and compare it with a revealed design | Guided HLD design stages invite an attempt before showing a reference, then display learner notes beside the explanation |

These are design adaptations, not a plan to copy the repository wholesale. HLD needs explicit virtual time and distributed failure models; LLD's real thread races demonstrate a different boundary. Reuse the learning pattern while choosing mechanics appropriate to each concept. Repository-specific workflow rules apply only if deliberately adopted here.

## Supporting references from the project family

| Project and reviewed revision | Evidence and useful practice |
| --- | --- |
| [DSA with UI](https://github.com/Prem-Duvvapu/dsa-with-ui/tree/2b6b7092cf02a8a2edfb78c08eb36527e514a86e) | README and frontend manifest: executed traces, declared inputs, coverage distinguished from implementation, bounded responses, semantic tests |
| [CS fundamentals with UI](https://github.com/Prem-Duvvapu/cs-fundamentals-with-ui/tree/b001f1a528623a62c8817288a68783a013617362) | README and content specification: structured explanations, topic navigation, practice, local progress, content validation |

Recommendations here come from source inspection. Published counts in those READMEs were not independently revalidated and are not used as HLD targets.

## User-provided discovery index

[Awesome System Design Resources](https://github.com/ashishps1/awesome-system-design-resources) groups concepts, practice problems, articles, and papers. It informed the breadth check. HLD's order, interactive learning model, and delivery phases are original planning decisions for this project.

Use the collection to discover material, then verify the underlying resource. Availability and quality vary by link. Its repository license does not grant permission to reproduce every linked article, book, diagram, or video. Keep core lessons self-contained and cite the specific source used.

## Primary content references: Alex Xu's books

Owner preference, recorded 2026-12-15: **System Design Interview — An Insider's Guide,
Volumes 1 and 2** are the main teaching references. Volume 1 is by Alex Xu; Volume 2 is
by Alex Xu and Sahn Lam. Use the relevant chapter to guide depth, interview structure,
a simple starting design, bottleneck analysis and justified evolution. LLD with UI remains
the primary product/interaction reference.

The [author's volume comparison and chapter map](https://blog.bytebytego.com/p/system-design-interview-books-volume)
and [official companion reference list](https://github.com/alex-xu-system/bytebytego/blob/main/system_design_links.md)
were opened on 2026-12-15. The owner supplied a
[Volume 1 reading copy](https://github.com/aasthas2022/SDE-Interview-and-Prep-Roadmap/blob/main/System%20Design/Resources/System%20Design%20Interview%20by%20Alex%20Xu.pdf).
Earlier front-matter review established coverage only. HLD-20D records the actual
notification-chapter reading and its adaptation. Volume 2's full chapter text has not yet
been reviewed in this environment; its public chapter map supports the coverage plan below.
Record a real section review before attributing detailed behavior to an unread chapter.

| Requested learning area | Main book coverage | Project adaptation |
| --- | --- | --- |
| URL shortening | Volume 1, chapters 2, 3 and 8 | Staged design decisions linked to actual capacity/cache experiments |
| Queues, retries and idempotency | Volume 1, chapter 10; Volume 2, chapter 4 | Separate bounded Java histories for waiting, delivery, retries and local effects |
| Distributed rate limiting | Volume 1, chapter 4 | Editable scope, algorithm and counter-failure comparisons; full workshop follows prerequisites |
| Notifications | Volume 1, chapter 10; Volume 2, chapter 8 for later email depth | Channel separation, preferences, retry decisions, uncertainty and operational reasoning |
| Chat | Volume 1, chapter 12 | Ordering, reconnect, offline work, acknowledgments and presence after prerequisites |
| News feed | Volume 1, chapter 11 | Fan-out choices, skew, freshness and privacy after prerequisites |
| Booking | Volume 2, chapter 7 | Inventory truth, concurrent holds and expiry after transaction/lease prerequisites |

For each contribution: consult the relevant available chapter; state the problem and scope;
start with the simplest viable design; expose a concrete pressure; explain an evolution and
its cost; add a failure follow-up and a short interview explanation. Project-specific
boundaries, illustrative policies and Java evidence must remain explicit. A book's example
does not establish a particular provider guarantee or a production capacity measurement.
Official documentation and original papers support those narrower checks.

All explanations, example values, exercises and diagrams are original adaptations. Keep
lessons self-contained and cite consulted sources. No book PDF, chapter transcription,
diagram or exercise is redistributed in the repository.

## Technical reference register

These sources were opened during planning. “Reviewed” means relevant material was inspected for planning; it does not substitute for a claim-by-claim review when writing a lesson or implementing a protocol.

| ID | Primary reference | Curriculum use / review focus |
| --- | --- | --- |
| `sre-book` | [Google, Site Reliability Engineering](https://sre.google/sre-book/table-of-contents/) | Objectives, monitoring, overload, production readiness and recovery; select the specific chapter during authoring |
| `aws-retries` | [AWS, Timeouts, retries, and backoff with jitter](https://d1.awsstatic.com/builderslibrary/pdfs/timeouts-retries-and-backoff-with-jitter.pdf) | Timeout choice, retry amplification and jitter; illustrative workloads require their own stated assumptions |
| `aws-jitter` | [AWS, Exponential Backoff and Jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/) | Comparing retry schedules under contention |
| `pg-isolation` | [PostgreSQL, Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html) | Product-specific guarantees and retries; pin the documentation version in a published lesson |
| `pg-indexes` | [PostgreSQL, Indexes](https://www.postgresql.org/docs/current/indexes.html) | Access-path and write-cost tradeoffs; use concrete query plans in later real labs |
| `redis-expire` | [Redis, EXPIRE](https://redis.io/docs/latest/commands/expire/) | TTL behavior; distinguish application model assumptions from exact Redis mechanics |
| `redis-eviction` | [Redis, Key eviction](https://redis.io/docs/latest/develop/reference/eviction/) | Eviction versus expiration and policy details |
| `kafka-design` | [Apache Kafka 4.1, Design](https://kafka.apache.org/41/design/design/) | Partitioned logs, consumers and delivery/processing semantics; a versioned reference, not a claim that 4.1 is the latest release |
| `stripe-idempotency` | [Stripe, Idempotent requests](https://docs.stripe.com/api/idempotent_requests) | A concrete API contract; do not generalize its exact key retention/error behavior to all systems |
| `cap-paper` | [Gilbert and Lynch, Brewer's conjecture and the feasibility of consistent, available, partition-tolerant web services](https://groups.csail.mit.edu/tds/papers/Gilbert/Brewer2.pdf) | Precise model and definitions for CAP lessons |
| `dynamo-paper` | [DeCandia et al., Dynamo](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf) | Partitioning, replication, conflicts and availability tradeoffs of the described system |
| `raft-paper` | [Ongaro and Ousterhout, In Search of an Understandable Consensus Algorithm](https://raft.github.io/raft.pdf) | Elections, replicated log and safety conditions; required protocol review before publishing a Raft model |
| `spanner-paper` | [Google Research, Spanner](https://research.google/pubs/spanner-googles-globally-distributed-database/) | Advanced reading on distributed transactions and time assumptions |

For specialized modules, add primary references before implementation. The presence of a topic in the curriculum does not mean all of its technical details have already been researched.

## Implementation references

| ID | Reference | Decision it informs |
| --- | --- | --- |
| `react-setup` | [React: Build a React app from scratch](https://react.dev/learn/build-a-react-app-from-scratch) | Vite SPA option and responsibilities for routing, data fetching and code splitting |
| `spring-requirements` | [Spring Boot system requirements](https://docs.spring.io/spring-boot/system-requirements.html) | Check Java/build-tool compatibility during bootstrap; exact versions belong in build files |
| `react-flow` | [React Flow documentation](https://reactflow.dev/learn) | Candidate for later architecture editing; not required for the first fixed-topology experiment |
| `wcag` | [W3C WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/) | Accessibility acceptance across controls, reading and diagrams |
| `aria-tabs` | [W3C ARIA tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) | Keyboard and semantic behavior of the shared module navigation |

## Maintenance

Lesson resource entries should link directly to the relevant page/section, identify the claim supported, and record the review date. Recheck changing product behavior when its lesson is modified. Keep historical papers clearly labeled as describing their original systems. A broken external link should lead to a replacement source or honest unavailable label, not deletion of attribution.

## Notification operations review (2026-12-18)

HLD-20E carries the documented Volume 1 chapter 10 review forward. The official Google SRE
[Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/)
and [Service Level Objectives](https://sre.google/sre-book/service-level-objectives/)
chapters were opened for scoped signals, user-observation boundaries and objectives;
[OWASP REST Security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html)
was checked for endpoint/resource authorization, credentials and sensitive information.
Reuse the existing source IDs for these same documents. Cohort numbers, E1 policies,
recovery paths and interview dialogue are original authored exercises, not source-system
measurements. No new full Volume 2 reading, provider, dashboard or security implementation
is claimed. Exact source scopes are recorded with the Notification resource entries.

## Scaling-state core review (2026-12-18)

Alex Xu Volume 1 chapter 1 is the primary coverage reference. The reviewed text covers
single-server/database/scaling/balancer sections (one-based PDF pages 6–10), stateful and
stateless web tiers (20–22), observability/next bottlenecks (26–27) and the scaling summary
(32) in the owner-linked reading copy above. This is a section review; no whole chapter,
embedded-figure or full Volume 2 review is claimed. No book asset or prose is copied.

The [Spring Session reference](https://docs.spring.io/spring-session/reference/),
[ALB stickiness documentation](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions)
and [Google SRE overload chapter](https://sre.google/sre-book/handling-overload/) were opened
for narrow state-locality, affinity and resource-boundary questions. The Java core is an
original read-only preference experiment, not those products' behavior, a real session
library, authentication, replication or production performance evidence. Model assumptions
and remaining gates are explicit in [the handoff](SCALING_STATE_IMPLEMENTATION_PLAN.md).

## Scaling Guided/design consultation (2026-12-20)

For HLD-21D, the content contributor reconsulted the cached Alex Xu Volume1 PDF pages20–22
(stateful/stateless web-tier discussion). The existing broader scaling review remains its
previously recorded scope; this adds no whole-chapter or Volume2 review claim. Guided
prompts, ownership explanations and manual path narration are original; numerical evidence
comes from the frozen Java model and ordinary verification, not production measurements.

## Replication foundation consultation (2026-12-21)

Alex Xu Volume1, Chapter1 database replication discussion, one-based PDF12–14 in the
owner-linked269-page edition, was actually consulted from the cached PDF. This supports
coverage and the caution about lagging promotion; no whole Chapter6/Volume2 review is
claimed. All examples and logic are original. PostgreSQL19's
[replication discussion](https://www.postgresql.org/docs/19/warm-standby.html#SYNCHRONOUS-REPLICATION)
and [WAL response settings](https://www.postgresql.org/docs/19/runtime-config-wal.html#GUC-SYNCHRONOUS-COMMIT)
check the distinction between receipt, physical flush and application/visibility. The Java
model implements only declared logical memory prefixes, not PostgreSQL, disk flushing,
election, quorum or production durability. See [the handoff](REPLICATION_IMPLEMENTATION_PLAN.md).

## Partitioning handoff consultation (2026-12-23)

Alex Xu Volume1, owner-linked PDF, one-based pages 28–30 (Chapter 1 sharding), 71–81 and 85
(Chapter 5 rehashing problem, ring and virtual-node introduction, wrap-up) and 93–94
(Chapter 6 data partition) were read as extracted text; figures were not reviewed and no
whole-chapter or Volume 2 review is claimed. MongoDB's
[ranged sharding](https://www.mongodb.com/docs/manual/core/ranged-sharding/),
[hashed sharding](https://www.mongodb.com/docs/manual/core/hashed-sharding/) and
[targeted versus broadcast operations](https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/)
pages check routing distinctions only. The existing `dynamo-paper` entry was consulted for
sections 4.2 and the first part of 6.2. The public-domain
[MurmurHash3 source](https://github.com/aappleby/smhasher/blob/master/src/MurmurHash3.cpp)
supplies the fixed `fmix32` finalizer. Examples and logic are original; no product is
emulated. See [the handoff](PARTITIONING_IMPLEMENTATION_PLAN.md).

## Rate limiter workshop handoff consultation (2026-12-23)

For HLD-24-PREP, Alex Xu Volume 1 chapter 4 ("Design a rate limiter"), one-based PDF pages
51–70 of the owner-linked 269-page reading copy, was actually text-extracted and read: scope,
requirements, placement, algorithms, high-level and detailed design, race and synchronization,
regions, monitoring, wrap-up and references. Embedded figures were not reviewed; no Volume 2 or
chapter 6 review is claimed. RFC 6585 section 4, the Redis scripting and replication pages, the
IETF RateLimit header-field draft (draft 12) and Envoy's global rate-limiting and HTTP filter
pages were opened to check precise mechanisms. Scopes and remaining checks are recorded in
[the handoff](RATE_LIMITER_WORKSHOP_IMPLEMENTATION_PLAN.md). Nothing from these sources is copied.

## Consistent-hashing handoff consultation (2026-12-23)

For HLD-25-PREP, Alex Xu Volume 1 chapter 5, one-based PDF pages 71–86 of the owner-linked
reading copy, was read as extracted text (page 84 extracted empty; figures and tables were not
reviewed). The existing `dynamo-paper` entry was consulted for sections 4.2 and 6.2 (Strategies
1–3). Karger et al. 1997 was not opened. The book's hotspot-key benefit is narrowed to spreading
many keys; one key's traffic is not split. See
[the handoff](CONSISTENT_HASHING_IMPLEMENTATION_PLAN.md). Nothing from these sources is copied.
