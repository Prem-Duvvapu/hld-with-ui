import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { ReplicationResult } from "../src/api/types";
const route = "/draft/topics/replication",
  endpoint = "/api/v1/simulations/replication/runs";
const descriptor = JSON.parse(
  readFileSync(
    new URL(
      "../../contracts/examples/replication-descriptor.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const runButton = (page: Page) =>
  page.getByRole("button", { name: "Run replication experiment", exact: true });
async function run(page: Page): Promise<ReplicationResult> {
  const pending = page.waitForResponse(
    (response) =>
      response.url().endsWith(endpoint) &&
      response.request().method() === "POST",
  );
  await runButton(page).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  const result = await response.json();
  await expect(
    page.getByRole("region", { name: "Java replication result" }),
  ).toBeVisible();
  return result;
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
}

test("all nine Java presets render initial and final snapshots with no playback POST", async ({
  page,
}) => {
  test.setTimeout(90000);
  let posts = 0;
  page.on("request", (request) => {
    if (request.url().endsWith(endpoint) && request.method() === "POST")
      posts++;
  });
  await page.goto(route);
  await expect(runButton(page)).toBeVisible();
  expect(posts).toBe(0);
  for (const preset of descriptor.presets) {
    await page
      .getByRole("combobox", { name: "Preset", exact: true })
      .selectOption(preset.id);
    await expect(page.getByText(preset.question)).toBeVisible();
    const result = await run(page);
    const afterRun = posts;
    const slider = page.getByRole("slider");
    for (const position of [0, result.events.length]) {
      await slider.fill(String(position));
      const state = position
        ? result.events[position - 1]!.postState
        : result.initialState;
      await expect(
        page.getByRole("article", { name: "Follower" }),
      ).toContainText(`Visible value: ${state.replica.visibleValue}`);
      await expect(
        page.getByRole("article", { name: "Original leader" }),
      ).toContainText(`Visible value: ${state.leader.visibleValue}`);
    }
    expect(posts).toBe(afterRun);
  }
});

test("edits keep the prior result, invalid input stays local, and tabs preserve the draft", async ({
  page,
}) => {
  await page.goto(route);
  await run(page);
  await page
    .getByLabel("Acknowledgment condition")
    .selectOption("REPLICA_APPLIED");
  await expect(page.getByText(/inputs changed since this run/)).toBeVisible();
  const result = await run(page);
  expect(result.input.ackPolicy).toBe("REPLICA_APPLIED");
  expect(result.metrics.acknowledgedWrites).toBe(1);
  await page.getByLabel("Initial value (0–100)").fill("101");
  let posts = 0;
  page.on("request", (request) => {
    if (request.url().endsWith(endpoint) && request.method() === "POST")
      posts++;
  });
  await runButton(page).click();
  await expect(page.getByRole("alert")).toContainText(
    "Check the highlighted fields",
  );
  expect(posts).toBe(0);
  await expect(
    page.getByRole("region", { name: "Java replication result" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Study" }).click();
  await expect(
    page.getByRole("heading", { name: "Explain it simply" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Playground" }).click();
  await expect(page.getByLabel("Initial value (0–100)")).toHaveValue("101");
  await page.getByRole("tab", { name: "Practice" }).click();
  await expect(page.getByText(/local-stale-read, write w1=7/)).toBeVisible();
});

test("phone width keeps controls and snapshots inside the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(route);
  await run(page);
  await noOverflow(page);
  await page.getByRole("button", { name: "Initial" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Before any action")).toBeVisible();
});
