# Scaling & State

Six pages arrive together. A second application node has spare capacity, but can it find
the preference needed to answer them? Learn to separate available workers from available
state, then explain what moving that state costs.

This direct draft uses a harmless read-only BLUE/GREEN theme. Use Playground to edit a
workload, Guided to predict selected Java evidence, Architecture to inspect ownership,
Request sequence to follow authored paths, and Study and Practice to explain your choice.
Human, hosted and publication review remain pending.

## Learning outcomes

- Predict completion times when complete requests can use another node.
- Diagnose missing local state and sticky-session skew from assignments and outcomes.
- Compare node loss with loss of access to an external store.
- Separate a successful lookup, a successful page and a selected snapshot from whole-run totals.
- Defend a state-placement choice using assumptions, evidence and a failure follow-up.

## Explain it simply

Another worker helps only if it can get what the request needs. Send the harmless theme
with each request, keep it on one node, or let either node read it from a shared place.
The first and third choices both allow stateless application nodes: neither requires the
next request to return to the node that remembered this user's preference.

Stateless does not mean the system contains no state. Workers still hold temporary work;
the question is whether needed information must survive between requests on one app node.

**Predict first:** With one preference stored only on a, will alternating six requests
between a and b return six pages? Try local-round-robin-miss, then inspect failures.

## Prerequisites

Use Capacity Estimation to distinguish demand, service time and mean concurrency. Here,
worker counts and durations are authored assumptions, not instance-sizing recommendations.
Every timestamp is virtual. No measured production latency is reported.

## Mental model

| Place          | What it owns in this model                                            | Question to ask                          |
| -------------- | --------------------------------------------------------------------- | ---------------------------------------- |
| Request        | Supplied theme, or a session key naming a preference                  | Is the input complete?                   |
| Router         | Next round-robin position and optional affinity bindings              | Where did this request go?               |
| App node       | Workers, finite FIFO waiting queue and optional local rows            | Can that node answer?                    |
| External store | Immutable preference rows, read workers and finite FIFO waiting queue | Can this read be admitted and completed? |

A worker owns one page through its synchronous store read and application work. A waiting
slot excludes running work. A node marked DOWN provides no usable capacity. These queues
are in-memory waiting lists, not durable brokers.

```mermaid
flowchart LR
  C[Complete theme or preference key] -->|modeled routing| R[Router]
  R --> A[App a: workers and FIFO]
  R --> B[App b: workers and FIFO]
  A -->|EXTERNAL: synchronous read| S[Shared read-only preference store]
  B -->|EXTERNAL: synchronous read| S
```

Text equivalent: a request goes through the router to one app node. REQUEST_INPUT uses its
supplied theme; NODE_LOCAL reads only that node's rows; EXTERNAL asks the shared store and
holds its app worker while waiting. The arrows describe logical operations, not a real
HTTP protocol. No store exists in the first two modes.

## How it works

Round robin alternates available configured nodes. A full selected node queue rejects;
it does not search another node for space. Session affinity remembers a key's chosen node.
Reusing an available binding does not advance the round-robin cursor. If that node is down,
the router chooses an available node and rebinds. Neither policy discovers the row's owner.

In REQUEST_INPUT, a request supplies BLUE or GREEN. In NODE_LOCAL, its session key looks
only in the chosen node's local rows. A missing row fails the page. EXTERNAL reads the
same immutable rows from either node, then runs the configured application work.

```mermaid
sequenceDiagram
  participant P as Page r1
  participant A as App a worker
  participant S as Shared preference store
  P->>A: Arrive with preference key at 0 ms
  A->>S: Read key (worker stays occupied)
  S-->>A: BLUE at 10 ms
  Note over A: Read response ready, page not returned
  A->>A: Perform 100 ms application work
  A-->>P: Successful BLUE page at 110 ms
```

Text equivalent: in external-any-node, r1 starts its read at 0 ms. At 10 ms the read
completion snapshot records a response ready for the app; the page has not returned.
Application work follows, and the page succeeds at 110 ms. A scheduled finish is a plan;
it is not evidence that the work already happened.

Same-time app/store completions settle before failures, recovery and queued promotions;
arrivals come last. A page already completed at a failure boundary stays successful, but a
queued page cannot start ahead of that failure. Recovery restores availability, not lost
local rows or failed pages. The model performs no retries.

## Worked example

All six requests arrive at 0 ms and need 100 ms of application work. Each node has one
worker and enough waiting slots. There is no routing time. The theme is always BLUE.

| Preset                 | State/routing                            | Finish times r1 through r6 (ms) | Successful pages |
| ---------------------- | ---------------------------------------- | ------------------------------- | ---------------- |
| independent-one-node   | Complete input, a                        | 100, 200, 300, 400, 500, 600    | 6                |
| independent-two-nodes  | Complete input, alternating a/b          | 100, 100, 200, 200, 300, 300    | 6                |
| local-round-robin-miss | Row only on a, alternating a/b           | 100, 0, 200, 0, 300, 0          | 3                |
| local-affinity-skew    | Row on a, all bound to a                 | 100, 200, 300, 400, 500, 600    | 6                |
| external-any-node      | Shared row, two read workers, 10 ms/read | 110, 110, 220, 220, 330, 330    | 6                |

For one complete-input worker, mean successful latency is
(100 + 200 + 300 + 400 + 500 + 600) / 6 = **350 ms**. With two workers it is
(100 + 100 + 200 + 200 + 300 + 300) / 6 = **200 ms**. Total application work stays
**600 worker-ms**; two nodes each perform 300 worker-ms. Request r5 waits 200 ms before
its 100 ms work. Added capacity changes overlap, not the work per page.

The three zero-duration local misses are failures, excluded from successful latency.
Sticky routing returns all six pages, but b does no app work. It does not spread one
binding's workload. With external state, each worker instead cycles through 10 + 100 =
110 ms. The second pair finishes at 220 ms and the last at 330 ms. Mean successful
latency is **220 ms**, and the six reads consume **60 read-worker-ms**. These values
follow this synchronous model, not a claim about real database response times.

## Explore in the playground

Run a preset explicitly, predict one fact, then step from the initial state through events.
Changing an input calls for a new run; playback speed changes only presentation.

- Compare the first two presets with identical work. Inspect assignments, queue wait and finishes.
- Compare local-round-robin-miss and local-affinity-skew. Inspect missing rows and per-node work.
- Run external-any-node. At the first read completion, distinguish resolved information from a returned page.
- Run local-node-loss: a fails at 50 ms and recovers at 400 ms. Requests arriving at 0/200/450 ms fail at 50/200/450 ms: one NODE_LOST and two SESSION_MISSING. One row is erased. With zero successful pages, mean/max successful latency are unavailable, not zero.
- Run external-node-loss with the same arrivals/failure and 10 ms reads. r1 resolves BLUE at 10 ms, loses its node at 50 ms after 40 ms app work, and returns no theme. r2/r3 succeed at 310/560 ms. The shared row survives by assumption; there are zero orphan reads because r1's lookup already completed.
- Run external-store-pressure: six app workers offer reads to one store worker with two waiting slots and 100 ms reads. Three are admitted and finish their pages at 110/210/310 ms; three are refused immediately. Change only store workers to two: four reads are admitted, two refused; pages finish 110/110/210/210 ms.
- Run external-store-outage: store down at 50 ms, up at 250 ms; arrivals 0/100/300 ms. One admitted read fails at 50, one new read is refused at 100, and the last page succeeds at 410 ms. The rows remain present.

Whole-run outcomes and totals describe the completed run even while you select an early
snapshot. To say “what is known now,” read that snapshot's worker, queue, read and request
facts. A store read can complete after its app node failed. That orphan read may record a
found value without reviving the failed page. The cumulative orphan count preserves
history; outstanding orphan reads counts current queued/running work and drains to zero.

### Predict one transition in Guided

Eight checkpoints use the same Java presets as Playground. Write a prediction, reveal the
selected event, explain its evidence, then choose a tradeoff. The first two compare r6 at
600 ms with r6 at 300 ms under added usable capacity. The local miss and affinity examples
then ask whether the selected node can answer and whether another node actually helps.

At the read-ready checkpoint, a completed lookup at 10 ms has resolved BLUE without
returning a page. The three fault checkpoints select the entire named fault and show all
its affected pages, reads and erased rows together. A node or store failure can affect
several things at once; it is not a separate direct failure event for each listed page.
In the local loss checkpoint, r2 and r3 have not arrived at 50 ms. In the external loss
checkpoint, r1 has done 40 ms of app work and its read already completed, so there is no
orphan read to count. Explain that selected snapshot before discussing later outcomes.

Changing checkpoints does not run a workload automatically. After reloading, run explicitly
to regenerate Java evidence for your saved prediction. A reveal helps you compare reasoning;
it does not grade your explanation or certify mastery.

### Inspect ownership and follow a request

In **Architecture**, select a component to inspect its responsibility and failure boundary.
Compare complete input, node-local state and external state. Ask where the preference lives,
which worker holds the page, and which finite queue could fill. These are alternative
ownership designs for this bounded model; both complete input and external state permit
stateless app nodes. The external design still depends on a stateful shared store.

In **Request sequence**, step through three authored paths or read their complete text:
a normal external lookup and page completion, a lost local owner, and a comparison of
app-node and external-store failures. Each segment names its separate Java preset. Manual steps make the causal order easier
to discuss; they do not execute a second simulator. Editing a Playground workload does not
rewrite these authored paths. Use its actual playback to investigate an edited workload.

## Failures and tradeoffs

| Alternative                   | When it is reasonable                                    | Cost or remaining question                                      |
| ----------------------------- | -------------------------------------------------------- | --------------------------------------------------------------- |
| One app node                  | Modest traffic, enough capacity, acceptable interruption | Local rows and work share its loss boundary                     |
| Complete request input        | A harmless preference can be supplied per call           | Larger input; real sensitive data needs a separate trust design |
| Node-local rows with affinity | Locality matters and skew/loss are acceptable            | Hot bindings and node loss; routing never replicates rows       |
| Shared state                  | Any app node needs the same retained information         | Read cost, finite store capacity and shared failure dependency  |

**Tempting wrong explanation:** “Two app nodes double capacity, so all six local-state
pages will be faster.” Three pages fail in local-round-robin-miss. Affinity avoids those
misses for this owner/binding, but still finishes at 600 ms. Count correct pages before
comparing latency, and inspect where needed state actually lives.

Detect missing-state failures with the chosen node and lookup outcome; check bindings
and per-node queues before adding nodes. Detect store pressure through offered/admitted/
refused reads and store queue depth. Increasing store workers admits more of this burst;
a bigger queue can instead increase waiting. For an optional theme, a documented default
might be acceptable during an outage; that fallback is an alternative design, not executed
here. Recovery never retries failed pages automatically.

## In a real project

For a read-only display preference, begin with the simplest complete request if the caller
can safely supply it. If server-held state is necessary, define its owner, availability
requirements and acceptable loss before choosing affinity or shared storage. Writes,
concurrent updates, expiry and trust need a separate contract.

[Spring Session's overview](https://docs.spring.io/spring-session/reference/) illustrates
why one app cannot read another app's private session memory and how shared access helps.
[AWS ALB's routing documentation](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions)
distinguishes initial target choice from later sticky reuse. Our logical binding has no
cookies or provider health-check protocol. [Google SRE's overload discussion](https://sre.google/sre-book/handling-overload/)
encourages examining constrained resources rather than assuming request counts capture cost.
Here occupancy is authored worker time, not measured CPU.

Observe real app/store latency distributions, queue wait, errors and per-node skew before
sizing a deployment. This lesson implements no authentication, real session library,
physical database, replication, durability or production performance guarantee.

## Interview practice

Build a roughly two-minute answer:

1. State the requirement: either app should return the same harmless preference.
2. Start with one worker and complete input; six 100 ms pages finish by 600 ms.
3. Add a worker/node; explain the 300 ms finish when either node can answer.
4. Locate state: local rows cause misses; sticky routing creates a hot binding.
5. Move needed state out only when justified; trace the read and its worker cost.
6. Name the next bottleneck and failure boundary; request real workload evidence.

Changed condition: one user dominates traffic. Explain why sticky routing can leave the
other node idle. Changed condition: the store becomes unavailable. Decide whether a
harmless default is acceptable and state what the current model actually does.

## Teach it back

**Teammate prompt:** “We added a node but some pages fail and one node stays busy. Explain
what you would inspect before changing worker counts or moving the preference.”

**Transfer:** A document-preview service receives a rendering option on each call and reads
large document bytes from shared storage. Which state can remain in the request, which tier
might constrain the service next, and what happens if the shared read fails? Do not claim
that stateless app nodes eliminate storage dependencies.

Self-check: name the needed state, trace an actual assignment and outcome, use the sample
populations correctly, state the workload assumptions, and defend one alternative plus a
failure follow-up. Practice lets you attempt, reveal, compare and revise your reasoning;
reference reading and saved answers do not prove mastery.

## Further reading

- Alex Xu, _System Design Interview_, Volume 1, chapter 1: baseline, horizontal scaling,
  stateful/stateless web tier and next bottlenecks. See the [owner-linked reading copy](https://github.com/aasthas2022/SDE-Interview-and-Prep-Roadmap/blob/main/System%20Design/Resources/System%20Design%20Interview%20by%20Alex%20Xu.pdf).
- [Spring Session overview](https://docs.spring.io/spring-session/reference/): private versus shared session access.
- [AWS ALB sticky sessions](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions): provider-specific routing context.
- [Google SRE: Handling Overload](https://sre.google/sre-book/handling-overload/): resource pressure and dependency limits.

Actual book review on 2026-12-19 covered chapter 1 text on one-based PDF pages 6–10,
20–22, 26–27 and 32. Figures, the whole chapter/book and Volume 2 were not reviewed for
this contribution. The same cached stateful/stateless web-tier text on PDF pages 20–22
was reconsulted on 2026-12-20 for Guided and ownership explanations; this adds no chapter
or figure review scope. Explanations, diagrams, workloads and model timings above are original.
