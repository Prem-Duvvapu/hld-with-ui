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
const descriptor = read("examples/replication-descriptor.json");
const ajv = new Ajv2020({
  strict: true,
  strictRequired: false,
  allErrors: true,
});
ajv.addSchema(read("replication.input.schema.json"));
const httpSchema = (name) =>
  JSON.parse(
    JSON.stringify({ ...schemas[name], $defs: schemas }).replaceAll(
      "#/components/schemas/",
      "#/$defs/",
    ),
  );
const checks = {
  input: ajv.compile(httpSchema("ReplicationInput")),
  result: ajv.compile(httpSchema("ReplicationResult")),
  descriptor: ajv.compile(httpSchema("ReplicationDescriptor")),
  canonicalDescriptor: ajv.compile(read("replication.descriptor.schema.json")),
};
const ids = [
  ...descriptor.presets.map((preset) => preset.id),
  "equal-time-loss-copy",
  "early-rejections",
  "no-leader-reads",
  "promoted-wait-then-loss",
];
const pairs = ids.map((id) => ({
  id,
  input: read(`examples/replication-${id}-input.json`),
  result: read(`examples/replication-${id}-result.json`),
}));
test("replication HTTP1.19.0 registers actual descriptor/run shapes and shared resource errors", () => {
  assert.equal(api.info.version, "1.19.0");
  const get = api.paths["/api/v1/simulations/replication"].get,
    post = api.paths["/api/v1/simulations/replication/runs"].post;
  assert.equal(
    get.responses[200].content["application/json"].schema.$ref,
    "#/components/schemas/ReplicationDescriptor",
  );
  assert.equal(post.requestBody.required, true);
  assert.equal(
    post.requestBody.content["application/json"].schema.$ref,
    "#/components/schemas/ReplicationInput",
  );
  assert.equal(
    post.responses[200].content["application/json"].schema.$ref,
    "#/components/schemas/ReplicationResult",
  );
  for (const code of [400, 413, 422, 500, 503])
    assert.equal(
      post.responses[code].content["application/json"].schema.$ref,
      "#/components/schemas/ApiError",
    );
  assert.ok(post.responses[503].headers["Retry-After"]);
  assert.equal(
    schemas.ReplicationResult.properties.input.$ref,
    "#/components/schemas/ReplicationInput",
  );
  assert.equal(
    schemas.ReplicationInput.properties.actions.items.$ref,
    "#/components/schemas/ReplicationAction",
  );
});
for (const pair of pairs)
  test(`replication HTTP exports preserve actual Java ${pair.id} input/result`, () => {
    for (const kind of ["input", "result"])
      assert.equal(
        checks[kind](pair[kind]),
        true,
        JSON.stringify(checks[kind].errors),
      );
    const preset = descriptor.presets.find((preset) => preset.id === pair.id);
    if (preset) assert.deepEqual(preset.input, pair.input);
  });
test("replication canonical descriptor and HTTP export accept the same actual Java metadata", () => {
  for (const check of [checks.descriptor, checks.canonicalDescriptor])
    assert.equal(check(descriptor), true, JSON.stringify(check.errors));
  assert.equal(new Set(descriptor.presets.map((preset) => preset.id)).size, 9);
  assert.ok(
    descriptor.presets.some(
      (preset) => preset.id === descriptor.defaultPresetId,
    ),
  );
  assert.ok(descriptor.presets.every((preset) => preset.question.length > 0));
});
const rejected = (name, change) =>
  test(`replication HTTP descriptor rejects ${name}`, () => {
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
rejected("changed bound", (value) => {
  value.limits.maxActions = 33;
});
rejected("missing prediction prompt", (value) => {
  delete value.presets[0].question;
});
rejected("preset input with an unknown action field", (value) => {
  value.presets[0].input.actions[0].retry = true;
});
rejected("wrong model version", (value) => {
  value.modelVersion = "2.0.0";
});
test("replication HTTP input export rejects transport-visible malformed programs", () => {
  const base = pairs[0].input;
  for (const change of [
    (value) => (value.hidden = true),
    (value) => (value.ackPolicy = "QUORUM"),
    (value) => (value.initialValue = "0"),
    (value) => (value.actions[0].value = 1.5),
    (value) => (value.actions[0].target = "LEADER"),
    (value) => (value.actions = []),
  ]) {
    const value = structuredClone(base);
    change(value);
    assert.equal(checks.input(value), false);
  }
});
