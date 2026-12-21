import Ajv2020 from "ajv/dist/2020.js";
import inputSchema from "../../../contracts/scaling-state.input.schema.json";
import resultSchema from "../../../contracts/scaling-state.result.schema.json";
import descriptorSchema from "../../../contracts/scaling-state.descriptor.schema.json";
import checkpointsSchema from "../../../contracts/checkpoints.schema.json";
import { scalingCheckpointIdentity } from "./scalingCheckpointContract";
import type {
  GuidedCheckpoint,
  ScalingStateInput,
  ScalingStateResult,
  ScalingStateDescriptor,
  ScalingStateSnapshot,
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
const unique = (values: readonly string[]) =>
  new Set(values).size === values.length;
export class ScalingCompatibilityError extends Error {
  constructor() {
    super(
      "This Scaling & State response is incompatible with this app. Refresh and try again. If this continues, update the frontend and backend together.",
    );
    this.name = "ScalingCompatibilityError";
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
/** Configured Java omits optional nulls. Compare equivalent valid wire inputs without changing behavior. */
function canonicalInput(input: ScalingStateInput): ScalingStateInput {
  const result = structuredClone(input);
  if (result.store == null) delete result.store;
  for (const request of result.requests) {
    if (request.sessionId == null) delete request.sessionId;
    if (request.suppliedTheme == null) delete request.suppliedTheme;
  }
  return result;
}
function inputReferences(input: ScalingStateInput): boolean {
  const nodes = new Set(input.nodes.map((node) => node.id));
  return (
    unique(input.nodes.map((node) => node.id)) &&
    unique(input.initialSessions.map((row) => row.id)) &&
    unique(input.requests.map((request) => request.id)) &&
    unique(input.nodeFailures.map((failure) => failure.id)) &&
    unique(input.nodeFailures.map((failure) => failure.nodeId)) &&
    unique(input.storeOutages.map((outage) => outage.id)) &&
    input.initialSessions.every((row) =>
      input.placement === "EXTERNAL"
        ? row.ownerId === "session-store"
        : nodes.has(row.ownerId),
    ) &&
    input.requests.every(
      (request, index) =>
        index === 0 ||
        request.arrivalTimeMs >= input.requests[index - 1]!.arrivalTimeMs,
    ) &&
    input.nodeFailures.every(
      (failure) =>
        nodes.has(failure.nodeId) && failure.failAtMs < failure.recoverAtMs,
    ) &&
    input.storeOutages.every(
      (outage, index) =>
        outage.downAtMs < outage.upAtMs &&
        (index === 0 ||
          outage.downAtMs > input.storeOutages[index - 1]!.upAtMs),
    )
  );
}
export function assertScalingInput(body: unknown): void {
  if (!validInput(body))
    throw new Error(
      `Check the scaling input: ${validInput.errors?.[0]?.instancePath || "/"} ${validInput.errors?.[0]?.message || "invalid fields"}.`,
    );
  if (!inputReferences(body as ScalingStateInput))
    throw new Error(
      "Use unique IDs, known preference owners and failure nodes, chronological arrivals, and positive, separated failure intervals. Missing session keys are valid lookup misses.",
    );
}
export function assertScalingDescriptor(body: unknown): void {
  if (!validDescriptor(body)) throw new ScalingCompatibilityError();
  const descriptor = body as ScalingStateDescriptor;
  if (
    !unique(descriptor.presets.map((preset) => preset.id)) ||
    !descriptor.presets.some(
      (preset) => preset.id === descriptor.defaultPresetId,
    ) ||
    !descriptor.presets.every((preset) => inputReferences(preset.input))
  )
    throw new ScalingCompatibilityError();
}
/** Check authored target capabilities and configured identities; Java verifies actual target evidence. */
export function assertScalingCheckpoints(
  body: unknown,
  descriptor: ScalingStateDescriptor,
): void {
  if (!validCheckpoints(body)) throw new ScalingCompatibilityError();
  const checkpoints = body as GuidedCheckpoint[];
  if (
    !unique(checkpoints.map((checkpoint) => checkpoint.id)) ||
    !checkpoints.every((checkpoint) => {
      const identity = scalingCheckpointIdentity(checkpoint.target);
      const preset = descriptor.presets.find(
        (preset) => preset.id === checkpoint.presetId,
      );
      if (checkpoint.simulationId !== "scaling-state" || !identity || !preset)
        return false;
      if (identity.selector === "requestId")
        return preset.input.requests.some(
          (request) => request.id === identity.id,
        );
      return identity.kind.startsWith("NODE_")
        ? preset.input.nodeFailures.some(
            (failure) => failure.id === identity.id,
          )
        : preset.input.storeOutages.some((outage) => outage.id === identity.id);
    })
  )
    throw new ScalingCompatibilityError();
}
/** Inspect references and current ownership in returned evidence; no routing, scheduler or metric engine. */
function stateReferences(
  state: ScalingStateSnapshot,
  input: ScalingStateInput,
): boolean {
  if (
    state.nodes.length !== input.nodes.length ||
    state.requests.length !== input.requests.length
  )
    return false;
  const nodes = new Map(state.nodes.map((node) => [node.id, node]));
  const requests = new Map(
    state.requests.map((request) => [request.id, request]),
  );
  const rows = new Map(input.initialSessions.map((row) => [row.id, row]));
  const sessionIds = new Set(
    input.requests.flatMap((request) => request.sessionId ?? []),
  );
  const reads = new Map(
    state.store?.reads.map((read) => [read.id, read]) ?? [],
  );
  const webOwners: string[] = [],
    readOwners: string[] = [];
  if (
    state.requests.some(
      (request, index) =>
        request.id !== input.requests[index]!.id ||
        request.arrivalTimeMs !== input.requests[index]!.arrivalTimeMs,
    )
  )
    return false;
  for (const [index, node] of state.nodes.entries()) {
    const config = input.nodes[index]!;
    if (
      node.id !== config.id ||
      node.workers.length !== config.workers ||
      node.queuedRequestIds.length > config.queueCapacity ||
      !unique(node.localSessions.map((row) => row.id))
    )
      return false;
    if (
      !node.localSessions.every(
        (row) => row.ownerId === node.id && same(rows.get(row.id), row),
      )
    )
      return false;
    for (const [slot, worker] of node.workers.entries()) {
      if (worker.id !== `${node.id}-worker-${slot + 1}`) return false;
      if (worker.requestId !== undefined) {
        const request = requests.get(worker.requestId);
        const phases = {
          READY: "STARTING",
          WAITING_FOR_STORE: "WAITING_FOR_STORE",
          READ_RESPONSE_READY: "READ_RESPONSE_READY",
          APP_WORK: "APP_WORK",
        } as const;
        if (
          !request ||
          request.nodeId !== node.id ||
          request.workerId !== worker.id ||
          !(request.phase in phases) ||
          phases[request.phase as keyof typeof phases] !== worker.phase ||
          !node.available
        )
          return false;
        webOwners.push(request.id);
      }
    }
    for (const id of node.queuedRequestIds) {
      const request = requests.get(id);
      if (
        !request ||
        request.phase !== "WEB_QUEUED" ||
        request.nodeId !== node.id ||
        !node.available
      )
        return false;
      webOwners.push(id);
    }
  }
  if (
    !unique(webOwners) ||
    !unique(state.bindings.map((binding) => binding.sessionId)) ||
    (input.routing === "ROUND_ROBIN" && state.bindings.length > 0) ||
    !state.bindings.every(
      (binding) =>
        nodes.has(binding.nodeId) && sessionIds.has(binding.sessionId),
    )
  )
    return false;
  if ((input.placement === "EXTERNAL") !== (state.store !== undefined))
    return false;
  if (state.store) {
    const store = state.store,
      config = input.store;
    if (
      !config ||
      store.workers.length !== config.workers ||
      store.queuedReadIds.length > config.queueCapacity ||
      !same(store.sessions, input.initialSessions) ||
      reads.size !== store.reads.length
    )
      return false;
    for (const [slot, worker] of store.workers.entries()) {
      if (worker.id !== `store-worker-${slot + 1}`) return false;
      if (worker.readId !== undefined) {
        if (reads.get(worker.readId)?.phase !== "RUNNING" || !store.available)
          return false;
        readOwners.push(worker.readId);
      }
    }
    for (const id of store.queuedReadIds) {
      if (reads.get(id)?.phase !== "QUEUED" || !store.available) return false;
      readOwners.push(id);
    }
    if (!unique(readOwners)) return false;
    for (const read of store.reads) {
      const request = requests.get(read.requestId),
        configured = input.requests.find((item) => item.id === read.requestId);
      const active = read.phase === "QUEUED" || read.phase === "RUNNING";
      if (
        !request ||
        !configured ||
        read.id !== `${read.requestId}-read` ||
        read.nodeId !== request.nodeId ||
        read.sessionId !== configured.sessionId ||
        active !== readOwners.includes(read.id)
      )
        return false;
      if (
        read.callerWaiting !==
        (active &&
          request.phase === "WAITING_FOR_STORE" &&
          request.readId === read.id)
      )
        return false;
      if (
        read.everOrphanedByNodeLoss &&
        (request.phase !== "FAILED" || request.reason !== "NODE_LOST")
      )
        return false;
      if (active && !read.callerWaiting && !read.everOrphanedByNodeLoss)
        return false;
    }
  }
  return state.requests.every((request) => {
    if (request.nodeId !== undefined && !nodes.has(request.nodeId))
      return false;
    if (
      request.workerId !== undefined &&
      !nodes
        .get(request.nodeId ?? "")
        ?.workers.some((worker) => worker.id === request.workerId)
    )
      return false;
    if (
      request.readId !== undefined &&
      reads.get(request.readId)?.requestId !== request.id
    )
      return false;
    return (
      ![
        "WEB_QUEUED",
        "WAITING_FOR_STORE",
        "READ_RESPONSE_READY",
        "APP_WORK",
      ].includes(request.phase) || webOwners.includes(request.id)
    );
  });
}
export function assertScalingResult(
  body: unknown,
  submitted?: ScalingStateInput,
): void {
  if (!validResult(body)) throw new ScalingCompatibilityError();
  const result = body as ScalingStateResult,
    input = result.input;
  if (
    !inputReferences(input) ||
    (submitted && !same(canonicalInput(input), canonicalInput(submitted)))
  )
    throw new ScalingCompatibilityError();
  const states = [
    result.initialState,
    ...result.events.map((event) => event.postState),
    result.finalState,
  ];
  const nodeIds = new Set(input.nodes.map((node) => node.id));
  const requestIds = new Set(input.requests.map((request) => request.id));
  if (
    result.initialState.timeMs !== 0 ||
    result.initialState.requests.some(
      (request) => request.phase !== "NOT_ARRIVED",
    ) ||
    !states.every((state) => stateReferences(state, input))
  )
    throw new ScalingCompatibilityError();
  if (
    !same(result.finalState, result.events.at(-1)?.postState) ||
    result.metrics.finalTraceTimeMs !== result.finalState.timeMs ||
    result.metrics.nodes.length !== input.nodes.length ||
    result.metrics.nodes.some(
      (node, index) => node.id !== input.nodes[index]!.id,
    )
  )
    throw new ScalingCompatibilityError();
  if (
    result.outcomes.length !== input.requests.length ||
    result.outcomes.some((outcome, index) => {
      const request = result.finalState.requests[index]!;
      return (
        outcome.requestId !== request.id ||
        outcome.nodeId !== request.nodeId ||
        outcome.reason !== request.reason ||
        outcome.finishedAtMs !== request.finishedAtMs ||
        outcome.resolvedTheme !== request.resolvedTheme ||
        outcome.returnedTheme !== request.returnedTheme ||
        outcome.outcome !==
          (request.phase === "SUCCEEDED" ? "SUCCESS" : "FAILED")
      );
    })
  )
    throw new ScalingCompatibilityError();
  if (
    !result.events.every((event, index) => {
      const state = event.postState;
      if (
        event.sequence !== index + 1 ||
        event.timeMs !== state.timeMs ||
        event.timeMs > result.finalState.timeMs ||
        (index > 0 && event.timeMs < result.events[index - 1]!.timeMs)
      )
        return false;
      if (event.requestId !== undefined && !requestIds.has(event.requestId))
        return false;
      if (
        event.nodeId !== undefined &&
        event.nodeId !== "session-store" &&
        !nodeIds.has(event.nodeId)
      )
        return false;
      if (event.workerId !== undefined) {
        const workers =
          event.nodeId === "session-store"
            ? state.store?.workers
            : state.nodes.find((node) => node.id === event.nodeId)?.workers;
        if (!workers?.some((worker) => worker.id === event.workerId))
          return false;
      }
      if (
        event.readId !== undefined &&
        !state.store?.reads.some(
          (read) =>
            read.id === event.readId && read.requestId === event.requestId,
        )
      )
        return false;
      if (
        !event.affectedRequestIds?.every((id) => requestIds.has(id)) &&
        event.affectedRequestIds !== undefined
      )
        return false;
      if (
        !event.affectedReadIds?.every((id) =>
          state.store?.reads.some((read) => read.id === id),
        ) &&
        event.affectedReadIds !== undefined
      )
        return false;
      if (
        !event.erasedSessionIds?.every((id) =>
          input.initialSessions.some((row) => row.id === id),
        ) &&
        event.erasedSessionIds !== undefined
      )
        return false;
      return true;
    })
  )
    throw new ScalingCompatibilityError();
}
