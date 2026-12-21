import { expect, test, type Page } from "@playwright/test";
import { readFileSync, mkdirSync } from "node:fs";
import type { ScalingStateResult } from "../src/api/types";
const route = "/draft/topics/scaling-state",
  endpoint = "/api/v1/simulations/scaling-state/runs";
const descriptor = JSON.parse(
  readFileSync(
    new URL(
      "../../contracts/examples/scaling-state-descriptor.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const runButton = (page: Page) =>
  page.getByRole("button", {
    name: "Run scaling and state experiment",
    exact: true,
  });
async function run(page: Page): Promise<ScalingStateResult> {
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
    page.getByRole("region", { name: "Java scaling simulation results" }),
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
test("all nine Java scenarios render initial, intermediate and final facts with no playback POST", async ({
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
    await page.getByLabel("Scenario", { exact: true }).selectOption(preset.id);
    const result = await run(page),
      beforePlayback = posts;
    const slider = page.getByRole("slider", {
      name: "Scaling snapshot position",
    });
    for (const position of [
      0,
      Math.floor(result.events.length / 2),
      result.events.length,
    ]) {
      await slider.fill(String(position));
      const state = position
        ? result.events[position - 1]!.postState
        : result.initialState;
      for (const request of state.requests) {
        const card = page.getByRole("article", {
          name: `Request ${request.id}`,
          exact: true,
        });
        await expect(card).toContainText(
          request.phase.toLowerCase().replace(/_/g, " "),
        );
        await expect(
          card.getByText("Returned page theme", { exact: true }).locator(".."),
        ).toContainText(request.returnedTheme ?? "No successful page returned");
      }
    }
    expect(posts).toBe(beforePlayback);
  }
});
test("preserves draft/prediction through tabs and keeps prior result after a failed explicit run", async ({
  page,
}) => {
  await page.goto(route);
  await run(page);
  await page
    .getByLabel("Your scaling prediction (optional)")
    .fill("The next node needs access to the preference.");
  await page.getByRole("tab", { name: "Study", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Can another node answer this request?",
    }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Playground", exact: true }).click();
  await expect(
    page.getByLabel("Your scaling prediction (optional)"),
  ).toHaveValue("The next node needs access to the preference.");
  await page
    .getByLabel("Scenario", { exact: true })
    .selectOption("independent-two-nodes");
  await expect(
    page.getByRole("region", { name: "Java scaling simulation results" }),
  ).toContainText("Inputs changed");
  await page.route(`**${endpoint}`, (request) =>
    request.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        code: "simulation_busy",
        message: "Keep your inputs and retry explicitly",
        fieldErrors: {},
      }),
    }),
  );
  await runButton(page).click();
  await expect(page.getByRole("alert")).toContainText("Keep your inputs");
  await expect(
    page.getByRole("region", { name: "Java scaling simulation results" }),
  ).toBeVisible();
});
for (const width of [320, 768, 1440])
  for (const theme of ["light", "dark"])
    test(`scaling all views at ${width}px ${theme} with reduced motion`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript(
        (theme) => localStorage.setItem("hld-theme", theme),
        theme,
      );
      await page.goto(route);
      await page
        .getByLabel("Scenario", { exact: true })
        .selectOption("external-store-pressure");
      await run(page);
      await noOverflow(page);
      await page
        .getByRole("slider", { name: "Scaling snapshot position" })
        .fill("8");
      await noOverflow(page);
      for (const name of [
        "Guided",
        "Architecture",
        "Request sequence",
        "Study",
        "Practice",
        "Playground",
      ]) {
        await page.getByRole("tab", { name, exact: true }).click();
        if (name === "Guided") {
          await page
            .getByRole("button", { name: "Run and reveal", exact: true })
            .click();
          await expect(
            page.getByRole("region", {
              name: "Selected scaling checkpoint event",
            }),
          ).toBeVisible();
        }
        if (name === "Request sequence") {
          await page
            .getByRole("button", {
              name: "Next scaling path step",
              exact: true,
            })
            .click();
          await expect(
            page.getByRole("region", { name: "Selected scaling snapshot" }),
          ).toBeVisible();
        }
        await noOverflow(page);
      }
      if (process.env.HLD_CAPTURE_SCALING === "true" && width !== 768) {
        mkdirSync("../docs/evidence/HLD-21D", { recursive: true });
        await page
          .getByRole("tab", { name: "Architecture", exact: true })
          .click();
        await page
          .getByRole("radio", {
            name: "External preference owner",
            exact: true,
          })
          .check();
        await page
          .getByRole("button", { name: "Inspect State ownership", exact: true })
          .click();
        await page
          .getByRole("region", { name: "Scaling ownership topology" })
          .scrollIntoViewIfNeeded();
        await page.screenshot({
          path: `../docs/evidence/HLD-21D/scaling-${width}-${theme}.png`,
        });
      }
    });
test("draft publication boundary and keyboard tab activation remain explicit", async ({
  page,
  request,
}) => {
  expect((await request.get("/api/v1/topics/scaling-state")).status()).toBe(
    404,
  );
  const detail = await (
    await request.get("/api/v1/draft/topics/scaling-state")
  ).json();
  expect(detail.topic.capabilities).toEqual([
    "study",
    "simulation",
    "guided",
    "practice",
  ]);
  expect(detail.questions).toHaveLength(10);
  await page.goto(route);
  const tab = page.getByRole("tab", { name: "Playground", exact: true });
  await tab.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Study", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", {
      name: "Can another node answer this request?",
    }),
  ).toBeVisible();
});

test("request filter retains an orphan read's later store failure without reviving its page", async ({
  page,
}) => {
  await page.goto(route);
  await page
    .getByLabel("Scenario", { exact: true })
    .selectOption("external-node-loss");
  await page.getByText("External store capacity", { exact: true }).click();
  await page.getByLabel("Store read time (ms)", { exact: true }).fill("100");
  await page.getByText(/^Store outages \(/, { exact: false }).click();
  await page
    .getByRole("button", { name: "Add store outage", exact: true })
    .click();
  await page
    .getByLabel("Store outage 1 ID", { exact: true })
    .fill("after-node-loss");
  await page
    .getByLabel("Store outage 1 down time (ms)", { exact: true })
    .fill("75");
  await page
    .getByLabel("Store outage 1 up time (ms)", { exact: true })
    .fill("150");
  const result = await run(page);
  const failure = result.events.find(
    (event) => event.kind === "STORE_DOWN" && event.timeMs === 75,
  )!;
  expect(failure.affectedRequestIds).toEqual([]);
  expect(failure.affectedReadIds).toEqual(["r1-read"]);
  await page
    .locator("summary")
    .filter({ hasText: /Inspect the full scaling trace/ })
    .click();
  await page
    .getByLabel("Scaling request filter", { exact: true })
    .selectOption("r1");
  const event = page.getByRole("button", {
    name: `View scaling event ${failure.sequence}`,
    exact: true,
  });
  await expect(event).toBeVisible();
  await event.click();
  await expect(
    page.getByRole("article", { name: "Request r1", exact: true }),
  ).toContainText("node lost");
  await expect(
    page.getByRole("article", { name: "Store read r1-read", exact: true }),
  ).toContainText("failed");
});

test("Guided selects eight real Java states and manual design views send no runs", async ({
  page,
}) => {
  test.setTimeout(90000);
  let posts = 0;
  page.on("request", (request) => {
    if (request.url().endsWith(endpoint) && request.method() === "POST")
      posts++;
  });
  const checkpoints = JSON.parse(
    readFileSync(
      new URL(
        "../../content/topics/scaling-state/checkpoints.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await page.goto(`${route}?view=guided`);
  await expect(
    page.getByRole("button", { name: "Run and reveal", exact: true }),
  ).toBeVisible();
  expect(posts).toBe(0);
  for (let index = 0; index < checkpoints.length; index++) {
    const cp = checkpoints[index];
    if (index)
      await page.getByRole("button", { name: "Next checkpoint →" }).click();
    const pending = page.waitForResponse(
      (response) =>
        response.url().endsWith(endpoint) &&
        response.request().method() === "POST",
    );
    await page
      .getByLabel("Your prediction (optional)")
      .fill(`Prediction for ${cp.id}`);
    await page
      .getByRole("button", { name: "Run and reveal", exact: true })
      .click();
    const response = await pending;
    expect(response.status()).toBe(200);
    const result = await response.json();
    const events = result.events.filter(
      (event: Record<string, unknown>) =>
        event.kind === cp.target.kind &&
        (cp.target.requestId
          ? event.requestId === cp.target.requestId
          : event.scheduleId === cp.target.scheduleId),
    );
    expect(events).toHaveLength(1);
    const event = events[0];
    await expect(
      page.getByRole("region", { name: "Selected scaling checkpoint event" }),
    ).toContainText(event.explanation);
    const snapshot = page.getByRole("region", {
      name: "Selected scaling snapshot",
    });
    for (const request of event.postState.requests) {
      await expect(
        snapshot.getByRole("article", {
          name: `Request ${request.id}`,
          exact: true,
        }),
      ).toContainText(request.phase.toLowerCase().replaceAll("_", " "));
    }
    await expect(page.getByRole("slider")).toHaveCount(0);
    await noOverflow(page);
  }
  expect(posts).toBe(8);
  await page.getByRole("tab", { name: "Architecture", exact: true }).click();
  for (const name of [
    "Complete request input",
    "Node-local owner",
    "External preference owner",
  ]) {
    await page.getByRole("radio", { name, exact: true }).check();
    await page
      .getByRole("button", { name: "Inspect State ownership", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "Selected scaling responsibility" }),
    ).toBeVisible();
  }
  await page
    .getByRole("tab", { name: "Request sequence", exact: true })
    .click();
  const paths = JSON.parse(
    readFileSync(
      new URL(
        "../src/features/scaling/scalingAuthoredPaths.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  for (const path of paths) {
    await page.getByRole("radio", { name: path.title, exact: true }).check();
    for (let index = 0; index < path.steps.length; index++) {
      if (index)
        await page
          .getByRole("button", { name: "Next scaling path step", exact: true })
          .click();
      await expect(
        page.getByRole("region", { name: "Selected scaling path step" }),
      ).toContainText(path.steps[index].detail);
      await noOverflow(page);
    }
  }
  expect(posts).toBe(8);
});

test("incompatible Guided metadata is rejected and an explicit retry restores the module", async ({
  page,
}) => {
  let corrupted = true;
  await page.route("**/api/v1/draft/topics/scaling-state", async (route) => {
    const response = await route.fetch();
    const detail = await response.json();
    if (corrupted)
      detail.checkpoints[0].target = {
        scheduleId: "lose-a",
        kind: "REQUEST_SUCCEEDED",
        occurrence: 1,
      };
    await route.fulfill({ response, json: detail });
  });
  await page.goto(route);
  await expect(page.getByRole("alert")).toContainText("incompatible");
  await expect(
    page.getByRole("tab", { name: "Guided", exact: true }),
  ).toHaveCount(0);
  corrupted = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Guided", exact: true }),
  ).toBeVisible();
});
