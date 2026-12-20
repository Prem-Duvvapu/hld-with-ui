# HLD-21D: Explain Scaling & State from selected evidence

## Objective

Predict how state placement changes useful capacity and failure behavior, then explain the
selected Java evidence to a teammate or interviewer.

## Preconditions

HLD-21C merged in PR91 at `2fca0fce98d0db2d6abd0f64225a3f7813672fab`.
Work began on `feat/scaling-state-guided-design` from that main. Owner worktree's unrelated
`output/` is excluded. Architecture, experience/quality, simulation, content and learning
standards govern the contribution; lld-with-ui remains the product reference.

## Scope and design

The draft now has Playground, Guided, Architecture, Request sequence, Study and Practice.
Eight checkpoints compare one/two nodes, local misses, affinity skew, read-ready state,
local node loss, external node loss and store outage. Whole scheduled faults retain their
complete affected sets. Guided never presents later events or whole-run metrics as the
selected state. Eight authored targets are checked by Java with actual numeric state facts.

Architecture has three ownership alternatives and inspectable responsibilities. Three manual
paths contain 25 complete snapshots, checked against actual Java runs. Boundary comparison
uses explicitly separate scenarios, never a combined fictitious run. Manual steps send no
POST. Study explains these workflows; ten existing questions and their IDs are preserved.

Shared target contracts add schedule identity while retaining legacy Java overloads.
Canonical contracts produce HTTP1.17.0 and frontend types. Content becomes1.1.0;
Java model/schema versions and prior goldens are unchanged. See
[decision0048](../decisions/0048-scaling-guided-event-identities.md).

## Acceptance

- Exactly one actual Java event per target; reject missing, ambiguous, mixed or foreign IDs.
- Reconcile whole fault state, read-ready versus returned page and numeric authored examples.
- Render only the selected state in Guided; preserve separate prediction activities and retry.
- Validate all curated states without regenerating prior evidence.
- Check actual Java browser flows, keyboard/focus, narrow layouts, themes, reduced motion and
  native 200% zoom. Validate content, generated contracts, Java and frontend regressions.
- Required CI passes before squash merge; draft/publication boundaries remain explicit.

## Verification evidence

Local checks executed on December20:

| Check | Result |
| --- | --- |
| `node scripts/validate-plan.mjs`; `bash -n start.sh` | Passed;151 docs,812 links |
| `backend/./mvnw -B verify` | Passed;1147 discovered,1146 executed,1 existing opt-in skip |
| Full frontend `npm test -- --maxWorkers=1` | Passed;1096 tests across99 files |
| Final focused Guided/resume tests | Passed;52 tests, including subsequently added missing-target coverage |
| Typecheck/build, lint and formatting | Production build, lint and formatting passed; the initial typecheck found an invalid test-only `exact` option, corrected before the production build |
| Content/contract suite | Initial2285 fixtures:2281 passed,4 failed. Fixed missing HTTP version bump and stale retry-only selector fixture; all121 affected contract fixtures passed. Final complete CI suite remains required |
| Copied-jar packaged runtime | Passed after rebuilding the jar to include final lesson wording; all nine Scaling scenarios, earlier baselines, discovery/path and owned cleanup |
| Scaling browser journeys |12 passed against actual Java; all8 reveals,25 manual states,9 scenarios, metadata retry, keyboard and320/768/1440×both themes/reduced motion |

Four normal-viewport Architecture screenshots at320/1440×light/dark were visually reviewed
in [the evidence directory](../evidence/HLD-21D/). Native 200% zoom passed two browser
journeys covering both themes at1440/640 physical window widths (720/320 CSS pixels),
including Guided reveal, Architecture selection and manual sequence stepping. Required
Quality, Packaged runtime and Browser CI results and merge are recorded in the contribution
PR; local evidence alone does not close those delivery gates.
The first runtime check correctly rejected stale lesson bytes; the rebuilt artifact passed.
No prior model golden was regenerated.

## Sources and limitations

Original explanations and diagrams follow Alex Xu Volume1's scaling/stateful-web-tier scope
recorded in the existing resource register. The content contributor reconsulted only cached
PDF20–22 on December20; this does not imply whole chapter or Volume2 review. Model behavior
is checked against actual Java, not inferred from a book diagram.

Human learning/accessibility review, hosted freshness, prerequisite review and publication
remain pending. Four published topics, seven draft topics and two draft workshops remain.
The wider goal's distributed rate-limiter workshop, Chat, News Feed and Booking and required
prerequisites remain unfinished. Next release work follows the roadmap and module handoff.
