import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { kindsSupportingSelectors } from "./event-selector-capabilities.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path) => JSON.parse(readFileSync(resolve(root, path), "utf8"));
const names = {
  state: "QueueCapacityState",
  event: "QueueCapacityEvent",
  outcome: "QueueCapacityOutcome",
  metrics: "QueueCapacityMetrics",
};
const deliveryNames = {
  message: "DeliveryMessage",
  consumer: "DeliveryConsumer",
  attempt: "DeliveryAttempt",
  ledger: "DeliveryLedgerEntry",
  state: "DeliveryState",
  changes: "DeliveryChanges",
  event: "DeliveryEvent",
  outcome: "DeliveryMessageOutcome",
  metrics: "DeliveryMetrics",
  failureOutcome: "DeliveryFailureOutcome",
  lostAcknowledgmentOutcome: "DeliveryLostAcknowledgmentOutcome",
};
const dataInputId =
  "https://hld-with-ui.dev/schemas/data-access.input.schema.json";
const dataInputNames = {
  identifier: "DataAccessIdentifier",
  row: "DataAccessRow",
  operation: "DataAccessOperation",
};
const dataResultNames = {
  outcome: "DataAccessOutcome",
  work: "DataAccessWork",
  totals: "DataAccessTotals",
  conflict: "DataAccessConflict",
};
const reservationInputId =
  "https://hld-with-ui.dev/schemas/transactions-isolation.input.schema.json";
const reservationInputNames = {
  identifier: "ReservationIdentifier",
  reservation: "ReservationRequest",
  step: "ReservationStep",
};
const reservationResultNames = {
  reservationState: "ReservationActorState",
  allocation: "ReservationAllocation",
  invariants: "ReservationInvariants",
  state: "ReservationState",
  outcome: "ReservationOutcome",
  metrics: "ReservationMetrics",
};
const atomicityInputId =
  "https://hld-with-ui.dev/schemas/transaction-atomicity.input.schema.json";
const atomicityInputNames = {
  identifier: "AtomicityIdentifier",
  transaction: "AtomicityTransaction",
  step: "AtomicityStep",
};
const atomicityResultNames = {
  pendingAllocation: "AtomicityPendingAllocation",
  allocation: "AtomicityAllocation",
  transactionState: "AtomicityTransactionState",
  invariants: "AtomicityInvariants",
  state: "AtomicityState",
  outcome: "AtomicityOutcome",
  metrics: "AtomicityMetrics",
};

const retryInputId =
  "https://hld-with-ui.dev/schemas/timeouts-retries.input.schema.json";
const retryInputNames = {
  identifier: "RetryIdentifier",
  request: "RetryRequest",
};
const retryResultNames = {
  attemptIdentifier: "RetryAttemptIdentifier",
  requestState: "RetryRequestState",
  attemptState: "RetryAttemptState",
  workerState: "RetryWorkerState",
  state: "RetryState",
  event: "RetryEvent",
};

const idempotencyInputId =
  "https://hld-with-ui.dev/schemas/idempotency.input.schema.json";
const idempotencyInputNames = {
  identifier: "IdempotencyIdentifier",
  units: "IdempotencyUnits",
  timeMs: "IdempotencyTimeMs",
  action: "IdempotencyAction",
  call: "IdempotencyCall",
  step: "IdempotencyStep",
};
const idempotencyResultNames = {
  identifier: "IdempotencyIdentifier",
  units: "IdempotencyUnits",
  timeMs: "IdempotencyTimeMs",
  effectIdentifier: "IdempotencyEffectIdentifier",
  recordIdentifier: "IdempotencyRecordIdentifier",
  receipt: "IdempotencyReceipt",
  effect: "IdempotencyEffect",
  keyRecord: "IdempotencyKeyRecord",
  callState: "IdempotencyCallState",
  state: "IdempotencyState",
  noDedupState: "IdempotencyNoDedupState",
  splitState: "IdempotencySplitState",
  atomicState: "IdempotencyAtomicState",
  outcome: "IdempotencyOutcome",
  metrics: "IdempotencyMetrics",
};
const idempotencyDescriptorNames = {
  limits: "IdempotencyLimits",
  preset: "IdempotencyPreset",
};

const scalingInputId =
  "https://hld-with-ui.dev/schemas/scaling-state.input.schema.json";
const scalingInputNames = {
  identifier: "ScalingIdentifier",
  Theme: "ScalingTheme",
  node: "ScalingNode",
  Session: "ScalingSession",
  store: "ScalingStore",
  request: "ScalingRequest",
  failure: "ScalingNodeFailure",
  outage: "ScalingStoreOutage",
};
const scalingResultNames = {
  Phase: "ScalingPhase",
  WorkerPhase: "ScalingWorkerPhase",
  ReadPhase: "ScalingReadPhase",
  LookupResult: "ScalingLookupResult",
  OutcomeKind: "ScalingOutcomeKind",
  FailureReason: "ScalingFailureReason",
  Kind: "ScalingEventKind",
  id: "ScalingEvidenceIdentifier",
  Theme: "ScalingTheme",
  Session: "ScalingSession",
  identifier: "ScalingIdentifier",
  input: "ScalingStateInput",
  State: "ScalingStateSnapshot",
  NodeState: "ScalingNodeState",
  WebWorkerState: "ScalingWebWorkerState",
  Binding: "ScalingBinding",
  StoreState: "ScalingStoreState",
  ReadWorkerState: "ScalingReadWorkerState",
  ReadState: "ScalingReadState",
  RequestState: "ScalingRequestState",
  Outcome: "ScalingOutcome",
  Event: "ScalingEvent",
  Metrics: "ScalingMetrics",
  FailureCounts: "ScalingFailureCounts",
  NodeMetrics: "ScalingNodeMetrics",
  StoreMetrics: "ScalingStoreMetrics",
  ...Object.fromEntries(
    Object.entries(scalingInputNames).map(([key, value]) => [
      `input/$defs/${key}`,
      value,
    ]),
  ),
};
const scalingDescriptorNames = {
  limits: "ScalingStateLimits",
  preset: "ScalingStatePreset",
};
const replicationInputId =
  "https://hld-with-ui.dev/schemas/replication.input.schema.json";
const replicationInputNames = {
  identifier: "ReplicationIdentifier",
  Kind: "ReplicationActionKind",
  NodeId: "ReplicationNodeId",
  AckPolicy: "ReplicationAckPolicy",
  timeMs: "ReplicationTimeMs",
  value: "ReplicationValue",
  action: "ReplicationAction",
};
const replicationResultNames = {
  ...replicationInputNames,
  input: "ReplicationInput",
  CallerStatus: "ReplicationCallerStatus",
  Outcome: "ReplicationOutcome",
  Freshness: "ReplicationFreshness",
  Entry: "ReplicationEntry",
  Node: "ReplicationNodeState",
  Write: "ReplicationWriteState",
  Read: "ReplicationRead",
  State: "ReplicationSnapshot",
  Event: "ReplicationEvent",
  Metrics: "ReplicationMetrics",
};
const replicationDescriptorNames = {
  limits: "ReplicationLimits",
  preset: "ReplicationPreset",
};

// Canonical schemas own model evidence and guided content. Export normal internal OpenAPI refs
// so existing generation and response validators need no remote resolution.
function exportSchema(value, definitions = names) {
  if (Array.isArray(value))
    return value.map((child) => exportSchema(child, definitions));
  if (value === null || typeof value !== "object") return value;
  const result = {};
  for (const [key, child] of Object.entries(value)) {
    if (["$schema", "$id", "$defs"].includes(key)) continue;
    if (key === "$ref" && child.startsWith("#/$defs/")) {
      const name = definitions[child.slice("#/$defs/".length)];
      if (!name) throw new Error(`Unsupported model definition: ${child}`);
      result[key] = `#/components/schemas/${name}`;
    } else if (key === "$ref" && child.startsWith(dataInputId)) {
      const name =
        child === dataInputId
          ? "DataAccessInput"
          : dataInputNames[child.slice(`${dataInputId}#/$defs/`.length)];
      if (!name) throw new Error(`Unsupported data input reference: ${child}`);
      result[key] = `#/components/schemas/${name}`;
    } else if (key === "$ref" && child.startsWith(reservationInputId)) {
      const name =
        child === reservationInputId
          ? "ReservationInput"
          : reservationInputNames[
              child.slice(`${reservationInputId}#/$defs/`.length)
            ];
      if (!name)
        throw new Error(`Unsupported reservation input reference: ${child}`);
      result[key] = `#/components/schemas/${name}`;
    } else if (key === "$ref" && child.startsWith(atomicityInputId)) {
      const name =
        child === atomicityInputId
          ? "AtomicityInput"
          : atomicityInputNames[
              child.slice(`${atomicityInputId}#/$defs/`.length)
            ];
      if (!name)
        throw new Error(`Unsupported atomicity input reference: ${child}`);
      result[key] = `#/components/schemas/${name}`;
    } else if (key === "$ref" && child.startsWith(retryInputId)) {
      const name =
        child === retryInputId
          ? "RetryInput"
          : retryInputNames[child.slice(`${retryInputId}#/$defs/`.length)];
      if (!name) throw new Error(`Unsupported retry input reference: ${child}`);
      result[key] = `#/components/schemas/${name}`;
    } else if (key === "$ref" && child.startsWith(replicationInputId)) {
      const name =
        child === replicationInputId
          ? "ReplicationInput"
          : replicationInputNames[
              child.slice(`${replicationInputId}#/$defs/`.length)
            ];
      if (!name)
        throw new Error(`Unsupported replication input reference: ${child}`);
      result[key] = `#/components/schemas/${name}`;
    } else if (key === "$ref" && child.startsWith(scalingInputId)) {
      const name =
        child === scalingInputId
          ? "ScalingStateInput"
          : scalingInputNames[child.slice(`${scalingInputId}#/$defs/`.length)];
      if (!name)
        throw new Error(`Unsupported scaling input reference: ${child}`);
      result[key] = `#/components/schemas/${name}`;
    } else if (key === "$ref" && child.startsWith(idempotencyInputId)) {
      const name =
        child === idempotencyInputId
          ? "IdempotencyInput"
          : idempotencyInputNames[
              child.slice(`${idempotencyInputId}#/$defs/`.length)
            ];
      if (!name)
        throw new Error(`Unsupported idempotency input reference: ${child}`);
      result[key] = `#/components/schemas/${name}`;
    } else result[key] = exportSchema(child, definitions);
  }
  return result;
}

const apiPath = resolve(root, "contracts/openapi.json");
const openapi = read("contracts/openapi.json");
const input = read("contracts/queue-capacity.input.schema.json");
const result = read("contracts/queue-capacity.result.schema.json");
openapi.components.schemas.QueueCapacityInput = exportSchema(input);
openapi.components.schemas.QueueCapacityResult = exportSchema(result);
for (const [definition, name] of Object.entries(names)) {
  if (!result.$defs[definition]) throw new Error(`Missing ${definition}`);
  openapi.components.schemas[name] = exportSchema(result.$defs[definition]);
}
const checkpoints = read("contracts/checkpoints.schema.json");
openapi.components.schemas.GuidedCheckpoint = exportSchema(checkpoints.items);
const deliveryInput = read("contracts/queue-delivery.input.schema.json");
const deliveryResult = read("contracts/queue-delivery.result.schema.json");
const deliveryTarget = checkpoints.items.properties.target.oneOf.find(
  (branch) =>
    branch.required.includes("messageId") &&
    branch.required.includes("attemptId"),
);
const deliveryKinds = kindsSupportingSelectors(deliveryResult.$defs.event, [
  "messageId",
  "attemptId",
]);
if (
  JSON.stringify(deliveryTarget?.properties.kind.enum) !==
  JSON.stringify(deliveryKinds)
)
  throw new Error(
    "Delivery checkpoint kinds differ from the actual event selector capabilities.",
  );
openapi.components.schemas.DeliveryInput = exportSchema(
  deliveryInput,
  deliveryNames,
);
openapi.components.schemas.DeliveryResult = exportSchema(
  deliveryResult,
  deliveryNames,
);
for (const [definition, name] of Object.entries(deliveryNames)) {
  if (!deliveryResult.$defs[definition])
    throw new Error(`Missing ${definition}`);
  openapi.components.schemas[name] = exportSchema(
    deliveryResult.$defs[definition],
    deliveryNames,
  );
}

// Captured result input and row/identifier references retain one canonical owner.
for (const [kind, component, definitions] of [
  ["input", "DataAccessInput", dataInputNames],
  ["result", "DataAccessResult", dataResultNames],
]) {
  const schema = read(`contracts/data-access.${kind}.schema.json`);
  openapi.components.schemas[component] = exportSchema(schema, definitions);
  for (const [definition, name] of Object.entries(definitions)) {
    if (!schema.$defs[definition]) throw new Error(`Missing ${definition}`);
    openapi.components.schemas[name] = exportSchema(
      schema.$defs[definition],
      definitions,
    );
  }
}
const dataTarget = checkpoints.items.properties.target.oneOf.find((branch) =>
  branch.required.includes("operationId"),
);
const dataOutcome = read("contracts/data-access.result.schema.json").$defs
  .outcome;
const dataIdentifier = read("contracts/data-access.input.schema.json").$defs
  .identifier;
const dataKinds = kindsSupportingSelectors(dataOutcome, ["operationId"], {
  [`${dataInputId}#/$defs/identifier`]: dataIdentifier,
});
if (
  JSON.stringify(dataTarget?.properties.kind.enum) !== JSON.stringify(dataKinds)
)
  throw new Error(
    "Data-access checkpoint kinds differ from actual outcome selector capabilities.",
  );

for (const [kind, component, definitions] of [
  ["input", "ReservationInput", reservationInputNames],
  ["result", "ReservationResult", reservationResultNames],
]) {
  const schema = read(`contracts/transactions-isolation.${kind}.schema.json`);
  openapi.components.schemas[component] = exportSchema(schema, definitions);
  for (const [definition, name] of Object.entries(definitions)) {
    if (!schema.$defs[definition]) throw new Error(`Missing ${definition}`);
    openapi.components.schemas[name] = exportSchema(
      schema.$defs[definition],
      definitions,
    );
  }
}
for (const [kind, component, definitions] of [
  ["input", "AtomicityInput", atomicityInputNames],
  ["result", "AtomicityResult", atomicityResultNames],
]) {
  const schema = read(`contracts/transaction-atomicity.${kind}.schema.json`);
  openapi.components.schemas[component] = exportSchema(schema, definitions);
  for (const [definition, name] of Object.entries(definitions)) {
    if (!schema.$defs[definition]) throw new Error(`Missing ${definition}`);
    openapi.components.schemas[name] = exportSchema(
      schema.$defs[definition],
      definitions,
    );
  }
}
for (const [kind, component, definitions] of [
  ["input", "RetryInput", retryInputNames],
  ["result", "RetryResult", retryResultNames],
]) {
  const schema = read(`contracts/timeouts-retries.${kind}.schema.json`);
  openapi.components.schemas[component] = exportSchema(schema, definitions);
  for (const [definition, name] of Object.entries(definitions)) {
    if (!schema.$defs[definition]) throw new Error(`Missing ${definition}`);
    openapi.components.schemas[name] = exportSchema(
      schema.$defs[definition],
      definitions,
    );
  }
}
for (const [kind, component, definitions] of [
  ["input", "IdempotencyInput", idempotencyInputNames],
  ["result", "IdempotencyResult", idempotencyResultNames],
  ["descriptor", "IdempotencyDescriptor", idempotencyDescriptorNames],
]) {
  const schema = read(`contracts/idempotency.${kind}.schema.json`);
  openapi.components.schemas[component] = exportSchema(schema, definitions);
  for (const [definition, name] of Object.entries(definitions)) {
    if (!schema.$defs[definition]) throw new Error(`Missing ${definition}`);
    if (kind === "result" && Object.hasOwn(idempotencyInputNames, definition))
      continue;
    openapi.components.schemas[name] = exportSchema(
      schema.$defs[definition],
      definitions,
    );
  }
}

// Reuse the canonical input definitions for the result's embedded input; never flatten
// the embedded references or introduce a second independently maintained input contract.
for (const [kind, component, definitions] of [
  ["input", "ScalingStateInput", scalingInputNames],
  ["result", "ScalingStateResult", scalingResultNames],
  ["descriptor", "ScalingStateDescriptor", scalingDescriptorNames],
]) {
  const schema = read(`contracts/scaling-state.${kind}.schema.json`);
  openapi.components.schemas[component] = exportSchema(schema, definitions);
  for (const [definition, body] of Object.entries(schema.$defs)) {
    if (
      kind === "result" &&
      ["input", "Theme", "Session", "identifier"].includes(definition)
    )
      continue;
    const name = definitions[definition];
    if (!name) throw new Error(`Unsupported scaling definition: ${definition}`);
    openapi.components.schemas[name] = exportSchema(body, definitions);
  }
}

// The result schema shares the input's local definitions and embeds the same input shape.
for (const [kind, component, definitions] of [
  ["input", "ReplicationInput", replicationInputNames],
  ["result", "ReplicationResult", replicationResultNames],
  ["descriptor", "ReplicationDescriptor", replicationDescriptorNames],
]) {
  const schema = read(`contracts/replication.${kind}.schema.json`);
  openapi.components.schemas[component] = exportSchema(schema, definitions);
  for (const [definition, body] of Object.entries(schema.$defs)) {
    if (
      kind === "result" &&
      (definition === "input" ||
        Object.hasOwn(replicationInputNames, definition))
    )
      continue;
    const name = definitions[definition];
    if (!name)
      throw new Error(`Unsupported replication definition: ${definition}`);
    openapi.components.schemas[name] = exportSchema(body, definitions);
  }
}

const retryEventSchema = read("contracts/timeouts-retries.result.schema.json")
  .$defs.event;
const retryReferences = {
  [`${retryInputId}#/$defs/identifier`]: read(
    "contracts/timeouts-retries.input.schema.json",
  ).$defs.identifier,
  "#/$defs/attemptIdentifier": read(
    "contracts/timeouts-retries.result.schema.json",
  ).$defs.attemptIdentifier,
};
const retryAttemptKinds = kindsSupportingSelectors(
  retryEventSchema,
  ["requestId", "attemptId"],
  retryReferences,
);
const retryRequestKinds = kindsSupportingSelectors(
  retryEventSchema,
  ["requestId"],
  retryReferences,
).filter((kind) => !retryAttemptKinds.includes(kind));
const scalingResult = read("contracts/scaling-state.result.schema.json");
const scalingEvent = {
  ...scalingResult.$defs.Event,
  properties: {
    ...scalingResult.$defs.Event.properties,
    kind: scalingResult.$defs.Kind,
  },
};
const scalingReferences = { "#/$defs/id": scalingResult.$defs.id };
const scalingRequestKinds = kindsSupportingSelectors(
  scalingEvent,
  ["requestId"],
  scalingReferences,
);
const scalingScheduleKinds = kindsSupportingSelectors(
  scalingEvent,
  ["scheduleId"],
  scalingReferences,
);
const scheduleTarget = checkpoints.items.properties.target.oneOf.find(
  (branch) => branch.required.includes("scheduleId"),
);
if (
  JSON.stringify(scheduleTarget?.properties.kind.enum) !==
  JSON.stringify(scalingScheduleKinds)
)
  throw new Error(
    "Scaling checkpoint kinds differ from actual schedule selector capabilities.",
  );
for (const [attempt, kinds] of [
  [false, [...new Set([...retryRequestKinds, ...scalingRequestKinds])]],
  [true, retryAttemptKinds],
]) {
  const target = checkpoints.items.properties.target.oneOf.find(
    (branch) =>
      branch.required.includes("requestId") &&
      branch.required.includes("attemptId") === attempt,
  );
  if (JSON.stringify(target?.properties.kind.enum) !== JSON.stringify(kinds))
    throw new Error(
      "Retry checkpoint kinds differ from actual request/attempt selector capabilities.",
    );
}
const stepTarget = checkpoints.items.properties.target.oneOf.find((branch) =>
  branch.required.includes("stepId"),
);
const reservationOutcome = read(
  "contracts/transactions-isolation.result.schema.json",
).$defs.outcome;
const reservationIdentifier = read(
  "contracts/transactions-isolation.input.schema.json",
).$defs.identifier;
const reservationKinds = kindsSupportingSelectors(
  reservationOutcome,
  ["stepId"],
  {
    [`${reservationInputId}#/$defs/identifier`]: reservationIdentifier,
  },
);
const atomicityOutcome = read(
  "contracts/transaction-atomicity.result.schema.json",
).$defs.outcome;
const atomicityIdentifier = read(
  "contracts/transaction-atomicity.input.schema.json",
).$defs.identifier;
const atomicityKinds = kindsSupportingSelectors(atomicityOutcome, ["stepId"], {
  [`${atomicityInputId}#/$defs/identifier`]: atomicityIdentifier,
});
const idempotencyOutcome = read("contracts/idempotency.result.schema.json")
  .$defs.outcome;
const idempotencyIdentifier = read("contracts/idempotency.input.schema.json")
  .$defs.identifier;
const idempotencyKinds = kindsSupportingSelectors(
  idempotencyOutcome,
  ["stepId"],
  {
    // The result's local identifier is an alias; supply its canonical scalar owner explicitly.
    "#/$defs/identifier": idempotencyIdentifier,
  },
);
const stepKinds = [
  ...new Set([...reservationKinds, ...atomicityKinds, ...idempotencyKinds]),
];
if (
  JSON.stringify(stepTarget?.properties.kind.enum) !== JSON.stringify(stepKinds)
)
  throw new Error(
    "Step checkpoint kinds differ from actual reservation, atomicity and idempotency outcome selector capabilities.",
  );

// The lazy delivery client needs only its descriptor's reachable schemas, not the entire API.
// This generated artifact keeps runtime validation derived from the same canonical HTTP contract.
const descriptorSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  ...openapi.components.schemas.DeliveryDescriptor,
  $defs: Object.fromEntries(
    ["DeliveryLimits", "DeliveryPreset", "DeliveryInput"].map((name) => [
      name,
      openapi.components.schemas[name],
    ]),
  ),
};
const descriptorPath = resolve(
  root,
  "frontend/src/api/schemas/delivery-descriptor.schema.json",
);
mkdirSync(dirname(descriptorPath), { recursive: true });
writeFileSync(
  descriptorPath,
  JSON.stringify(descriptorSchema).replaceAll(
    "#/components/schemas/",
    "#/$defs/",
  ) + "\n",
);
const dataDescriptorSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  ...openapi.components.schemas.DataAccessDescriptor,
  $defs: Object.fromEntries(
    [
      "DataAccessIdentifier",
      "DataAccessRow",
      "DataAccessOperation",
      "DataAccessInput",
      "DataAccessLimits",
      "DataAccessPreset",
    ].map((name) => [name, openapi.components.schemas[name]]),
  ),
};
writeFileSync(
  resolve(root, "frontend/src/api/schemas/data-access-descriptor.schema.json"),
  JSON.stringify(dataDescriptorSchema).replaceAll(
    "#/components/schemas/",
    "#/$defs/",
  ) + "\n",
);
const reservationDescriptorSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  ...openapi.components.schemas.ReservationDescriptor,
  $defs: Object.fromEntries(
    [
      "ReservationIdentifier",
      "ReservationRequest",
      "ReservationStep",
      "ReservationInput",
      "ReservationLimits",
      "ReservationPreset",
    ].map((name) => [name, openapi.components.schemas[name]]),
  ),
};
writeFileSync(
  resolve(root, "frontend/src/api/schemas/reservation-descriptor.schema.json"),
  JSON.stringify(reservationDescriptorSchema).replaceAll(
    "#/components/schemas/",
    "#/$defs/",
  ) + "\n",
);
const atomicityDescriptorSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  ...openapi.components.schemas.AtomicityDescriptor,
  $defs: Object.fromEntries(
    [
      "AtomicityIdentifier",
      "AtomicityTransaction",
      "AtomicityStep",
      "AtomicityInput",
      "AtomicityLimits",
      "AtomicityPreset",
    ].map((name) => [name, openapi.components.schemas[name]]),
  ),
};
writeFileSync(
  resolve(root, "frontend/src/api/schemas/atomicity-descriptor.schema.json"),
  JSON.stringify(atomicityDescriptorSchema).replaceAll(
    "#/components/schemas/",
    "#/$defs/",
  ) + "\n",
);
const retryDescriptorSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  ...openapi.components.schemas.RetryDescriptor,
  $defs: Object.fromEntries(
    [
      "RetryIdentifier",
      "RetryRequest",
      "RetryInput",
      "RetryLimits",
      "RetryPreset",
    ].map((name) => [name, openapi.components.schemas[name]]),
  ),
};
writeFileSync(
  resolve(root, "frontend/src/api/schemas/retry-descriptor.schema.json"),
  JSON.stringify(retryDescriptorSchema).replaceAll(
    "#/components/schemas/",
    "#/$defs/",
  ) + "\n",
);
// Include exactly the schemas reachable from the descriptor; result-only state stays lazy.
const idempotencyDependencies = new Map();
function collectIdempotencyDependencies(value) {
  if (value === null || typeof value !== "object") return;
  if (typeof value.$ref === "string") {
    const prefix = "#/components/schemas/";
    if (!value.$ref.startsWith(prefix))
      throw new Error(`External descriptor ref: ${value.$ref}`);
    const name = value.$ref.slice(prefix.length);
    if (!Object.hasOwn(openapi.components.schemas, name))
      throw new Error(`Missing descriptor dependency: ${name}`);
    if (!idempotencyDependencies.has(name)) {
      const schema = openapi.components.schemas[name];
      idempotencyDependencies.set(name, schema);
      collectIdempotencyDependencies(schema);
    }
  }
  for (const child of Object.values(value))
    collectIdempotencyDependencies(child);
}
collectIdempotencyDependencies(
  openapi.components.schemas.IdempotencyDescriptor,
);
writeFileSync(
  resolve(root, "frontend/src/api/schemas/idempotency-descriptor.schema.json"),
  JSON.stringify({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    ...openapi.components.schemas.IdempotencyDescriptor,
    $defs: Object.fromEntries(idempotencyDependencies),
  }).replaceAll("#/components/schemas/", "#/$defs/") + "\n",
);
// Only the case detail's reachable content schemas belong in its lazy runtime validator.
const caseStudyDependencies = new Map();
function collectCaseStudyDependencies(value) {
  if (value === null || typeof value !== "object") return;
  if (typeof value.$ref === "string") {
    const prefix = "#/components/schemas/";
    if (!value.$ref.startsWith(prefix))
      throw new Error(`External case-study ref: ${value.$ref}`);
    const name = value.$ref.slice(prefix.length);
    if (!Object.hasOwn(openapi.components.schemas, name))
      throw new Error(`Missing case-study dependency: ${name}`);
    if (!caseStudyDependencies.has(name)) {
      const schema = openapi.components.schemas[name];
      caseStudyDependencies.set(name, schema);
      collectCaseStudyDependencies(schema);
    }
  }
  for (const child of Object.values(value)) collectCaseStudyDependencies(child);
}
collectCaseStudyDependencies(openapi.components.schemas.CaseStudyDetail);
writeFileSync(
  resolve(root, "frontend/src/api/schemas/case-study-detail.schema.json"),
  JSON.stringify({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    ...openapi.components.schemas.CaseStudyDetail,
    $defs: Object.fromEntries(caseStudyDependencies),
  }).replaceAll("#/components/schemas/", "#/$defs/") + "\n",
);
writeFileSync(apiPath, JSON.stringify(openapi, null, 2) + "\n");
