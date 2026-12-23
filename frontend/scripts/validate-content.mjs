import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { eventSupportsSelector } from "./event-selector-capabilities.mjs";

const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(frontendRoot, "..");
const contentRoot = resolve(root, "content");
const errors = [];
const schemaValidators = new Map();
const readJson = (path) =>
  JSON.parse(readFileSync(resolve(root, path), "utf8"));
const catalog = readJson("content/catalog.json");
const openapi = readJson("contracts/openapi.json");

const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  strictRequired: false,
});
addFormats(ajv);
ajv.addFormat("int64", true);

function validateSchema(schemaPath, value, label) {
  let validate = schemaValidators.get(schemaPath);
  if (!validate) {
    validate = ajv.compile(readJson(schemaPath));
    schemaValidators.set(schemaPath, validate);
  }
  if (!validate(value)) {
    for (const issue of validate.errors ?? []) {
      errors.push(`${label}${issue.instancePath || "/"} ${issue.message}`);
    }
  }
}

function unique(values, label) {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) errors.push(`${label}: duplicate ${value}`);
    seen.add(value);
  }
}

function contentFile(relativePath, entryId) {
  const absolute = resolve(contentRoot, relativePath);
  if (!absolute.startsWith(contentRoot + sep)) {
    errors.push(`${entryId}: path escapes content root: ${relativePath}`);
  } else if (!existsSync(absolute)) {
    errors.push(`${entryId}: missing content file: ${relativePath}`);
  }
  return absolute;
}

validateSchema("contracts/catalog.schema.json", catalog, "catalog");

function openApiSchema(name) {
  const serialized = JSON.stringify({
    ...openapi.components.schemas[name],
    $defs: openapi.components.schemas,
  }).replaceAll("#/components/schemas/", "#/$defs/");
  return JSON.parse(serialized);
}

for (const example of ["request-flow-baseline", "request-flow-overload"]) {
  const input = readJson(`contracts/examples/${example}.json`);
  const validate = ajv.compile(openApiSchema("RequestFlowInput"));
  if (!validate(input)) {
    for (const issue of validate.errors ?? []) {
      errors.push(`${example}${issue.instancePath || "/"} ${issue.message}`);
    }
  }
}

// Standalone model examples do not register endpoints or publication capabilities.
for (const scenario of [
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
]) {
  for (const kind of ["input", "result"]) {
    const example = `scaling-state-${scenario}-${kind}`;
    validateSchema(
      `contracts/scaling-state.${kind}.schema.json`,
      readJson(`contracts/examples/${example}.json`),
      example,
    );
  }
}

for (const scenario of [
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
]) {
  for (const kind of ["input", "result"]) {
    const example = `replication-${scenario}-${kind}`;
    validateSchema(
      `contracts/replication.${kind}.schema.json`,
      readJson(`contracts/examples/${example}.json`),
      example,
    );
  }
}

for (const scenario of [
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
]) {
  for (const kind of ["input", "result"]) {
    const example = `partitioning-${scenario}-${kind}`;
    validateSchema(
      `contracts/partitioning.${kind}.schema.json`,
      readJson(`contracts/examples/${example}.json`),
      example,
    );
  }
}

for (const model of ["queue-capacity", "queue-delivery", "data-access"]) {
  for (const kind of ["input", "result"]) {
    const example = `${model}-baseline-${kind}`;
    validateSchema(
      `contracts/${model}.${kind}.schema.json`,
      readJson(`contracts/examples/${example}.json`),
      example,
    );
  }
}
// Standalone atomicity fixtures remain canonical evidence alongside the registered draft API.
for (const variant of ["baseline", "protected", "conflict", "max-boundary"]) {
  for (const kind of ["input", "result"]) {
    const example = `transaction-atomicity-${variant}-${kind}`;
    validateSchema(
      `contracts/transaction-atomicity.${kind}.schema.json`,
      readJson(`contracts/examples/${example}.json`),
      example,
    );
  }
}

// Standalone retry foundation evidence does not register an endpoint or catalog capability.
for (const variant of ["baseline", "backoff", "deadline", "jitter"]) {
  for (const kind of ["input", "result"]) {
    const example = `timeouts-retries-${variant}-${kind}`;
    validateSchema(
      `contracts/timeouts-retries.${kind}.schema.json`,
      readJson(`contracts/examples/${example}.json`),
      example,
    );
  }
}

// Canonical Java idempotency pairs remain evidence alongside the registered draft API.
for (const scenario of [
  "unprotected-response-loss",
  "split-crash-gap",
  "split-race",
  "atomic-response-loss",
  "atomic-race",
  "payload-conflict",
  "atomic-payload-race",
  "retention-boundary",
  "key-and-tenant-scope",
]) {
  for (const kind of ["input", "result"]) {
    const example = `idempotency-${scenario}-${kind}`;
    validateSchema(
      `contracts/idempotency.${kind}.schema.json`,
      readJson(`contracts/examples/${example}.json`),
      example,
    );
  }
}

validateSchema(
  "contracts/idempotency.descriptor.schema.json",
  readJson("contracts/examples/idempotency-descriptor.json"),
  "idempotency descriptor",
);

validateSchema(
  "contracts/scaling-state.descriptor.schema.json",
  readJson("contracts/examples/scaling-state-descriptor.json"),
  "scaling descriptor",
);

validateSchema(
  "contracts/replication.descriptor.schema.json",
  readJson("contracts/examples/replication-descriptor.json"),
  "replication descriptor",
);

unique(
  catalog.map((entry) => entry.id),
  "catalog",
);

const entries = new Map(catalog.map((entry) => [entry.id, entry]));
for (const entry of catalog) {
  for (const prerequisite of entry.prerequisites ?? []) {
    if (prerequisite === entry.id)
      errors.push(`${entry.id}: cannot require itself`);
    if (!entries.has(prerequisite))
      errors.push(`${entry.id}: unknown prerequisite ${prerequisite}`);
    else if (
      entry.status === "published" &&
      entries.get(prerequisite).status !== "published"
    )
      errors.push(
        `${entry.id}: published entry requires unpublished ${prerequisite}`,
      );
  }
}

const visited = new Set();
const active = new Set();
function visit(id) {
  if (active.has(id)) {
    errors.push(`${id}: prerequisite cycle`);
    return;
  }
  if (visited.has(id)) return;
  active.add(id);
  for (const prerequisite of entries.get(id)?.prerequisites ?? [])
    visit(prerequisite);
  active.delete(id);
  visited.add(id);
}
for (const id of entries.keys()) visit(id);

function descriptorIds(pathPrefix) {
  return new Set(
    Object.entries(openapi.paths ?? {})
      .filter(
        ([path, item]) =>
          path.startsWith(pathPrefix) && !path.endsWith("/runs") && item.get,
      )
      .map(([, item]) =>
        item.get.responses?.["200"]?.content?.["application/json"]?.schema?.[
          "$ref"
        ]
          ?.split("/")
          .at(-1),
      )
      .map((schemaName) =>
        schemaName
          ? openapi.components?.schemas?.[schemaName]?.properties?.id?.const
          : undefined,
      )
      .filter(Boolean),
  );
}

const knownSimulationIds = descriptorIds("/api/v1/simulations/");
const knownEstimatorIds = descriptorIds("/api/v1/estimators/");
const questionIds = [];
const checkpointIds = [];
const workshopIds = [];
const publishedWorkshopStages = [
  "requirements",
  "estimates",
  "api",
  "data",
  "baseline",
  "flows",
  "evolution",
  "failures",
  "operations",
  "defense",
];

// Evidence kinds and selectors derive from the actual named run-result collection.
// Data-access operation and transaction step identities select untimed outcomes; event families retain events.
function eventSchema(simulationId, collection = "events") {
  const ref = (schema) => schema?.$ref?.split("/").at(-1);
  const result =
    openapi.paths?.[`/api/v1/simulations/${simulationId}/runs`]?.post
      ?.responses?.["200"]?.content?.["application/json"]?.schema;
  const event = ref(
    openapi.components.schemas[ref(result)]?.properties?.[collection]?.items,
  );
  const schema = openapi.components.schemas[event];
  // Scaling Kind has one canonical scalar enum owner. Keep the selector helper closed.
  if (
    (simulationId === "scaling-state" || simulationId === "replication") &&
    schema?.properties?.kind?.$ref
  ) {
    const kind = openapi.components.schemas[ref(schema.properties.kind)];
    return { ...schema, properties: { ...schema.properties, kind } };
  }
  return schema;
}
function eventKinds(simulationId, collection = "events") {
  return new Set(
    eventSchema(simulationId, collection)?.properties?.kind?.enum ?? [],
  );
}
const scalarReferences = Object.fromEntries(
  Object.entries(openapi.components.schemas).map(([name, schema]) => [
    `#/components/schemas/${name}`,
    schema,
  ]),
);

const requiredHeadings = [
  "Learning outcomes",
  "Explain it simply",
  "Prerequisites",
  "Mental model",
  "How it works",
  "Worked example",
  "Explore in the playground",
  "Failures and tradeoffs",
  "In a real project",
  "Interview practice",
  "Teach it back",
  "Further reading",
];

function validateWorkshop(entry) {
  if (entry.workshopPath !== `case-studies/${entry.id}/workshop.json`) {
    errors.push(`${entry.id}: workshopPath must belong to this case study`);
    return;
  }
  const path = contentFile(entry.workshopPath, entry.id);
  const resourcePath = contentFile(entry.resourcesPath, entry.id);
  if (!existsSync(path) || !existsSync(resourcePath)) return;
  const workshop = JSON.parse(readFileSync(path, "utf8"));
  validateSchema(
    "contracts/workshop.schema.json",
    workshop,
    `${entry.id} workshop`,
  );
  const validate = ajv.compile(openApiSchema("Workshop"));
  if (!validate(workshop))
    for (const issue of validate.errors ?? [])
      errors.push(
        `${entry.id} API workshop${issue.instancePath || "/"} ${issue.message}`,
      );
  const resources = JSON.parse(readFileSync(resourcePath, "utf8"));
  validateSchema(
    "contracts/resources.schema.json",
    resources,
    `${entry.id} resources`,
  );
  unique(
    resources.map((resource) => resource.id),
    `${entry.id} resources`,
  );
  const sources = new Set(resources.map((resource) => resource.id));
  for (const id of entry.sourceIds ?? [])
    if (!sources.has(id))
      errors.push(`${entry.id}: unknown catalog source ${id}`);
  if (
    workshop.id !== entry.id ||
    workshop.contentVersion !== entry.contentVersion
  )
    errors.push(`${entry.id}: workshop identity/version differs from catalog`);
  if (!entry.capabilities.includes("case-study"))
    errors.push(`${entry.id}: workshop requires case-study capability`);
  if (!openapi.paths["/api/v1/case-studies/{id}"]?.get)
    errors.push(`${entry.id}: case-study API is absent from OpenAPI`);
  const stageIds = (workshop.stages ?? []).map((stage) => stage.id);
  unique(stageIds, `${entry.id} stages`);
  if (entry.status === "published")
    for (const id of publishedWorkshopStages)
      if (!stageIds.includes(id))
        errors.push(`${entry.id}: published workshop missing stage ${id}`);
  const activities = [];
  for (const stage of workshop.stages ?? []) {
    workshopIds.push(`${entry.id}/${stage.id}`);
    activities.push(`${stage.id}-attempt`, `${stage.id}-revision`);
    unique(
      (stage.rubric ?? []).map((criterion) => criterion.id),
      `${entry.id}/${stage.id} rubric`,
    );
    for (const criterion of stage.rubric ?? [])
      activities.push(`${stage.id}-check-${criterion.id}`);
    unique(
      (stage.walkthroughs ?? []).map((item) => item.id),
      `${entry.id}/${stage.id} walkthroughs`,
    );
    for (const diagram of stage.walkthroughs ?? []) {
      const prefix = `${entry.id}/${stage.id}/${diagram.id}`;
      const nodes = (diagram.nodes ?? []).map((node) => node.id);
      unique(nodes, `${prefix} nodes`);
      unique(
        (diagram.steps ?? []).map((step) => step.id),
        `${prefix} steps`,
      );
      for (const step of diagram.steps ?? [])
        if (!nodes.includes(step.from) || !nodes.includes(step.to))
          errors.push(`${prefix}/${step.id}: unknown walkthrough node`);
    }
    for (const sourceId of stage.sourceIds ?? [])
      if (!sources.has(sourceId) || !(entry.sourceIds ?? []).includes(sourceId))
        errors.push(`${entry.id}/${stage.id}: unknown source ${sourceId}`);
    for (const link of stage.experimentLinks ?? []) {
      const related = entries.get(link.topicId);
      if (
        !related ||
        related.kind !== "topic" ||
        !(
          related.status === "published" ||
          (entry.status === "draft" && related.status === "draft")
        ) ||
        !related.capabilities.some((capability) =>
          ["simulation", "estimator"].includes(capability),
        )
      )
        errors.push(
          `${entry.id}/${stage.id}: unavailable experiment ${link.topicId}`,
        );
    }
  }
  unique(activities, `${entry.id} saved activities`);
  if (
    entry.id.length > 100 ||
    entry.contentVersion.length > 32 ||
    activities.some((id) => id.length > 100)
  )
    errors.push(
      `${entry.id}: saved activity identity exceeds local answer bounds`,
    );
}

for (const entry of catalog.filter((item) => item.status !== "planned")) {
  if (entry.kind === "case-study") {
    validateWorkshop(entry);
    continue;
  }
  const activityIds = [];
  if (entry.id.length > 100 || entry.contentVersion.length > 32)
    errors.push(`${entry.id}: identity/version exceeds local answer bounds`);
  const lessonPath = contentFile(entry.lessonPath, entry.id);
  const questionsPath = contentFile(entry.questionsPath, entry.id);
  const resourcesPath = contentFile(entry.resourcesPath, entry.id);

  if (entry.capabilities.includes("study") && !entry.lessonPath)
    errors.push(`${entry.id}: study requires lessonPath`);
  if (entry.capabilities.includes("practice") && !entry.questionsPath)
    errors.push(`${entry.id}: practice requires questionsPath`);
  if (entry.capabilities.includes("simulation")) {
    for (const id of entry.simulationIds ?? []) {
      if (!knownSimulationIds.has(id))
        errors.push(`${entry.id}: simulation ${id} is absent from OpenAPI`);
    }
  }
  if (entry.capabilities.includes("estimator")) {
    for (const id of entry.estimatorIds ?? []) {
      if (!knownEstimatorIds.has(id))
        errors.push(`${entry.id}: estimator ${id} is absent from OpenAPI`);
    }
  }

  if (entry.capabilities.includes("guided")) {
    const checkpointsPath = contentFile(entry.checkpointsPath, entry.id);
    const checkpoints = existsSync(checkpointsPath)
      ? JSON.parse(readFileSync(checkpointsPath, "utf8"))
      : [];
    validateSchema(
      "contracts/checkpoints.schema.json",
      checkpoints,
      `${entry.id} checkpoints`,
    );
    // Presets and trace resolution are checked by Java tests, which run them.
    for (const checkpoint of checkpoints) {
      const collection =
        Object.hasOwn(checkpoint.target ?? {}, "operationId") ||
        Object.hasOwn(checkpoint.target ?? {}, "stepId")
          ? "outcomes"
          : "events";
      checkpointIds.push(`${entry.id}/${checkpoint.id}`);
      activityIds.push(
        `${checkpoint.id}-prediction`,
        `${checkpoint.id}-tradeoff`,
      );
      if (!(entry.simulationIds ?? []).includes(checkpoint.simulationId))
        errors.push(
          `${checkpoint.id}: simulation ${checkpoint.simulationId} is not one of ${entry.id}'s simulations`,
        );
      else if (
        !eventKinds(checkpoint.simulationId, collection).has(
          checkpoint.target?.kind,
        )
      )
        errors.push(
          `${checkpoint.id}: ${checkpoint.simulationId} never ${collection === "events" ? "emits" : "returns outcome kind"} ${checkpoint.target?.kind}`,
        );
      for (const selector of [
        "operation",
        "jobId",
        "messageId",
        "attemptId",
        "operationId",
        "stepId",
        "requestId",
        "scheduleId",
      ]) {
        if (
          Object.hasOwn(checkpoint.target ?? {}, selector) &&
          !eventSupportsSelector(
            eventSchema(checkpoint.simulationId, collection),
            checkpoint.target?.kind,
            selector,
            scalarReferences,
          )
        )
          errors.push(
            `${checkpoint.id}: ${checkpoint.simulationId} ${collection} do not support target selector ${selector}`,
          );
      }
      if (
        typeof checkpoint.target?.messageId === "string" &&
        typeof checkpoint.target?.attemptId === "string" &&
        ![1, 2, 3, 4, 5].some(
          (attempt) =>
            checkpoint.target.attemptId ===
            `${checkpoint.target.messageId}-a${attempt}`,
        )
      )
        errors.push(
          `${checkpoint.id}: attemptId must belong to the selected messageId and supported attempt range`,
        );
      if (
        typeof checkpoint.target?.requestId === "string" &&
        typeof checkpoint.target?.attemptId === "string" &&
        ![1, 2, 3, 4, 5].some(
          (attempt) =>
            checkpoint.target.attemptId ===
            `${checkpoint.target.requestId}-a${attempt}`,
        )
      )
        errors.push(
          `${checkpoint.id}: attemptId must belong to the selected requestId and supported attempt range`,
        );
      if (
        checkpoint.simulationId === "scaling-state" &&
        checkpoint.target?.occurrence !== 1
      )
        errors.push(
          `${checkpoint.id}: scaling-state targets require occurrence 1`,
        );
      const optionIds = (checkpoint.tradeoff?.options ?? []).map(
        (option) => option.id,
      );
      unique(optionIds, checkpoint.id);
      if (!optionIds.includes(checkpoint.tradeoff?.recommendedOptionId))
        errors.push(
          `${checkpoint.id}: recommendedOptionId does not match an option`,
        );
    }
  }

  if (existsSync(lessonPath)) {
    const lesson = readFileSync(lessonPath, "utf8");
    const headings = [...lesson.matchAll(/^## (.+)$/gm)].map(
      (match) => match[1],
    );
    let previous = -1;
    for (const heading of requiredHeadings) {
      const index = headings.indexOf(heading);
      if (index < 0)
        errors.push(`${entry.id}: lesson is missing “## ${heading}”`);
      if (index >= 0 && index < previous)
        errors.push(`${entry.id}: lesson heading “${heading}” is out of order`);
      previous = Math.max(previous, index);
    }
  }

  const resources = existsSync(resourcesPath)
    ? JSON.parse(readFileSync(resourcesPath, "utf8"))
    : [];
  validateSchema(
    "contracts/resources.schema.json",
    resources,
    `${entry.id} resources`,
  );
  unique(
    resources.map((resource) => resource.id),
    `${entry.id} resources`,
  );
  const resourceIds = new Set(resources.map((resource) => resource.id));
  for (const sourceId of entry.sourceIds ?? []) {
    if (!resourceIds.has(sourceId))
      errors.push(`${entry.id}: unknown catalog source ${sourceId}`);
  }

  const questions = existsSync(questionsPath)
    ? JSON.parse(readFileSync(questionsPath, "utf8"))
    : [];
  validateSchema(
    "contracts/questions.schema.json",
    questions,
    `${entry.id} questions`,
  );
  for (const question of questions) {
    activityIds.push(question.id);
    questionIds.push(question.id);
    if (question.topicId !== entry.id)
      errors.push(`${question.id}: topicId must be ${entry.id}`);
    const optionIds = (question.options ?? []).map((option) => option.id);
    unique(optionIds, question.id);
    if (
      question.correctOptionId &&
      !optionIds.includes(question.correctOptionId)
    ) {
      errors.push(`${question.id}: correctOptionId does not match an option`);
    }
    for (const sourceId of question.sourceIds ?? []) {
      if (!resourceIds.has(sourceId))
        errors.push(`${question.id}: unknown source ${sourceId}`);
    }
  }
  unique(activityIds, `${entry.id} saved activities`);
  if (activityIds.some((id) => id.length > 100))
    errors.push(
      `${entry.id}: saved activity IDs must be at most 100 characters`,
    );
}

unique(questionIds, "questions");
unique(checkpointIds, "checkpoints");

const learningPaths = readJson("content/learning-paths.json");
validateSchema(
  "contracts/learning-paths.schema.json",
  learningPaths,
  "learning paths",
);
unique(
  learningPaths.map((path) => path.id),
  "learning paths",
);
for (const path of learningPaths) {
  const seen = new Set();
  for (const id of [
    ...(path.steps ?? []).map((step) => step.moduleId),
    ...(path.optionalModuleIds ?? []),
  ]) {
    const entry = entries.get(id);
    if (!entry) errors.push(`${path.id}: unknown path module ${id}`);
    if (seen.has(id)) errors.push(`${path.id}: duplicate path module ${id}`);
    if (
      entry &&
      !entry.prerequisites.every((prerequisite) => seen.has(prerequisite))
    )
      errors.push(`${path.id}: prerequisites must appear before ${id}`);
    seen.add(id);
  }
}

if (errors.length) {
  errors.forEach((error) => process.stderr.write(`${error}\n`));
  process.exitCode = 1;
} else {
  process.stdout.write(
    `Validated ${catalog.length} catalog entry, ${questionIds.length} questions, ${checkpointIds.length} checkpoints, ${workshopIds.length} workshop stages, 2 API examples, prerequisite DAG, capabilities, and content files.\n`,
  );
}
