import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { expect, test, type Page } from "@playwright/test";
import type { CaseStudyDetail } from "../src/api/types";

const route = "/case-studies/notification-service";
const endpoint = "/api/v1/case-studies/notification-service";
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

test("notification Java detail reconciles canonical content and draft destinations without discovery publication", async ({
  page,
  request,
}) => {
  const response = await request.get(endpoint);
  expect(response.status()).toBe(200);
  const detail = (await response.json()) as CaseStudyDetail;
  expect(valid(detail), JSON.stringify(valid.errors)).toBe(true);
  expect(detail.workshop).toEqual(content);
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
  ).toContainText("1 authored stage");
  await expect(
    page.getByRole("button", { name: "Next stage", exact: true }),
  ).toBeDisabled();
});

test("notification related links open all four actual renderers and history retains the local attempt without automatic runs", async ({
  page,
}) => {
  const posts = observe(page);
  const detail = (await (
    await page.request.get(endpoint)
  ).json()) as CaseStudyDetail;
  await page.goto(route);
  await original(page).fill(
    "An uncertain provider response is not proof of an absent send.",
  );
  for (const destination of detail.experimentDestinations) {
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
      page.getByRole("tab", { name: "Playground", exact: true }),
    ).toBeVisible();
    await page.goBack();
    await expect(original(page)).toHaveValue(/uncertain provider/);
  }
  expect(posts).toHaveLength(0);
});

test("notification reasoning, six self-checks, backup and Home resume remain separate from URL-shortener answers", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const posts = observe(page);
  await page.goto("/case-studies/url-shortener?stage=requirements");
  await original(page).fill(
    "An existing short link must keep its ownership and expiry rules.",
  );
  await page.goto(`${route}?stage=requirements`);
  const attempt =
    "One event produces email and push intents; a provider timeout stays unknown.";
  await original(page).fill(attempt);
  await reveal(page);
  await expect(page.getByRole("table")).toContainText("What it does not prove");
  for (const criterion of content.stages[0]!.rubric)
    await page
      .getByRole("group", { name: criterion.prompt, exact: true })
      .getByRole("radio", { name: "Covered in my answer", exact: true })
      .check();
  await revision(page).fill(
    "A retained local intent cannot establish external provider delivery.",
  );
  await page.reload();
  await expect(original(page)).toHaveValue(attempt);
  await expect(revision(page)).toHaveValue(/external provider/);
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download answers", exact: true })
    .click();
  const backup = readFileSync((await (await pending).path())!, "utf8");
  await page.locator(".answer-backup-tools:visible > summary").click();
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
  await expect(original(page)).toHaveValue(attempt);
  await expect(revision(page)).toHaveValue(/external provider/);
  await page.goto("/");
  await page
    .getByRole("region", { name: "Continue learning", exact: true })
    .getByRole("link", { name: "Continue saved work", exact: true })
    .click();
  await expect(page).toHaveURL(
    /\/case-studies\/notification-service\?stage=requirements$/,
  );
  await expect(original(page)).toHaveValue(attempt);
  await page.goto("/case-studies/url-shortener?stage=requirements");
  await expect(original(page)).toHaveValue(/ownership and expiry/);
  expect(posts).toHaveLength(0);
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
  test(`notification workshop reference and related links fit mobile tablet desktop in ${theme}`, async ({
    page,
  }, info) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.addInitScript(() => localStorage.removeItem("hld-practice-v1"));
    const posts = observe(page);
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 960 });
      await page.goto(route);
      await original(page).fill(
        "Acceptance, attempts and provider evidence stay separate.",
      );
      await reveal(page);
      await expect(page.getByRole("table")).toBeVisible();
      const tableRegion = page.getByRole("region", {
        name: "Scrollable workshop reference table",
        exact: true,
      });
      await tableRegion.focus();
      await expect(tableRegion).toBeFocused();
      if (width === 320) {
        await page.keyboard.press("ArrowRight");
        await expect
          .poll(() => tableRegion.evaluate((element) => element.scrollLeft))
          .toBeGreaterThan(0);
        await tableRegion.evaluate((element) => {
          element.scrollLeft = 0;
        });
      }
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        .toBe(true);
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
          path: info.outputPath(`notification-${width}-${theme}.png`),
          fullPage: true,
        });
      }
    }
    expect(posts).toHaveLength(0);
  });
}
