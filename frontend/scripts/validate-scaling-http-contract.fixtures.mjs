import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../../contracts/${name}`, import.meta.url), "utf8"),
  );
const api = read("openapi.json"),
  schemas = api.components.schemas;
const descriptor = read("examples/scaling-state-descriptor.json");
const ajv = new Ajv2020({
  strict: true,
  strictRequired: false,
  allErrors: true,
});
ajv.addSchema(read("scaling-state.input.schema.json"));
const httpSchema = (name) =>
  JSON.parse(
    JSON.stringify({ ...schemas[name], $defs: schemas }).replaceAll(
      "#/components/schemas/",
      "#/$defs/",
    ),
  );
const checks = {
  input: ajv.compile(httpSchema("ScalingStateInput")),
  result: ajv.compile(httpSchema("ScalingStateResult")),
  descriptor: ajv.compile(httpSchema("ScalingStateDescriptor")),
  canonicalDescriptor: ajv.compile(
    read("scaling-state.descriptor.schema.json"),
  ),
};
const ids = [
  ...descriptor.presets.map((preset) => preset.id),
  "zero-web-queue",
  "recovery-arrival",
  "orphan-running",
  "orphan-queued-missing",
];
const pairs = ids.map((id) => ({
  id,
  input: read(`examples/scaling-state-${id}-input.json`),
  result: read(`examples/scaling-state-${id}-result.json`),
}));
test("scaling HTTP1.17.0 registers actual descriptor/run shapes and shared resource errors", () => {
  assert.equal(api.info.version, "1.17.0");
  const get = api.paths["/api/v1/simulations/scaling-state"].get,
    post = api.paths["/api/v1/simulations/scaling-state/runs"].post;
  assert.equal(
    get.responses[200].content["application/json"].schema.$ref,
    "#/components/schemas/ScalingStateDescriptor",
  );
  assert.equal(post.requestBody.required, true);
  assert.equal(
    post.requestBody.content["application/json"].schema.$ref,
    "#/components/schemas/ScalingStateInput",
  );
  assert.equal(
    post.responses[200].content["application/json"].schema.$ref,
    "#/components/schemas/ScalingStateResult",
  );
  for (const code of [400, 413, 422, 500, 503])
    assert.equal(
      post.responses[code].content["application/json"].schema.$ref,
      "#/components/schemas/ApiError",
    );
  assert.ok(post.responses[503].headers["Retry-After"]);
  assert.equal(
    schemas.ScalingStateResult.properties.input.$ref,
    "#/components/schemas/ScalingStateInput",
  );
  assert.equal(
    schemas.ScalingStateInput.properties.requests.items.$ref,
    "#/components/schemas/ScalingRequest",
  );
});
for (const pair of pairs)
  test(`scaling HTTP exports preserve actual Java ${pair.id} input/result`, () => {
    for (const kind of ["input", "result"])
      assert.equal(
        checks[kind](pair[kind]),
        true,
        JSON.stringify(checks[kind].errors),
      );
    const preset = descriptor.presets.find((preset) => preset.id === pair.id);
    if (preset) assert.deepEqual(preset.input, pair.input);
  });
test("scaling canonical descriptor and HTTP export accept the same actual Java metadata", () => {
  assert.equal(
    checks.descriptor(descriptor),
    true,
    JSON.stringify(checks.descriptor.errors),
  );
  assert.equal(
    checks.canonicalDescriptor(descriptor),
    true,
    JSON.stringify(checks.canonicalDescriptor.errors),
  );
  assert.equal(new Set(descriptor.presets.map((preset) => preset.id)).size, 9);
  assert.ok(
    descriptor.presets.some(
      (preset) => preset.id === descriptor.defaultPresetId,
    ),
  );
});
const rejected = (name, change) =>
  test(`scaling HTTP descriptor rejects ${name}`, () => {
    const value = structuredClone(descriptor);
    change(value);
    assert.equal(checks.descriptor(value), false);
    assert.equal(checks.canonicalDescriptor(value), false);
  });
rejected("unknown root", (value) => {
  value.hidden = true;
});
rejected("unknown bounds", (value) => {
  value.limits.hidden = true;
});
rejected("unknown preset", (value) => {
  value.presets[0].hidden = true;
});
for (const field of Object.keys(descriptor.limits)) {
  rejected(`missing ${field}`, (value) => {
    delete value.limits[field];
  });
  rejected(`changed ${field}`, (value) => {
    value.limits[field]++;
  });
  rejected(`coerced ${field}`, (value) => {
    value.limits[field] = String(value.limits[field]);
  });
}
for (const field of [
  "id",
  "kind",
  "schemaVersion",
  "modelVersion",
  "defaultPresetId",
])
  rejected(`unsupported ${field}`, (value) => {
    value[field] = "unsupported";
  });
for (const field of ["id", "title", "question", "input"])
  rejected(`missing preset ${field}`, (value) => {
    delete value.presets[0][field];
  });
rejected("empty presets", (value) => {
  value.presets = [];
});
rejected("extra preset", (value) => {
  value.presets.push(value.presets[0]);
});
rejected("bad preset identity", (value) => {
  value.presets[0].id = "not-implemented";
});
rejected("noncanonical input version", (value) => {
  value.presets[0].input.modelVersion = "2.0.0";
});
for (const [name, change] of [
  [
    "missing page state",
    (value) => {
      delete value.events[0].postState;
    },
  ],
  [
    "returned theme on initial request",
    (value) => {
      value.initialState.requests[0].returnedTheme = "BLUE";
    },
  ],
  [
    "missing atomic membership",
    (value) => {
      delete value.events.find((event) => event.kind === "STORE_DOWN")
        .affectedReadIds;
    },
  ],
  [
    "external snapshot without store",
    (value) => {
      delete value.events[0].postState.store;
    },
  ],
])
  test(`scaling HTTP result rejects ${name}`, () => {
    const value = structuredClone(
      pairs.find((pair) => pair.id === "external-store-outage").result,
    );
    change(value);
    assert.equal(checks.result(value), false);
  });
