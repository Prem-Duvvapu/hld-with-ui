import { useEffect, useRef, useState } from "react";
import { api } from "../../api/client";
import type {
  ScalingStateDescriptor,
  ScalingStateResult,
} from "../../api/types";
import { ScalingControls } from "./ScalingControls";
import { ScalingResults } from "./ScalingResults";
import {
  toScalingForm,
  parseScalingForm,
  type ScalingForm,
} from "./scalingForm";
import "./ScalingExperience.css";

export function ScalingPlayground({
  descriptor,
}: {
  descriptor: ScalingStateDescriptor;
}) {
  const baseline = descriptor.presets.find(
    (preset) => preset.id === descriptor.defaultPresetId,
  )!;
  const [form, setForm] = useState(() => toScalingForm(baseline.input));
  const [activePreset, setActivePreset] = useState<string>(baseline.id);
  const [prediction, setPrediction] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [run, setRun] = useState<{
    id: number;
    result: ScalingStateResult;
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
  function update(next: ScalingForm) {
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
    setForm(toScalingForm(preset.input));
    setActivePreset(id);
    setErrors({});
    setError("");
  }
  async function simulate() {
    if (busy.current) return;
    const parsed = parseScalingForm(form, descriptor.limits);
    setErrors(parsed.errors);
    setError("");
    setAnnouncement("");
    if (!parsed.input) {
      setError(
        "Check the highlighted fields. Your input, prediction and previous result have been kept.",
      );
      return;
    }
    const draft = JSON.stringify(form),
      owner = generation.current;
    request.current = new AbortController();
    busy.current = true;
    setPending(true);
    setAnnouncement("Running the submitted state-placement workload in Java.");
    try {
      const result = await api.runScalingState(
        parsed.input,
        request.current.signal,
      );
      if (owner === generation.current) {
        setRun((previous) => ({ id: (previous?.id ?? 0) + 1, result, draft }));
        setAnnouncement(
          `Experiment complete: ${result.metrics.succeededRequests} successful pages and ${result.metrics.failedRequests} failed pages. Inspect the returned snapshots.`,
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
    <div className="scaling-experience">
      <section
        className="scaling-prediction"
        aria-label="Predict the scaling result"
      >
        <div>
          <p className="eyebrow">Predict · Inspect · Explain</p>
          <h2>More workers. But where is the state?</h2>
          <p>
            {scenario?.question ??
              "Change one condition. Can the selected node get the preference it needs, and what work will wait?"}
          </p>
          <p className="scaling-muted">
            Follow six page requests using a harmless theme preference. Add
            capacity, change where the preference lives, then inspect a failure
            before choosing a design.
          </p>
        </div>
        <label className="scaling-prediction-field">
          <span>Your scaling prediction (optional)</span>
          <textarea
            aria-label="Your scaling prediction (optional)"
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
        <div className="scaling-run-error" role="alert">
          <p>{error}</p>
          {run && (
            <p>
              The previous submitted run remains visible. This attempt produced
              no new result.
            </p>
          )}
          <p>
            Select Run scaling and state experiment to retry explicitly after
            correcting any input.
          </p>
        </div>
      )}
      <p className="sr-only" role="status" aria-atomic="true">
        {announcement}
      </p>
      <div className="scaling-workbench">
        <ScalingControls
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
          <ScalingResults
            key={run.id}
            result={run.result}
            pending={pending}
            stale={run.draft !== JSON.stringify(form)}
          />
        ) : (
          <section
            className="scaling-empty"
            aria-label="No scaling simulation yet"
          >
            <p className="eyebrow">Start with one application node</p>
            <h2>When does the sixth page finish?</h2>
            <p>
              {pending
                ? "Running the submitted workload in Java. No result has been received yet."
                : "Run the baseline, then select Two nodes, complete requests. Keep the same six arrivals and app duration to compare useful capacity."}
            </p>
            <ol>
              <li>
                <strong>Predict:</strong> where does a request find its
                preference?
              </li>
              <li>
                <strong>Inspect:</strong> follow its assignment, waiting and
                returned theme.
              </li>
              <li>
                <strong>Explain:</strong> name the first constrained resource
                and one failure.
              </li>
            </ol>
            <p className="scaling-boundary">
              These are finite virtual examples. No real authentication, session
              library, network, database, replication or production sizing
              guarantee is modeled.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
