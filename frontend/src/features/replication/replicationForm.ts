import type {
  ReplicationAction,
  ReplicationInput,
  ReplicationLimits,
} from "../../api/types";

export type ReplicationKind = ReplicationAction["kind"];
export type ReplicationPolicy = ReplicationInput["ackPolicy"];
export type ReplicationTarget = "LEADER" | "REPLICA";

export const replicationKinds: readonly ReplicationKind[] = [
  "WRITE",
  "TRANSFER",
  "APPLY",
  "READ",
  "LOSE_LEADER",
  "LOSE_REPLICA",
  "PROMOTE",
];
export const replicationPolicies: readonly ReplicationPolicy[] = [
  "LOCAL",
  "REPLICA_RECEIVED",
  "REPLICA_APPLIED",
];
export const kindLabels: Record<ReplicationKind, string> = {
  WRITE: "Write a value",
  TRANSFER: "Copy prefix to follower",
  APPLY: "Apply received prefix",
  READ: "Read a node",
  LOSE_LEADER: "Lose original leader",
  LOSE_REPLICA: "Lose follower",
  PROMOTE: "Promote follower",
};
export const policyLabels: Record<ReplicationPolicy, string> = {
  LOCAL: "LOCAL — answer when the leader accepts",
  REPLICA_RECEIVED: "REPLICA_RECEIVED — answer when the follower receives",
  REPLICA_APPLIED: "REPLICA_APPLIED — answer when the follower applies",
};

/** Text fields preserve partial learner edits; parsing never changes an invalid draft. */
export interface ReplicationActionRow {
  key: number;
  id: string;
  timeMs: string;
  kind: ReplicationKind;
  writeId: string;
  value: string;
  throughWriteId: string;
  target: ReplicationTarget;
}
export interface ReplicationForm {
  ackPolicy: ReplicationPolicy;
  initialValue: string;
  actions: ReplicationActionRow[];
}

const identifier = /^[a-z][a-z0-9-]{0,31}$/;
let nextKey = 1;
export const newRowKey = () => nextKey++;

export function toReplicationForm(input: ReplicationInput): ReplicationForm {
  return {
    ackPolicy: input.ackPolicy,
    initialValue: String(input.initialValue),
    actions: input.actions.map((action) => ({
      key: newRowKey(),
      id: action.id,
      timeMs: String(action.timeMs),
      kind: action.kind,
      writeId: action.writeId ?? "",
      value: action.value == null ? "" : String(action.value),
      throughWriteId: action.throughWriteId ?? "",
      target: action.target ?? "REPLICA",
    })),
  };
}

export function blankAction(
  form: ReplicationForm,
  kind: ReplicationKind = "READ",
): ReplicationActionRow {
  const last = form.actions.at(-1);
  const used = new Set(form.actions.map((action) => action.id));
  let index = form.actions.length + 1;
  while (used.has(`action-${index}`)) index++;
  return {
    key: newRowKey(),
    id: `action-${index}`,
    timeMs: last?.timeMs ?? "0",
    kind,
    writeId: "",
    value: "",
    throughWriteId: "",
    target: "REPLICA",
  };
}

function integer(text: string, maximum: number): number | null {
  if (!/^\d{1,6}$/.test(text.trim())) return null;
  const value = Number(text.trim());
  return value <= maximum ? value : null;
}

/** Syntactic and reference checks before submission. Java remains the authority. */
export function parseReplicationForm(
  form: ReplicationForm,
  limits: ReplicationLimits,
): { input?: ReplicationInput; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const initialValue = integer(form.initialValue, limits.maxValue);
  if (initialValue === null)
    errors.initialValue = `Use a whole number from 0 to ${limits.maxValue}.`;
  if (
    form.actions.length < limits.minActions ||
    form.actions.length > limits.maxActions
  )
    errors.actions = `Use ${limits.minActions}–${limits.maxActions} actions.`;
  const writes = form.actions.filter((action) => action.kind === "WRITE");
  if (writes.length > limits.maxWrites)
    errors.actions = `Use at most ${limits.maxWrites} write actions.`;
  const writeIds = new Set(writes.map((action) => action.writeId.trim()));
  const actionIds = new Set<string>();
  const seenWrites = new Set<string>();
  let previous = 0;
  const actions: ReplicationAction[] = [];
  form.actions.forEach((row, index) => {
    const at = (field: string) => `actions.${index}.${field}`;
    const id = row.id.trim();
    if (!identifier.test(id))
      errors[at("id")] =
        "Start with a lowercase letter; use lowercase letters, digits or hyphens (max 32).";
    else if (actionIds.has(id)) errors[at("id")] = "Action IDs must be unique.";
    actionIds.add(id);
    const timeMs = integer(row.timeMs, limits.maxTimeMs);
    if (timeMs === null)
      errors[at("timeMs")] =
        `Use a whole number from 0 to ${limits.maxTimeMs}.`;
    else if (timeMs < previous)
      errors[at("timeMs")] =
        "Times must not decrease; equal times run in list order.";
    if (timeMs !== null) previous = Math.max(previous, timeMs);
    const action: ReplicationAction = {
      id,
      timeMs: timeMs ?? 0,
      kind: row.kind,
    };
    if (row.kind === "WRITE") {
      const writeId = row.writeId.trim();
      if (!identifier.test(writeId))
        errors[at("writeId")] =
          "Name the write with a lowercase identifier, such as w2.";
      else if (seenWrites.has(writeId))
        errors[at("writeId")] = "Write IDs must be unique.";
      seenWrites.add(writeId);
      const value = integer(row.value, limits.maxValue);
      if (value === null)
        errors[at("value")] =
          `Use a whole number from 0 to ${limits.maxValue}.`;
      action.writeId = writeId;
      action.value = value ?? 0;
    }
    if (row.kind === "TRANSFER" || row.kind === "APPLY") {
      const through = row.throughWriteId.trim();
      if (!writeIds.has(through))
        errors[at("throughWriteId")] = "Choose a write named in this program.";
      action.throughWriteId = through;
    }
    if (row.kind === "READ") action.target = row.target;
    actions.push(action);
  });
  if (Object.keys(errors).length || initialValue === null) return { errors };
  return {
    errors,
    input: {
      schemaVersion: "1.0",
      modelVersion: "1.0.0",
      ackPolicy: form.ackPolicy,
      initialValue,
      actions,
    },
  };
}
