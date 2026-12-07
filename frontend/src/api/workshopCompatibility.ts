import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import detailSchema from "./schemas/case-study-detail.schema.json";
import type { CaseStudyDetail } from "./types";

const ajv = new Ajv2020({
  allErrors: false,
  strict: true,
  strictRequired: false,
});
addFormats(ajv);
const validDetail = ajv.compile(detailSchema);
const identifier = (value: string) =>
  value.length <= 100 &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
  !/\s/.test(value);
const unique = (values: readonly string[]) =>
  new Set(values).size === values.length;
export class CaseStudyCompatibilityError extends Error {
  constructor() {
    super(
      "This workshop response is incompatible with this app. Refresh and try again. If this continues, update the frontend and backend together. Your saved answers have not been changed.",
    );
    this.name = "CaseStudyCompatibilityError";
  }
}

/** Validate delivered content identities and catalog-resolved links; never infer or repair a destination. */
export function assertCaseStudyDetail(
  body: unknown,
  expectedId: string,
): asserts body is CaseStudyDetail {
  if (!identifier(expectedId) || !validDetail(body))
    throw new CaseStudyCompatibilityError();
  const { entry, workshop, experimentDestinations } = body as CaseStudyDetail;
  if (
    entry.id !== expectedId ||
    workshop.id !== expectedId ||
    entry.kind !== "case-study" ||
    !entry.capabilities.includes("case-study") ||
    !["draft", "published"].includes(entry.status) ||
    entry.contentVersion !== workshop.contentVersion ||
    entry.workshopPath !== `case-studies/${expectedId}/workshop.json` ||
    !unique(workshop.stages.map((stage) => stage.id)) ||
    !unique(entry.sourceIds)
  )
    throw new CaseStudyCompatibilityError();
  const sources = new Set(entry.sourceIds),
    references = new Set<string>(),
    activities: string[] = [];
  for (const stage of workshop.stages) {
    if (
      !unique(stage.experimentLinks.map((link) => link.topicId)) ||
      !unique(stage.sourceIds) ||
      !stage.sourceIds.every((id) => sources.has(id)) ||
      !unique(stage.rubric.map((item) => item.id))
    )
      throw new CaseStudyCompatibilityError();
    activities.push(
      `${stage.id}-attempt`,
      `${stage.id}-revision`,
      ...stage.rubric.map((item) => `${stage.id}-check-${item.id}`),
    );
    for (const link of stage.experimentLinks) references.add(link.topicId);
    if (!unique((stage.walkthroughs ?? []).map((path) => path.id)))
      throw new CaseStudyCompatibilityError();
    for (const path of stage.walkthroughs ?? []) {
      const nodes = new Set(path.nodes.map((node) => node.id));
      if (
        nodes.size !== path.nodes.length ||
        !unique(path.steps.map((step) => step.id)) ||
        !path.steps.every((step) => nodes.has(step.from) && nodes.has(step.to))
      )
        throw new CaseStudyCompatibilityError();
    }
  }
  if (!unique(activities) || !activities.every(identifier))
    throw new CaseStudyCompatibilityError();
  const expectedTopics = [...references];
  if (
    experimentDestinations.length !== expectedTopics.length ||
    !unique(experimentDestinations.map((destination) => destination.topicId)) ||
    !experimentDestinations.every(
      (destination, index) =>
        destination.topicId === expectedTopics[index] &&
        destination.path ===
          `${destination.status === "draft" ? "/draft/topics/" : "/topics/"}${destination.topicId}` &&
        (entry.status !== "published" || destination.status === "published"),
    )
  )
    throw new CaseStudyCompatibilityError();
}
