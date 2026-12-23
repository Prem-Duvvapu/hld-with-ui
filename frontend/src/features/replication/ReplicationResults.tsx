import { useState } from "react";
import type {
  ReplicationEntry,
  ReplicationNodeState,
  ReplicationResult,
  ReplicationSnapshot,
} from "../../api/types";

const statusText: Record<string, string> = {
  NOT_STARTED: "Not started",
  REJECTED: "Rejected — no leader accepted it",
  WAITING: "Waiting for its acknowledgment condition",
  ACKNOWLEDGED: "Acknowledged",
  UNCERTAIN: "Uncertain — accepting leader lost before an answer",
};
const freshnessText: Record<string, string> = {
  CURRENT_LEADER_PREFIX: "matches the active leader's applied prefix",
  BEHIND_LEADER_PREFIX: "behind the active leader's applied prefix",
  NO_LEADER_REFERENCE: "no active leader to compare with",
  UNAVAILABLE: "node unavailable; no value returned",
};

function Prefix({
  label,
  entries,
}: {
  label: string;
  entries: readonly ReplicationEntry[];
}) {
  return (
    <div className="replication-prefix">
      <span className="replication-prefix-label">{label}</span>
      {entries.length ? (
        <ol aria-label={label}>
          {entries.map((entry) => (
            <li key={`${entry.epoch}-${entry.position}`}>
              <strong>{entry.writeId}</strong> = {entry.value}
              <small>
                {" "}
                epoch {entry.epoch} · position {entry.position}
              </small>
            </li>
          ))}
        </ol>
      ) : (
        <p className="replication-muted">empty</p>
      )}
    </div>
  );
}

function NodeCard({
  title,
  node,
  active,
}: {
  title: string;
  node: ReplicationNodeState;
  active: boolean;
}) {
  return (
    <article
      className={`replication-node${node.available ? "" : " is-lost"}`}
      aria-label={title}
    >
      <h4>
        {title}
        <span className="replication-badges">
          {active && <span className="replication-badge">active leader</span>}
          {!node.available && (
            <span className="replication-badge is-lost">lost</span>
          )}
        </span>
      </h4>
      <p>
        Visible value: <strong>{node.visibleValue}</strong>
        {!node.available && " (offline history; cannot serve reads)"}
      </p>
      <Prefix label="Received prefix" entries={node.received} />
      <Prefix label="Applied prefix (what reads see)" entries={node.applied} />
    </article>
  );
}

export function SnapshotView({ state }: { state: ReplicationSnapshot }) {
  return (
    <div className="replication-snapshot">
      <p className="replication-snapshot-meta">
        Time {state.timeMs} ms · epoch {state.epoch} ·{" "}
        {state.activeLeader
          ? `active leader: ${state.activeLeader === "LEADER" ? "original leader" : "promoted follower"}`
          : "no active leader"}
        {state.promoted ? " · promotion performed" : ""}
      </p>
      <div className="replication-nodes">
        <NodeCard
          title="Original leader"
          node={state.leader}
          active={state.activeLeader === "LEADER"}
        />
        <NodeCard
          title="Follower"
          node={state.replica}
          active={state.activeLeader === "REPLICA"}
        />
      </div>
      <div className="replication-tables">
        <table>
          <caption>Original callers (separate from copies)</caption>
          <thead>
            <tr>
              <th scope="col">Write</th>
              <th scope="col">Value</th>
              <th scope="col">Caller status</th>
              <th scope="col">Accepted</th>
              <th scope="col">Acknowledged</th>
            </tr>
          </thead>
          <tbody>
            {state.writes.map((write) => (
              <tr key={write.id}>
                <th scope="row">{write.id}</th>
                <td>{write.value}</td>
                <td>{statusText[write.callerStatus] ?? write.callerStatus}</td>
                <td>
                  {write.acceptedAtMs == null
                    ? "—"
                    : `${write.acceptedAtMs} ms on ${write.acceptingNode === "LEADER" ? "original leader" : "promoted follower"}, epoch ${write.epoch}, position ${write.position}`}
                </td>
                <td>
                  {write.acknowledgedAtMs == null
                    ? "—"
                    : `${write.acknowledgedAtMs} ms`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <table>
          <caption>Reads so far</caption>
          <thead>
            <tr>
              <th scope="col">Read</th>
              <th scope="col">Node</th>
              <th scope="col">Value</th>
              <th scope="col">Freshness</th>
            </tr>
          </thead>
          <tbody>
            {state.reads.length ? (
              state.reads.map((read) => (
                <tr key={read.actionId}>
                  <th scope="row">
                    {read.actionId} at {read.timeMs} ms
                  </th>
                  <td>
                    {read.node === "LEADER" ? "Original leader" : "Follower"}
                  </td>
                  <td>{read.value ?? "none"}</td>
                  <td>{freshnessText[read.freshness] ?? read.freshness}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4}>No read has executed yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {state.acknowledgedMissingOnPromotion.length > 0 && (
        <p className="replication-missing" role="note">
          Acknowledged before promotion but absent from the promoted prefix:{" "}
          <strong>{state.acknowledgedMissingOnPromotion.join(", ")}</strong>.
          Their callers still hold success responses.
        </p>
      )}
    </div>
  );
}

export function ReplicationResults({
  result,
  pending,
  stale,
}: {
  result: ReplicationResult;
  pending: boolean;
  stale: boolean;
}) {
  const [step, setStep] = useState(result.events.length);
  const event = step > 0 ? result.events[step - 1] : undefined;
  const state = event ? event.postState : result.initialState;
  const metrics = result.metrics;
  return (
    <section
      className="replication-results"
      aria-label="Java replication result"
      aria-busy={pending}
    >
      {stale && (
        <p className="replication-stale" role="note">
          The inputs changed since this run. These snapshots describe the
          previously submitted program.
        </p>
      )}
      <dl className="replication-metrics" aria-label="Whole-run Java totals">
        <div>
          <dt>Writes acknowledged</dt>
          <dd>
            {metrics.acknowledgedWrites} of {metrics.authoredWrites}
          </dd>
        </div>
        <div>
          <dt>Waiting / uncertain / rejected</dt>
          <dd>
            {metrics.waitingWrites} / {metrics.uncertainWrites} /{" "}
            {metrics.rejectedWrites}
          </dd>
        </div>
        <div>
          <dt>Reads behind the leader</dt>
          <dd>
            {metrics.behindLeaderReads} of {metrics.successfulReads} answered
            reads ({metrics.unavailableReads} unavailable)
          </dd>
        </div>
        <div>
          <dt>Actions executed / unchanged / rejected</dt>
          <dd>
            {metrics.executedActions} / {metrics.noChangeActions} /{" "}
            {metrics.rejectedActions}
          </dd>
        </div>
        <div>
          <dt>Acknowledged but missing on promotion</dt>
          <dd>
            {metrics.acknowledgedMissingOnPromotion.length
              ? metrics.acknowledgedMissingOnPromotion.join(", ")
              : "none"}
          </dd>
        </div>
      </dl>
      <div className="replication-playback">
        <label>
          <span>
            Snapshot {step} of {result.events.length}
          </span>
          <input
            type="range"
            min={0}
            max={result.events.length}
            value={step}
            onChange={(change) => setStep(Number(change.target.value))}
            aria-valuetext={
              event
                ? `After action ${event.sequence}, ${event.actionId}`
                : "Initial state"
            }
          />
        </label>
        <div role="group" aria-label="Step through snapshots">
          <button
            type="button"
            onClick={() => setStep(0)}
            disabled={step === 0}
          >
            Initial
          </button>
          <button
            type="button"
            onClick={() => setStep((value) => Math.max(0, value - 1))}
            disabled={step === 0}
          >
            Previous
          </button>
          <button
            type="button"
            onClick={() =>
              setStep((value) => Math.min(result.events.length, value + 1))
            }
            disabled={step === result.events.length}
          >
            Next
          </button>
          <button
            type="button"
            onClick={() => setStep(result.events.length)}
            disabled={step === result.events.length}
          >
            Final
          </button>
        </div>
      </div>
      <div className="replication-event" aria-live="polite">
        {event ? (
          <>
            <p className="eyebrow">
              Action {event.sequence} · {event.timeMs} ms · {event.kind} ·{" "}
              {event.outcome.replace("_", " ").toLowerCase()}
            </p>
            <h3>{event.actionId}</h3>
            <p>{event.explanation}</p>
            {event.newlyAcknowledgedWriteIds.length > 0 && (
              <p>
                Newly acknowledged:{" "}
                <strong>{event.newlyAcknowledgedWriteIds.join(", ")}</strong>
              </p>
            )}
            {event.newlyUncertainWriteIds.length > 0 && (
              <p>
                Newly uncertain:{" "}
                <strong>{event.newlyUncertainWriteIds.join(", ")}</strong>
              </p>
            )}
          </>
        ) : (
          <>
            <p className="eyebrow">Initial state</p>
            <h3>Before any action</h3>
            <p>
              Both copies hold the initial value and empty prefixes. No caller
              has started.
            </p>
          </>
        )}
      </div>
      <SnapshotView state={state} />
      <details className="replication-assumptions">
        <summary>Model assumptions</summary>
        <ul>
          {result.assumptions.map((assumption) => (
            <li key={assumption}>{assumption}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
