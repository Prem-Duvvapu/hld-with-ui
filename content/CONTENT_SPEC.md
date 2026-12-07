# Content authoring contract

Status: active specification. Request Flow & Load Balancing is the first published topic. Use this contract with [the curriculum](../docs/CURRICULUM.md), the JSON Schemas in `contracts/`, and the assigned roadmap item.

## 1. What a complete module contains

Build an integrated module following the primary LLD-with-UI reference: meaningful operations, guided simulation when applicable, architecture, request sequence, design details, and practice. Content must explain what the learner sees when they run the module.

One topic normally owns:

```text
content/topics/<topic-id>/lesson.md
content/topics/<topic-id>/questions.json
content/topics/<topic-id>/resources.json
content/topics/<topic-id>/checkpoints.json   # only with the guided capability
```

Guided checkpoints (`contracts/checkpoints.schema.json`) follow predict → reveal → explain → choose. Each one names a Java preset and a target using exactly one supported semantic selector
family: cache operation, capacity job ID, paired delivery message/attempt IDs, data-access
operation ID, transaction/idempotency step ID, or retry request ID with an actual attempt ID
when the selected event has one. Legacy families select actual events; data-access and
transactions select actual ordered outcomes by operation or step ID and kind with occurrence
exactly one. Step selectors have a closed union of reservation, atomicity and idempotency outcome kinds. The
checkpoint simulationId resolves its actual model capabilities in content validation: a kind from the other model
is rejected even if the stepId family itself permits it. Reservation and atomicity share one canonical
transaction topic with distinct checkpoint IDs and independently cached Guided adapters. No timed event is invented for analysis. Exactly one family is required; both delivery IDs must agree. Delivery targets use actual attempt-bearing event capabilities, so pure consumer/enqueue events cannot claim this pair. Array indexes and narration are not identifiers. A Java test runs every preset and checks that the target exists and that the numbers in the explanation match the returned Java evidence.

Case studies use `content/case-studies/<case-id>/workshop.json` and `resources.json`. A draft can contain one working stage; its full design journey remains unpublished. `contracts/workshop.schema.json` and OpenAPI define the typed resource. Each ordered stage contains `id`, `title`, `prompt`, `reference`, `rubric`, `experimentLinks`, and `sourceIds`; links name an available experiment topic and explicit input instructions. Published cases
require published targets; draft cases may reference implemented draft or published targets.
The delivered case detail includes catalog-derived `experimentDestinations`; authors do not
copy publication status or routes into Workshop resources. Case metadata uses `workshopPath`, not placeholder lesson/question paths.

Add its metadata to the canonical `content/catalog.json`. Simulation presets and model fixtures live with the contracts/models, not as duplicate executable logic embedded in prose.

Do not create placeholder lessons just to fill the curriculum. Register a planned item as planned; publish only after the relevant gates pass.

## 2. Lesson structure

Use these headings in this order. The future validator will check exact headings and explicit section anchors. Subheadings may vary.

```markdown
# <Title>

<A concrete problem, why it matters, and what the learner will be able to decide.>

## Learning outcomes

## Explain it simply

## Prerequisites

## Mental model

## How it works

## Worked example

## Explore in the playground

## Failures and tradeoffs

## In a real project

## Interview practice

## Teach it back

## Further reading
```

For an estimator, “Explore in the playground” describes editable assumptions and outputs. For a theory-only module, it describes a worked decision exercise and explicitly states that no executable experiment is available. Do not imply an unsupported feature.

### Depth and clarity

- Start with vocabulary and a simple mechanism, then develop intermediate application and advanced limits. Use section metadata for level navigation instead of requiring arbitrary word counts.
- Every outcome is observable: “Given replica lag, predict which reads may be stale,” rather than “Understand replication.”
- Include one complete numerical or state-transition example with inputs, intermediate work, final result, units, and assumptions.
- Include an architecture diagram and a sequence/state diagram when both explain distinct facts. Provide an adjacent textual description.
- Explain at least two valid alternatives and when each is reasonable. A comparison table must identify the workload and correctness assumptions.
- Include realistic failure, detection, mitigation, and residual limitation. Avoid ending with “add more servers” without identifying the bottleneck.
- Include a transfer exercise whose setup differs from the demonstrated preset.
- Include a plain-language opening, teammate explanation prompt, two-minute interview answer scaffold, and changed-condition follow-ups as specified in [the learning standard](../docs/LEARNING_STANDARD.md).
- Correct misconceptions in context, including one tempting but wrong interpretation of the experiment.
- Do not pad lessons to meet line counts or equate diagram/question counts with quality.

## 3. Case-study structure

```markdown
# <System design case>

## Problem and scope

## Requirements and non-goals

## Scale assumptions and estimates

## APIs and data model

## Baseline architecture

## Request and data flows

## Experiments and bottlenecks

## Design evolution and alternatives

## Failures and recovery

## Security and abuse

## Operations, rollout, and cost

## Interview walkthrough

## Decision record and exercises

## Further reading
```

Required evidence: two or more complete flows, including a write or state-changing path; an explicit invariant; one overload scenario; one dependency failure; one alternative architecture; one migration decision; one operational signal; and a rubric with acceptable alternative reasoning.
Case studies also need a brief opening pitch and a deeper interview walkthrough so the learner practices explaining the same design at different levels.

The initial URL shortener may explain collision handling and database uniqueness locally without waiting for the full distributed-ID curriculum. Mark this as a bounded introductory treatment, link to the planned deeper module only as unavailable, and never add an unfulfilled prerequisite to the first release.

Architecture diagrams label protocols, ownership, synchronous/asynchronous edges, and storage responsibility. Explain whether a queue represents a durable broker or an in-memory worker queue. Name the boundary within which each guarantee holds.

## 4. Metadata contract

Finalize JSON Schemas in `P0-02`. Required conceptual fields:

| Field                           | Rule                                                                    |
| ------------------------------- | ----------------------------------------------------------------------- |
| `id`                            | Stable lowercase kebab-case; unique across topic and case-study entries |
| `kind`                          | `topic` or `case-study`                                                 |
| `title`, `summary`              | Reader-facing text with no implementation jargon                        |
| `category`, `order`, `level`    | Controlled category/level values and deterministic order                |
| `prerequisites`                 | Existing canonical IDs; no self-reference or cycles                     |
| `outcomes`                      | Observable learning outcomes                                            |
| `status`                        | `planned`, `draft`, or `published`                                      |
| `capabilities`                  | Only implemented, checked capabilities may be advertised as available   |
| `lessonPath`                    | Present for authored lessons; cannot escape the content root            |
| `contentVersion`                | Changes when a material learning claim or exercise changes              |
| `simulationIds`, `estimatorIds` | Explicit references, each resolved against its registry                 |
| `reviewedAt`, `sourceIds`       | Review date and corresponding resource entries                          |

Future catalog generation may include all planned entries, but app navigation cannot present a planned module as usable. Required lesson files apply to draft/published entries; placeholder file paths are not allowed for planned entries.

Workshop activities derive as `<stage-id>-attempt`, `<stage-id>-revision`, and `<stage-id>-check-<criterion-id>`. Stage/rubric and all derived activity IDs must be unique and bounded. Only the original authored case resource supplies IDs; do not create a second hand-maintained frontend/backend topic catalog. The current first-release publication guard requires requirements, estimates, api, data, baseline, flows, evolution, failures, operations, and defense; passing it does not replace manual learning/source/accessibility review.

Optional stage `walkthroughs` describe illustrative paths, never executable outcomes. Each stage has 0–4 paths; each path has 1–8 `nodes` (`id`, `title`, `detail`) and 1–20 ordered `steps` (`id`, `title`, `from`, `to`, `detail`), plus `id`, `title`, `summary`. IDs are unique within the path/stage scope and endpoints resolve to nodes; self-edges describe internal decisions. Titles are bounded to 200 characters and details/summary to 2,000. Match OpenAPI/JSON Schema, omit unsupported fields such as timing/metrics, and present a complete text equivalent. Keep alternative success/failure paths separate. Missing walkthroughs are valid for prose-only stages; presentation selection does not imply a run or learning completion.

Practice question IDs and derived Guided IDs (`<checkpoint-id>-prediction` and
`<checkpoint-id>-tradeoff`) share a per-topic answer namespace. The content
validator rejects collisions; stable topic/activity IDs are bounded to 100
characters for local answer storage. Preserve retired IDs through explicit
migration rather than reusing them for a different exercise.

## 5. Questions and feedback

Questions are structured separately for reuse in the lesson and practice mode. Each has a stable `id`, topic ID, level, kind, prompt, explanation, rubric, and optional source references. Kinds: recall, prediction, diagnosis, design-decision, and calculation. Closed-choice questions additionally declare options, correct option IDs, and distractor explanations.

An answer must explain the mechanism, state assumptions, and discuss a follow-up. For free text, show a rubric and example answer after the learner attempts it; do not use string equality to score reasoning.

Every released module needs coverage of its learning outcomes across questions. Aim for a compact useful set, including prediction, failure diagnosis, and transfer. The reviewer checks reasoning quality; question count alone is not acceptance.

Example prediction: “The cache expires while 20 requests for the same key arrive. Does cache-aside alone guarantee one origin read?” The answer must connect to whether the particular model implements coalescing; it cannot assume a lock that the implementation lacks.

## 6. Sources and originality

Each resource entry records an ID, title, author/organization, direct URL, source type, relevant sections, access/review date, and the claim it supports. Record unavailable or paywalled resources as such. Primary documentation, papers, and original engineering reports support technical claims; use indexes and videos for discovery or optional learning.

Write explanations and diagrams in original language. Link to books/articles instead of copying chapters. A resource collection's license does not automatically license the linked works. Before adapting code/images, record its source and applicable license/attribution. No lesson should require a paid resource to understand its core content.

Distinguish “this paper describes this system” from “all systems behave this way.” Vendor-specific details include a product/version/date when relevant.

## 7. Validation and review

Automate structure, schema, unique IDs, valid prerequisites, local paths/anchors, question references, diagram compilation, and capability registration. External-link checking is a separate scheduled/manual job because transient network failure should not silently rewrite sources.

Human review checks: mechanism correctness, numerical example, diagram semantics, relation to simulator behavior, honest limits, alternative reasoning, readability, and useful interview follow-ups. A valid document schema cannot establish technical correctness.

Before publishing, a reviewer follows the topic from its prerequisite entry point, completes one playground/guided flow, checks one failure, and answers the transfer question. If the simulator is absent, the module must neither advertise it nor fail its declared release gate.

## 8. Author handoff

Report changed files, outcomes covered, sources checked, numeric/trace evidence, validation results, unresolved assumptions, and publication status. A module is complete only when content and declared capabilities agree.

## 9. Learning paths

`content/learning-paths.json` follows `contracts/learning-paths.schema.json`. Each version-1
path has a stable `id`, `title`, `summary`, ordered `steps` (`moduleId`, `purpose`), and
`optionalModuleIds`. Reference existing canonical IDs; do not copy module titles, versions,
capabilities, routes or publication flags. Every prerequisite must appear earlier in the
main/optional order. Paths have at most 12 steps and 8 optional references, with no duplicates
or main/optional overlap. Draft/planned steps can describe upcoming guidance; they cannot
supply destinations or saved-answer evidence. Keep the editorial purpose short and actionable.
The path renderer separates saved answers, reference views and availability; none certifies
completion or mastery. Publication still requires the existing module/release review gates.
