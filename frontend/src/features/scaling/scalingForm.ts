import type {
  ScalingStateDescriptor,
  ScalingStateInput,
} from "../../api/types";

type Draft<T> = { [K in keyof T]: string } & { uiKey: string };
export type ScalingForm = {
  placement: ScalingStateInput["placement"];
  routing: ScalingStateInput["routing"];
  nodes: Draft<ScalingStateInput["nodes"][number]>[];
  initialSessions: Draft<ScalingStateInput["initialSessions"][number]>[];
  store: { workers: string; queueCapacity: string; readTimeMs: string };
  requests: {
    uiKey: string;
    id: string;
    arrivalTimeMs: string;
    appTimeMs: string;
    sessionId: string;
    suppliedTheme: string;
  }[];
  nodeFailures: Draft<ScalingStateInput["nodeFailures"][number]>[];
  storeOutages: Draft<ScalingStateInput["storeOutages"][number]>[];
};
export const placementLabels = {
  REQUEST_INPUT: "Complete request input",
  NODE_LOCAL: "Node-local preferences",
  EXTERNAL: "External preference store",
};
export const routingLabels = {
  ROUND_ROBIN: "Round robin",
  SESSION_AFFINITY: "Session affinity",
};
export function toScalingForm(input: ScalingStateInput): ScalingForm {
  return {
    placement: input.placement,
    routing: input.routing,
    nodes: input.nodes.map((n, i) => ({
      uiKey: `node-${i}`,
      id: n.id,
      workers: String(n.workers),
      queueCapacity: String(n.queueCapacity),
    })),
    initialSessions: input.initialSessions.map((s, i) => ({
      ...s,
      uiKey: `session-${i}`,
    })),
    store: {
      workers: input.store ? String(input.store.workers) : "1",
      queueCapacity: input.store ? String(input.store.queueCapacity) : "12",
      readTimeMs: input.store ? String(input.store.readTimeMs) : "10",
    },
    requests: input.requests.map((r, i) => ({
      uiKey: `request-${i}`,
      id: r.id,
      arrivalTimeMs: String(r.arrivalTimeMs),
      appTimeMs: String(r.appTimeMs),
      sessionId: r.sessionId ?? "",
      suppliedTheme: r.suppliedTheme ?? "",
    })),
    nodeFailures: input.nodeFailures.map((f, i) => ({
      uiKey: `failure-${i}`,
      id: f.id,
      nodeId: f.nodeId,
      failAtMs: String(f.failAtMs),
      recoverAtMs: String(f.recoverAtMs),
    })),
    storeOutages: input.storeOutages.map((o, i) => ({
      uiKey: `outage-${i}`,
      id: o.id,
      downAtMs: String(o.downAtMs),
      upAtMs: String(o.upAtMs),
    })),
  };
}
/** Validate authored input only; Java owns routing, execution and all outcome metrics. */
export function parseScalingForm(
  form: ScalingForm,
  limits: ScalingStateDescriptor["limits"],
): { input?: ScalingStateInput; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  function integer(value: string, key: string, min: number, max: number) {
    const n = /^[0-9]+$/.test(value) ? Number(value) : NaN;
    if (!Number.isSafeInteger(n) || n < min || n > max)
      errors[key] = `Enter a whole number from ${min} to ${max}.`;
    return n;
  }
  function identifier(value: string, key: string, seen?: Set<string>) {
    if (
      !/^[a-z][a-z0-9-]*$/.test(value) ||
      /\s/.test(value) ||
      value.length > limits.maxIdLength
    )
      errors[key] =
        `Use 1–${limits.maxIdLength} lowercase letters, digits or hyphens, starting with a letter.`;
    else if (seen?.has(value)) errors[key] = "Use a unique ID in this list.";
    seen?.add(value);
    return value;
  }
  function theme(value: string, key: string): "BLUE" | "GREEN" {
    if (value !== "BLUE" && value !== "GREEN")
      errors[key] = "Choose BLUE or GREEN.";
    return value as "BLUE" | "GREEN";
  }
  function count(key: string, length: number, min: number, max: number) {
    if (length < min || length > max)
      errors[key] = `Use ${min}–${max} entries.`;
  }
  if (!Object.hasOwn(placementLabels, form.placement))
    errors.placement = "Choose a supported placement.";
  if (!Object.hasOwn(routingLabels, form.routing))
    errors.routing = "Choose a supported routing policy.";
  const complete = form.placement === "REQUEST_INPUT",
    external = form.placement === "EXTERNAL";
  count("nodes", form.nodes.length, limits.minNodes, limits.maxNodes);
  const nodeIds = new Set<string>();
  const nodes = form.nodes.map((n, i) => {
    const key = `node-${i}`;
    identifier(n.id, `${key}-id`, nodeIds);
    if (n.id === "session-store")
      errors[`${key}-id`] = "session-store is reserved for the external store.";
    return {
      id: n.id,
      workers: integer(
        n.workers,
        `${key}-workers`,
        1,
        limits.maxWorkersPerNode,
      ),
      queueCapacity: integer(
        n.queueCapacity,
        `${key}-queueCapacity`,
        0,
        limits.maxQueueCapacity,
      ),
    };
  });
  const sessionIds = new Set<string>();
  if (!complete)
    count(
      "initialSessions",
      form.initialSessions.length,
      0,
      limits.maxSessions,
    );
  const initialSessions = complete
    ? []
    : form.initialSessions.map((s, i) => {
        const key = `session-${i}`;
        identifier(s.id, `${key}-id`, sessionIds);
        if (external ? s.ownerId !== "session-store" : !nodeIds.has(s.ownerId))
          errors[`${key}-ownerId`] = external
            ? "Set the owner to session-store. Placement changes do not move rows automatically."
            : "Choose a known app node ID. Editing a node does not rewrite references.";
        return {
          id: s.id,
          theme: theme(s.theme, `${key}-theme`),
          ownerId: s.ownerId,
        };
      });
  const store = external
    ? {
        workers: integer(
          form.store.workers,
          "store-workers",
          1,
          limits.maxStoreWorkers,
        ),
        queueCapacity: integer(
          form.store.queueCapacity,
          "store-queueCapacity",
          0,
          limits.maxQueueCapacity,
        ),
        readTimeMs: integer(
          form.store.readTimeMs,
          "store-readTimeMs",
          1,
          limits.maxReadTimeMs,
        ),
      }
    : undefined;
  count(
    "requests",
    form.requests.length,
    limits.minRequests,
    limits.maxRequests,
  );
  const requestIds = new Set<string>();
  let previous = -1;
  const requests = form.requests.map((r, i) => {
    const key = `request-${i}`;
    identifier(r.id, `${key}-id`, requestIds);
    const arrivalTimeMs = integer(
      r.arrivalTimeMs,
      `${key}-arrivalTimeMs`,
      0,
      limits.maxInputTimeMs,
    );
    if (arrivalTimeMs < previous)
      errors[`${key}-arrivalTimeMs`] =
        "Keep arrivals in nondecreasing input order; rows are never sorted automatically.";
    previous = arrivalTimeMs;
    return {
      id: r.id,
      arrivalTimeMs,
      appTimeMs: integer(
        r.appTimeMs,
        `${key}-appTimeMs`,
        1,
        limits.maxAppTimeMs,
      ),
      ...(complete
        ? { suppliedTheme: theme(r.suppliedTheme, `${key}-suppliedTheme`) }
        : { sessionId: identifier(r.sessionId, `${key}-sessionId`) }),
    };
  });
  count("nodeFailures", form.nodeFailures.length, 0, limits.maxNodeFailures);
  const failureIds = new Set<string>(),
    failedNodes = new Set<string>();
  const nodeFailures = form.nodeFailures.map((f, i) => {
    const key = `failure-${i}`;
    identifier(f.id, `${key}-id`, failureIds);
    if (!nodeIds.has(f.nodeId) || failedNodes.has(f.nodeId))
      errors[`${key}-nodeId`] =
        "Choose a known node with no other failure interval. References are retained after node edits.";
    failedNodes.add(f.nodeId);
    const failAtMs = integer(
        f.failAtMs,
        `${key}-failAtMs`,
        0,
        limits.maxInputTimeMs,
      ),
      recoverAtMs = integer(
        f.recoverAtMs,
        `${key}-recoverAtMs`,
        0,
        limits.maxInputTimeMs,
      );
    if (recoverAtMs <= failAtMs)
      errors[`${key}-recoverAtMs`] = "Recovery must be after failure.";
    return { id: f.id, nodeId: f.nodeId, failAtMs, recoverAtMs };
  });
  if (external)
    count("storeOutages", form.storeOutages.length, 0, limits.maxStoreOutages);
  const outageIds = new Set<string>();
  let lastUp = -1;
  const storeOutages = external
    ? form.storeOutages.map((o, i) => {
        const key = `outage-${i}`;
        identifier(o.id, `${key}-id`, outageIds);
        const downAtMs = integer(
            o.downAtMs,
            `${key}-downAtMs`,
            0,
            limits.maxInputTimeMs,
          ),
          upAtMs = integer(o.upAtMs, `${key}-upAtMs`, 0, limits.maxInputTimeMs);
        if (upAtMs <= downAtMs)
          errors[`${key}-upAtMs`] =
            "Store recovery must be after its outage starts.";
        if (downAtMs <= lastUp)
          errors[`${key}-downAtMs`] =
            "Keep outages ordered and strictly separated; the next outage must start after the prior recovery.";
        lastUp = upAtMs;
        return { id: o.id, downAtMs, upAtMs };
      })
    : [];
  if (Object.keys(errors).length) return { errors };
  return {
    input: {
      schemaVersion: "1.0",
      modelVersion: "1.0.0",
      placement: form.placement,
      routing: complete ? "ROUND_ROBIN" : form.routing,
      nodes,
      initialSessions,
      ...(store ? { store } : {}),
      requests,
      nodeFailures,
      storeOutages,
    },
    errors,
  };
}
