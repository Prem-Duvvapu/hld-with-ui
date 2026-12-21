import { useId, useState } from "react";
import "./ScalingDesign.css";
const alternatives = [
  {
    id: "complete-input",
    title: "Complete request input",
    summary: "Carry the preference needed to answer the page.",
    roles: [
      {
        id: "caller",
        title: "Caller",
        subtitle: "Theme travels with each request",
        detail:
          "Each request supplies BLUE or GREEN. There is no session lookup or retained preference row. This is complete input for one read-only page, not a claim that clients can be trusted with arbitrary business state.",
        edge: "Synchronous logical request → routing",
        takeaway:
          "Another node can answer when the request already contains its needed input.",
      },
      {
        id: "router",
        title: "Routing decision",
        subtitle: "Round robin across available nodes",
        detail:
          "The cursor selects the next available configured node and advances once. A full selected queue rejects the request without searching for another node. Routing does not create worker capacity.",
        edge: "Assignment → selected application node",
        takeaway:
          "Adding a node changes overlap only when routing and workers can use it.",
      },
      {
        id: "nodes",
        title: "Application nodes",
        subtitle: "Private workers and finite FIFO waiting",
        detail:
          "One worker owns one page. Waiting slots exclude running work; zero waiting slots still allow an idle worker. App work uses virtual time and the supplied theme. Each FIFO is in-memory waiting, not durable delivery.",
        edge: "Supplied theme → app work → returned page",
        takeaway: "Worker occupancy and queue delay explain page latency.",
      },
      {
        id: "owner",
        title: "State ownership",
        subtitle: "Request-owned input; no lookup tier",
        detail:
          "No local or shared preference rows are configured in this alternative. A worker uses the theme on the request; it does not discover an owner or populate a cache.",
        edge: "No external preference-read protocol",
        takeaway: "Removing a lookup also removes that modeled dependency.",
      },
      {
        id: "failure",
        title: "Failure boundary",
        subtitle: "A failed node still loses assigned pages",
        detail:
          "Node loss atomically fails its assigned pages. Complete input does not revive a failed page, retry a request or provide durable recovery. A future recovery appears only when Java actually observes it.",
        edge: "Logical response → caller, only on success",
        takeaway:
          "Independent input helps another request; it does not save an already failed one.",
      },
    ],
  },
  {
    id: "local-owner",
    title: "Node-local owner",
    summary: "The preference lives inside one application node.",
    roles: [
      {
        id: "caller",
        title: "Caller",
        subtitle: "Session key identifies the preference",
        detail:
          "A request names a session ID rather than supplying a theme. The key identifies read-only BLUE/GREEN preferences; there is no authentication or real session library.",
        edge: "Synchronous logical request with key → routing",
        takeaway: "A key is an identity, not the value the page needs.",
      },
      {
        id: "router",
        title: "Routing decision",
        subtitle: "Affinity keeps a destination binding",
        detail:
          "An available affinity binding is reused without advancing the round-robin cursor. Missing or down bindings select and bind an available node. Neither policy discovers which node owns the row. One hot binding can leave another available node idle.",
        edge: "Session-to-node binding → selected node",
        takeaway:
          "Stickiness can preserve locality but cannot spread one session's load.",
      },
      {
        id: "nodes",
        title: "Application nodes",
        subtitle: "Workers, FIFO and local rows share a node",
        detail:
          "The selected node reads only its local preference rows. A missing row fails the page; it is not a fast successful response. Each node owns its finite in-memory request FIFO and its own workers.",
        edge: "Local lookup → app work only when found",
        takeaway: "Available worker capacity does not imply available state.",
      },
      {
        id: "owner",
        title: "State ownership",
        subtitle: "Only the configured local owner has the row",
        detail:
          "The initial preference belongs to one named node. There is no cross-node lookup, replication or automatic repair. Returning a resolved theme is a later page event, separate from the lookup observation.",
        edge: "In-process preference read; no cross-node fetch",
        takeaway: "Another node can be healthy and still unable to answer.",
      },
      {
        id: "failure",
        title: "Failure boundary",
        subtitle: "Node loss erases local rows and assigned pages",
        detail:
          "One atomic node failure clears that node's local rows and fails its assigned pages together. DOWN is unavailable, not idle spare capacity. Recovery restores availability without restoring rows or reviving pages.",
        edge: "Node recovery → empty available node",
        takeaway: "Affinity cannot make a local owner survive its failure.",
      },
    ],
  },
  {
    id: "external-owner",
    title: "External preference owner",
    summary: "Either application node reads the same independent store.",
    roles: [
      {
        id: "caller",
        title: "Caller",
        subtitle: "The request names a shared preference",
        detail:
          "A session ID names a BLUE/GREEN row in session-store. Resolving that theme and returning a successful page remain separate facts; a known value can survive in failed request history.",
        edge: "Synchronous logical request with key → routing",
        takeaway: "A lookup observation does not prove a page was returned.",
      },
      {
        id: "router",
        title: "Routing decision",
        subtitle: "Routing no longer needs local row ownership",
        detail:
          "Round robin or session affinity still selects an available application node. Affinity can still skew capacity even though either node can read the shared preference. A selected full queue still rejects without searching another node.",
        edge: "Assignment → application node",
        takeaway:
          "External state removes locality constraints, not routing or queue limits.",
      },
      {
        id: "nodes",
        title: "Application nodes",
        subtitle: "Web workers remain occupied during the read",
        detail:
          "One web worker owns the page while its independent store read is queued or running. READ_RESPONSE_READY is the microstep after lookup completion and before local app work. No actual network transport is executed.",
        edge: "Synchronous logical read → session-store → lookup response",
        takeaway: "Moving state out adds a wait and a shared dependency.",
      },
      {
        id: "owner",
        title: "State ownership",
        subtitle: "session-store owns immutable retained rows",
        detail:
          "The store has its own read workers and finite in-memory FIFO. Extra web workers cannot create store read slots. Rows survive availability changes by explicit model assumption; this does not establish physical durability, SQL isolation or replication.",
        edge: "Store read → found/missing observation → page work",
        takeaway:
          "Check the new constrained tier after adding application capacity.",
      },
      {
        id: "failure",
        title: "Failure boundary",
        subtitle: "App loss and store loss affect different work",
        detail:
          "App-node loss fails its pages but does not cancel admitted store reads; orphan reads can drain later without reviving a caller. Store loss atomically fails its reads and live waiting pages, retaining earlier caller failure reasons. Full affected-ID lists describe the whole transition.",
        edge: "Independent node/store availability boundaries",
        takeaway:
          "Retained state, outstanding reads and successful pages are different populations.",
      },
    ],
  },
] as const;
export function ScalingArchitectureView() {
  const scope = useId();
  const [alternativeId, setAlternativeId] = useState<string>("complete-input");
  const [selected, setSelected] = useState<string>("caller");
  const alternative = alternatives.find((entry) => entry.id === alternativeId)!;
  const role = alternative.roles.find((entry) => entry.id === selected)!;
  return (
    <div className="scaling-design">
      <header>
        <p className="eyebrow">Architecture · Capacity and state ownership</p>
        <h2>Can another node answer this request?</h2>
        <p>
          Find the needed preference, then inspect routing, worker occupancy and
          the boundary that can lose it. Compare three alternatives for the same
          read-only page.
        </p>
        <p className="scaling-design-scope">
          Original logical illustration · No live run, actual network,
          authentication, physical database or replication guarantee
        </p>
      </header>
      <fieldset className="scaling-path-choice">
        <legend>Choose a state ownership alternative</legend>
        {alternatives.map((entry) => (
          <label key={entry.id}>
            <input
              type="radio"
              name={`${scope}-alternative`}
              checked={alternativeId === entry.id}
              onChange={() => setAlternativeId(entry.id)}
            />
            <span>{entry.title}</span>
          </label>
        ))}
      </fieldset>
      <section
        className="scaling-topology"
        aria-label="Scaling ownership topology"
      >
        <h3>{alternative.title}</h3>
        <p>{alternative.summary}</p>
        <p className="scaling-design-scope">
          Read in numbered order. Select a component to inspect its ownership
          and failure rules. Arrows describe logical calls or decisions, not
          measured network hops.
        </p>
        <ol className="scaling-topology-flow">
          {alternative.roles.map((entry, index) => (
            <li key={entry.id}>
              <button
                type="button"
                aria-label={`Inspect ${entry.title}`}
                aria-controls={`${scope}-responsibility`}
                aria-pressed={selected === entry.id}
                onClick={() => setSelected(entry.id)}
              >
                <span className="eyebrow">0{index + 1}</span>
                <strong>{entry.title}</strong>
                <span>{entry.subtitle}</span>
              </button>
              <p className="scaling-topology-edge">
                <span aria-hidden="true">→ </span>
                {entry.edge}
              </p>
            </li>
          ))}
        </ol>
      </section>
      <section
        id={`${scope}-responsibility`}
        className="scaling-design-card"
        aria-label="Selected scaling responsibility"
        aria-live="polite"
      >
        <p className="eyebrow">{role.title}</p>
        <h3>{role.subtitle}</h3>
        <p>{role.detail}</p>
        <p className="scaling-design-takeaway">{role.takeaway}</p>
      </section>
      <section
        className="scaling-design-card"
        aria-label="Scaling architecture text equivalent"
      >
        <h3>Follow every boundary in words</h3>
        <ol>
          {alternative.roles.map((entry) => (
            <li key={entry.id}>
              <h4>
                {entry.title} · {entry.subtitle}
              </h4>
              <p>{entry.detail}</p>
              <p className="scaling-design-scope">
                {entry.edge}. {entry.takeaway}
              </p>
            </li>
          ))}
        </ol>
      </section>
      <section className="scaling-design-card">
        <h3>Explain the choice to a teammate or interviewer</h3>
        <p>
          “First I would locate the state needed to answer one page. If it
          travels with the request, another node can use its workers
          immediately. If it lives on one node, affinity can preserve locality
          but can skew load and lose the row with that owner. A shared owner
          lets either node read it, while adding read delay, finite store
          capacity and a new failure boundary.”
        </p>
        <p>
          Follow up: Can one hot session use the extra node? What happens when
          the state owner is unavailable? Use Playground to test a bounded
          workload before making production capacity claims.
        </p>
      </section>
    </div>
  );
}
