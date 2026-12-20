import { useId, useLayoutEffect, useRef, useState } from "react";
import type {
  ScalingStateDescriptor,
  ScalingStateSnapshot,
  ScalingEvent,
} from "../../api/types";
import authored from "./scalingAuthoredPaths.json";
import { ScalingStateView } from "./ScalingStateView";
import "./ScalingSnapshots.css";
import "./ScalingDesign.css";

type AuthoredStep = {
  id: string;
  presetId: string;
  title: string;
  from: string;
  to: string;
  detail: string;
  timeMs: number;
  state: ScalingStateSnapshot;
  target?: {
    requestId?: string;
    scheduleId?: string;
    kind: ScalingEvent["kind"];
    occurrence: number;
  };
  event?: Omit<ScalingEvent, "postState">;
};
type AuthoredPath = {
  id: string;
  title: string;
  summary: string;
  takeaway: string;
  participants: { id: string; title: string }[];
  steps: AuthoredStep[];
};
/** Original curated illustrations. Java checks every complete snapshot against its semantic target. */
export const authoredScalingPaths = authored as AuthoredPath[];
export function ScalingSequenceView({
  descriptor,
}: {
  descriptor: ScalingStateDescriptor;
}) {
  const scope = useId();
  const [pathId, setPathId] = useState(authoredScalingPaths[0]!.id);
  const [position, setPosition] = useState(0);
  const previous = useRef<HTMLButtonElement>(null),
    next = useRef<HTMLButtonElement>(null);
  const moved = useRef<"previous" | "next" | null>(null);
  const path = authoredScalingPaths.find((path) => path.id === pathId)!;
  const step = path.steps[position]!;
  const preset = descriptor.presets.find(
    (preset) => preset.id === step.presetId,
  );
  useLayoutEffect(() => {
    if (moved.current === "next" && next.current?.disabled)
      previous.current?.focus();
    if (moved.current === "previous" && previous.current?.disabled)
      next.current?.focus();
    moved.current = null;
  }, [position]);
  function move(direction: -1 | 1) {
    if (
      document.activeElement ===
      (direction < 0 ? previous.current : next.current)
    )
      moved.current = direction < 0 ? "previous" : "next";
    setPosition((current) =>
      Math.max(0, Math.min(path.steps.length - 1, current + direction)),
    );
  }
  if (!preset)
    return (
      <p role="alert">
        This authored path has no matching scenario in the current scaling
        model. Refresh the module and try again.
      </p>
    );
  const name = (id: string) =>
    path.participants.find((participant) => participant.id === id)!.title;
  return (
    <div className="scaling-design">
      <header>
        <p className="eyebrow">
          Request sequence · State ownership and failure
        </p>
        <h2>Trace the preference before explaining the page</h2>
        <p>
          Follow a shared lookup, a lost local owner, then compare app-node and
          store failures. Each selected state comes from its named Java
          scenario.
        </p>
        <p className="scaling-design-scope">
          Authored illustrations · Manual selection · No live run or animation
          clock · Independent of Playground inputs and Guided evidence
        </p>
      </header>
      <fieldset className="scaling-path-choice">
        <legend>Choose an authored scaling path</legend>
        {authoredScalingPaths.map((path) => (
          <label key={path.id}>
            <input
              type="radio"
              name={`${scope}-path`}
              checked={path.id === pathId}
              onChange={() => {
                setPathId(path.id);
                setPosition(0);
              }}
            />
            <span>{path.title}</span>
          </label>
        ))}
      </fieldset>
      <section
        className="scaling-design-card"
        aria-label="Selected scaling path step"
      >
        <p className="eyebrow">
          Snapshot {position + 1} of {path.steps.length} · {step.id}
        </p>
        <h3>{step.title}</h3>
        <div className="scaling-participants" aria-label="Path participants">
          {path.participants.map((participant) => (
            <span
              key={participant.id}
              data-active={
                participant.id === step.from ||
                participant.id === step.to ||
                undefined
              }
            >
              {participant.title}
            </span>
          ))}
        </div>
        <p className="scaling-path-edge">
          {name(step.from)} → {name(step.to)}
        </p>
        <p>{step.detail}</p>
        <p className="scaling-design-scope">
          Scenario: {preset.title} · {step.presetId} ·{" "}
          {step.target
            ? `${step.target.kind} · ${step.target.requestId ? `request ${step.target.requestId}` : `whole fault ${step.target.scheduleId}`}`
            : "Initial state before any arrival"}
        </p>
        <div className="scaling-path-controls">
          <button
            ref={previous}
            type="button"
            disabled={!position}
            onClick={() => move(-1)}
          >
            Previous scaling path step
          </button>
          <button
            ref={next}
            type="button"
            disabled={position === path.steps.length - 1}
            onClick={() => move(1)}
          >
            Next scaling path step
          </button>
          <button type="button" onClick={() => setPosition(0)}>
            Reset scaling path
          </button>
        </div>
        <p role="status" className="scaling-design-scope">
          Selected authored snapshot {position + 1} of {path.steps.length} at{" "}
          {step.timeMs} ms.
        </p>
        <ScalingStateView
          input={preset.input}
          state={step.state}
          selectedEvent={
            step.event ? { ...step.event, postState: step.state } : undefined
          }
        />
      </section>
      <section
        className="scaling-design-card"
        aria-label="Authored scaling path explanation"
      >
        <h3>{path.title}</h3>
        <p>{path.summary}</p>
        <p className="scaling-design-takeaway">{path.takeaway}</p>
        <p className="scaling-design-scope">
          Snapshots are selected evidence, not a full trace. Equal-time local
          steps stay distinct. No actual network, authentication, physical
          persistence or replicated store is modeled.
        </p>
      </section>
      <details className="scaling-full-sequence">
        <summary>Full scaling text sequence</summary>
        <section aria-label="Authored scaling sequence">
          <h3>Every authored step in order</h3>
          <ol>
            {path.steps.map((entry, index) => (
              <li
                key={entry.id}
                aria-current={position === index ? "step" : undefined}
              >
                <p className="eyebrow">
                  {entry.id} · {entry.timeMs} ms · {entry.presetId}
                </p>
                <h4>{entry.title}</h4>
                <p>
                  {name(entry.from)} → {name(entry.to)}. {entry.detail}
                </p>
                <p className="scaling-design-scope">
                  {entry.target
                    ? `${entry.target.kind} · ${entry.target.requestId ?? entry.target.scheduleId}`
                    : "Initial state"}
                </p>
                <button
                  type="button"
                  onClick={() => setPosition(index)}
                  aria-label={`Inspect scaling snapshot ${entry.id}`}
                >
                  Inspect this complete state
                </button>
              </li>
            ))}
          </ol>
        </section>
      </details>
    </div>
  );
}
