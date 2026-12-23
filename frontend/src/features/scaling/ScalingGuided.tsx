import { api } from "../../api/client";
import type { GuidedCheckpoint, ScalingStateDescriptor } from "../../api/types";
import { GuidedSimulation } from "../learning/GuidedSimulation";
import { resolveScalingCheckpoint } from "./checkpoints";
import { ScalingStateView } from "./ScalingStateView";
import "./ScalingSnapshots.css";

export function ScalingGuided({
  checkpoints,
  descriptor,
  contentVersion,
}: {
  checkpoints: GuidedCheckpoint[];
  descriptor: ScalingStateDescriptor;
  contentVersion: string;
}) {
  return (
    <GuidedSimulation
      checkpoints={checkpoints}
      presets={descriptor.presets}
      topicId="scaling-state"
      topicTitle="Scaling & State"
      contentVersion={contentVersion}
      modelVersion={descriptor.modelVersion}
      execute={api.runScalingState}
      resolveTarget={(result, target) =>
        resolveScalingCheckpoint(result.events, target)
      }
      renderEvidence={(run, position) => {
        const event = run.result.events[position]!;
        return (
          <section
            className="scaling-results"
            aria-label="Java scaling evidence at this checkpoint"
          >
            <p className="eyebrow">
              Model {run.result.modelVersion} · Virtual time
            </p>
            <h3>Java evidence at this checkpoint</h3>
            <p className="scaling-muted">
              Only this selected event and its whole post-state are shown. Later
              events, final outcomes and whole-run metrics are outside this
              evidence.
            </p>
            <section
              className="scaling-event"
              aria-label="Selected scaling checkpoint event"
            >
              <p className="eyebrow">
                Event {event.sequence} · {event.timeMs} ms · {event.kind}
              </p>
              <h4>{event.kind.toLowerCase().replaceAll("_", " ")}</h4>
              <p>{event.explanation}</p>
              {event.requestId && <p>Request {event.requestId}</p>}
              {event.scheduleId && (
                <p>
                  Authored fault {event.scheduleId} ·{" "}
                  {event.nodeId === "session-store"
                    ? "shared store session-store"
                    : `application node ${event.nodeId}`}
                </p>
              )}
              {event.affectedRequestIds && (
                <p>
                  Affected requests:{" "}
                  {event.affectedRequestIds.join(", ") || "None"}
                </p>
              )}
              {event.affectedReadIds && (
                <p>
                  Affected independent reads:{" "}
                  {event.affectedReadIds.join(", ") || "None"}
                </p>
              )}
            </section>
            <ScalingStateView
              state={event.postState}
              input={run.input}
              selectedEvent={event}
            />
            <p className="scaling-boundary">
              A known preference, a returned successful page and retained state
              are separate facts. Scheduled work and future recovery are plans
              until Java observes them.
            </p>
          </section>
        );
      }}
    />
  );
}
