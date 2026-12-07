import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { expect, test, type Page } from "@playwright/test";
import type {
  CapacityEstimateInput,
  CapacityEstimateResult,
  CaseStudyDetail,
} from "../src/api/types";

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
  expect(await tables.count()).toBeGreaterThan(0);
  const regions = reference.getByRole("region", {
    name: "Scrollable workshop reference table",
    exact: true,
  });
  expect(await regions.count()).toBe(await tables.count());
  for (const region of await regions.all())
    await expect(region).toHaveAttribute("tabindex", "0");
  const scroll = regions.first();
  await scroll.focus();
  await expect(scroll).toBeFocused();
  if (width === 320) {
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => scroll.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
    await expect
      .poll(() =>
        scroll.evaluate(async (element) => {
          element.scrollTo({ left: 0, behavior: "instant" });
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
          return element.scrollLeft;
        }),
      )
      .toBe(0);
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
  expect(detail.workshop.contentVersion).toBe("1.1.0");
  expect(detail.entry.contentVersion).toBe(detail.workshop.contentVersion);
  expect(detail.workshop.stages.map((stage) => stage.id)).toEqual([
    "requirements",
    "estimates",
    "api",
    "data",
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
  ).toContainText("4 authored stages");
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

test("all four notification stages preserve independent reasoning and self-checks through backup, reset, import and Home resume", async ({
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
    "Original data: name the boundary and assumptions.",
  );
  await expect(revision(page)).toHaveValue(
    "Revision data: explain the failure and one alternative.",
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
    /\/case-studies\/notification-service\?stage=data$/,
  );
  await expect(original(page)).toHaveValue(
    "Original data: name the boundary and assumptions.",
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
  await page.goto(`${route}?stage=baseline`);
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
  test(`all four notification stages fit mobile tablet desktop with reduced motion in ${theme}`, async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.addInitScript(() => localStorage.removeItem("hld-practice-v1"));
    const posts = observe(page);
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 960 });
      await page.goto(`${route}?stage=requirements`);
      for (const stage of content.stages) {
        await chooseStage(page, stage);
        await original(page).fill(
          `Explain ${stage.id} with an explicit boundary and one changed condition.`,
        );
        await reveal(page);
        await checkBoundedReference(page, stage, width);
        const link = page
          .getByRole("complementary", {
            name: "Related experiments",
            exact: true,
          })
          .getByRole("link")
          .first();
        await link.focus();
        await expect(link).toBeFocused();
        if (width !== 768) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({
            path: info.outputPath(
              `notification-${stage.id}-${width}-${theme}.png`,
            ),
            fullPage: true,
          });
        }
      }
    }
    expect(posts).toHaveLength(0);
  });
}
