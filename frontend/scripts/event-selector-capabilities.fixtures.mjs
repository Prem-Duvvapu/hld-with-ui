import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import {
  eventSupportsSelector,
  kindsSupportingSelectors,
} from "./event-selector-capabilities.mjs";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../../contracts/${name}`, import.meta.url), "utf8"),
  );
const schemas = read("openapi.json").components.schemas;
const checkpoints = read("checkpoints.schema.json");
const delivery = schemas.DeliveryEvent;

test("selector capabilities preserve required non-null legacy operation and job fields", () => {
  assert.equal(
    eventSupportsSelector(schemas.CacheAsideEvent, "cache.fill", "operation"),
    true,
  );
  assert.equal(
    eventSupportsSelector(schemas.QueueCapacityEvent, "job.started", "jobId"),
    true,
  );
  assert.equal(
    eventSupportsSelector(schemas.CacheAsideEvent, "cache.fill", "messageId"),
    false,
  );
  assert.equal(
    eventSupportsSelector(
      schemas.QueueCapacityEvent,
      "job.started",
      "attemptId",
    ),
    false,
  );
});

test("paired delivery selector kinds derive from required non-null conditional fields", () => {
  const target = checkpoints.items.properties.target.oneOf[2];
  const kinds = kindsSupportingSelectors(delivery, ["messageId", "attemptId"]);
  assert.equal(kinds.length, 10);
  assert.deepEqual(kinds, target.properties.kind.enum);
  assert.ok(kinds.includes("message.dead-lettered"));
  for (const kind of [
    "consumer.crashed",
    "consumer.recovered",
    "message.enqueued",
  ])
    assert.equal(eventSupportsSelector(delivery, kind, "attemptId"), false);
  assert.equal(
    eventSupportsSelector(delivery, "message.enqueued", "messageId"),
    true,
  );
  assert.equal(
    eventSupportsSelector(delivery, "consumer.crashed", "messageId"),
    false,
  );
});

test("nullable property presence cannot invent selector capability", () => {
  const nullable = {
    properties: {
      kind: { enum: ["ack.accepted"] },
      messageId: { anyOf: [{ type: "string" }, { type: "null" }] },
    },
  };
  assert.equal(
    eventSupportsSelector(nullable, "ack.accepted", "messageId"),
    false,
  );
  const requiredButNullable = { ...nullable, required: ["messageId"] };
  assert.equal(
    eventSupportsSelector(requiredButNullable, "ack.accepted", "messageId"),
    false,
  );
  const conditional = {
    ...nullable,
    allOf: [
      {
        if: {
          properties: { kind: { const: "ack.accepted" } },
          required: ["kind"],
        },
        then: {
          required: ["messageId"],
          properties: { messageId: { type: "string" } },
        },
      },
    ],
  };
  assert.equal(
    eventSupportsSelector(conditional, "ack.accepted", "messageId"),
    true,
  );
  conditional.allOf[0].then.properties.messageId.type = "null";
  assert.equal(
    eventSupportsSelector(conditional, "ack.accepted", "messageId"),
    false,
  );
});

test("unfamiliar selector condition fails closed instead of guessing", () => {
  const schema = {
    properties: {
      kind: { enum: ["ack.accepted"] },
      messageId: { type: "string" },
    },
    allOf: [
      {
        if: {
          properties: { kind: { const: "ack.accepted" } },
          required: ["kind", "unmodeledField"],
        },
        then: { required: ["messageId"] },
      },
    ],
  };
  assert.equal(
    eventSupportsSelector(schema, "ack.accepted", "messageId"),
    false,
  );
});

test("checkpoint schema accepts delivery dead-letter hyphen while preserving legacy grammar and ranges", () => {
  const ajv = new Ajv2020({ strict: true, strictRequired: false });
  const validatesTarget = ajv.compile(checkpoints.items.properties.target);
  assert.equal(
    validatesTarget({
      messageId: "m1",
      attemptId: "m1-a2",
      kind: "message.dead-lettered",
      occurrence: 1,
    }),
    true,
  );
  assert.equal(
    validatesTarget({ operation: 1, kind: "cache.fill", occurrence: 10001 }),
    true,
  );
  assert.equal(
    validatesTarget({ jobId: "job-1", kind: "job.started", occurrence: 10001 }),
    true,
  );
  assert.equal(
    validatesTarget({
      operation: 1,
      kind: "cache.dead-lettered",
      occurrence: 1,
    }),
    false,
  );
  assert.equal(
    validatesTarget({
      jobId: "job-1",
      kind: "job.dead-lettered",
      occurrence: 1,
    }),
    false,
  );
});

test("data-access kinds derive from required non-null canonical outcome operation identities", () => {
  const target = checkpoints.items.properties.target.oneOf.find((branch) =>
    branch.required.includes("operationId"),
  );
  const references = {
    "#/components/schemas/DataAccessIdentifier": schemas.DataAccessIdentifier,
  };
  assert.deepEqual(
    kindsSupportingSelectors(
      schemas.DataAccessOutcome,
      ["operationId"],
      references,
    ),
    target.properties.kind.enum,
  );
  assert.equal(target.properties.kind.enum.length, 4);
  assert.equal(
    eventSupportsSelector(
      schemas.DataAccessOutcome,
      "TENANT_RANGE",
      "operationId",
    ),
    false,
  );
  assert.equal(
    eventSupportsSelector(
      schemas.DataAccessOutcome,
      "TENANT_RANGE",
      "operationId",
      references,
    ),
    true,
  );
  assert.equal(
    eventSupportsSelector(
      schemas.DataAccessOutcome,
      "INSERT",
      "messageId",
      references,
    ),
    false,
  );
  const optional = structuredClone(schemas.DataAccessOutcome);
  optional.required = optional.required.filter(
    (field) => field !== "operationId",
  );
  assert.equal(
    eventSupportsSelector(optional, "INSERT", "operationId", references),
    false,
  );
});

test("unsupported reference chains, nullable owners, remote references and ref siblings fail closed", () => {
  const evidence = {
    required: ["operationId"],
    properties: {
      kind: { enum: ["INSERT"] },
      operationId: { $ref: "#/$defs/identifier" },
    },
  };
  assert.equal(
    eventSupportsSelector(evidence, "INSERT", "operationId", {
      "#/$defs/identifier": { type: "string" },
    }),
    true,
  );
  for (const owner of [
    { $ref: "#/$defs/second" },
    { type: ["string", "null"] },
    { anyOf: [{ type: "string" }, { type: "null" }] },
    { type: "string", allOf: [{ type: "null" }] },
    { type: "object" },
    null,
  ])
    assert.equal(
      eventSupportsSelector(evidence, "INSERT", "operationId", {
        "#/$defs/identifier": owner,
        "#/$defs/second": { type: "string" },
      }),
      false,
    );
  const unknown = structuredClone(evidence);
  unknown.properties.operationId.$ref =
    "https://unregistered.invalid/identifier";
  assert.equal(
    eventSupportsSelector(unknown, "INSERT", "operationId", {}),
    false,
  );
  const intersection = structuredClone(evidence);
  intersection.properties.operationId.type = "null";
  assert.equal(
    eventSupportsSelector(intersection, "INSERT", "operationId", {
      "#/$defs/identifier": { type: "string" },
    }),
    false,
  );
});

test("data-access target requires its closed operation family and exactly one outcome occurrence", () => {
  const ajv = new Ajv2020({ strict: true, strictRequired: false });
  const validatesTarget = ajv.compile(checkpoints.items.properties.target);
  for (const kind of ["LOOKUP_ID", "TENANT_RANGE", "ALL_RANGE", "INSERT"])
    assert.equal(
      validatesTarget({ operationId: "q1", kind, occurrence: 1 }),
      true,
    );
  for (const value of [
    null,
    [],
    true,
    "q1",
    { operationId: "q1", kind: "TENANT_RANGE", occurrence: 2 },
    { operationId: "q1", kind: "TENANT_RANGE", occurrence: 0 },
    { operationId: "q1", kind: "TENANT_RANGE", occurrence: 1.5 },
    { operationId: "q1", kind: "TENANT_RANGE" },
    { operationId: "q1", kind: "cache.fill", occurrence: 1 },
    { operationId: "q1\n", kind: "TENANT_RANGE", occurrence: 1 },
    { operationId: "a".repeat(33), kind: "TENANT_RANGE", occurrence: 1 },
    { operationId: null, kind: "TENANT_RANGE", occurrence: 1 },
    { operationId: "q1", operation: 1, kind: "TENANT_RANGE", occurrence: 1 },
    { operationId: "q1", jobId: "job-1", kind: "TENANT_RANGE", occurrence: 1 },
    {
      operationId: "q1",
      messageId: "m1",
      attemptId: "m1-a1",
      kind: "TENANT_RANGE",
      occurrence: 1,
    },
    { operationId: "q1", extra: true, kind: "TENANT_RANGE", occurrence: 1 },
  ])
    assert.equal(validatesTarget(value), false, JSON.stringify(value));
});

test("reservation step target kinds derive from its actual required canonical outcome identities", () => {
  const target = checkpoints.items.properties.target.oneOf.find((branch) =>
    branch.required.includes("stepId"),
  );
  const references = {
    "#/components/schemas/ReservationIdentifier": schemas.ReservationIdentifier,
  };
  assert.deepEqual(
    kindsSupportingSelectors(
      schemas.ReservationOutcome,
      ["stepId"],
      references,
    ),
    target.properties.kind.enum.filter((kind) =>
      schemas.ReservationOutcome.properties.kind.enum.includes(kind),
    ),
  );
  assert.equal(schemas.ReservationOutcome.properties.kind.enum.length, 3);
  for (const kind of schemas.ReservationOutcome.properties.kind.enum)
    assert.equal(
      eventSupportsSelector(
        schemas.ReservationOutcome,
        kind,
        "stepId",
        references,
      ),
      true,
    );
  assert.equal(
    eventSupportsSelector(
      schemas.ReservationOutcome,
      "READ_OBSERVED",
      "stepId",
    ),
    false,
  );
  assert.equal(
    eventSupportsSelector(
      schemas.ReservationOutcome,
      "READ_OBSERVED",
      "operationId",
      references,
    ),
    false,
  );
  const optional = structuredClone(schemas.ReservationOutcome);
  optional.required = optional.required.filter((field) => field !== "stepId");
  assert.equal(
    eventSupportsSelector(optional, "READ_OBSERVED", "stepId", references),
    false,
  );
  for (const owner of [
    null,
    { type: ["string", "null"] },
    { $ref: "#/components/schemas/ReservationIdentifier" },
  ])
    assert.equal(
      eventSupportsSelector(
        schemas.ReservationOutcome,
        "READ_OBSERVED",
        "stepId",
        {
          "#/components/schemas/ReservationIdentifier": owner,
        },
      ),
      false,
    );
});
test("reservation step target stays closed, unique and separate from every legacy family", () => {
  const ajv = new Ajv2020({ strict: true, strictRequired: false });
  const validatesTarget = ajv.compile(checkpoints.items.properties.target);
  const base = {
    stepId: "attempt-b",
    kind: "RESERVATION_REJECTED",
    occurrence: 1,
  };
  for (const kind of [
    "READ_OBSERVED",
    "RESERVATION_ACCEPTED",
    "RESERVATION_REJECTED",
  ])
    assert.equal(validatesTarget({ ...base, kind }), true);
  assert.equal(validatesTarget({ ...base, stepId: "s".repeat(32) }), true);
  for (const value of [
    null,
    [],
    true,
    "attempt-b",
    {},
    { ...base, occurrence: 0 },
    { ...base, occurrence: 2 },
    { ...base, occurrence: 1.5 },
    { ...base, occurrence: "1" },
    { ...base, stepId: null },
    { ...base, stepId: "attempt-b\n" },
    { ...base, stepId: "s".repeat(33) },
    { ...base, kind: "TENANT_RANGE" },
    { ...base, kind: "reservation.accepted" },
    { ...base, operation: 1 },
    { ...base, jobId: "job-1" },
    { ...base, messageId: "m1", attemptId: "m1-a1" },
    { ...base, operationId: "q1" },
    { ...base, extra: true },
  ])
    assert.equal(validatesTarget(value), false, JSON.stringify(value));
});

test("scheduled step target union equals all three actual models without allowing cross-model kinds", () => {
  const target = checkpoints.items.properties.target.oneOf.find((branch) =>
    branch.required.includes("stepId"),
  );
  const references = {
    "#/components/schemas/ReservationIdentifier": schemas.ReservationIdentifier,
    "#/components/schemas/AtomicityIdentifier": schemas.AtomicityIdentifier,
    "#/components/schemas/IdempotencyIdentifier": schemas.IdempotencyIdentifier,
  };
  const reservationKinds = kindsSupportingSelectors(
    schemas.ReservationOutcome,
    ["stepId"],
    references,
  );
  const atomicityKinds = kindsSupportingSelectors(
    schemas.AtomicityOutcome,
    ["stepId"],
    references,
  );
  const idempotencyKinds = kindsSupportingSelectors(
    schemas.IdempotencyOutcome,
    ["stepId"],
    references,
  );
  assert.equal(reservationKinds.length, 3);
  assert.equal(atomicityKinds.length, 9);
  assert.equal(idempotencyKinds.length, 16);
  assert.deepEqual(target.properties.kind.enum, [
    ...reservationKinds,
    ...atomicityKinds,
    ...idempotencyKinds,
  ]);
  const ajv = new Ajv2020({ strict: true, strictRequired: false });
  const validatesTarget = ajv.compile(checkpoints.items.properties.target);
  for (const kind of atomicityKinds) {
    assert.equal(
      validatesTarget({ stepId: "commit-a", kind, occurrence: 1 }),
      true,
    );
    assert.equal(
      eventSupportsSelector(
        schemas.AtomicityOutcome,
        kind,
        "stepId",
        references,
      ),
      true,
    );
    assert.equal(
      eventSupportsSelector(
        schemas.ReservationOutcome,
        kind,
        "stepId",
        references,
      ),
      false,
    );
    for (const selector of [
      "operation",
      "jobId",
      "messageId",
      "attemptId",
      "operationId",
    ])
      assert.equal(
        eventSupportsSelector(
          schemas.AtomicityOutcome,
          kind,
          selector,
          references,
        ),
        false,
      );
  }
  for (const kind of reservationKinds)
    assert.equal(
      eventSupportsSelector(
        schemas.AtomicityOutcome,
        kind,
        "stepId",
        references,
      ),
      false,
    );
  assert.equal(
    eventSupportsSelector(
      schemas.AtomicityOutcome,
      "TRANSACTION_COMMITTED",
      "stepId",
    ),
    false,
  );
  const optional = structuredClone(schemas.AtomicityOutcome);
  optional.required = optional.required.filter((field) => field !== "stepId");
  assert.equal(
    eventSupportsSelector(
      optional,
      "TRANSACTION_COMMITTED",
      "stepId",
      references,
    ),
    false,
  );
  for (const owner of [
    null,
    { type: ["string", "null"] },
    { $ref: "#/components/schemas/AtomicityIdentifier" },
  ])
    assert.equal(
      eventSupportsSelector(
        schemas.AtomicityOutcome,
        "TRANSACTION_COMMITTED",
        "stepId",
        {
          "#/components/schemas/AtomicityIdentifier": owner,
        },
      ),
      false,
    );
});

test("atomicity target rejects malformed identity, unknown kind, mixed family and repeated occurrence", () => {
  const ajv = new Ajv2020({ strict: true, strictRequired: false });
  const validatesTarget = ajv.compile(checkpoints.items.properties.target);
  const base = {
    stepId: "commit-a",
    kind: "TRANSACTION_COMMITTED",
    occurrence: 1,
  };
  for (const target of [
    { ...base, stepId: null },
    { ...base, stepId: "commit-a\n" },
    { ...base, stepId: "s".repeat(33) },
    { ...base, kind: "TRANSACTION_RECOVERED" },
    { ...base, occurrence: 2 },
    { ...base, occurrence: 1.5 },
    { ...base, operation: 1 },
    { ...base, jobId: "job-1" },
    { ...base, messageId: "m1", attemptId: "m1-a1" },
    { ...base, operationId: "q1" },
  ])
    assert.equal(validatesTarget(target), false, JSON.stringify(target));
});

test("shared request target derives retry and scaling kinds while retry preserves its eleven capabilities", () => {
  const references = {
    "#/components/schemas/RetryIdentifier": schemas.RetryIdentifier,
    "#/components/schemas/RetryAttemptIdentifier":
      schemas.RetryAttemptIdentifier,
  };
  const attemptKinds = kindsSupportingSelectors(
    schemas.RetryEvent,
    ["requestId", "attemptId"],
    references,
  );
  const requestKinds = kindsSupportingSelectors(
    schemas.RetryEvent,
    ["requestId"],
    references,
  ).filter((kind) => !attemptKinds.includes(kind));
  assert.equal(requestKinds.length, 3);
  assert.equal(attemptKinds.length, 8);
  const scalingEvent = {
    ...schemas.ScalingEvent,
    properties: {
      ...schemas.ScalingEvent.properties,
      kind: schemas.ScalingEventKind,
    },
  };
  const scalingReferences = {
    "#/components/schemas/ScalingEvidenceIdentifier":
      schemas.ScalingEvidenceIdentifier,
  };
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
  assert.equal(scalingRequestKinds.length, 11);
  assert.deepEqual(scalingScheduleKinds, [
    "NODE_FAILED",
    "NODE_RECOVERED",
    "STORE_DOWN",
    "STORE_UP",
  ]);
  const faultTarget = checkpoints.items.properties.target.oneOf.find((branch) =>
    branch.required.includes("scheduleId"),
  );
  assert.deepEqual(faultTarget.properties.kind.enum, scalingScheduleKinds);
  for (const [withAttempt, kinds] of [
    [false, [...new Set([...requestKinds, ...scalingRequestKinds])]],
    [true, attemptKinds],
  ]) {
    const target = checkpoints.items.properties.target.oneOf.find(
      (branch) =>
        branch.required.includes("requestId") &&
        branch.required.includes("attemptId") === withAttempt,
    );
    assert.deepEqual(target.properties.kind.enum, kinds);
  }
  for (const kind of schemas.RetryEvent.properties.kind.enum) {
    assert.equal(
      eventSupportsSelector(schemas.RetryEvent, kind, "requestId", references),
      true,
    );
    assert.equal(
      eventSupportsSelector(schemas.RetryEvent, kind, "attemptId", references),
      attemptKinds.includes(kind),
    );
    for (const selector of [
      "operation",
      "jobId",
      "messageId",
      "operationId",
      "stepId",
    ])
      assert.equal(
        eventSupportsSelector(schemas.RetryEvent, kind, selector, references),
        false,
      );
  }
});
test("retry capabilities require resolved scalar identities and reject unknown conditional shapes", () => {
  const references = {
    "#/components/schemas/RetryIdentifier": schemas.RetryIdentifier,
    "#/components/schemas/RetryAttemptIdentifier":
      schemas.RetryAttemptIdentifier,
  };
  assert.equal(
    eventSupportsSelector(schemas.RetryEvent, "WORK_COMPLETED", "attemptId"),
    false,
  );
  for (const mutate of [
    (event) => {
      event.properties.requestId.$ref = "#/components/schemas/UnknownRequest";
    },
    (event) => {
      event.required = event.required.filter((field) => field !== "requestId");
    },
  ]) {
    const event = structuredClone(schemas.RetryEvent);
    mutate(event);
    assert.equal(
      eventSupportsSelector(event, "WORK_COMPLETED", "requestId", references),
      false,
    );
  }
  for (const mutate of [
    (event) => {
      event.allOf.find((branch) =>
        branch.then.required?.includes("attemptId"),
      ).if.type = "array";
    },
    (event) => {
      event.allOf.find((branch) =>
        branch.then.required?.includes("attemptId"),
      ).if.properties.extra = { const: true };
    },
    (event) => {
      event.allOf.find((branch) =>
        branch.then.required?.includes("attemptId"),
      ).then.properties = { attemptId: false };
    },
  ]) {
    const event = structuredClone(schemas.RetryEvent);
    mutate(event);
    assert.equal(
      eventSupportsSelector(event, "WORK_COMPLETED", "attemptId", references),
      false,
    );
  }
});
test("retry target shapes accept all closed kinds and keep request-only versus paired identities separate", () => {
  const ajv = new Ajv2020({ strict: true, strictRequired: false }),
    validate = ajv.compile(checkpoints.items.properties.target);
  const requestKinds = [
    "REQUEST_ARRIVED",
    "REQUEST_SUCCEEDED",
    "REQUEST_FAILED",
  ];
  for (const kind of schemas.RetryEvent.properties.kind.enum) {
    const target = {
      requestId: "a",
      kind,
      occurrence: 1,
      ...(requestKinds.includes(kind) ? {} : { attemptId: "a-a1" }),
    };
    assert.equal(validate(target), true, JSON.stringify(validate.errors));
    assert.equal(validate({ ...target, occurrence: 384 }), true);
    assert.equal(
      validate(
        requestKinds.includes(kind)
          ? { ...target, attemptId: "a-a1" }
          : { requestId: "a", kind, occurrence: 1 },
      ),
      false,
    );
  }
  const base = {
    requestId: "a",
    attemptId: "a-a1",
    kind: "WORK_COMPLETED",
    occurrence: 1,
  };
  for (const target of [
    { ...base, requestId: null },
    { ...base, requestId: "a\n" },
    { ...base, requestId: "a".repeat(33) },
    { ...base, attemptId: null },
    { ...base, attemptId: "a-a6" },
    { ...base, attemptId: "a-a1\n" },
    { ...base, occurrence: 0 },
    { ...base, occurrence: 385 },
    { ...base, occurrence: 1.5 },
    { ...base, occurrence: "1" },
    { ...base, kind: "READ_OBSERVED" },
    { ...base, operation: 1 },
    { ...base, jobId: "j1" },
    { ...base, messageId: "m1" },
    { ...base, operationId: "q1" },
    { ...base, stepId: "s1" },
    { ...base, unknown: true },
    { attemptId: "a-a1", kind: "WORK_COMPLETED", occurrence: 1 },
  ])
    assert.equal(validate(target), false, JSON.stringify(target));
});

test("idempotency step selectors derive all sixteen actual kinds with an explicit scalar owner", () => {
  const input = read("idempotency.input.schema.json");
  const canonical = read("idempotency.result.schema.json");
  const outcome = canonical.$defs.outcome;
  // The result's local identifier is a reference alias. The helper must not follow guessed chains.
  assert.deepEqual(
    kindsSupportingSelectors(outcome, ["stepId"], {
      "#/$defs/identifier": canonical.$defs.identifier,
    }),
    [],
  );
  assert.deepEqual(
    kindsSupportingSelectors(outcome, ["stepId"], {
      "#/$defs/identifier": input.$defs.identifier,
    }),
    outcome.properties.kind.enum,
  );
  const references = {
    "#/components/schemas/IdempotencyIdentifier": schemas.IdempotencyIdentifier,
  };
  const kinds = kindsSupportingSelectors(
    schemas.IdempotencyOutcome,
    ["stepId"],
    references,
  );
  assert.equal(kinds.length, 16);
  assert.deepEqual(kinds, outcome.properties.kind.enum);
  for (const kind of kinds) {
    for (const foreign of [
      schemas.ReservationOutcome,
      schemas.AtomicityOutcome,
    ])
      assert.equal(
        eventSupportsSelector(foreign, kind, "stepId", references),
        false,
      );
    for (const selector of [
      "operation",
      "jobId",
      "messageId",
      "attemptId",
      "operationId",
      "requestId",
    ])
      assert.equal(
        eventSupportsSelector(
          schemas.IdempotencyOutcome,
          kind,
          selector,
          references,
        ),
        false,
      );
  }
  const optional = structuredClone(schemas.IdempotencyOutcome);
  optional.required = optional.required.filter((field) => field !== "stepId");
  assert.equal(
    eventSupportsSelector(optional, "ATOMIC_COMMITTED", "stepId", references),
    false,
  );
  for (const owner of [
    null,
    { type: ["string", "null"] },
    { $ref: "#/components/schemas/IdempotencyIdentifier" },
  ])
    assert.equal(
      eventSupportsSelector(
        schemas.IdempotencyOutcome,
        "ATOMIC_COMMITTED",
        "stepId",
        {
          "#/components/schemas/IdempotencyIdentifier": owner,
        },
      ),
      false,
    );
  assert.equal(
    eventSupportsSelector(
      schemas.IdempotencyOutcome,
      "ATOMIC_COMMITTED",
      "stepId",
    ),
    false,
  );
});

test("idempotency step targets accept their model kinds and reject malformed or mixed selectors", () => {
  const ajv = new Ajv2020({ strict: true, strictRequired: false });
  const validatesTarget = ajv.compile(checkpoints.items.properties.target);
  const base = { stepId: "save-b", kind: "REPLAYED_AT_COMMIT", occurrence: 1 };
  for (const kind of schemas.IdempotencyOutcome.properties.kind.enum)
    assert.equal(validatesTarget({ ...base, kind }), true);
  assert.equal(validatesTarget({ ...base, stepId: "s".repeat(32) }), true);
  for (const value of [
    null,
    [],
    true,
    "save-b",
    {},
    { ...base, occurrence: 0 },
    { ...base, occurrence: 2 },
    { ...base, occurrence: 1.5 },
    { ...base, occurrence: "1" },
    { ...base, stepId: null },
    { ...base, stepId: "save-b\n" },
    { ...base, stepId: "s".repeat(33) },
    { ...base, kind: "UNKNOWN" },
    { ...base, kind: "REQUEST_SUCCEEDED" },
    ...[
      "operation",
      "jobId",
      "messageId",
      "attemptId",
      "operationId",
      "requestId",
      "callId",
      "unknown",
    ].map((field) => ({ ...base, [field]: null })),
  ])
    assert.equal(validatesTarget(value), false, JSON.stringify(value));
});
