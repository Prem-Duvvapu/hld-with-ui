import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../../contracts/${name}`, import.meta.url), "utf8"),
  );
const inputSchema = read("replication.input.schema.json");
const resultSchema = read("replication.result.schema.json");
const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  strictRequired: false,
});
const validators = {
  input: ajv.compile(inputSchema),
  result: ajv.compile(resultSchema),
};
const replicationScenarios = [
  "local-stale-read",
  "received-not-visible",
  "wait-for-apply",
  "local-ack-loss",
  "received-survives",
  "uncertain-retained",
  "replica-loss-waits",
  "new-epoch-write",
  "equal-time-copy-loss",
  "equal-time-loss-copy",
  "early-rejections",
  "no-leader-reads",
  "promoted-wait-then-loss",
];
const examples = Object.fromEntries(
  replicationScenarios.map((id) => [
    id,
    Object.fromEntries(
      ["input", "result"].map((kind) => [
        kind,
        read(`examples/replication-${id}-${kind}.json`),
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
const writes = states.flatMap((state) => state.writes);
const reads = states.flatMap((state) => state.reads);
const find = (values, predicate) => {
  const value = values.find(predicate);
  assert.ok(value, "the actual Java pairs must contain this evidence category");
  return value;
};
const writeIn = (status) =>
  find(writes, (write) => write.callerStatus === status);
const readIn = (freshness) =>
  find(reads, (value) => value.freshness === freshness);
const eventOf = (predicate) => find(events, predicate);
const event = (id, actionId) =>
  examples[id].result.events.find((value) => value.actionId === actionId);
const finalWrite = (id, writeId) =>
  examples[id].result.finalState.writes.find((value) => value.id === writeId);
const lastRead = (id) => examples[id].result.finalState.reads.at(-1);

const samples = {
  input: examples["no-leader-reads"].input,
  result: examples["no-leader-reads"].result,
  action: examples["local-stale-read"].input.actions[0],
  State: examples["local-ack-loss"].result.finalState,
  Node: examples["local-stale-read"].result.finalState.leader,
  Entry: examples["local-stale-read"].result.finalState.leader.received[0],
  Write: writeIn("ACKNOWLEDGED"),
  Read: readIn("BEHIND_LEADER_PREFIX"),
  Event: event("local-stale-read", "write-w1"),
  Metrics: examples["local-ack-loss"].result.metrics,
};
const schemas = { input: inputSchema, result: resultSchema };
for (const name of Object.keys(samples).filter((name) => !validators[name])) {
  schemas[name] = resultSchema.$defs[name];
  validators[name] = ajv.compile({
    $ref: `${resultSchema.$id}#/$defs/${name}`,
  });
}
function valid(kind, value) {
  assert.equal(
    validators[kind](value),
    true,
    JSON.stringify(validators[kind].errors),
  );
}
function reject(kind, title, mutate, sample = samples[kind]) {
  test(`replication standalone contract rejects ${title}`, () => {
    assert.ok(sample, `missing Java sample for ${title}`);
    const value = structuredClone(sample);
    mutate(value);
    assert.equal(validators[kind](value), false, title);
  });
}

for (const [id, pair] of Object.entries(examples)) {
  test(`actual Java replication ${id} input and result satisfy the contracts`, () => {
    valid("input", pair.input);
    valid("result", pair.result);
    assert.deepEqual(pair.result.input, pair.input);
    assert.equal(pair.result.events.length, pair.input.actions.length);
    assert.deepEqual(
      pair.result.finalState,
      pair.result.events.at(-1).postState,
    );
    pair.result.events.forEach((value, index) => {
      assert.equal(value.sequence, index + 1);
      assert.equal(value.actionId, pair.input.actions[index].id);
      assert.equal(value.kind, pair.input.actions[index].kind);
      assert.equal(value.timeMs, value.postState.timeMs);
    });
    assert.equal(Object.hasOwn(pair.result, "seed"), false);
  });
}

test("replication embedded input is exactly the standalone contract with shared local definitions", () => {
  const { $schema, $id, title, description, $defs, ...shape } = inputSchema;
  assert.ok($schema && $id && title && description);
  assert.deepEqual(resultSchema.$defs.input, shape);
  for (const [name, definition] of Object.entries($defs))
    assert.deepEqual(resultSchema.$defs[name], definition, name);
});

test("actual Java pairs cover every action kind, outcome, caller status and read freshness", () => {
  for (const [values, name] of [
    [events.map((value) => value.kind), "Kind"],
    [events.map((value) => value.outcome), "Outcome"],
    [writes.map((value) => value.callerStatus), "CallerStatus"],
    [reads.map((value) => value.freshness), "Freshness"],
    [results.map((value) => value.input.ackPolicy), "AckPolicy"],
  ])
    assert.deepEqual(
      [...new Set(values)].sort(),
      [...resultSchema.$defs[name].enum].sort(),
      name,
    );
});

test("actual Java pairs carry the required replication scenario evidence", () => {
  // Local acknowledgment then follower read before transfer observes the old value.
  const stale = examples["local-stale-read"].result.finalState.reads;
  assert.deepEqual(
    stale.map((value) => [value.value, value.freshness]),
    [
      [0, "BEHIND_LEADER_PREFIX"],
      [7, "CURRENT_LEADER_PREFIX"],
    ],
  );
  assert.equal(finalWrite("local-stale-read", "w1").acknowledgedAtMs, 0);

  // Received is not visible: acknowledged on receipt while the follower still reads 0.
  assert.deepEqual(
    event("received-not-visible", "copy").newlyAcknowledgedWriteIds,
    ["w1"],
  );
  const notVisible = event("received-not-visible", "read-before").postState;
  assert.equal(notVisible.replica.received.length, 1);
  assert.equal(notVisible.replica.applied.length, 0);
  assert.equal(notVisible.reads.at(-1).value, 0);

  // Waiting for application ends only at the actual apply action.
  assert.deepEqual(
    event("wait-for-apply", "copy").newlyAcknowledgedWriteIds,
    [],
  );
  assert.deepEqual(event("wait-for-apply", "apply").newlyAcknowledgedWriteIds, [
    "w1",
  ]);
  assert.equal(finalWrite("wait-for-apply", "w1").acknowledgedAtMs, 20);

  // Local acknowledgment then loss before transfer: the promoted prefix omits the write.
  const lost = examples["local-ack-loss"].result;
  assert.deepEqual(lost.metrics.acknowledgedMissingOnPromotion, ["w1"]);
  assert.equal(lost.finalState.replica.received.length, 0);
  assert.equal(lastRead("local-ack-loss").value, 0);
  assert.equal(finalWrite("local-ack-loss", "w1").callerStatus, "ACKNOWLEDGED");

  // Received prefix then loss: promotion replays it into the applied prefix.
  const survives = event("received-survives", "promote").postState;
  assert.deepEqual(survives.replica.applied, survives.replica.received);
  assert.equal(survives.replica.visibleValue, 7);
  assert.equal(survives.epoch, 2);

  // Loss before acknowledgment keeps the caller uncertain even when the effect is retained.
  assert.deepEqual(event("uncertain-retained", "loss").newlyUncertainWriteIds, [
    "w1",
  ]);
  assert.equal(
    finalWrite("uncertain-retained", "w1").callerStatus,
    "UNCERTAIN",
  );
  assert.equal(lastRead("uncertain-retained").value, 7);

  // Replica loss: a stronger condition stays waiting; no fallback is invented.
  assert.equal(event("replica-loss-waits", "copy").outcome, "REJECTED");
  assert.equal(finalWrite("replica-loss-waits", "w1").callerStatus, "WAITING");
  assert.equal(examples["replica-loss-waits"].result.metrics.waitingWrites, 1);

  // Stale promotion then an epoch 2 write: the missing receipt stays in audit evidence.
  const epoch = examples["new-epoch-write"].result;
  assert.deepEqual(epoch.finalState.acknowledgedMissingOnPromotion, ["w1"]);
  assert.deepEqual(
    epoch.finalState.replica.received.map((value) => [
      value.writeId,
      value.epoch,
      value.position,
    ]),
    [["w2", 2, 1]],
  );
  assert.equal(finalWrite("new-epoch-write", "w1").position, 1);
  assert.equal(finalWrite("new-epoch-write", "w1").epoch, 1);

  // Equal-time order: copy-then-loss retains w1; loss-then-copy rejects the copy.
  const copyFirst = examples["equal-time-copy-loss"].result.finalState;
  const lossFirst = examples["equal-time-loss-copy"].result.finalState;
  assert.equal(copyFirst.replica.received.length, 1);
  assert.equal(lossFirst.replica.received.length, 0);
  assert.equal(event("equal-time-loss-copy", "copy").outcome, "REJECTED");
  assert.equal(
    finalWrite("equal-time-copy-loss", "w1").callerStatus,
    "ACKNOWLEDGED",
  );
  assert.equal(
    finalWrite("equal-time-loss-copy", "w1").callerStatus,
    "UNCERTAIN",
  );
});

test("actual Java pairs record early rejection, repeated actions and no-leader reads", () => {
  for (const actionId of ["copy-early", "apply-early", "promote-early"])
    assert.equal(event("early-rejections", actionId).outcome, "REJECTED");
  for (const actionId of ["copy-again", "apply-again"])
    assert.equal(event("early-rejections", actionId).outcome, "NO_CHANGE");
  const early = examples["early-rejections"].result;
  assert.deepEqual(
    early.initialState.replica,
    early.events[2].postState.replica,
  );

  const noLeader = examples["no-leader-reads"].result;
  const [follower, oldLeader, promotedRead] = noLeader.finalState.reads;
  // Received but unapplied before loss: the follower still answers the initial value.
  assert.equal(follower.freshness, "NO_LEADER_REFERENCE");
  assert.equal(follower.value, 0);
  assert.equal(
    event("no-leader-reads", "read-follower").postState.replica.received.length,
    1,
  );
  // Promotion replays the received prefix, so the promoted leader answers 7.
  assert.equal(promotedRead.freshness, "CURRENT_LEADER_PREFIX");
  assert.equal(promotedRead.value, 7);
  assert.equal(oldLeader.freshness, "UNAVAILABLE");
  assert.equal(Object.hasOwn(oldLeader, "value"), false);
  assert.equal(event("no-leader-reads", "loss-again").outcome, "NO_CHANGE");
  assert.equal(finalWrite("no-leader-reads", "w2").callerStatus, "REJECTED");
  for (const actionId of ["promote-again", "copy-after", "apply-after"])
    assert.equal(event("no-leader-reads", actionId).outcome, "REJECTED");

  const promoted = examples["promoted-wait-then-loss"].result;
  assert.deepEqual(
    event("promoted-wait-then-loss", "promoted-loss").newlyUncertainWriteIds,
    ["w2"],
  );
  assert.equal(
    finalWrite("promoted-wait-then-loss", "w3").callerStatus,
    "REJECTED",
  );
  assert.equal(promoted.finalState.activeLeader, undefined);
  assert.equal(lastRead("promoted-wait-then-loss").freshness, "UNAVAILABLE");
});

test("actual Java prefixes never shrink and earlier snapshots keep their own evidence", () => {
  for (const result of results) {
    const snapshots = [
      result.initialState,
      ...result.events.map((value) => value.postState),
    ];
    snapshots.slice(1).forEach((state, index) => {
      const before = snapshots[index];
      for (const node of ["leader", "replica"]) {
        assert.ok(state[node].received.length >= before[node].received.length);
        assert.ok(state[node].applied.length >= before[node].applied.length);
        assert.deepEqual(
          state[node].received.slice(0, before[node].received.length),
          before[node].received,
        );
        assert.deepEqual(
          state[node].applied,
          state[node].received.slice(0, state[node].applied.length),
        );
      }
      assert.ok(state.reads.length >= before.reads.length);
    });
    assert.ok(
      result.initialState.writes.every(
        (value) => value.callerStatus === "NOT_STARTED",
      ),
    );
    assert.deepEqual(result.initialState.reads, []);
  }
});

test("replication permits omitted or explicitly null inapplicable INPUT fields", () => {
  for (const pair of Object.values(examples)) {
    const input = structuredClone(pair.input);
    for (const action of input.actions)
      for (const field of ["writeId", "value", "throughWriteId", "target"])
        action[field] ??= null;
    valid("input", input);
  }
  for (const [name, sample] of Object.entries(samples)) valid(name, sample);
});

// Each closed object rejects unknown properties and required-field loss/nulls.
for (const [name, schema] of Object.entries(schemas)) {
  reject(name, `unknown ${name} property`, (value) => {
    value.unmodeled = true;
  });
  for (const field of schema.required) {
    reject(name, `missing ${name}.${field}`, (value) => {
      delete value[field];
    });
    reject(name, `null ${name}.${field}`, (value) => {
      value[field] = null;
    });
  }
}

// Versions, enums, coercions, fractional integers, identities and bounds.
for (const [field, wrong] of [
  ["schemaVersion", "1.1"],
  ["modelVersion", "1.0.1"],
  ["ackPolicy", "QUORUM"],
  ["ackPolicy", "local"],
  ["initialValue", 101],
  ["initialValue", -1],
  ["initialValue", 1.5],
  ["initialValue", "0"],
  ["actions", []],
])
  reject("input", `input.${field} ${JSON.stringify(wrong)}`, (value) => {
    value[field] = wrong;
  });
reject("input", "33 actions", (value) => {
  value.actions = Array.from({ length: 33 }, (_, index) => ({
    id: `r${index}`,
    timeMs: 0,
    kind: "READ",
    target: "LEADER",
  }));
});
reject("input", "13 writes", (value) => {
  value.actions = Array.from({ length: 13 }, (_, index) => ({
    id: `a${index}`,
    timeMs: 0,
    kind: "WRITE",
    writeId: `w${index}`,
    value: 1,
  }));
});
test("replication input accepts exactly 12 writes within 32 actions", () => {
  const value = structuredClone(samples.input);
  value.actions = [
    ...Array.from({ length: 12 }, (_, index) => ({
      id: `a${index}`,
      timeMs: index,
      kind: "WRITE",
      writeId: `w${index}`,
      value: 100,
    })),
    ...Array.from({ length: 20 }, (_, index) => ({
      id: `r${index}`,
      timeMs: 10000,
      kind: "READ",
      target: "REPLICA",
    })),
  ];
  valid("input", value);
});
for (const [field, wrong] of [
  ["id", "Write-w1"],
  ["id", "1write"],
  ["id", "a".repeat(33)],
  ["id", ""],
  ["timeMs", 10001],
  ["timeMs", -1],
  ["timeMs", 1.5],
  ["timeMs", "0"],
  ["kind", "ELECT"],
  ["writeId", "W1"],
  ["value", 101],
  ["value", true],
])
  reject("action", `action.${field} ${JSON.stringify(wrong)}`, (value) => {
    value[field] = wrong;
  });
// Per-kind field applicability.
const actionOf = (kind) =>
  find(
    Object.values(examples).flatMap((pair) => pair.input.actions),
    (value) => value.kind === kind,
  );
for (const [kind, field, wrong] of [
  ["WRITE", "writeId", undefined],
  ["WRITE", "value", undefined],
  ["WRITE", "value", null],
  ["WRITE", "throughWriteId", "w1"],
  ["WRITE", "target", "LEADER"],
  ["TRANSFER", "throughWriteId", undefined],
  ["TRANSFER", "writeId", "w9"],
  ["TRANSFER", "target", "REPLICA"],
  ["APPLY", "throughWriteId", null],
  ["APPLY", "value", 3],
  ["READ", "target", undefined],
  ["READ", "target", "OBSERVER"],
  ["READ", "throughWriteId", "w1"],
  ["LOSE_LEADER", "target", "LEADER"],
  ["LOSE_REPLICA", "writeId", "w1"],
  ["PROMOTE", "target", "REPLICA"],
  ["PROMOTE", "throughWriteId", "w1"],
])
  reject(
    "action",
    `${kind} with ${field}=${JSON.stringify(wrong)}`,
    (value) => {
      if (wrong === undefined) delete value[field];
      else value[field] = wrong;
    },
    actionOf(kind),
  );

reject("result", "a different simulationId", (value) => {
  value.simulationId = "scaling-state";
});
reject("result", "an unfinished status", (value) => {
  value.status = "running";
});
reject("result", "an embedded input with an unknown field", (value) => {
  value.input.actions[0].retry = true;
});
reject("result", "an explicit null fact", (value) => {
  value.finalState.activeLeader = null;
});
reject("result", "an empty event list", (value) => {
  value.events = [];
});
reject("Entry", "position zero", (value) => {
  value.position = 0;
});
reject("Entry", "a third epoch", (value) => {
  value.epoch = 3;
});
reject("Node", "a non-boolean availability", (value) => {
  value.available = "true";
});
reject("Node", "an oversized prefix", (value) => {
  value.received = Array(13).fill(samples.Entry);
});
reject("State", "a node in the wrong slot", (value) => {
  value.leader.id = "REPLICA";
});
reject("State", "a promoted state still in epoch 1", (value) => {
  value.epoch = 1;
});
reject(
  "State",
  "an unpromoted state in epoch 2",
  (value) => {
    value.epoch = 2;
  },
  examples["local-stale-read"].result.finalState,
);
reject(
  "State",
  "an unpromoted follower serving as leader",
  (value) => {
    value.activeLeader = "REPLICA";
  },
  examples["local-stale-read"].result.finalState,
);
reject(
  "State",
  "missing-on-promotion evidence before any promotion",
  (value) => {
    value.acknowledgedMissingOnPromotion = ["w1"];
  },
  examples["local-stale-read"].result.finalState,
);
reject("State", "an unavailable active leader", (value) => {
  value.replica.available = false;
});
reject(
  "State",
  "a promoted original leader",
  (value) => {
    value.activeLeader = "LEADER";
  },
  examples["no-leader-reads"].result.finalState,
);

for (const field of [
  "acceptedAtMs",
  "acceptingNode",
  "epoch",
  "position",
  "acknowledgedAtMs",
])
  reject("Write", `an acknowledged write without ${field}`, (value) => {
    delete value[field];
  });
reject(
  "Write",
  "an uncertain caller with an acknowledgment time",
  (value) => {
    value.acknowledgedAtMs = value.acceptedAtMs;
  },
  writeIn("UNCERTAIN"),
);
reject(
  "Write",
  "a waiting caller without placement",
  (value) => {
    delete value.position;
  },
  writeIn("WAITING"),
);
for (const status of ["NOT_STARTED", "REJECTED"])
  reject(
    "Write",
    `a ${status} write claiming placement`,
    (value) => {
      value.acceptedAtMs = 0;
      value.acceptingNode = "LEADER";
      value.epoch = 1;
      value.position = 1;
    },
    writeIn(status),
  );
reject("Write", "an unknown caller status", (value) => {
  value.callerStatus = "RETRIED";
});

reject(
  "Read",
  "an unavailable node returning a value",
  (value) => {
    value.value = 0;
  },
  readIn("UNAVAILABLE"),
);
reject(
  "Read",
  "a no-leader read claiming a leader reference",
  (value) => {
    value.referenceWriteId = "w1";
  },
  readIn("NO_LEADER_REFERENCE"),
);
reject("Read", "a behind read without its reference write", (value) => {
  delete value.referenceWriteId;
});
reject(
  "Read",
  "a current read without a value",
  (value) => {
    delete value.value;
  },
  readIn("CURRENT_LEADER_PREFIX"),
);
reject("Read", "a fresh label outside the model", (value) => {
  value.freshness = "FRESH";
});

reject(
  "Event",
  "a rejected action that acknowledges",
  (value) => {
    value.newlyAcknowledgedWriteIds = ["w1"];
  },
  eventOf((value) => value.outcome === "REJECTED"),
);
reject(
  "Event",
  "an unchanged action that creates uncertainty",
  (value) => {
    value.newlyUncertainWriteIds = ["w1"];
  },
  eventOf((value) => value.outcome === "NO_CHANGE"),
);
reject(
  "Event",
  "a read that acknowledges",
  (value) => {
    value.newlyAcknowledgedWriteIds = ["w1"];
  },
  eventOf((value) => value.kind === "READ" && value.outcome === "EXECUTED"),
);
reject(
  "Event",
  "a promotion that manufactures acknowledgment",
  (value) => {
    value.newlyAcknowledgedWriteIds = ["w1"];
  },
  eventOf((value) => value.kind === "PROMOTE" && value.outcome === "EXECUTED"),
);
reject("Event", "a write that creates uncertainty", (value) => {
  value.newlyUncertainWriteIds = ["w1"];
});
reject("Event", "an unchanged write", (value) => {
  value.outcome = "NO_CHANGE";
});
reject(
  "Event",
  "a rejected node loss",
  (value) => {
    value.outcome = "REJECTED";
  },
  eventOf((value) => value.kind === "LOSE_LEADER"),
);
reject("Event", "sequence zero", (value) => {
  value.sequence = 0;
});
reject("Event", "an empty explanation", (value) => {
  value.explanation = "";
});
for (const [field, wrong] of [
  ["authoredActions", 0],
  ["authoredActions", 33],
  ["authoredWrites", 13],
  ["acknowledgedWrites", -1],
  ["successfulReads", 1.5],
  ["behindLeaderReads", "1"],
])
  reject("Metrics", `metrics.${field} ${JSON.stringify(wrong)}`, (value) => {
    value[field] = wrong;
  });
