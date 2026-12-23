import { useEffect, useRef, useState } from "react";
import { api } from "../../api/client";
import type { ReplicationDescriptor, ReplicationResult } from "../../api/types";
import { ReplicationControls } from "./ReplicationControls";
import { ReplicationResults } from "./ReplicationResults";
import {
  parseReplicationForm,
  toReplicationForm,
  type ReplicationForm,
} from "./replicationForm";
import "./ReplicationExperience.css";

const comparable = (form: ReplicationForm) =>
  JSON.stringify({
    ...form,
    // Row keys only stabilize React rendering; they are not part of the program.
    actions: form.actions.map((row) => ({ ...row, key: 0 })),
  });

export function ReplicationPlayground({
  descriptor,
}: {
  descriptor: ReplicationDescriptor;
}) {
  const baseline = descriptor.presets.find(
    (preset) => preset.id === descriptor.defaultPresetId,
  )!;
  const [form, setForm] = useState(() => toReplicationForm(baseline.input));
  const [activePreset, setActivePreset] = useState<string>(baseline.id);
  const [prediction, setPrediction] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [run, setRun] = useState<{
    id: number;
    result: ReplicationResult;
    draft: string;
  } | null>(null);
  const busy = useRef(false),
    generation = useRef(0),
    request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      generation.current++;
      request.current?.abort();
    },
    [],
  );
  function update(next: ReplicationForm) {
    if (busy.current) return;
    setForm(next);
    setActivePreset("");
    setErrors({});
    setError("");
  }
  function selectPreset(id: string) {
    if (busy.current) return;
    const preset = descriptor.presets.find((item) => item.id === id);
    if (!preset) return;
    setForm(toReplicationForm(preset.input));
    setActivePreset(id);
    setErrors({});
    setError("");
  }
  async function simulate() {
    if (busy.current) return;
    const parsed = parseReplicationForm(form, descriptor.limits);
    setErrors(parsed.errors);
    setError("");
    setAnnouncement("");
    if (!parsed.input) {
      setError(
        "Check the highlighted fields. Your input, prediction and previous result have been kept.",
      );
      return;
    }
    const draft = comparable(form),
      owner = generation.current;
    request.current = new AbortController();
    busy.current = true;
    setPending(true);
    setAnnouncement("Running the submitted replication program in Java.");
    try {
      const result = await api.runReplication(
        parsed.input,
        request.current.signal,
      );
      if (owner === generation.current) {
        setRun((previous) => ({ id: (previous?.id ?? 0) + 1, result, draft }));
        setAnnouncement(
          `Experiment complete: ${result.metrics.acknowledgedWrites} of ${result.metrics.authoredWrites} writes acknowledged and ${result.metrics.behindLeaderReads} reads behind the leader. Inspect the returned snapshots.`,
        );
      }
    } catch (cause: unknown) {
      if (owner === generation.current) {
        setAnnouncement("");
        setError(
          cause instanceof Error
            ? cause.message
            : "The Java experiment could not run. Your input is still here; try again.",
        );
      }
    } finally {
      if (owner === generation.current) {
        busy.current = false;
        setPending(false);
      }
    }
  }
  const scenario = descriptor.presets.find(
    (preset) => preset.id === activePreset,
  );
  return (
    <div className="replication-experience">
      <section
        className="replication-prediction"
        aria-label="Predict the replication result"
      >
        <div>
          <p className="eyebrow">Predict · Inspect · Explain</p>
          <h2>The caller heard success. What will a read see?</h2>
          <p>
            {scenario?.question ??
              "You edited the program. Before running it, predict each read's value and each caller's final status."}
          </p>
          <p className="replication-muted">
            One leader, one follower and one small integer value. Every action
            and time is authored; the Java model returns each snapshot.
          </p>
        </div>
        <label className="replication-prediction-field">
          <span>Your replication prediction (optional)</span>
          <textarea
            rows={3}
            maxLength={4000}
            value={prediction}
            onChange={(event) => setPrediction(event.target.value)}
            placeholder="I expect… because…"
          />
          <small>Kept on this page. Use Practice to save an explanation.</small>
        </label>
      </section>
      {error && (
        <div className="replication-run-error" role="alert">
          <p>{error}</p>
          {run && (
            <p>
              The previous submitted run remains visible. This attempt produced
              no new result.
            </p>
          )}
          <p>
            Select Run replication experiment to retry explicitly after
            correcting any input.
          </p>
        </div>
      )}
      <p className="sr-only" role="status" aria-atomic="true">
        {announcement}
      </p>
      <div className="replication-workbench">
        <ReplicationControls
          descriptor={descriptor}
          form={form}
          errors={errors}
          pending={pending}
          activePreset={activePreset}
          update={update}
          selectPreset={selectPreset}
          run={() => void simulate()}
        />
        {run ? (
          <ReplicationResults
            key={run.id}
            result={run.result}
            pending={pending}
            stale={run.draft !== comparable(form)}
          />
        ) : (
          <section
            className="replication-empty"
            aria-label="No replication simulation yet"
          >
            <p className="eyebrow">Start with local acknowledgment</p>
            <h2>Does a follower read see an acknowledged write?</h2>
            <p>
              {pending
                ? "Running the submitted program in Java. No result has been received yet."
                : "Run the default preset, then step through each snapshot. Compare the caller's status with each node's applied prefix."}
            </p>
            <ol>
              <li>
                <strong>Predict:</strong> which value does each read return?
              </li>
              <li>
                <strong>Inspect:</strong> follow the received and applied
                prefixes and each caller.
              </li>
              <li>
                <strong>Explain:</strong> what did the response promise, and
                what survives leader loss?
              </li>
            </ol>
            <p className="replication-boundary">
              These are finite authored examples. No database product, disk
              durability, election, network or production timing is modeled.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
