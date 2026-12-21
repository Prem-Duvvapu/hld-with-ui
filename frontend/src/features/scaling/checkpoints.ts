import type { GuidedCheckpoint, ScalingEvent } from "../../api/types";
import { scalingCheckpointIdentity } from "../../api/scalingCheckpointContract";

/** Select exactly one actual Java event by identity and kind; never replay model behavior. */
export function resolveScalingCheckpoint(
  events: readonly ScalingEvent[],
  target: GuidedCheckpoint["target"],
): number {
  const identity = scalingCheckpointIdentity(target);
  if (!identity) return -1;
  const matches = events
    .map((event, index) => ({ event, index }))
    .filter(
      ({ event }) =>
        event.kind === identity.kind &&
        event[identity.selector] === identity.id,
    );
  return matches.length === 1 ? matches[0]!.index : -1;
}
