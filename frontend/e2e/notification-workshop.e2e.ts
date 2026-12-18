import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { expect, test, type Page } from "@playwright/test";
import type {
  CapacityEstimateInput,
  CapacityEstimateResult,
  CaseStudyDetail,
} from "../src/api/types";
import {
  inspectNotificationWalkthroughs,
  resetLocalScroll,
  selectAuthoredDecision,
  selectAuthoredPath,
  settleDocumentTop,
} from "./notificationWorkshopHelpers";

const route = "/case-studies/notification-service";
const endpoint = "/api/v1/case-studies/notification-service";
const storageKey = "hld-practice-v1";
type Stage = CaseStudyDetail["workshop"]["stages"][number];
const read = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const content = read(
  "../../content/case-studies/notification-service/workshop.json",
) as CaseStudyDetail["workshop"];
const ajv = new Ajv2020({ strict: true, strictRequired: false });
addFormats(ajv);
const valid = ajv.compile(
  read("../src/api/schemas/case-study-detail.schema.json"),
);
const original = (page: Page) =>
  page.getByRole("textbox", { name: "Your original answer", exact: true });
const revision = (page: Page) =>
  page.getByRole("textbox", { name: "Your revised answer", exact: true });
function observe(page: Page) {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  return posts;
}
async function reveal(page: Page) {
  const button = page.getByRole("button", {
    name: "Reveal reference answer",
    exact: true,
  });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("region", {
      name: "2. Compare with the reference",
      exact: true,
    }),
  ).toBeFocused();
}

async function chooseStage(page: Page, stage: Stage) {
  const button = page
    .getByRole("navigation", { name: "Workshop stages", exact: true })
    .getByRole("button", { name: new RegExp(stage.title) });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 2, name: stage.title, exact: true }),
  ).toBeFocused();
}
async function tools(page: Page) {
  const details = page.locator(".answer-backup-tools:visible");
  if ((await details.getAttribute("open")) === null)
    await details.locator("summary").click();
}
async function checkBoundedReference(page: Page, stage: Stage, width: number) {
  const reference = page.getByRole("region", {
    name: "2. Compare with the reference",
    exact: true,
  });
  const tables = reference.getByRole("table");
  const tableCount = await tables.count();
  if (!stage.walkthroughs?.length) expect(tableCount).toBeGreaterThan(0);
  const regions = reference.getByRole("region", {
    name: "Scrollable workshop reference table",
    exact: true,
  });
  expect(await regions.count()).toBe(await tables.count());
  for (const region of await regions.all())
    await expect(region).toHaveAttribute("tabindex", "0");
  if (tableCount > 0) {
    const scroll = regions.first();
    await scroll.focus();
    await expect(scroll).toBeFocused();
    if (width === 320) {
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() => scroll.evaluate((element) => element.scrollLeft))
        .toBeGreaterThan(0);
      await resetLocalScroll(scroll);
    }
  }
  if (stage.id === "api") {
    const blocks = reference.locator("pre");
    expect(await blocks.count()).toBeGreaterThan(0);
    for (const block of await blocks.all()) {
      await expect(block).toBeVisible();
      expect(
        await block.evaluate(
          (element) => element.scrollWidth <= element.clientWidth + 1,
        ),
      ).toBe(true);
    }
  }
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
}

test("notification Java detail reconciles canonical content and draft destinations without discovery publication", async ({
  page,
  request,
}) => {
  const response = await request.get(endpoint);
  expect(response.status()).toBe(200);
  const detail = (await response.json()) as CaseStudyDetail;
  expect(valid(detail), JSON.stringify(valid.errors)).toBe(true);
  expect(detail.workshop).toEqual(content);
  expect(detail.workshop.contentVersion).toBe("1.4.0");
  expect(detail.entry.contentVersion).toBe(detail.workshop.contentVersion);
  expect(detail.workshop.stages.map((stage) => stage.id)).toEqual([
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
  ]);
  expect(
    detail.workshop.stages[0]!.rubric.map((criterion) => criterion.id),
  ).toEqual([
    "meaning",
    "identity",
    "preferences",
    "limits",
    "objectives",
    "explain",
  ]);
  expect(detail.entry.prerequisites).toEqual([
    "queues-delivery",
    "idempotency",
    "distributed-rate-limiter",
  ]);
  expect(detail.experimentDestinations).toEqual([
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
  ]);
  for (const path of ["/api/v1/topics", "/api/v1/case-studies"])
    expect(
      (await (await request.get(path)).json()).map(
        (entry: { id: string }) => entry.id,
      ),
    ).not.toContain("notification-service");
  expect(
    (await request.get("/api/v1/topics/notification-service")).status(),
  ).toBe(404);
  const search = await (
    await request.get("/api/v1/search?q=notification")
  ).json();
  expect(
    search.results.every(
      (hit: { entry: { status: string } }) => hit.entry.status === "published",
    ),
  ).toBe(true);
  await page.goto("/");
  await expect(page.locator(`a[href="${route}"]`)).toHaveCount(0);
  await page.goto(route);
  await expect(
    page.getByRole("region", { name: "Draft workshop", exact: true }),
  ).toContainText("10 authored stages");
  await expect(
    page.getByRole("button", { name: "Next stage", exact: true }),
  ).toBeEnabled();
  await chooseStage(page, content.stages[content.stages.length - 1]!);
  await expect(
    page.getByRole("button", { name: "Next stage", exact: true }),
  ).toBeDisabled();
});

test("notification related links open all seven actual renderers and history retains the local attempt without automatic runs", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const posts = observe(page);
  const detail = (await (
    await page.request.get(endpoint)
  ).json()) as CaseStudyDetail;
  await page.goto(route);
  await original(page).fill(
    "An uncertain provider response is not proof of an absent send.",
  );
  for (const destination of detail.experimentDestinations) {
    const stage = content.stages.find((item) =>
      item.experimentLinks.some((link) => link.topicId === destination.topicId),
    )!;
    await chooseStage(page, stage);
    if ((await original(page).inputValue()) === "")
      await original(page).fill(
        `Saved ${stage.id}: separate intent and attempt identities.`,
      );
    const attempt = await original(page).inputValue();
    const target = await (
      await page.request.get(`/api/v1${destination.path}`)
    ).json();
    const link = page
      .getByRole("complementary", { name: "Related experiments", exact: true })
      .locator(`a[href="${destination.path}"]`);
    if (destination.status === "draft")
      await expect(link).toContainText("Draft");
    else await expect(link).not.toContainText("Draft");
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(destination.path + "$"));
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: target.topic.title,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("tab", {
        name: target.topic.capabilities.includes("estimator")
          ? "Calculator"
          : "Playground",
        exact: true,
      }),
    ).toBeVisible();
    await page.goBack();
    await expect(original(page)).toHaveValue(attempt);
  }
  expect(posts).toHaveLength(0);
});

test("all ten notification stages preserve independent reasoning and self-checks through backup, reset, import and Home resume", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const posts = observe(page);
  await page.goto("/case-studies/url-shortener?stage=requirements");
  await original(page).fill(
    "An existing short link must keep its ownership and expiry rules.",
  );
  await page.goto(`${route}?stage=requirements`);
  const expected = content.stages.flatMap((stage) => [
    {
      activityId: `${stage.id}-attempt`,
      answer: {
        kind: "text",
        text: `Original ${stage.id}: name the boundary and assumptions.`,
      },
    },
    {
      activityId: `${stage.id}-revision`,
      answer: {
        kind: "text",
        text: `Revision ${stage.id}: explain the failure and one alternative.`,
      },
    },
    ...stage.rubric.map((criterion, index) => ({
      activityId: `${stage.id}-check-${criterion.id}`,
      answer: { kind: "choice", optionId: index % 2 === 0 ? "yes" : "revisit" },
    })),
  ]);
  expect(expected).toHaveLength(80);
  for (const stage of content.stages) {
    await chooseStage(page, stage);
    await expect(original(page)).toHaveValue("");
    await original(page).fill(
      `Original ${stage.id}: name the boundary and assumptions.`,
    );
    await reveal(page);
    for (const [index, criterion] of stage.rubric.map(
      (criterion, index) => [index, criterion] as const,
    ))
      await page
        .getByRole("group", { name: criterion.prompt, exact: true })
        .getByRole("radio", {
          name: index % 2 === 0 ? "Covered in my answer" : "Needs a revision",
          exact: true,
        })
        .check();
    await revision(page).fill(
      `Revision ${stage.id}: explain the failure and one alternative.`,
    );
  }
  await page.reload();
  await expect(original(page)).toHaveValue(
    "Original defense: name the boundary and assumptions.",
  );
  await expect(revision(page)).toHaveValue(
    "Revision defense: explain the failure and one alternative.",
  );
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download answers", exact: true })
    .click();
  const backup = readFileSync((await (await pending).path())!, "utf8");
  const records = JSON.parse(backup).answers;
  expect(records).toHaveLength(expected.length + 1);
  for (const record of expected)
    expect(records).toContainEqual(
      expect.objectContaining({
        ...record,
        topicId: "notification-service",
        contentVersion: content.contentVersion,
        referenceViewed: true,
      }),
    );
  await tools(page);
  await page
    .getByRole("button", { name: "Reset this module", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Keep answers", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Delete module answers", exact: true })
    .click();
  await expect(original(page)).toHaveValue("");
  await expect(revision(page)).toHaveCount(0);
  await page.getByLabel("Answer backup file", { exact: true }).setInputFiles({
    name: "notification-answers.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup),
  });
  await page.getByRole("button", { name: "Apply import", exact: true }).click();
  await page.reload();
  for (const stage of content.stages) {
    await chooseStage(page, stage);
    await expect(original(page)).toHaveValue(
      `Original ${stage.id}: name the boundary and assumptions.`,
    );
    await expect(original(page)).toHaveAttribute("readonly", "");
    await expect(revision(page)).toHaveValue(
      `Revision ${stage.id}: explain the failure and one alternative.`,
    );
    for (const [index, criterion] of stage.rubric.map(
      (criterion, index) => [index, criterion] as const,
    ))
      await expect(
        page
          .getByRole("group", { name: criterion.prompt, exact: true })
          .getByRole("radio", {
            name: index % 2 === 0 ? "Covered in my answer" : "Needs a revision",
            exact: true,
          }),
      ).toBeChecked();
  }
  await page.goto("/");
  await page
    .getByRole("region", { name: "Continue learning", exact: true })
    .getByRole("link", { name: "Continue saved work", exact: true })
    .click();
  await expect(page).toHaveURL(
    /\/case-studies\/notification-service\?stage=defense$/,
  );
  await expect(original(page)).toHaveValue(
    "Original defense: name the boundary and assumptions.",
  );
  await page.goto("/case-studies/url-shortener?stage=requirements");
  await expect(original(page)).toHaveValue(/ownership and expiry/);
  expect(posts).toHaveLength(0);
});

test("notification stage deep links and keyboard history retain distinct drafts without refetching or running Java", async ({
  page,
}) => {
  const posts = observe(page);
  let caseReads = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === endpoint) caseReads++;
  });
  await page.goto(`${route}?stage=estimates`);
  await expect(
    page.getByRole("heading", { name: "Estimates", level: 2, exact: true }),
  ).toBeVisible();
  await original(page).fill(
    "Count intent operations separately from intake events.",
  );
  await chooseStage(page, content.stages[2]!);
  await expect(page).toHaveURL(/stage=api$/);
  await original(page).fill(
    "Replay the original receipt, then query current status.",
  );
  await page.goBack();
  await expect(page).toHaveURL(/stage=estimates$/);
  await expect(original(page)).toHaveValue(/intent operations/);
  await page.goForward();
  await expect(page).toHaveURL(/stage=api$/);
  await expect(original(page)).toHaveValue(/original receipt/);
  expect(caseReads).toBe(1);
  await page.reload();
  await expect(original(page)).toHaveValue(/original receipt/);
  await chooseStage(page, content.stages[3]!);
  await expect(page).toHaveURL(/stage=data$/);
  await expect(original(page)).toHaveValue("");
  await chooseStage(
    page,
    content.stages.find((stage) => stage.id === "baseline")!,
  );
  await original(page).fill(
    "The record store owns pending work; the broker offers advisory hints.",
  );
  await chooseStage(
    page,
    content.stages.find((stage) => stage.id === "flows")!,
  );
  await original(page).fill(
    "A committed send marker keeps an uncertain provider call on hold.",
  );
  await page.goBack();
  await expect(page).toHaveURL(/stage=baseline$/);
  await expect(original(page)).toHaveValue(/advisory hints/);
  await page.goForward();
  await expect(page).toHaveURL(/stage=flows$/);
  await expect(original(page)).toHaveValue(/provider call on hold/);
  await page.reload();
  await expect(original(page)).toHaveValue(/provider call on hold/);
  await chooseStage(
    page,
    content.stages.find((stage) => stage.id === "evolution")!,
  );
  await original(page).fill(
    "Separate channel resources, quota scope and recipient turns.",
  );
  await chooseStage(
    page,
    content.stages.find((stage) => stage.id === "failures")!,
  );
  await original(page).fill(
    "A documented no-effect result differs from an unknown send.",
  );
  await page.goBack();
  await expect(page).toHaveURL(/stage=evolution$/);
  await expect(original(page)).toHaveValue(/recipient turns/);
  await page.goForward();
  await expect(page).toHaveURL(/stage=failures$/);
  await expect(original(page)).toHaveValue(/unknown send/);
  await page.reload();
  await expect(original(page)).toHaveValue(/unknown send/);
  await page.goto(`${route}?stage=operations`);
  await expect(
    page.getByRole("heading", { name: "Operations", level: 2, exact: true }),
  ).toBeVisible();
  await original(page).fill(
    "Diagnose scoped pressure while preserving unknown history.",
  );
  await chooseStage(
    page,
    content.stages.find((stage) => stage.id === "defense")!,
  );
  await original(page).fill(
    "Defend the smallest design with explicit boundaries and tradeoffs.",
  );
  // Browser history restores the stage and notes; explicit stage controls own heading focus.
  await page.goBack();
  await expect(page).toHaveURL(/stage=operations$/);
  await expect(original(page)).toHaveValue(/scoped pressure/);
  await expect(
    page.getByRole("heading", { name: "Operations", level: 2, exact: true }),
  ).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/stage=defense$/);
  await expect(original(page)).toHaveValue(/smallest design/);
  await expect(
    page.getByRole("heading", { name: "Defense", level: 2, exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(original(page)).toHaveValue(/smallest design/);
  await page.goto(`${route}?stage=defense`);
  await expect(
    page.getByRole("heading", { name: "Defense", level: 2, exact: true }),
  ).toBeVisible();
  await expect(original(page)).toHaveValue(/smallest design/);
  await page.goto(`${route}?stage=operations`);
  await expect(original(page)).toHaveValue(/scoped pressure/);
  await page.goto(`${route}?stage=future-stage`);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "requested stage is unavailable" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Requirements", level: 2, exact: true }),
  ).toBeVisible();
  expect(posts).toHaveLength(0);
});

test("notification 1.0.0 requirements reasoning survives while earlier reference and six self-checks need fresh review", async ({
  page,
}) => {
  const posts = observe(page);
  const old = {
    app: "hld-with-ui",
    schemaVersion: 1,
    answers: [
      {
        activityId: "requirements-attempt",
        answer: {
          kind: "text",
          text: "Keep intent and attempt identities separate.",
        },
      },
      {
        activityId: "requirements-revision",
        answer: {
          kind: "text",
          text: "A lost provider response stays unknown.",
        },
      },
      ...content.stages[0]!.rubric.map((criterion) => ({
        activityId: `requirements-check-${criterion.id}`,
        answer: { kind: "choice", optionId: "yes" },
      })),
    ].map((record) => ({
      ...record,
      topicId: "notification-service",
      contentVersion: "1.0.0",
      updatedAt: "2026-12-07T00:00:00.000Z",
      referenceViewed: true,
    })),
  };
  const seed = JSON.stringify(old);
  await page.addInitScript(
    ({ storageKey, seed }) => {
      if (localStorage.getItem(storageKey) === null)
        localStorage.setItem(storageKey, seed);
    },
    { storageKey, seed },
  );
  await page.goto(`${route}?stage=requirements`);
  await expect(original(page)).toHaveValue(
    "Keep intent and attempt identities separate.",
  );
  await expect(page.getByRole("note")).toContainText("older lesson");
  await expect(revision(page)).toHaveCount(0);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), storageKey),
  ).toBe(seed);
  await page
    .getByRole("button", { name: "Review the current reference", exact: true })
    .click();
  await expect(revision(page)).toHaveValue(
    "A lost provider response stays unknown.",
  );
  for (const criterion of content.stages[0]!.rubric)
    await expect(
      page
        .getByRole("group", { name: criterion.prompt, exact: true })
        .getByRole("radio", { name: "Covered in my answer", exact: true }),
    ).not.toBeChecked();
  const first = page
    .getByRole("group", {
      name: content.stages[0]!.rubric[0]!.prompt,
      exact: true,
    })
    .getByRole("radio", { name: "Covered in my answer", exact: true });
  await first.check();
  await page.reload();
  await expect(original(page)).toHaveValue(
    "Keep intent and attempt identities separate.",
  );
  await expect(revision(page)).toHaveValue(
    "A lost provider response stays unknown.",
  );
  await expect(first).toBeChecked();
  for (const criterion of content.stages[0]!.rubric.slice(1))
    await expect(
      page
        .getByRole("group", { name: criterion.prompt, exact: true })
        .getByRole("radio", { name: "Covered in my answer", exact: true }),
    ).not.toBeChecked();
  expect(posts).toHaveLength(0);
});

const legacyNotificationStages = [
  {
    id: "requirements",
    checks: [
      "meaning",
      "identity",
      "preferences",
      "limits",
      "objectives",
      "explain",
    ],
  },
  {
    id: "estimates",
    checks: [
      "populations",
      "calculator",
      "storage",
      "boundary",
      "recovery",
      "explain",
    ],
  },
  {
    id: "api",
    checks: [
      "acceptance",
      "identity",
      "conflicts",
      "validation",
      "retention",
      "explain",
    ],
  },
  {
    id: "data",
    checks: [
      "records",
      "uniqueness",
      "access",
      "atomicity",
      "retention",
      "explain",
    ],
  },
  {
    id: "baseline",
    checks: [
      "authority",
      "acceptance",
      "send-boundary",
      "recovery",
      "evidence",
      "explain",
    ],
  },
  {
    id: "flows",
    checks: [
      "normal",
      "suppression",
      "uncertainty",
      "ownership",
      "evidence",
      "explain",
    ],
  },
  {
    id: "evolution",
    checks: [
      "bottleneck",
      "admission",
      "scope",
      "frequency",
      "fairness",
      "migration",
    ],
  },
  {
    id: "failures",
    checks: [
      "classification",
      "budget",
      "unknown",
      "overload",
      "history",
      "explain",
    ],
  },
];

for (const previousVersion of [
  { version: "1.1.0", stages: legacyNotificationStages.slice(0, 4) },
  { version: "1.2.0", stages: legacyNotificationStages.slice(0, 6) },
  { version: "1.3.0", stages: legacyNotificationStages },
])
  test(`notification ${previousVersion.version} notes stay on their ${previousVersion.stages.length} stable stages while current references require fresh review`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const posts = observe(page);
    const legacy = previousVersion.stages;
    const record = (
      activityId: string,
      answer:
        { kind: "text"; text: string } | { kind: "choice"; optionId: "yes" },
    ) => ({
      topicId: "notification-service",
      activityId,
      contentVersion: previousVersion.version,
      updatedAt: "2026-12-07T00:00:00.000Z",
      referenceViewed: true,
      answer,
    });
    const answers = legacy.flatMap((stage) => [
      record(`${stage.id}-attempt`, {
        kind: "text",
        text: `Earlier ${stage.id}: keep my original reasoning.`,
      }),
      record(`${stage.id}-revision`, {
        kind: "text",
        text: `Earlier ${stage.id}: keep my revised reasoning.`,
      }),
      ...stage.checks.map((id) =>
        record(`${stage.id}-check-${id}`, { kind: "choice", optionId: "yes" }),
      ),
    ]);
    const seed = JSON.stringify({
      app: "hld-with-ui",
      schemaVersion: 1,
      answers,
    });
    await page.addInitScript(
      ({ storageKey, seed }) => {
        if (localStorage.getItem(storageKey) === null)
          localStorage.setItem(storageKey, seed);
      },
      { storageKey, seed },
    );
    await page.goto(`${route}?stage=requirements`);
    for (const previous of legacy) {
      const stage = content.stages.find(
        (candidate) => candidate.id === previous.id,
      )!;
      expect(stage.rubric.map((criterion) => criterion.id)).toEqual(
        previous.checks,
      );
      await chooseStage(page, stage);
      await expect(original(page)).toHaveValue(
        `Earlier ${stage.id}: keep my original reasoning.`,
      );
      await expect(page.getByRole("note")).toContainText("older lesson");
      await expect(revision(page)).toHaveCount(0);
    }
    expect(
      await page.evaluate((key) => localStorage.getItem(key), storageKey),
    ).toBe(seed);
    for (const previous of legacy) {
      const stage = content.stages.find(
        (candidate) => candidate.id === previous.id,
      )!;
      await chooseStage(page, stage);
      await page
        .getByRole("button", {
          name: "Review the current reference",
          exact: true,
        })
        .focus();
      await page.keyboard.press("Enter");
      await expect(revision(page)).toHaveValue(
        `Earlier ${stage.id}: keep my revised reasoning.`,
      );
      for (const criterion of stage.rubric)
        await expect(
          page
            .getByRole("group", { name: criterion.prompt, exact: true })
            .getByRole("radio", { name: "Covered in my answer", exact: true }),
        ).not.toBeChecked();
    }
    for (const stage of content.stages.filter(
      (stage) => !legacy.some((previous) => previous.id === stage.id),
    )) {
      await chooseStage(page, stage);
      await expect(original(page)).toHaveValue("");
      await expect(
        page.getByRole("button", {
          name: "Reveal reference answer",
          exact: true,
        }),
      ).toBeVisible();
    }
    const stored = (await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).answers,
      storageKey,
    )) as Array<ReturnType<typeof record>>;
    expect(stored).toHaveLength(answers.length);
    for (const previous of answers.filter(
      (answer) => !answer.activityId.endsWith("-attempt"),
    ))
      expect(stored).toContainEqual(previous);
    for (const previous of legacy)
      expect(stored).toContainEqual(
        expect.objectContaining({
          activityId: `${previous.id}-attempt`,
          contentVersion: content.contentVersion,
          answer: {
            kind: "text",
            text: `Earlier ${previous.id}: keep my original reasoning.`,
          },
          referenceViewed: true,
        }),
      );
    expect(posts).toHaveLength(0);
  });

const authoredNotificationPaths = [
  { stage: "baseline", ids: ["state-and-hints"] },
  {
    stage: "flows",
    ids: ["normal-send", "preference-suppressed", "provider-response-lost"],
  },
  {
    stage: "evolution",
    ids: ["channel-isolation-and-fairness", "guarded-policy-migration"],
  },
  {
    stage: "failures",
    ids: [
      "retry-known-no-effect",
      "unknown-reconciliation",
      "backlog-admission",
      "decision-deadline-and-old-holder",
    ],
  },
  {
    stage: "operations",
    ids: ["diagnose-channel-pressure", "reconcile-late-evidence"],
  },
  { stage: "defense", ids: ["interview-tradeoff-review"] },
];

for (const expected of authoredNotificationPaths)
  test(`notification manual ${expected.stage} paths expose every causal decision and participant with independent retained positions and no model requests`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const posts = observe(page);
    const stage = content.stages.find((stage) => stage.id === expected.stage)!;
    expect(stage.walkthroughs!.map((path) => path.id)).toEqual(expected.ids);
    await page.goto(`${route}?stage=${stage.id}`);
    await chooseStage(page, stage);
    await original(page).fill(
      `Inspect ${stage.id}: local authorization stays separate from an external provider outcome.`,
    );
    await reveal(page);
    const viewer = page
      .getByRole("region", {
        name: "2. Compare with the reference",
        exact: true,
      })
      .locator(".workshop-walkthrough");
    const paths = stage.walkthroughs!;
    await expect(viewer.getByText(/Illustrative, no execution/)).toBeVisible();
    await expect(
      viewer.getByRole("combobox", {
        name: "Choose a walkthrough",
        exact: true,
      }),
    ).toHaveCount(paths.length === 1 ? 0 : 1);
    for (const [pathIndex, path] of paths.map(
      (path, index) => [index, path] as const,
    )) {
      await selectAuthoredPath(viewer, path);
      await expect(
        viewer.getByRole("button", { name: "Previous decision", exact: true }),
      ).toBeDisabled();
      await viewer
        .getByRole("button", { name: "Next decision", exact: true })
        .focus();
      await page.keyboard.press("Enter");
      await expect(
        viewer.getByLabel("Selected decision", { exact: true }),
      ).toContainText(path.steps[1]!.detail);
      await viewer
        .getByRole("button", { name: "Previous decision", exact: true })
        .focus();
      await page.keyboard.press("Enter");
      await expect(
        viewer.getByLabel("Selected decision", { exact: true }),
      ).toContainText(path.steps[0]!.detail);
      const transcript = viewer.locator(".walkthrough-transcript");
      if ((await transcript.getAttribute("open")) === null) {
        await transcript.locator("summary").focus();
        await page.keyboard.press("Enter");
      }
      await expect(transcript).toHaveAttribute("open", "");
      await expect(transcript.locator("dl > div")).toHaveCount(
        path.nodes.length,
      );
      for (const node of path.nodes) {
        await expect(
          transcript.getByText(node.title, { exact: true }),
        ).toBeVisible();
        await expect(
          transcript.getByText(node.detail, { exact: true }),
        ).toBeVisible();
      }
      await expect(transcript.locator("ol > li")).toHaveCount(
        path.steps.length,
      );
      for (const [index, step] of path.steps.map(
        (step, index) => [index, step] as const,
      )) {
        await selectAuthoredDecision(page, viewer, path, index);
        const from = path.nodes.find((node) => node.id === step.from)!;
        const to = path.nodes.find((node) => node.id === step.to)!;
        await expect(
          viewer.getByLabel("Selected decision", { exact: true }),
        ).toContainText(
          from.id === to.id
            ? `${from.title} · Internal decision`
            : `${from.title} → ${to.title}`,
        );
        expect(
          await viewer
            .locator(".walkthrough-node.active text")
            .allTextContents(),
        ).toEqual(
          path.nodes
            .filter((node) => node.id === step.from || node.id === step.to)
            .map((node) => node.title),
        );
        await expect(transcript.locator("ol > li").nth(index)).toContainText(
          step.title,
        );
        await expect(transcript.locator("ol > li").nth(index)).toContainText(
          `${from.title} → ${to.title}. ${step.detail}`,
        );
      }
      await expect(
        viewer.getByRole("button", { name: "Next decision", exact: true }),
      ).toBeDisabled();
      await selectAuthoredDecision(page, viewer, path, pathIndex + 1);
    }
    for (const [pathIndex, path] of paths.map(
      (path, index) => [index, path] as const,
    )) {
      await selectAuthoredPath(viewer, path);
      await expect(viewer.getByRole("status")).toContainText(
        `Step ${pathIndex + 2} of ${path.steps.length}`,
      );
      await expect(
        viewer.getByLabel("Selected decision", { exact: true }),
      ).toContainText(path.steps[pathIndex + 1]!.detail);
    }

    await chooseStage(page, content.stages[0]!);
    await chooseStage(page, stage);
    const retainedPath = paths[paths.length - 1]!;
    await expect(
      page.locator(".workshop-walkthrough:visible").getByRole("status"),
    ).toContainText(`Step ${paths.length + 1} of ${retainedPath.steps.length}`);
    expect(posts).toHaveLength(0);
  });

test("notification estimates reach the real Java calculator and a peak-only change preserves daily volume and storage", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const posts = observe(page);
  await page.goto(`${route}?stage=estimates`);
  await original(page).fill(
    "One intake event produces two channel intents; retries are separate.",
  );
  const link = page
    .getByRole("complementary", { name: "Related experiments", exact: true })
    .locator('a[href="/topics/capacity-estimation"]');
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("tab", { name: "Calculator", exact: true }),
  ).toBeVisible();
  expect(posts).toHaveLength(0);
  const input: CapacityEstimateInput = {
    schemaVersion: "1.0",
    dailyActiveUsers: 1_000_000,
    requestsPerUserPerDay: 2,
    peakFactor: 4,
    readPercentage: 0,
    recordSizeKb: 1,
    responseSizeKb: 0.5,
    retentionDays: 7,
    replicationFactor: 3,
    meanLatencyMs: 200,
    headroomPercentage: 50,
  };
  const fields = [
    ["dailyActiveUsers", "Daily active users"],
    ["requestsPerUserPerDay", "Requests per user"],
    ["peakFactor", "Peak factor"],
    ["readPercentage", "Read share"],
    ["recordSizeKb", "New record size"],
    ["responseSizeKb", "Response size"],
    ["retentionDays", "Retention"],
    ["replicationFactor", "Data copies"],
    ["meanLatencyMs", "Mean latency"],
    ["headroomPercentage", "Planning headroom"],
  ] as const;
  for (const [field, label] of fields)
    await page.getByLabel(label, { exact: true }).fill(String(input[field]));
  async function calculate(expectedInput: CapacityEstimateInput) {
    const pending = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname ===
          "/api/v1/estimators/capacity-estimation/calculations" &&
        response.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Calculate estimate", exact: true })
      .focus();
    await page.keyboard.press("Enter");
    const response = await pending;
    expect(response.status()).toBe(200);
    expect(response.request().postDataJSON()).toEqual(expectedInput);
    return (await response.json()) as CapacityEstimateResult;
  }
  const baseline = await calculate(input);
  expect(baseline).toMatchObject({
    status: "estimated",
    estimatorId: "capacity-estimation",
  });
  expect(baseline.metrics).toMatchObject({
    dailyRequests: 2_000_000,
    dailyWrites: 2_000_000,
    rawStorageGigabytes: 14,
    replicatedStorageGigabytes: 42,
    peakReadsPerSecond: 0,
  });
  expect(baseline.metrics.peakRequestsPerSecond).toBeCloseTo(92.5925926, 6);
  expect(baseline.metrics.meanConcurrentRequests).toBeCloseTo(18.5185185, 6);
  expect(baseline.metrics.peakRequestsWithHeadroom).toBeCloseTo(138.8888889, 6);
  const target = page.getByText("Target peak", { exact: true }).locator("..");
  await expect(target).toContainText(/138\.9\s*req\/s/);
  await expect(
    page.getByText("Retained copies", { exact: true }).locator(".."),
  ).toContainText(/42\s*GB/);
  await expect(
    page
      .locator(".calculation-trail li")
      .filter({ has: page.getByText("Raw retained data", { exact: true }) }),
  ).toContainText(/14\s*GB/);
  await expect(
    page.getByText("Mean in flight", { exact: true }).locator(".."),
  ).toContainText(/18\.5\s*requests/);
  await expect(
    page.getByText("Estimate · not a benchmark", { exact: true }),
  ).toBeVisible();
  expect(posts).toHaveLength(1);
  await page.getByLabel("Peak factor", { exact: true }).fill("8");
  await expect(
    page.getByRole("status").filter({ hasText: "Assumptions changed" }),
  ).toBeVisible();
  await expect(target).toContainText("138.9");
  expect(posts).toHaveLength(1);
  const higherPeak = await calculate({ ...input, peakFactor: 8 });
  expect(higherPeak.metrics.dailyRequests).toBe(baseline.metrics.dailyRequests);
  expect(higherPeak.metrics.dailyWrites).toBe(baseline.metrics.dailyWrites);
  expect(higherPeak.metrics.rawStorageGigabytes).toBe(
    baseline.metrics.rawStorageGigabytes,
  );
  expect(higherPeak.metrics.replicatedStorageGigabytes).toBe(
    baseline.metrics.replicatedStorageGigabytes,
  );
  expect(higherPeak.metrics.peakRequestsPerSecond).toBeCloseTo(185.1851852, 6);
  expect(higherPeak.metrics.meanConcurrentRequests).toBeCloseTo(37.037037, 6);
  await expect(target).toContainText(/277\.8\s*req\/s/);
  expect(posts).toHaveLength(2);
  await page.goBack();
  await expect(page).toHaveURL(
    /\/case-studies\/notification-service\?stage=estimates$/,
  );
  await expect(original(page)).toHaveValue(/two channel intents/);
});

test("invalid notification destination metadata fails visibly, preserves answers and retries the real case explicitly", async ({
  page,
}) => {
  const posts = observe(page);
  await page.goto(route);
  await original(page).fill("Do not erase this requirements answer.");
  const before = await page.evaluate(() =>
    localStorage.getItem("hld-practice-v1"),
  );
  await page.route(`**${endpoint}`, async (intercept) => {
    const response = await intercept.fetch();
    const body = await response.json();
    body.experimentDestinations[0].path = "/topics/queues-delivery";
    await intercept.fulfill({ response, json: body });
  });
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("incompatible");
  await expect(original(page)).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("hld-practice-v1")),
  ).toBe(before);
  await page.unroute(`**${endpoint}`);
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(original(page)).toHaveValue(/Do not erase/);
  expect(posts).toHaveLength(0);
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [320, 768, 1440]) {
    test(`all ten notification stages fit mobile tablet desktop at ${width}px with reduced motion in ${theme}`, async ({
      page,
    }, info) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(() =>
        localStorage.removeItem("hld-practice-v1"),
      );
      const posts = observe(page);
      await page.setViewportSize({ width, height: 960 });
      await page.goto(`${route}?stage=requirements`);
      for (const stage of content.stages) {
        await chooseStage(page, stage);
        await original(page).fill(
          `Explain ${stage.id} with an explicit boundary and one changed condition.`,
        );
        await reveal(page);
        await checkBoundedReference(page, stage, width);
        await inspectNotificationWalkthroughs(page, stage, async (path) => {
          if (width !== 768) {
            await settleDocumentTop(page);
            await page.screenshot({
              path: info.outputPath(
                `notification-${stage.id}-${path.id}-${width}-${theme}.png`,
              ),
              fullPage: true,
            });
          }
        });
        const link = page
          .getByRole("complementary", {
            name: "Related experiments",
            exact: true,
          })
          .getByRole("link")
          .first();
        await link.focus();
        await expect(link).toBeFocused();
        if (width !== 768 && !stage.walkthroughs?.length) {
          await settleDocumentTop(page);
          await page.screenshot({
            path: info.outputPath(
              `notification-${stage.id}-${width}-${theme}.png`,
            ),
            fullPage: true,
          });
        }
      }
      expect(posts).toHaveLength(0);
    });
  }
}
