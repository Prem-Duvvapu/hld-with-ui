import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../../contracts/${name}`, import.meta.url), "utf8"),
  );
const inputSchema = read("scaling-state.input.schema.json");
const resultSchema = read("scaling-state.result.schema.json");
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
  "independent-one-node",
  "independent-two-nodes",
  "local-round-robin-miss",
  "local-affinity-skew",
  "external-any-node",
  "local-node-loss",
  "external-node-loss",
  "external-store-pressure",
  "external-store-outage",
  "zero-web-queue",
  "recovery-arrival",
  "orphan-running",
  "orphan-queued-missing",
];
const examples = Object.fromEntries(
  scenarios.map((id) => [
    id,
    Object.fromEntries(
      ["input", "result"].map((kind) => [
        kind,
        read(`examples/scaling-state-${id}-${kind}.json`),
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
const requests = states.flatMap((state) => state.requests);
const reads = states.flatMap((state) => state.store?.reads ?? []);
const find = (values, predicate) => {
  const value = values.find(predicate);
  assert.ok(value, "the actual Java pairs must contain this evidence category");
  return value;
};
const page = (phase) => find(requests, (request) => request.phase === phase);
const lookup = (phase) => find(reads, (read) => read.phase === phase);
const eventOf = (kind) => find(events, (event) => event.kind === kind);
const samples = {
  input: examples["external-store-outage"].input,
  result: examples["external-store-outage"].result,
  node: examples["external-any-node"].input.nodes[0],
  Session: examples["external-any-node"].input.initialSessions[0],
  store: examples["external-any-node"].input.store,
  request: examples["external-any-node"].input.requests[0],
  failure: examples["local-node-loss"].input.nodeFailures[0],
  outage: examples["external-store-outage"].input.storeOutages[0],
  State: examples["external-any-node"].result.initialState,
  NodeState: examples["local-node-loss"].result.initialState.nodes[0],
  WebWorkerState: find(
    states.flatMap((state) => state.nodes.flatMap((node) => node.workers)),
    (worker) => worker.phase === "APP_WORK",
  ),
  Binding: examples["local-affinity-skew"].result.finalState.bindings[0],
  StoreState: examples["external-any-node"].result.finalState.store,
  ReadWorkerState: find(
    states.flatMap((state) => state.store?.workers ?? []),
    (worker) => worker.readId,
  ),
  ReadState: lookup("COMPLETED"),
  RequestState: page("SUCCEEDED"),
  Outcome: examples["external-any-node"].result.outcomes[0],
  Event: eventOf("STORE_DOWN"),
  Metrics: examples["external-store-outage"].result.metrics,
  FailureCounts: examples["external-store-outage"].result.metrics.failures,
  NodeMetrics: examples["external-any-node"].result.metrics.nodes[0],
  StoreMetrics: examples["external-any-node"].result.metrics.store,
};
const schemas = { input: inputSchema, result: resultSchema };
for (const name of [
  "node",
  "Session",
  "store",
  "request",
  "failure",
  "outage",
]) {
  schemas[name] = inputSchema.$defs[name];
  validators[name] = ajv.compile({ $ref: `${inputSchema.$id}#/$defs/${name}` });
}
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
  test(`scaling-state standalone contract rejects ${title}`, () => {
    assert.ok(sample, `missing Java sample for ${title}`);
    const value = structuredClone(sample);
    mutate(value);
    assert.equal(validators[kind](value), false, title);
  });
}

for (const [id, pair] of Object.entries(examples)) {
  test(`actual Java scaling-state ${id} input and result satisfy the contracts`, () => {
    valid("input", pair.input);
    valid("result", pair.result);
    assert.deepEqual(pair.result.input, pair.input);
    assert.deepEqual(
      pair.result.finalState,
      pair.result.events.at(-1).postState,
    );
    assert.deepEqual(
      pair.result.outcomes.map((outcome) => outcome.requestId),
      pair.input.requests.map((request) => request.id),
    );
    pair.result.events.forEach((event, index) => {
      assert.equal(event.sequence, index + 1);
      assert.equal(event.timeMs, event.postState.timeMs);
      if (index)
        assert.ok(event.timeMs >= pair.result.events[index - 1].timeMs);
    });
    assert.equal(Object.hasOwn(pair.result, "seed"), false);
  });
}

test("scaling-state embedded input is exactly the standalone contract with local references", () => {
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
test("actual Java pairs cover all event kinds, page phases, worker phases, read phases and failure reasons", () => {
  for (const [values, name] of [
    [events.map((event) => event.kind), "Kind"],
    [requests.map((request) => request.phase), "Phase"],
    [
      states.flatMap((state) =>
        state.nodes.flatMap((node) =>
          node.workers.map((worker) => worker.phase),
        ),
      ),
      "WorkerPhase",
    ],
    [reads.map((read) => read.phase), "ReadPhase"],
    [
      results.flatMap((result) =>
        result.outcomes.flatMap((outcome) => outcome.reason ?? []),
      ),
      "FailureReason",
    ],
  ])
    assert.deepEqual(
      [...new Set(values)].sort(),
      [...resultSchema.$defs[name].enum].sort(),
    );
});
test("actual Java orphan lookups drain without producing a successful page or resolving its theme", () => {
  for (const id of ["orphan-running", "orphan-queued-missing"]) {
    const result = examples[id].result;
    const orphan = result.finalState.store.reads.find(
      (read) => read.everOrphanedByNodeLoss,
    );
    const caller = result.finalState.requests.find(
      (request) => request.id === orphan.requestId,
    );
    assert.equal(orphan.phase, "COMPLETED");
    assert.equal(orphan.callerWaiting, false);
    assert.equal(caller.phase, "FAILED");
    assert.equal(caller.reason, "NODE_LOST");
    assert.equal(caller.resolvedTheme, undefined);
    assert.equal(caller.returnedTheme, undefined);
    assert.equal(result.finalState.store.outstandingOrphanReads, 0);
    assert.equal(result.metrics.store.readsOrphanedByNodeLoss, 1);
    assert.ok(
      result.metrics.finalTraceTimeMs > result.metrics.lastRequestFinishedAtMs,
    );
  }
});
test("scaling-state permits omitted or explicitly null inapplicable INPUT fields without inventing result facts", () => {
  for (const pair of Object.values(examples)) {
    const input = structuredClone(pair.input);
    if (input.placement !== "EXTERNAL") input.store = null;
    for (const request of input.requests)
      request[
        input.placement === "REQUEST_INPUT" ? "sessionId" : "suppliedTheme"
      ] = null;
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
  for (const [field, shape] of Object.entries(schema.properties)) {
    if (shape.type === "integer" || shape.type === "number") {
      for (const wrong of [
        "1",
        true,
        -1,
        shape.maximum + 1,
        ...(shape.type === "integer" ? [1.5] : []),
      ])
        reject(
          name,
          `${name}.${field} numeric bound/type ${JSON.stringify(wrong)}`,
          (value) => {
            value[field] = wrong;
          },
        );
    }
    if (shape.type === "array") {
      reject(name, `nonarray ${name}.${field}`, (value) => {
        value[field] = {};
      });
      reject(name, `oversized ${name}.${field}`, (value) => {
        value[field] = Array(shape.maxItems + 1).fill(
          value[field]?.[0] ?? samples.Session,
        );
      });
    }
    if (shape.const !== undefined)
      reject(name, `unsupported ${name}.${field}`, (value) => {
        value[field] = "unsupported";
      });
  }
}
for (const name of ["input", "result"])
  for (const field of ["schemaVersion", "modelVersion"])
    reject(name, `${name} unsupported ${field}`, (value) => {
      value[field] = "9.9";
    });
for (const [name, field] of [
  ["node", "id"],
  ["Session", "id"],
  ["Session", "ownerId"],
  ["request", "id"],
  ["request", "sessionId"],
  ["failure", "id"],
  ["failure", "nodeId"],
  ["outage", "id"],
]) {
  for (const wrong of [
    "",
    "A",
    "1a",
    "a\n",
    " a",
    "a ",
    "é",
    "a".repeat(33),
    true,
    1,
  ])
    reject(
      name,
      `invalid ${name}.${field} ${JSON.stringify(wrong)}`,
      (value) => {
        value[field] = wrong;
      },
    );
}
reject("node", "reserved application node ID", (value) => {
  value.id = "session-store";
});
for (const [name, field] of [
  ["input", "placement"],
  ["input", "routing"],
  ["Session", "theme"],
  ["request", "suppliedTheme"],
  ["Event", "kind"],
  ["RequestState", "phase"],
  ["ReadState", "phase"],
  ["WebWorkerState", "phase"],
  ["Outcome", "outcome"],
  ["Outcome", "reason"],
])
  reject(name, `unknown ${name}.${field} enum`, (value) => {
    value[field] = "UNKNOWN";
  });
for (const [id, change, title] of [
  [
    "independent-one-node",
    (value) => {
      value.routing = "SESSION_AFFINITY";
    },
    "affinity without session identity",
  ],
  [
    "independent-one-node",
    (value) => {
      value.initialSessions = [samples.Session];
    },
    "complete input with stored sessions",
  ],
  [
    "independent-one-node",
    (value) => {
      delete value.requests[0].suppliedTheme;
    },
    "complete input without theme",
  ],
  [
    "independent-one-node",
    (value) => {
      value.requests[0].sessionId = "s";
    },
    "complete input with session ID",
  ],
  [
    "local-affinity-skew",
    (value) => {
      value.store = samples.store;
    },
    "local mode with store",
  ],
  [
    "local-affinity-skew",
    (value) => {
      value.storeOutages = [samples.outage];
    },
    "local mode with store outage",
  ],
  [
    "local-affinity-skew",
    (value) => {
      delete value.requests[0].sessionId;
    },
    "session mode without identity",
  ],
  [
    "external-any-node",
    (value) => {
      value.requests[0].suppliedTheme = "BLUE";
    },
    "session mode with supplied theme",
  ],
  [
    "external-any-node",
    (value) => {
      delete value.store;
    },
    "external mode without store",
  ],
  [
    "external-any-node",
    (value) => {
      value.store = null;
    },
    "external mode with null store",
  ],
  [
    "external-any-node",
    (value) => {
      value.initialSessions[0].ownerId = "a";
    },
    "external row owned by app node",
  ],
])
  reject("input", title, change, examples[id].input);
for (const [phase, forbidden] of [
  [
    "NOT_ARRIVED",
    [
      "nodeId",
      "workerId",
      "webStartedAtMs",
      "readId",
      "appStartedAtMs",
      "lookupResult",
      "resolvedTheme",
      "returnedTheme",
      "finishedAtMs",
      "reason",
    ],
  ],
  [
    "WEB_QUEUED",
    [
      "workerId",
      "webStartedAtMs",
      "readId",
      "appStartedAtMs",
      "lookupResult",
      "resolvedTheme",
      "finishedAtMs",
    ],
  ],
  [
    "WAITING_FOR_STORE",
    ["appStartedAtMs", "lookupResult", "resolvedTheme", "finishedAtMs"],
  ],
  ["READ_RESPONSE_READY", ["appStartedAtMs", "returnedTheme", "finishedAtMs"]],
  ["APP_WORK", ["returnedTheme", "reason", "finishedAtMs"]],
  ["FAILED", ["returnedTheme"]],
  ["SUCCEEDED", ["reason"]],
])
  for (const field of forbidden)
    reject(
      "RequestState",
      `${phase} inventing ${field}`,
      (value) => {
        value[field] =
          samples.RequestState[field] ?? samples.Outcome[field] ?? "NODE_LOST";
      },
      page(phase),
    );
for (const [phase, fields] of [
  [
    "APP_WORK",
    [
      "nodeId",
      "workerId",
      "webStartedAtMs",
      "appStartedAtMs",
      "lookupResult",
      "resolvedTheme",
    ],
  ],
  ["READ_RESPONSE_READY", ["readId", "nodeId", "workerId", "lookupResult"]],
  [
    "SUCCEEDED",
    ["finishedAtMs", "returnedTheme", "resolvedTheme", "appStartedAtMs"],
  ],
  ["FAILED", ["reason", "finishedAtMs"]],
])
  for (const field of fields)
    reject(
      "RequestState",
      `${phase} lacking ${field}`,
      (value) => {
        delete value[field];
      },
      page(phase),
    );
for (const field of Object.keys(samples.RequestState).filter(
  (field) => !schemas.RequestState.required.includes(field),
))
  reject("RequestState", `null optional result ${field}`, (value) => {
    value[field] = null;
  });
for (const [phase, fields] of [
  [
    "QUEUED",
    ["startedAtMs", "finishedAtMs", "reason", "lookupResult", "observedTheme"],
  ],
  ["RUNNING", ["finishedAtMs", "reason", "lookupResult", "observedTheme"]],
  ["COMPLETED", ["reason"]],
  ["REFUSED", ["admittedAtMs", "startedAtMs", "lookupResult", "observedTheme"]],
])
  for (const field of fields)
    reject(
      "ReadState",
      `${phase} inventing ${field}`,
      (value) => {
        value[field] = samples.ReadState[field] ?? "STORE_UNAVAILABLE";
      },
      lookup(phase),
    );
for (const field of [
  "admittedAtMs",
  "startedAtMs",
  "finishedAtMs",
  "lookupResult",
])
  reject("ReadState", `completed read lacking ${field}`, (value) => {
    delete value[field];
  });
reject("ReadState", "store read with supplied lookup", (value) => {
  value.lookupResult = "SUPPLIED";
});
reject(
  "ReadState",
  "missing lookup with invented theme",
  (value) => {
    value.observedTheme = "BLUE";
  },
  find(reads, (value) => value.lookupResult === "MISSING"),
);
reject("ReadState", "found lookup without theme", (value) => {
  delete value.observedTheme;
});
reject(
  "ReadState",
  "orphan without loss timestamp",
  (value) => {
    delete value.orphanedAtMs;
  },
  find(reads, (value) => value.everOrphanedByNodeLoss),
);
reject("ReadState", "non-orphan inventing loss timestamp", (value) => {
  value.orphanedAtMs = 0;
});
reject(
  "ReadState",
  "orphan claiming a live waiting caller",
  (value) => {
    value.callerWaiting = true;
  },
  find(reads, (value) => value.everOrphanedByNodeLoss),
);
reject("ReadState", "completed read claiming caller still waits", (value) => {
  value.callerWaiting = true;
});
reject("ReadWorkerState", "read worker missing due time", (value) => {
  delete value.scheduledFinishAtMs;
});
reject("ReadWorkerState", "idle read worker retaining due time", (value) => {
  delete value.readId;
});
reject("WebWorkerState", "app worker missing due time", (value) => {
  delete value.scheduledFinishAtMs;
});
reject("WebWorkerState", "idle web worker claiming request", (value) => {
  value.phase = "IDLE";
});
for (const kind of resultSchema.$defs.Kind.enum) {
  const sample = eventOf(kind);
  const branch = schemas.Event.allOf.find(
    (branch) => branch.if.properties.kind.const === kind,
  ).then;
  for (const field of branch.required)
    reject(
      "Event",
      `${kind} without ${field}`,
      (value) => {
        delete value[field];
      },
      sample,
    );
  for (const [field, shape] of Object.entries(branch.properties)) {
    if (shape === false)
      reject(
        "Event",
        `${kind} claiming inapplicable ${field}`,
        (value) => {
          value[field] =
            samples.Event[field] ?? samples.RequestState[field] ?? "r1";
        },
        sample,
      );
  }
}
for (const id of ["independent-one-node", "external-any-node"]) {
  const external = id === "external-any-node";
  for (const field of ["initialState", "finalState", "metrics"])
    reject(
      "result",
      `${id} ${field} store applicability`,
      (value) => {
        if (external) delete value[field].store;
        else
          value[field].store =
            field === "metrics" ? samples.StoreMetrics : samples.StoreState;
      },
      examples[id].result,
    );
  reject(
    "result",
    `${id} post-event store applicability`,
    (value) => {
      if (external) delete value.events[0].postState.store;
      else value.events[0].postState.store = samples.StoreState;
    },
    examples[id].result,
  );
}
for (const [id, mean, maximum] of [
  ["local-node-loss", "meanSuccessfulLatencyMs", "maxSuccessfulLatencyMs"],
  ["independent-one-node", "meanFailureDurationMs", "maxFailureDurationMs"],
])
  for (const field of [mean, maximum])
    reject(
      "result",
      `empty population inventing ${field}`,
      (value) => {
        value.metrics[field] = 0;
      },
      examples[id].result,
    );
for (const field of [
  "meanSuccessfulLatencyMs",
  "maxSuccessfulLatencyMs",
  "meanFailureDurationMs",
  "maxFailureDurationMs",
])
  reject("Metrics", `nonempty population missing ${field}`, (value) => {
    delete value[field];
  });
for (const [reason, fields] of [
  ["SESSION_MISSING", ["resolvedTheme", "appStartedAtMs"]],
  [
    "NO_HEALTHY_NODE",
    [
      "nodeId",
      "workerId",
      "webStartedAtMs",
      "readId",
      "lookupResult",
      "resolvedTheme",
    ],
  ],
  [
    "WEB_QUEUE_FULL",
    ["workerId", "webStartedAtMs", "readId", "lookupResult", "resolvedTheme"],
  ],
  ["STORE_QUEUE_FULL", ["appStartedAtMs", "lookupResult", "resolvedTheme"]],
  ["STORE_UNAVAILABLE", ["appStartedAtMs", "lookupResult", "resolvedTheme"]],
])
  for (const field of fields)
    reject(
      "RequestState",
      `${reason} fabricating ${field}`,
      (value) => {
        value[field] = samples.RequestState[field] ?? "r1-read";
      },
      find(requests, (value) => value.reason === reason),
    );
reject(
  "NodeState",
  "down node retaining queued pages",
  (value) => {
    value.queuedRequestIds = ["r1"];
  },
  find(
    states.flatMap((state) => state.nodes),
    (value) => !value.available,
  ),
);
reject(
  "StoreState",
  "down store retaining queued reads",
  (value) => {
    value.queuedReadIds = ["r1-read"];
  },
  find(
    states.flatMap((state) => state.store ?? []),
    (value) => !value.available,
  ),
);
reject("Outcome", "successful outcome lacking returned theme", (value) => {
  delete value.returnedTheme;
});
reject(
  "Outcome",
  "failed outcome claiming returned theme",
  (value) => {
    value.returnedTheme = "BLUE";
  },
  find(
    results.flatMap((result) => result.outcomes),
    (value) => value.outcome === "FAILED",
  ),
);
