import type { ScalingStateResult } from "../../api/types";
import { ScalingPlayback } from "./ScalingPlayback";
import "./ScalingSnapshots.css";
const words = (value: string) => value.toLowerCase().replaceAll("_", " ");
const sample = (value: number | null | undefined, population: string) =>
  value == null ? `Unavailable · no ${population} samples` : `${value} ms`;
export function ScalingResults({
  result,
  stale,
  pending,
}: {
  result: ScalingStateResult;
  stale: boolean;
  pending: boolean;
}) {
  const m = result.metrics;
  return (
    <section
      className="scaling-results"
      aria-label="Java scaling simulation results"
    >
      {(stale || pending) && (
        <p className="scaling-notice" role="status">
          {pending
            ? "Running a new workload. Previous submitted results remain visible until Java responds."
            : "Inputs changed. These results belong to the previous submitted workload. Run again to compare."}
        </p>
      )}
      <p className="scaling-submitted">
        Submitted: {words(result.input.placement)} ·{" "}
        {words(result.input.routing)} · {result.input.nodes.length} application
        nodes · {result.input.requests.length} requests.
      </p>
      <details className="scaling-submitted-input">
        <summary>Inspect the exact submitted input</summary>
        <pre>{JSON.stringify(result.input, null, 2)}</pre>
      </details>
      <ScalingPlayback result={result} />
      <section
        className="scaling-summary"
        aria-label="Whole scaling experiment summary"
      >
        <p className="eyebrow">3 · Explain the whole experiment</p>
        <h3>Did capacity help the page reach its state?</h3>
        <p>
          These Java metrics cover the entire run through {m.finalTraceTimeMs}{" "}
          ms. They stay fixed while you inspect earlier snapshots. The last page
          finished at {m.lastRequestFinishedAtMs} ms; independent reads can
          drain later.
        </p>
        <dl className="scaling-metrics">
          {[
            ["Offered requests", m.offeredRequests],
            ["Successful pages", m.succeededRequests],
            ["Failed pages", m.failedRequests],
            ["Unfinished pages", m.unfinishedRequests],
            ["Observed preference hits", m.sessionHits],
            ["Observed preference misses", m.sessionMisses],
            ["Lost local rows", m.lostLocalSessions],
            [
              "Mean successful latency",
              sample(m.meanSuccessfulLatencyMs, "success"),
            ],
            [
              "Maximum successful latency",
              sample(m.maxSuccessfulLatencyMs, "success"),
            ],
            [
              "Mean failure duration",
              sample(m.meanFailureDurationMs, "failure"),
            ],
            [
              "Maximum failure duration",
              sample(m.maxFailureDurationMs, "failure"),
            ],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="scaling-muted">
          Latency samples include successful pages only. A fast missing
          preference is a failed page. Hits describe lookup observations and can
          include a read whose page already failed.
        </p>
        <details>
          <summary>Failure populations and application occupancy</summary>
          <dl className="scaling-metrics">
            {Object.entries(m.failures).map(([label, value]) => (
              <div key={label}>
                <dt>{label.replaceAll(/([A-Z])/g, " $1")}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="scaling-node-grid">
            {m.nodes.map((node) => (
              <article className="scaling-state-card" key={node.id}>
                <h4>Node {node.id} · whole run</h4>
                <dl>
                  {[
                    ["Peak waiting", node.peakQueue],
                    ["App work (worker-ms)", node.appWorkMs],
                    ["Occupied worker-ms", node.occupiedWorkerMs],
                    ["Idle worker-ms", node.idleWorkerMs],
                    ["UP worker-ms", node.upWorkerMs],
                    ["DOWN worker-ms", node.downWorkerMs],
                  ].map(([label, value]) => (
                    <div key={String(label)}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
          <p className="scaling-muted">
            Occupancy uses the returned trace interval. DOWN time is unavailable
            capacity; occupied worker time includes waiting for reads. These are
            modeled worker-ms, not measured CPU.
          </p>
        </details>
        {m.store && (
          <details>
            <summary>Whole-run store accounting</summary>
            <dl className="scaling-metrics">
              {[
                ["Offered reads", m.store.offeredReads],
                ["Admitted reads", m.store.admittedReads],
                ["Completed reads", m.store.completedReads],
                ["Failed reads", m.store.failedReads],
                ["Refused unavailable", m.store.refusedUnavailable],
                ["Refused full", m.store.refusedFull],
                ["Found reads", m.store.foundReads],
                ["Missing reads", m.store.missingReads],
                ["Peak running reads", m.store.peakRunning],
                ["Peak waiting reads", m.store.peakQueue],
                ["Ever orphaned by node loss", m.store.readsOrphanedByNodeLoss],
                ["Read worker-ms", m.store.readWorkerMs],
                ["Idle store worker-ms", m.store.idleWorkerMs],
                ["UP store worker-ms", m.store.upWorkerMs],
                ["DOWN store worker-ms", m.store.downWorkerMs],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p className="scaling-muted">
              Ever-orphaned reads count history; outstanding orphan reads in a
              snapshot count queued or running work at that moment.
            </p>
          </details>
        )}
        <details>
          <summary>
            Whole-run per-request outcomes ({result.outcomes.length})
          </summary>
          <div className="scaling-request-grid">
            {result.outcomes.map((outcome) => (
              <article
                className="scaling-state-card"
                key={outcome.requestId}
                aria-label={`Outcome ${outcome.requestId}`}
              >
                <h4>
                  {outcome.requestId} · {words(outcome.outcome)}
                </h4>
                <dl>
                  {[
                    ["Node", outcome.nodeId ?? "None"],
                    ["Reason", outcome.reason ? words(outcome.reason) : "None"],
                    [
                      outcome.outcome === "SUCCESS"
                        ? "Successful latency"
                        : "Failure duration",
                      `${outcome.durationMs} ms`,
                    ],
                    ["Finished", `${outcome.finishedAtMs} ms`],
                    [
                      "Web / store queue wait",
                      `${outcome.webQueueWaitMs} / ${outcome.storeQueueWaitMs} ms`,
                    ],
                    ["App work", `${outcome.appWorkMs} ms`],
                    ["Resolved theme", outcome.resolvedTheme ?? "Not known"],
                    [
                      "Returned theme",
                      outcome.returnedTheme ?? "No successful page",
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </details>
        <p className="scaling-boundary">
          Explain to a teammate: which node accepted the request, where its
          preference lived, and which queue or failure shaped the page outcome.
          Then change one assumption and predict whether another node can
          answer.
        </p>
      </section>
      <details className="scaling-assumptions">
        <summary>Assumptions and limits of the scaling model</summary>
        <ul>
          {result.assumptions.map((assumption) => (
            <li key={assumption}>{assumption}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
