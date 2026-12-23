import { api } from "../../api/client";
import type { GuidedCheckpoint, ReplicationDescriptor } from "../../api/types";
import { GuidedSimulation } from "../learning/GuidedSimulation";
import { SnapshotView } from "./ReplicationResults";
import { resolveReplicationCheckpoint } from "./checkpoints";
import "./ReplicationExperience.css";

export function ReplicationGuided({
  checkpoints,
  descriptor,
  contentVersion,
}: {
  checkpoints: GuidedCheckpoint[];
  descriptor: ReplicationDescriptor;
  contentVersion: string;
}) {
  return (
    <GuidedSimulation
      checkpoints={checkpoints}
      presets={descriptor.presets}
      topicId="replication"
      topicTitle="Replication"
      contentVersion={contentVersion}
      modelVersion={descriptor.modelVersion}
      execute={api.runReplication}
      resolveTarget={(result, target) =>
        resolveReplicationCheckpoint(result.events, target)
      }
      renderEvidence={(run, position) => {
        const event = run.result.events[position]!;
        return (
          <section
            className="replication-results"
            aria-label="Java replication evidence at this checkpoint"
          >
            <p className="eyebrow">
              Model {run.result.modelVersion} · Virtual time
            </p>
            <h3>Java evidence at this checkpoint</h3>
            <p className="replication-muted">
              Only this selected action and its whole post-state are shown.
              Later actions and whole-run totals are outside this evidence.
            </p>
            <div className="replication-event">
              <p className="eyebrow">
                Action {event.sequence} · {event.timeMs} ms · {event.kind} ·{" "}
                {event.outcome.replace("_", " ").toLowerCase()}
              </p>
              <h4>{event.actionId}</h4>
              <p>{event.explanation}</p>
              {event.newlyAcknowledgedWriteIds.length > 0 && (
                <p>
                  Newly acknowledged:{" "}
                  {event.newlyAcknowledgedWriteIds.join(", ")}
                </p>
              )}
              {event.newlyUncertainWriteIds.length > 0 && (
                <p>
                  Newly uncertain: {event.newlyUncertainWriteIds.join(", ")}
                </p>
              )}
            </div>
            <SnapshotView state={event.postState} />
            <p className="replication-boundary">
              A caller's response, each copy's received and applied prefixes and
              missing-on-promotion evidence are separate facts.
            </p>
          </section>
        );
      }}
    />
  );
}
