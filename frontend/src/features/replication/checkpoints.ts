import type { GuidedCheckpoint, ReplicationEvent } from "../../api/types";

/** Select exactly one actual Java event by its unique authored action ID and kind. */
export function resolveReplicationCheckpoint(
  events: readonly ReplicationEvent[],
  target: GuidedCheckpoint["target"],
): number {
  const actionId = (target as { actionId?: unknown }).actionId;
  if (typeof actionId !== "string" || target.occurrence !== 1) return -1;
  const matches = events
    .map((event, index) => ({ event, index }))
    .filter(
      ({ event }) => event.actionId === actionId && event.kind === target.kind,
    );
  return matches.length === 1 ? matches[0]!.index : -1;
}
