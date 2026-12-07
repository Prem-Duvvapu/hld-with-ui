import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
const read = (name) =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const api = read("../../contracts/openapi.json"),
  schemas = api.components.schemas;
const derived = read("../src/api/schemas/case-study-detail.schema.json");
const ajv = new Ajv2020({
  strict: true,
  strictRequired: false,
  allErrors: true,
});
addFormats(ajv);
const valid = ajv.compile(derived);
const destinationValid = ajv.compile(schemas.ExperimentDestination);
const catalog = read("../../content/catalog.json");
const details = [
  {
    entry: catalog.find((e) => e.id === "url-shortener"),
    workshop: read("../../content/case-studies/url-shortener/workshop.json"),
    experimentDestinations: [
      {
        topicId: "capacity-estimation",
        status: "published",
        path: "/topics/capacity-estimation",
      },
      {
        topicId: "cache-aside",
        status: "published",
        path: "/topics/cache-aside",
      },
      {
        topicId: "request-flow",
        status: "published",
        path: "/topics/request-flow",
      },
      {
        topicId: "distributed-rate-limiter",
        status: "published",
        path: "/topics/distributed-rate-limiter",
      },
    ],
  },
  {
    entry: catalog.find((e) => e.id === "notification-service"),
    workshop: read(
      "../../content/case-studies/notification-service/workshop.json",
    ),
    experimentDestinations: [
      {
        topicId: "queues-delivery",
        status: "draft",
        path: "/draft/topics/queues-delivery",
      },
      {
        topicId: "idempotency",
        status: "draft",
        path: "/draft/topics/idempotency",
      },
      {
        topicId: "timeouts-retries",
        status: "draft",
        path: "/draft/topics/timeouts-retries",
      },
      {
        topicId: "distributed-rate-limiter",
        status: "published",
        path: "/topics/distributed-rate-limiter",
      },
      {
        topicId: "capacity-estimation",
        status: "published",
        path: "/topics/capacity-estimation",
      },
      {
        topicId: "queues-tail-latency",
        status: "draft",
        path: "/draft/topics/queues-tail-latency",
      },
      {
        topicId: "data-access-models",
        status: "draft",
        path: "/draft/topics/data-access-models",
      },
    ],
  },
];
test("HTTP1.15 declares catalog-resolved workshop destinations without changing authored Workshop1", () => {
  assert.equal(api.info.version, "1.15.0");
  assert.deepEqual(schemas.CaseStudyDetail.required, [
    "entry",
    "workshop",
    "experimentDestinations",
  ]);
  assert.equal(schemas.CaseStudyDetail.additionalProperties, false);
  assert.equal(
    schemas.CaseStudyDetail.properties.experimentDestinations.items.$ref,
    "#/components/schemas/ExperimentDestination",
  );
  assert.equal(schemas.Workshop.properties.schemaVersion.const, 1);
  assert.equal(
    api.paths["/api/v1/case-studies/{id}"].get.responses[200].content[
      "application/json"
    ].schema.$ref,
    "#/components/schemas/CaseStudyDetail",
  );
  assert.doesNotMatch(
    api.paths["/api/v1/case-studies/{id}"].get.description,
    /creates no short links/,
  );
});
test("the lazy workshop schema equals exactly its reachable canonical HTTP definitions", () => {
  const dependencies = new Map();
  function collect(value) {
    if (value === null || typeof value !== "object") return;
    if (typeof value.$ref === "string") {
      assert.ok(value.$ref.startsWith("#/components/schemas/"));
      const name = value.$ref.slice("#/components/schemas/".length);
      assert.ok(schemas[name]);
      if (!dependencies.has(name)) {
        dependencies.set(name, schemas[name]);
        collect(schemas[name]);
      }
    }
    for (const child of Object.values(value)) collect(child);
  }
  collect(schemas.CaseStudyDetail);
  const expected = JSON.parse(
    JSON.stringify({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      ...schemas.CaseStudyDetail,
      $defs: Object.fromEntries(dependencies),
    }).replaceAll("#/components/schemas/", "#/$defs/"),
  );
  assert.deepEqual(derived, expected);
  assert.ok(
    !Object.keys(derived.$defs).some(
      (name) => name.endsWith("Result") || name.endsWith("Input"),
    ),
  );
});
for (const detail of details)
  test(`case detail accepts canonical ${detail.entry.id} shape and explicit destinations`, () =>
    assert.ok(valid(detail), ajv.errorsText(valid.errors)));
test("case response requires a bounded closed destination collection", () => {
  for (const body of [
    { ...details[0], experimentDestinations: undefined },
    { ...details[0], experimentDestinations: null },
    { ...details[0], extra: true },
    {
      ...details[0],
      experimentDestinations: Array.from({ length: 201 }, (_, i) => ({
        topicId: `t${i}`,
        status: "published",
        path: `/topics/t${i}`,
      })),
    },
  ])
    assert.equal(valid(body), false);
  assert.equal(valid({ ...details[0], experimentDestinations: [] }), true);
});
for (const [label, change] of [
  ["unknown status", (row) => ({ ...row, status: "planned" })],
  ["unknown field", (row) => ({ ...row, href: row.path })],
  ["missing path", (row) => ({ ...row, path: undefined })],
  ["null path", (row) => ({ ...row, path: null })],
  ["unbounded identity", (row) => ({ ...row, topicId: "x".repeat(101) })],
  ["whitespace identity", (row) => ({ ...row, topicId: "cache-aside\n" })],
  [
    "absolute route",
    (row) => ({ ...row, path: "https://example.com/topics/cache-aside" }),
  ],
  [
    "protocol relative route",
    (row) => ({ ...row, path: "//example.com/topics/cache-aside" }),
  ],
  ["query route", (row) => ({ ...row, path: row.path + "?view=other" })],
  ["fragment route", (row) => ({ ...row, path: row.path + "#other" })],
  ["whitespace route", (row) => ({ ...row, path: row.path + "\n" })],
])
  test(`destination schema rejects ${label}`, () =>
    assert.equal(
      destinationValid(change(details[0].experimentDestinations[1])),
      false,
    ));
