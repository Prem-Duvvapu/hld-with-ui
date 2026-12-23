import Ajv2020 from "ajv/dist/2020.js";
import inputSchema from "../../../contracts/replication.input.schema.json";
import resultSchema from "../../../contracts/replication.result.schema.json";
import descriptorSchema from "../../../contracts/replication.descriptor.schema.json";
import checkpointsSchema from "../../../contracts/checkpoints.schema.json";
import type {
  GuidedCheckpoint,
  ReplicationDescriptor,
  ReplicationInput,
  ReplicationResult,
} from "./types";

const ajv = new Ajv2020({
  strict: true,
  strictRequired: false,
  allErrors: false,
});
const validInput = ajv.compile(inputSchema);
const validResult = ajv.compile(resultSchema);
const validDescriptor = ajv.compile(descriptorSchema);
const validCheckpoints = ajv.compile(checkpointsSchema);

/** Every checkpoint must name an authored action of its preset with the same kind. */
export function assertReplicationCheckpoints(
  body: unknown,
  descriptor: ReplicationDescriptor,
): void {
  if (!validCheckpoints(body)) throw new ReplicationCompatibilityError();
  const checkpoints = body as GuidedCheckpoint[];
  const ids = checkpoints.map((checkpoint) => checkpoint.id);
  if (
    new Set(ids).size !== ids.length ||
    !checkpoints.every((checkpoint) => {
      const actionId = (checkpoint.target as { actionId?: unknown }).actionId;
      const preset = descriptor.presets.find(
        (item) => item.id === checkpoint.presetId,
      );
      return (
        checkpoint.simulationId === "replication" &&
        typeof actionId === "string" &&
        preset?.input.actions.some(
          (action) =>
            action.id === actionId && action.kind === checkpoint.target.kind,
        ) === true
      );
    })
  )
    throw new ReplicationCompatibilityError();
}

export class ReplicationCompatibilityError extends Error {
  constructor() {
    super(
      "This Replication response is incompatible with this app. Refresh and try again. If this continues, update the frontend and backend together.",
    );
    this.name = "ReplicationCompatibilityError";
  }
}

function same(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (!left || !right || typeof left !== "object" || typeof right !== "object")
    return false;
  if (Array.isArray(left) || Array.isArray(right))
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => same(item, right[index]))
    );
  const a = left as Record<string, unknown>,
    b = right as Record<string, unknown>;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((key) => Object.hasOwn(b, key) && same(a[key], b[key]))
  );
}

/** Configured Java omits null inapplicable fields; compare equivalent wire inputs. */
function canonicalInput(input: ReplicationInput): ReplicationInput {
  const result = structuredClone(input);
  for (const action of result.actions)
    for (const field of [
      "writeId",
      "value",
      "throughWriteId",
      "target",
    ] as const)
      if (action[field] == null) delete action[field];
  return result;
}

/** Reference checks the schema cannot express; Java still validates every run. */
function references(input: ReplicationInput): boolean {
  const ids = input.actions.map((action) => action.id);
  const writes = input.actions.flatMap((action) =>
    action.kind === "WRITE" && action.writeId ? [action.writeId] : [],
  );
  return (
    new Set(ids).size === ids.length &&
    new Set(writes).size === writes.length &&
    input.actions.every(
      (action, index) =>
        index === 0 || action.timeMs >= input.actions[index - 1]!.timeMs,
    ) &&
    input.actions.every(
      (action) =>
        action.throughWriteId == null || writes.includes(action.throughWriteId),
    )
  );
}

export function assertReplicationInput(input: unknown): void {
  if (!validInput(input) || !references(input as ReplicationInput))
    throw new Error(
      "Check the replication input: it does not match the supported bounded program.",
    );
}

export function assertReplicationDescriptor(
  body: unknown,
): asserts body is ReplicationDescriptor {
  if (!validDescriptor(body)) throw new ReplicationCompatibilityError();
  const descriptor = body as ReplicationDescriptor;
  const ids = descriptor.presets.map((preset) => preset.id);
  if (
    new Set(ids).size !== ids.length ||
    !ids.includes(descriptor.defaultPresetId) ||
    descriptor.presets.some((preset) => !references(preset.input))
  )
    throw new ReplicationCompatibilityError();
}

export function assertReplicationResult(
  body: unknown,
  submitted: ReplicationInput,
): asserts body is ReplicationResult {
  if (!validResult(body)) throw new ReplicationCompatibilityError();
  const result = body as ReplicationResult;
  if (
    !same(result.input, canonicalInput(submitted)) ||
    result.events.length !== submitted.actions.length ||
    !same(result.finalState, result.events.at(-1)?.postState) ||
    result.events.some(
      (event, index) =>
        event.sequence !== index + 1 ||
        event.actionId !== submitted.actions[index]!.id ||
        event.kind !== submitted.actions[index]!.kind ||
        event.timeMs !== event.postState.timeMs,
    )
  )
    throw new ReplicationCompatibilityError();
}
