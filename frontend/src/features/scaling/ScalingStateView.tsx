import type { ReactNode } from "react";
import type {
  ScalingStateInput,
  ScalingStateSnapshot,
  ScalingEvent,
} from "../../api/types";

const words = (value: string) => value.toLowerCase().replaceAll("_", " ");
const time = (value: number | null | undefined) =>
  value == null ? "Not observed" : `${value} ms`;
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
export function ScalingStateView({
  state,
  input,
  selectedEvent,
}: {
  state: ScalingStateSnapshot;
  input: ScalingStateInput;
  selectedEvent?: ScalingEvent;
}) {
  const requests = new Set([
    selectedEvent?.requestId,
    ...(selectedEvent?.affectedRequestIds ?? []),
  ]);
  const reads = new Set([
    selectedEvent?.readId,
    ...(selectedEvent?.affectedReadIds ?? []),
  ]);
  return (
    <section
      className="scaling-snapshot"
      aria-label="Selected scaling snapshot"
    >
      <header>
        <p className="eyebrow">Selected state · {state.timeMs} ms</p>
        <h4>Where does the request find its preference?</h4>
        <p className="scaling-muted">
          Cards and ordered lists are the complete text view of Java's returned
          topology. Highlighted items belong to the selected event.
        </p>
      </header>
      <section
        className="scaling-routing"
        aria-label="Routing and affinity at this snapshot"
      >
        <h5>Requests → {words(input.routing)} → application nodes</h5>
        <p>
          {input.placement === "REQUEST_INPUT"
            ? "Each request supplies its theme; no preference lookup is needed."
            : input.placement === "NODE_LOCAL"
              ? "Each node can read only its own local preferences. Routing does not discover row ownership."
              : "Application workers wait for the shared preference store before starting app work."}
        </p>
        <details>
          <summary>Affinity bindings ({state.bindings.length})</summary>
          {state.bindings.length ? (
            <ul>
              {state.bindings.map((binding) => (
                <li key={binding.sessionId}>
                  {binding.sessionId} → {binding.nodeId}
                </li>
              ))}
            </ul>
          ) : (
            <p>No bindings at this snapshot.</p>
          )}
        </details>
      </section>
      <div className="scaling-node-grid">
        {state.nodes.map((node) => (
          <article
            key={node.id}
            className="scaling-state-card"
            aria-label={`Application node ${node.id}`}
            data-selected={selectedEvent?.nodeId === node.id || undefined}
            data-down={!node.available || undefined}
          >
            <header className="scaling-card-heading">
              <h5>Node {node.id}</h5>
              <span className="scaling-status">
                {node.available ? "Available" : "DOWN · unavailable"}
              </span>
            </header>
            <p className="scaling-muted">
              {node.available
                ? "Workers below show current ownership."
                : "This node offers no spare capacity. Recovery does not restore lost local rows or failed requests."}
            </p>
            <h6>Current workers</h6>
            <ul className="scaling-worker-list">
              {node.workers.map((worker) => (
                <li
                  key={worker.id}
                  data-selected={
                    (!!worker.requestId && requests.has(worker.requestId)) ||
                    undefined
                  }
                >
                  <strong>{worker.id}</strong>
                  <span>
                    {node.available
                      ? words(worker.phase)
                      : `Unavailable · recorded ${words(worker.phase)}`}
                  </span>
                  <span>Request: {worker.requestId ?? "None"}</span>
                  {worker.scheduledFinishAtMs != null && (
                    <span>
                      Planned finish: {time(worker.scheduledFinishAtMs)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <h6>
              FIFO waiting · {node.queuedRequestIds.length} /{" "}
              {input.nodes.find((item) => item.id === node.id)?.queueCapacity}{" "}
              slots
            </h6>
            {node.queuedRequestIds.length ? (
              <ol>
                {node.queuedRequestIds.map((id) => (
                  <li key={id} data-selected={requests.has(id) || undefined}>
                    {id}
                  </li>
                ))}
              </ol>
            ) : (
              <p>No waiting requests.</p>
            )}
            <details open={input.placement === "NODE_LOCAL"}>
              <summary>Local preferences ({node.localSessions.length})</summary>
              {node.localSessions.length ? (
                <ul>
                  {node.localSessions.map((row) => (
                    <li key={row.id}>
                      {row.id} · {row.theme}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No local rows retained.</p>
              )}
            </details>
          </article>
        ))}
      </div>
      {state.store && (
        <section
          className="scaling-store scaling-state-card"
          aria-label="Shared preference store"
          data-down={!state.store.available || undefined}
        >
          <header className="scaling-card-heading">
            <h5>Application nodes → session-store</h5>
            <span className="scaling-status">
              {state.store.available ? "Available" : "DOWN · unavailable"}
            </span>
          </header>
          <p>
            Outstanding orphan reads:{" "}
            <strong>{state.store.outstandingOrphanReads}</strong>. This current
            gauge drains independently of failed pages.
          </p>
          <div className="scaling-store-grid">
            <div>
              <h6>Read workers</h6>
              <ul className="scaling-worker-list">
                {state.store.workers.map((worker) => (
                  <li
                    key={worker.id}
                    data-selected={
                      (!!worker.readId && reads.has(worker.readId)) || undefined
                    }
                  >
                    <strong>{worker.id}</strong>
                    <span>
                      {worker.readId ??
                        (state.store?.available ? "Idle" : "Unavailable")}
                    </span>
                    {worker.scheduledFinishAtMs != null && (
                      <span>
                        Planned finish: {time(worker.scheduledFinishAtMs)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h6>
                Read FIFO · {state.store.queuedReadIds.length} /{" "}
                {input.store?.queueCapacity} slots
              </h6>
              {state.store.queuedReadIds.length ? (
                <ol>
                  {state.store.queuedReadIds.map((id) => (
                    <li key={id} data-selected={reads.has(id) || undefined}>
                      {id}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>No waiting reads.</p>
              )}
            </div>
          </div>
          <details>
            <summary>
              Retained immutable preferences ({state.store.sessions.length})
            </summary>
            <p className="scaling-muted">
              Rows survive store availability changes by model assumption.
            </p>
            {state.store.sessions.length ? (
              <ul>
                {state.store.sessions.map((row) => (
                  <li key={row.id}>
                    {row.id} · {row.theme}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No retained preferences.</p>
            )}
          </details>
          <details open>
            <summary>Read history ({state.store.reads.length})</summary>
            {!state.store.reads.length && <p>No read has been offered.</p>}
            <div className="scaling-read-grid">
              {state.store.reads.map((read) => (
                <article
                  className="scaling-read-card"
                  key={read.id}
                  aria-label={`Store read ${read.id}`}
                  data-selected={reads.has(read.id) || undefined}
                >
                  <h6>
                    {read.id} · {words(read.phase)}
                  </h6>
                  <p>
                    Request {read.requestId} · node {read.nodeId} · preference{" "}
                    {read.sessionId}
                  </p>
                  <dl>
                    <Fact label="Caller waiting">
                      {read.callerWaiting ? "Yes" : "No"}
                    </Fact>
                    <Fact label="Ever orphaned by node loss">
                      {read.everOrphanedByNodeLoss
                        ? `Yes · ${time(read.orphanedAtMs)}`
                        : "No"}
                    </Fact>
                    <Fact label="Lookup observation">
                      {read.lookupResult
                        ? words(read.lookupResult)
                        : "Not known"}
                      {read.observedTheme ? ` · ${read.observedTheme}` : ""}
                    </Fact>
                    <Fact label="Offered / admitted">
                      {time(read.offeredAtMs)} / {time(read.admittedAtMs)}
                    </Fact>
                    <Fact label="Started / finished">
                      {time(read.startedAtMs)} / {time(read.finishedAtMs)}
                    </Fact>
                    <Fact label="Read queue wait">{read.queueWaitMs} ms</Fact>
                    <Fact label="Read failure">
                      {read.reason ? words(read.reason) : "None recorded"}
                    </Fact>
                  </dl>
                </article>
              ))}
            </div>
          </details>
        </section>
      )}
      <section aria-label="Request knowledge at this snapshot">
        <h5>What is known about each page?</h5>
        <p className="scaling-muted">
          READY may be a local step before a worker starts. Read response ready
          means the lookup completed. Recorded assignment and resolved theme can
          survive failure; they do not imply a current busy worker or a returned
          page.
        </p>
        <div className="scaling-request-grid">
          {state.requests.map((request) => (
            <article
              className="scaling-state-card"
              key={request.id}
              aria-label={`Request ${request.id}`}
              data-selected={requests.has(request.id) || undefined}
            >
              <header className="scaling-card-heading">
                <h6>{request.id}</h6>
                <span className="scaling-status">{words(request.phase)}</span>
              </header>
              <dl>
                <Fact label="Arrival input">{time(request.arrivalTimeMs)}</Fact>
                <Fact label="Recorded assignment">
                  {request.nodeId ?? "No node yet"} ·{" "}
                  {request.workerId ?? "No worker yet"}
                </Fact>
                <Fact label="Read identity">{request.readId ?? "None"}</Fact>
                <Fact label="Lookup knowledge">
                  {request.lookupResult
                    ? words(request.lookupResult)
                    : "Not known"}
                </Fact>
                <Fact label="Resolved theme">
                  {request.resolvedTheme ?? "Not known"}
                </Fact>
                <Fact label="Returned page theme">
                  {request.returnedTheme ?? "No successful page returned"}
                </Fact>
                <Fact label="Web started / app started">
                  {time(request.webStartedAtMs)} /{" "}
                  {time(request.appStartedAtMs)}
                </Fact>
                <Fact label="Finished">{time(request.finishedAtMs)}</Fact>
                <Fact label="Web / store queue wait">
                  {request.webQueueWaitMs} / {request.storeQueueWaitMs} ms
                </Fact>
                <Fact label="App work elapsed">
                  {request.appWorkElapsedMs} ms
                </Fact>
                <Fact label="Failure reason">
                  {request.reason ? words(request.reason) : "None recorded"}
                </Fact>
              </dl>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
