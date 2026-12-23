import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../../contracts/${name}`, import.meta.url), "utf8"),
  );
const inputSchema = read("partitioning.input.schema.json");
const resultSchema = read("partitioning.result.schema.json");
const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  strictRequired: false,
});
const validators = {
  input: ajv.compile(inputSchema),
  result: ajv.compile(resultSchema),
};
const scenarios = [
  "range-day-locality",
  "hash-day-scatter",
  "range-new-days",
  "hash-new-days",
  "hot-customer",
  "hot-customer-more-partitions",
  "range-split",
  "hash-four-to-five",
  "change-partition-key",
  "missing-key-owner",
  "single-partition",
  "idle-epoch-tie",
];
const examples = Object.fromEntries(
  scenarios.map((id) => [
    id,
    Object.fromEntries(
      ["input", "result"].map((kind) => [
        kind,
        read(`examples/partitioning-${id}-${kind}.json`),
      ]),
    ),
  ]),
);
const results = Object.values(examples).map((pair) => pair.result);
const events = results.flatMap((result) => result.events);
const states = results.flatMap((result) => [
  result.initialState,
  ...result.events.map((event) => event.postState),
  result.finalState,
]);
const epochs = results.flatMap((result) => result.epochs);
const find = (values, predicate) => {
  const value = values.find(predicate);
  assert.ok(value, "the actual Java pairs must contain this evidence category");
  return value;
};
const eventOf = (kind) => find(events, (event) => event.kind === kind);
const stateOf = (strategy) =>
  find(states, (state) => state.layout.strategy === strategy);
const stepOf = (kind) =>
  find(
    Object.values(examples).flatMap((pair) => pair.input.steps),
    (step) => step.kind === kind,
  );
const samples = {
  input: examples["hot-customer-more-partitions"].input,
  result: examples["hot-customer-more-partitions"].result,
  record: examples["hash-new-days"].input.records[0],
  layout: examples["range-split"].input.layout,
  point: stepOf("POINT"),
  scan: stepOf("RANGE_SCAN"),
  insert: stepOf("INSERT"),
  reshard: stepOf("RESHARD"),
  HashState: stateOf("HASH"),
  RangeState: stateOf("RANGE"),
  Point: eventOf("POINT"),
  Insert: eventOf("INSERT"),
  Reshard: eventOf("RESHARD"),
  LoadedEpoch: find(epochs, (epoch) => epoch.totalVisits > 0),
  IdleEpoch: find(epochs, (epoch) => epoch.totalVisits === 0),
  Metrics: examples["hot-customer-more-partitions"].result.metrics,
};
const defOf = {
  record: [inputSchema, "record"],
  layout: [inputSchema, "layout"],
  point: [inputSchema, "step"],
  scan: [inputSchema, "step"],
  insert: [inputSchema, "step"],
  reshard: [inputSchema, "step"],
  HashState: [resultSchema, "State"],
  RangeState: [resultSchema, "State"],
  Point: [resultSchema, "Event"],
  Insert: [resultSchema, "Event"],
  Reshard: [resultSchema, "Event"],
  LoadedEpoch: [resultSchema, "EpochSummary"],
  IdleEpoch: [resultSchema, "EpochSummary"],
  Metrics: [resultSchema, "Metrics"],
};
for (const [name, [schema, def]] of Object.entries(defOf))
  validators[name] = ajv.compile({ $ref: `${schema.$id}#/$defs/${def}` });

function valid(kind, value) {
  assert.equal(
    validators[kind](value),
    true,
    JSON.stringify(validators[kind].errors),
  );
}
function reject(kind, title, mutate) {
  test(`partitioning standalone contract rejects ${title}`, () => {
    const value = structuredClone(samples[kind]);
    mutate(value);
    assert.equal(validators[kind](value), false, title);
  });
}
function accept(kind, title, mutate) {
  test(`partitioning standalone contract accepts ${title}`, () => {
    const value = structuredClone(samples[kind]);
    mutate(value);
    valid(kind, value);
  });
}

for (const [id, pair] of Object.entries(examples)) {
  test(`actual Java partitioning ${id} input and result satisfy the contracts`, () => {
    valid("input", pair.input);
    valid("result", pair.result);
    assert.deepEqual(pair.result.input, pair.input);
    assert.deepEqual(
      pair.result.finalState,
      pair.result.events.at(-1).postState,
    );
    assert.deepEqual(
      pair.result.events.map((event) => event.stepId),
      pair.input.steps.map((step) => step.id),
    );
    pair.result.events.forEach((event, index) => {
      assert.equal(event.sequence, index + 1);
      assert.equal(event.fanOut, event.routedPartitionIds.length);
      assert.equal(event.partitionVisits, event.requestCount * event.fanOut);
      assert.equal(event.crossPartition, event.fanOut > 1);
    });
    assert.equal(
      pair.result.epochs.length,
      pair.result.metrics.reshardSteps + 1,
    );
    assert.equal(Object.hasOwn(pair.result, "seed"), false);
  });
}

test("partitioning embedded input is exactly the standalone contract with local references", () => {
  const expected = structuredClone(inputSchema);
  delete expected.$id;
  delete expected.$schema;
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(resultSchema.$defs.input).replaceAll(
        "#/$defs/input/$defs/",
        "#/$defs/",
      ),
    ),
    expected,
  );
});

test("actual Java partitioning pairs cover every step kind, routing, strategy and key field", () => {
  for (const [values, name, schema] of [
    [events.map((event) => event.kind), "StepKind", inputSchema],
    [events.map((event) => event.routing), "Routing", resultSchema],
    [states.map((state) => state.layout.strategy), "Strategy", inputSchema],
    [states.map((state) => state.layout.keyField), "KeyField", inputSchema],
  ])
    assert.deepEqual(
      [...new Set(values)].sort(),
      [...schema.$defs[name].enum].sort(),
    );
  assert.ok(events.some((event) => event.crossPartition));
  assert.ok(events.some((event) => event.moves.length > 0));
  assert.ok(epochs.some((epoch) => epoch.hottestPartitionIds.length > 1));
  assert.ok(epochs.some((epoch) => epoch.closedByStepId));
  assert.ok(
    events.some(
      (event) =>
        event.kind === "POINT" &&
        event.fanOut === 1 &&
        event.matchedRecordIds.length === 0,
    ),
  );
});

// Closed shapes, versions, enums, types and bounds.
reject("input", "an unknown top-level field", (value) => (value.extra = 1));
reject(
  "input",
  "an unsupported schema version",
  (value) => (value.schemaVersion = "1.1"),
);
reject(
  "input",
  "an unsupported model version",
  (value) => (value.modelVersion = "1.0.1"),
);
reject("input", "no records", (value) => (value.records = []));
reject("input", "more than 24 initial records", (value) => {
  value.records = Array.from({ length: 25 }, (_, i) => ({
    id: `r${i}`,
    customer: i,
    day: i,
  }));
});
reject("input", "more than 24 steps", (value) => {
  value.steps = Array.from({ length: 25 }, () => value.steps[0]);
});
reject("input", "a missing layout", (value) => delete value.layout);
reject("record", "an unknown record field", (value) => (value.region = "eu"));
reject("record", "a malformed record id", (value) => (value.id = "Order-1"));
reject(
  "record",
  "an over-long record id",
  (value) => (value.id = "a".repeat(33)),
);
reject("record", "a key above 999", (value) => (value.day = 1000));
reject("record", "a negative key", (value) => (value.customer = -1));
reject("record", "a fractional key", (value) => (value.customer = 1.5));
reject("record", "a string key", (value) => (value.day = "12"));
reject("record", "a missing attribute", (value) => delete value.day);
reject("layout", "an unknown strategy", (value) => (value.strategy = "LIST"));
reject(
  "layout",
  "an unknown key field",
  (value) => (value.keyField = "REGION"),
);
reject("layout", "no partitions", (value) => (value.partitions = []));
reject("layout", "more than six partitions", (value) => {
  value.partitions = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}` }));
});
reject(
  "layout",
  "an upper bound of zero",
  (value) => (value.partitions[0].upperExclusive = 0),
);
reject(
  "layout",
  "an upper bound above 999",
  (value) => (value.partitions[0].upperExclusive = 1000),
);
reject(
  "layout",
  "an unknown partition field",
  (value) => (value.partitions[0].node = "a"),
);
reject("layout", "a hash partition with an upper bound", (value) => {
  value.strategy = "HASH";
});
accept("layout", "a hash layout without upper bounds", (value) => {
  value.strategy = "HASH";
  value.partitions.forEach((partition) => delete partition.upperExclusive);
});

// Step-kind applicability: applicable fields required, inapplicable fields absent or null.
reject("point", "a point without a value", (value) => delete value.value);
reject("point", "a point with a zero count", (value) => (value.count = 0));
reject("point", "a point count above 1000", (value) => (value.count = 1001));
reject("point", "a point with range bounds", (value) => (value.from = 1));
reject(
  "point",
  "a point with a record",
  (value) => (value.record = samples.record),
);
reject("point", "an unknown step kind", (value) => (value.kind = "JOIN"));
accept("point", "explicit null inapplicable fields", (value) => {
  Object.assign(value, { from: null, to: null, record: null, layout: null });
});
reject("scan", "a scan without an upper bound", (value) => delete value.to);
reject("scan", "a scan with a point value", (value) => (value.value = 3));
reject("scan", "a scan without a field", (value) => delete value.field);
reject("insert", "an insert without a record", (value) => delete value.record);
reject("insert", "an insert with a count", (value) => (value.count = 1));
reject("insert", "an insert with a field", (value) => (value.field = "DAY"));
reject(
  "insert",
  "an insert with a malformed record",
  (value) => (value.record.extra = 1),
);
reject("reshard", "a reshard without a layout", (value) => delete value.layout);
reject("reshard", "a reshard with a count", (value) => (value.count = 5));
reject(
  "reshard",
  "a reshard with an invalid layout",
  (value) => (value.layout.partitions = []),
);

// Result shapes and applicability.
reject("result", "an unknown result field", (value) => (value.seed = 1));
reject(
  "result",
  "another simulation id",
  (value) => (value.simulationId = "replication"),
);
reject("result", "an unfinished status", (value) => (value.status = "running"));
reject("result", "more than five epochs", (value) => {
  value.epochs = Array.from({ length: 6 }, () => value.epochs[0]);
});
reject(
  "result",
  "an embedded input with unknown fields",
  (value) => (value.input.extra = true),
);
reject("HashState", "hash partitions with range bounds", (value) => {
  value.partitions[0].lowestKey = 0;
});
reject("HashState", "a hash partition without its bucket", (value) => {
  delete value.partitions[0].hashBucket;
});
reject("HashState", "a hash placement without its key hash", (value) => {
  delete value.records[0].keyHash;
});
reject("HashState", "a key hash beyond 32 unsigned bits", (value) => {
  value.records[0].keyHash = 4294967296;
});
reject("HashState", "an explicit null fact", (value) => {
  value.partitions[0].lowestKey = null;
});
reject("RangeState", "range partitions with a hash bucket", (value) => {
  value.partitions[0].hashBucket = 0;
});
reject("RangeState", "a range placement with a key hash", (value) => {
  value.records[0].keyHash = 1;
});
reject("RangeState", "a range partition without its highest key", (value) => {
  delete value.partitions[0].highestKey;
});
reject(
  "RangeState",
  "negative visits",
  (value) => (value.partitions[0].visits = -1),
);
reject("RangeState", "a zero-unit hot key", (value) => {
  value.keyLoads = [{ keyValue: 1, partitionId: "p1", units: 0 }];
});
reject("Point", "an unknown routing", (value) => (value.routing = "NEARBY"));
reject("Point", "a request routed nowhere", (value) => {
  value.routedPartitionIds = [];
  value.fanOut = 0;
});
reject("Point", "a request carrying moves", (value) => {
  value.moves = [
    { recordId: "order-01", fromPartitionId: "p1", toPartitionId: "p2" },
  ];
});
reject(
  "Point",
  "a request labeled as not a request",
  (value) => (value.routing = "NOT_A_REQUEST"),
);
reject(
  "Insert",
  "a broadcast insert",
  (value) => (value.routing = "BROADCAST"),
);
reject("Insert", "an insert with two matches", (value) => {
  value.matchedRecordIds = ["order-01", "order-02"];
});
reject("Reshard", "a reshard with routed partitions", (value) => {
  value.routedPartitionIds = ["p1"];
});
reject(
  "Reshard",
  "a reshard with request visits",
  (value) => (value.partitionVisits = 1),
);
reject(
  "Reshard",
  "a reshard labeled targeted",
  (value) => (value.routing = "TARGETED"),
);
reject(
  "Reshard",
  "a move with an unknown field",
  (value) => (value.moves[0].bytes = 10),
);
reject("LoadedEpoch", "a loaded epoch without peak-to-even", (value) => {
  delete value.peakToEvenPermille;
});
reject("LoadedEpoch", "a loaded epoch without a hottest partition", (value) => {
  value.hottestPartitionIds = [];
});
reject("LoadedEpoch", "peak-to-even below perfectly even", (value) => {
  value.peakToEvenPermille = 999;
});
reject("IdleEpoch", "an idle epoch with peak-to-even", (value) => {
  value.peakToEvenPermille = 1000;
});
reject("IdleEpoch", "an idle epoch with a hottest partition", (value) => {
  value.hottestPartitionIds = ["p1"];
});
reject(
  "IdleEpoch",
  "a null closing step",
  (value) => (value.closedByStepId = null),
);
reject("Metrics", "an unknown metric", (value) => (value.throughput = 1));
reject(
  "Metrics",
  "more than four reshards",
  (value) => (value.reshardSteps = 5),
);
reject("Metrics", "zero final records", (value) => (value.finalRecords = 0));
