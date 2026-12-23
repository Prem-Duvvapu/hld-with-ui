import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { expect, test } from "@playwright/test";
import type { CaseStudyDetail } from "../src/api/types";

const route = "/case-studies/rate-limiter-workshop";
const endpoint = "/api/v1/case-studies/rate-limiter-workshop";
const read = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const content = read(
  "../../content/case-studies/rate-limiter-workshop/workshop.json",
) as CaseStudyDetail["workshop"];
const ajv = new Ajv2020({ strict: true, strictRequired: false });
addFormats(ajv);
const valid = ajv.compile(
  read("../src/api/schemas/case-study-detail.schema.json"),
);
const original = (page: import("@playwright/test").Page) =>
  page.getByRole("textbox", { name: "Your original answer", exact: true });

test("rate limiter Java detail reconciles four authored stages and draft destinations outside discovery", async ({
  page,
  request,
}) => {
  const response = await request.get(endpoint);
  expect(response.status()).toBe(200);
  const detail = (await response.json()) as CaseStudyDetail;
  expect(valid(detail), JSON.stringify(valid.errors)).toBe(true);
  expect(detail.workshop).toEqual(content);
  expect(detail.workshop.stages.map((stage) => stage.id)).toEqual([
    "requirements",
    "estimates",
    "api",
    "data",
  ]);
  expect(detail.entry.contentVersion).toBe("1.1.0");
  expect(detail.entry.prerequisites).toEqual([
    "distributed-rate-limiter",
    "scaling-state",
    "replication",
  ]);
  expect(detail.experimentDestinations).toEqual([
    {
      topicId: "distributed-rate-limiter",
      status: "published",
      path: "/topics/distributed-rate-limiter",
    },
    {
      topicId: "scaling-state",
      status: "draft",
      path: "/draft/topics/scaling-state",
    },
    {
      topicId: "replication",
      status: "draft",
      path: "/draft/topics/replication",
    },
    {
      topicId: "capacity-estimation",
      status: "published",
      path: "/topics/capacity-estimation",
    },
    {
      topicId: "timeouts-retries",
      status: "draft",
      path: "/draft/topics/timeouts-retries",
    },
    {
      topicId: "transactions-isolation",
      status: "draft",
      path: "/draft/topics/transactions-isolation",
    },
  ]);
  for (const path of ["/api/v1/topics", "/api/v1/case-studies"])
    expect(
      (await (await request.get(path)).json()).map(
        (entry: { id: string }) => entry.id,
      ),
    ).not.toContain("rate-limiter-workshop");
  expect(
    (await request.get("/api/v1/topics/rate-limiter-workshop")).status(),
  ).toBe(404);
  await page.goto("/");
  await expect(page.locator(`a[href="${route}"]`)).toHaveCount(0);
  await page.goto(route);
  await expect(
    page.getByRole("region", { name: "Draft workshop", exact: true }),
  ).toContainText("4 authored stages");
});

test("rate limiter related links open every actual renderer and keep the local attempt without runs", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const detail = (await (
    await page.request.get(endpoint)
  ).json()) as CaseStudyDetail;
  const stageOf = (topicId: string) =>
    detail.workshop.stages.find((stage) =>
      stage.experimentLinks.some((link) => link.topicId === topicId),
    )!.id;
  for (const destination of detail.experimentDestinations) {
    const stage = stageOf(destination.topicId);
    await page.goto(`${route}?stage=${stage}`);
    const attempt = `My ${stage} answer keeps decisions separate.`;
    await original(page).fill(attempt);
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

test("rate limiter Estimates, API and Data keep independent saved answers", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto(route);
  for (let index = 0; index < content.stages.length; index++) {
    const stage = content.stages[index];
    await page
      .getByRole("navigation", { name: /stages/i })
      .getByRole("button", { name: new RegExp(stage.title) })
      .click();
    if (index > 0)
      await expect(page).toHaveURL(new RegExp(`stage=${stage.id}$`));
    await expect(
      page.getByRole("heading", { name: stage.title, exact: true }).first(),
    ).toBeVisible();
    await original(page).fill(`Answer ${index} for ${stage.id}`);
  }
  await page.reload();
  for (let index = 0; index < content.stages.length; index++) {
    const stage = content.stages[index];
    await page.goto(`${route}?stage=${stage.id}`);
    await expect(original(page)).toHaveValue(`Answer ${index} for ${stage.id}`);
  }
});

for (const width of [320, 768, 1440])
  test(`rate limiter Requirements fits ${width}px without horizontal overflow`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(route);
    await expect(original(page)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
  });
