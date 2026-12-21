import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  chromium,
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
  type Worker,
} from "@playwright/test";
import type { CaseStudyDetail } from "../src/api/types";
import {
  inspectNotificationWalkthroughs,
  resetLocalScroll,
  settleDocumentTop,
} from "./notificationWorkshopHelpers";

const notificationWorkshop = JSON.parse(
  readFileSync(
    new URL(
      "../../content/case-studies/notification-service/workshop.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as CaseStudyDetail["workshop"];

const workshop = JSON.parse(
  readFileSync(
    new URL(
      "../../content/case-studies/url-shortener/workshop.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

// This API exists only inside the isolated test extension's worker.
declare const chrome: {
  tabs: {
    query(
      options: Record<string, unknown>,
    ): Promise<{ id?: number; url?: string }[]>;
    setZoomSettings(
      id: number,
      settings: { mode: "automatic"; scope: "per-tab" },
    ): Promise<void>;
    setZoom(id: number, factor: number): Promise<void>;
    getZoom(id: number): Promise<number>;
  };
};

async function nativeZoom(page: Page, worker: Worker, factor: number) {
  const actual = await worker.evaluate(
    async ({ url, factor }) => {
      const tab = (await chrome.tabs.query({})).find((tab) => tab.url === url);
      if (tab?.id === undefined)
        throw new Error("Owned application tab not found");
      await chrome.tabs.setZoomSettings(tab.id, {
        mode: "automatic",
        scope: "per-tab",
      });
      await chrome.tabs.setZoom(tab.id, factor);
      return chrome.tabs.getZoom(tab.id);
    },
    { url: page.url(), factor },
  );
  expect(actual).toBe(factor);
}

for (const theme of ["light", "dark"] as const) {
  test(`native 200% browser zoom keeps all learning flows usable in ${theme}`, async ({
    baseURL,
  }, testInfo) => {
    test.setTimeout(120_000);
    const profile = await mkdtemp(join(tmpdir(), "hld-zoom-"));
    const extension = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "fixtures/native-zoom",
    );
    let context: BrowserContext | undefined;
    try {
      context = await chromium.launchPersistentContext(profile, {
        baseURL,
        channel: "chromium",
        headless: true,
        viewport: null,
        args: [
          `--disable-extensions-except=${extension}`,
          `--load-extension=${extension}`,
          "--window-size=1440,1000",
        ],
      });
      const worker =
        context.serviceWorkers()[0] ??
        (await context.waitForEvent("serviceworker"));
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      const cdp = await context.newCDPSession(page);
      const { windowId } = await cdp.send("Browser.getWindowForTarget");
      const evidence: unknown[] = [];
      for (const pixels of [1440, 640]) {
        await page.goto("/topics/request-flow");
        await nativeZoom(page, worker, 1);
        await cdp.send("Browser.setWindowBounds", {
          windowId,
          bounds: { width: pixels, height: 1000 },
        });
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(pixels);
        const baseDpr = await page.evaluate(() => devicePixelRatio);
        for (const id of [
          "request-flow",
          "capacity-estimation",
          "distributed-rate-limiter",
          "cache-aside",
          "url-shortener",
          "continue-learning",
          "bookmarks",
          "learning-path",
        ]) {
          await page.goto(
            id === "url-shortener"
              ? "/case-studies/url-shortener?stage=operations"
              : id === "continue-learning"
                ? "/"
                : id === "bookmarks"
                  ? "/bookmarks"
                  : id === "learning-path"
                    ? "/learning-paths/first-system-design"
                    : `/topics/${id}`,
          );
          await nativeZoom(page, worker, 2);
          await expect
            .poll(() => page.evaluate(() => devicePixelRatio))
            .toBe(baseDpr * 2);
          await expect
            .poll(() => page.evaluate(() => innerWidth))
            .toBe(pixels / 2);
          let target: Locator;
          if (id === "request-flow") {
            const run = page.getByRole("button", { name: /Run experiment/ });
            await run.focus();
            await page.keyboard.press("Enter");
            target = page.getByLabel("Run metrics", { exact: true });
            await expect(target).toContainText("COMPLETED6requests");
            const save = page.getByRole("button", {
              name: /^(Save module|Module saved)$/,
            });
            if ((await save.getAttribute("aria-pressed")) === "false") {
              await save.focus();
              await page.keyboard.press("Enter");
            }
            await expect(save).toHaveAttribute("aria-pressed", "true");
          } else if (id === "capacity-estimation") {
            const run = page.getByRole("button", {
              name: /Calculate estimate/,
            });
            await run.focus();
            await page.keyboard.press("Enter");
            target = page.locator("article", {
              has: page.getByText("Target peak", { exact: true }),
            });
            await expect(target).toContainText("752.3");
          } else if (id === "distributed-rate-limiter") {
            const run = page.getByRole("button", {
              name: "Run request burst",
              exact: true,
            });
            await run.focus();
            await page.keyboard.press("Enter");
            target = page.getByLabel("Rate limiter metrics", { exact: true });
            await expect(target).toContainText("REJECTED3");
          } else if (id === "cache-aside") {
            const run = page.getByRole("button", {
              name: "Run simulation",
              exact: true,
            });
            await page.route(
              "**/api/v1/simulations/cache-aside/runs",
              (route) =>
                route.fulfill({
                  status: 503,
                  contentType: "application/json",
                  body: JSON.stringify({
                    code: "request_failed",
                    message: "Zoom review: backend unavailable.",
                    fieldErrors: {},
                  }),
                }),
            );
            await run.focus();
            await page.keyboard.press("Enter");
            await expect(page.getByRole("alert")).toContainText(
              "Zoom review: backend unavailable.",
            );
            await page.unroute("**/api/v1/simulations/cache-aside/runs");
            await run.focus();
            await page.keyboard.press("Enter");
            target = page.getByRole("table", { name: "Cache GET outcomes" });
            await expect(target).toContainText("MISS");
            await expect(target).toContainText("HIT");
          } else if (id === "learning-path") {
            target = page.getByRole("region", {
              name: "Your first system design",
              exact: true,
            });
            await expect(
              target.getByRole("list", { name: "Learning path steps" }),
            ).toBeVisible();
            const card = target.locator(".path-step").first();
            await card.getByText(/Record my progress/).click();
            await target
              .getByText("Back up or manage completion marks")
              .click();
            const reading = card.getByRole("checkbox", {
              name: "I've read this lesson",
            });
            await reading.focus();
            await expect(reading).toBeFocused();
            if (!(await reading.isChecked()))
              await page.keyboard.press("Space");
            await expect(reading).toBeChecked();
            const suggested = target.getByRole("link", {
              name: "Open suggested module",
            });
            await suggested.focus();
            await expect(suggested).toBeFocused();
            await expect(
              target.locator(".path-step-unavailable a"),
            ).toHaveCount(0);
            const optional = target.getByRole("link", {
              name: "Distributed Rate Limiter",
              exact: true,
            });
            await optional.focus();
            await expect(optional).toBeFocused();
          } else if (id === "bookmarks") {
            target = page.getByRole("region", {
              name: "Saved modules",
              exact: true,
            });
            const link = target.getByRole("link", {
              name: "Request Flow & Load Balancing",
              exact: true,
            });
            await expect(link).toBeVisible();
            await link.focus();
            await expect(link).toBeFocused();
            await target.locator(".bookmark-tools > summary").click();
            const backup = target.getByRole("button", {
              name: "Download bookmarks",
              exact: true,
            });
            await backup.focus();
            await expect(backup).toBeFocused();
          } else if (id === "continue-learning") {
            const resume = page.getByRole("region", {
              name: "Continue learning",
              exact: true,
            });
            const link = resume.getByRole("link", {
              name: "Continue saved work",
            });
            await expect(link).toBeVisible();
            await expect(
              resume.getByText("Draft workshop · Saved work"),
            ).toBeVisible();
            await link.focus();
            await expect(link).toBeFocused();
            const summary = resume.locator(".continue-backups > summary");
            await summary.focus();
            await page.keyboard.press("Enter");
            const backup = resume.getByRole("button", {
              name: "Download answers",
              exact: true,
            });
            await backup.focus();
            await expect(backup).toBeFocused();
            target = resume;
          } else {
            const original = page.getByRole("textbox", {
              name: "Your original answer",
              exact: true,
            });
            if ((await original.getAttribute("readonly")) === null) {
              await original.fill(
                "Preserve ownership and primary eligibility during rollback.",
              );
              await page
                .getByRole("button", {
                  name: "Reveal reference answer",
                  exact: true,
                })
                .click();
            }
            const viewer = page.locator(".workshop-walkthrough:visible");
            const decision = viewer.getByRole("button", {
              name: /04.*Preserve/,
            });
            await decision.focus();
            await page.keyboard.press("Enter");
            await expect(decision).toBeFocused();
            target = viewer.getByLabel("Selected decision", { exact: true });
            await expect(target).toContainText("503 with no Location");
            for (const stage of workshop.stages) {
              await page
                .getByRole("navigation", {
                  name: "Workshop stages",
                  exact: true,
                })
                .getByRole("button", { name: new RegExp(stage.title) })
                .click();
              await expect(
                page.getByRole("heading", { name: stage.title, exact: true }),
              ).toBeFocused();
              if ((await original.getAttribute("readonly")) === null) {
                await original.fill(
                  `Zoom review: explain ${stage.id} in my own words.`,
                );
                const reveal = page.getByRole("button", {
                  name: "Reveal reference answer",
                  exact: true,
                });
                await reveal.focus();
                await page.keyboard.press("Enter");
                await expect(
                  page.getByRole("region", {
                    name: "2. Compare with the reference",
                    exact: true,
                  }),
                ).toBeFocused();
              }
              await page
                .getByRole("textbox", {
                  name: "Your revised answer",
                  exact: true,
                })
                .fill(`Revised ${stage.id}: state the evidence and limits.`);
              for (const path of stage.walkthroughs ?? []) {
                const picker = page.getByRole("combobox", {
                  name: "Choose a walkthrough",
                  exact: true,
                });
                if (await picker.count()) await picker.selectOption(path.id);
                const viewer = page.locator(".workshop-walkthrough:visible");
                await expect(
                  viewer.getByRole("heading", {
                    name: path.title,
                    exact: true,
                  }),
                ).toBeVisible();
                const last = viewer
                  .getByRole("list", { name: "Choose a decision", exact: true })
                  .getByRole("button")
                  .last();
                await last.focus();
                await page.keyboard.press("Enter");
                await expect(last).toBeFocused();
                await expect(
                  viewer.getByLabel("Selected decision", { exact: true }),
                ).toContainText(path.steps.at(-1).detail);
                const transcript = viewer.locator(".walkthrough-transcript");
                if ((await transcript.getAttribute("open")) === null)
                  await transcript.locator("summary").click();
                await expect(transcript).toContainText(path.steps[0].detail);
              }
              await expect
                .poll(() =>
                  page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                  ),
                )
                .toBe(true);
              evidence.push({
                stage: stage.id,
                theme,
                windowPixels: pixels,
                zoom: 2,
                cssWidth: await page.evaluate(() => innerWidth),
              });
            }
            // Retain the original Operations screenshot target after the broader review.
            await page
              .getByRole("navigation", { name: "Workshop stages", exact: true })
              .getByRole("button", {
                name: new RegExp(
                  workshop.stages.find(
                    (stage: { id: string }) => stage.id === "operations",
                  ).title,
                ),
              })
              .click();
            await expect(
              page.getByRole("heading", {
                name: workshop.stages.find(
                  (stage: { id: string }) => stage.id === "operations",
                ).title,
                exact: true,
              }),
            ).toBeFocused();
            await viewer
              .getByRole("combobox", {
                name: "Choose a walkthrough",
                exact: true,
              })
              .selectOption("incident-response");
            await decision.focus();
            await page.keyboard.press("Enter");
          }
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            )
            .toBe(true);
          await target.evaluate((element) =>
            element.scrollIntoView({ block: "center" }),
          );
          const state = await page.evaluate(() => ({
            cssWidth: innerWidth,
            dpr: devicePixelRatio,
            pageWidth: document.documentElement.scrollWidth,
          }));
          evidence.push({ id, theme, windowPixels: pixels, zoom: 2, ...state });
          const shot = process.env.HLD_ZOOM_EVIDENCE_DIR
            ? join(
                process.env.HLD_ZOOM_EVIDENCE_DIR,
                `${id}-${pixels / 2}-${theme}.png`,
              )
            : testInfo.outputPath(`${id}-${pixels / 2}-${theme}.png`);
          // Capture the native viewport without a CSS-coordinate clipping rectangle.
          const { data } = await cdp.send("Page.captureScreenshot", {
            format: "png",
            captureBeyondViewport: false,
            fromSurface: false,
          });
          await mkdir(dirname(shot), { recursive: true });
          const pixelsBuffer = Buffer.from(data, "base64");
          expect(pixelsBuffer.readUInt32BE(16)).toBe(pixels); // Native PNG width, not CSS viewport width.
          await writeFile(shot, pixelsBuffer);
          await testInfo.attach(`${id}-${pixels / 2}-${theme}`, {
            path: shot,
            contentType: "image/png",
          });
        }
      }
      await testInfo.attach("native-zoom-observations", {
        body: JSON.stringify(evidence, null, 2),
        contentType: "application/json",
      });
    } finally {
      try {
        await context?.close();
      } finally {
        await rm(profile, { recursive: true, force: true });
      }
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`native 200% zoom keeps data-access six views usable in ${theme}`, async ({
    baseURL,
  }, testInfo) => {
    test.setTimeout(90_000);
    const profile = await mkdtemp(join(tmpdir(), "hld-data-zoom-"));
    const extension = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "fixtures/native-zoom",
    );
    let context: BrowserContext | undefined;
    try {
      context = await chromium.launchPersistentContext(profile, {
        baseURL,
        channel: "chromium",
        headless: true,
        viewport: null,
        args: [
          `--disable-extensions-except=${extension}`,
          `--load-extension=${extension}`,
          "--window-size=1440,1000",
        ],
      });
      const worker =
        context.serviceWorkers()[0] ??
        (await context.waitForEvent("serviceworker"));
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      const cdp = await context.newCDPSession(page);
      const { windowId } = await cdp.send("Browser.getWindowForTarget");
      const observations: unknown[] = [];
      for (const pixels of [1440, 640]) {
        await page.goto("/draft/topics/data-access-models");
        await nativeZoom(page, worker, 1);
        await cdp.send("Browser.setWindowBounds", {
          windowId,
          bounds: { width: pixels, height: 1000 },
        });
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(pixels);
        const baseDpr = await page.evaluate(() => devicePixelRatio);
        await nativeZoom(page, worker, 2);
        await expect
          .poll(() => page.evaluate(() => innerWidth))
          .toBe(pixels / 2);
        await expect
          .poll(() => page.evaluate(() => devicePixelRatio))
          .toBe(baseDpr * 2);
        for (const name of [
          "Playground",
          "Guided",
          "Architecture",
          "Operation sequence",
          "Study",
          "Practice",
        ]) {
          const tab = page.getByRole("tab", { name, exact: true });
          await tab.focus();
          await page.keyboard.press("Enter");
          await expect(tab).toHaveAttribute("aria-selected", "true");
          if (name === "Playground") {
            await page
              .getByRole("button", { name: "Run access analysis", exact: true })
              .click();
            await expect(
              page
                .getByRole("tabpanel", { name: "Playground", exact: true })
                .getByRole("article", { name: "Evidence for q1", exact: true }),
            ).toBeVisible();
          }
          if (name === "Guided") {
            const prediction = page.getByRole("textbox", {
              name: /^Your prediction/,
            });
            await prediction.fill("Two tenant-first entries answer the query.");
            await page
              .getByRole("button", { name: "Run and reveal", exact: true })
              .click();
            await expect(
              page
                .getByRole("tabpanel", { name: "Guided", exact: true })
                .getByRole("article", { name: "Evidence for q1", exact: true }),
            ).toBeVisible();
          }
          if (name === "Architecture") {
            const inspect = page.getByRole("button", {
              name: "Inspect Scoped business rule",
              exact: true,
            });
            await inspect.focus();
            await page.keyboard.press("Enter");
            await expect(inspect).toBeFocused();
            await expect(
              page.getByRole("region", {
                name: "Selected access responsibility",
                exact: true,
              }),
            ).toContainText("beta/k2");
          }
          if (name === "Operation sequence") {
            const next = page.getByRole("button", {
              name: "Next path step",
              exact: true,
            });
            await next.focus();
            await page.keyboard.press("Enter");
            await expect(next).toBeFocused();
          }
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            )
            .toBe(true);
          observations.push({
            theme,
            view: name,
            physicalWidth: pixels,
            zoom: 2,
            cssWidth: await page.evaluate(() => innerWidth),
            dpr: await page.evaluate(() => devicePixelRatio),
          });
        }
      }
      await testInfo.attach("data-access-native-zoom-observations", {
        body: JSON.stringify(observations, null, 2),
        contentType: "application/json",
      });
    } finally {
      try {
        await context?.close();
      } finally {
        await rm(profile, { recursive: true, force: true });
      }
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`native 200% zoom keeps both transaction experiments and six views usable in ${theme}`, async ({
    baseURL,
  }, testInfo) => {
    test.setTimeout(120_000);
    const profile = await mkdtemp(join(tmpdir(), "hld-data-zoom-"));
    const extension = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "fixtures/native-zoom",
    );
    let context: BrowserContext | undefined;
    try {
      context = await chromium.launchPersistentContext(profile, {
        baseURL,
        channel: "chromium",
        headless: true,
        viewport: null,
        args: [
          `--disable-extensions-except=${extension}`,
          `--load-extension=${extension}`,
          "--window-size=1440,1000",
        ],
      });
      const worker =
        context.serviceWorkers()[0] ??
        (await context.waitForEvent("serviceworker"));
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      const cdp = await context.newCDPSession(page);
      const { windowId } = await cdp.send("Browser.getWindowForTarget");
      const observations: unknown[] = [];
      for (const pixels of [1440, 640]) {
        await page.goto("/draft/topics/transactions-isolation");
        await nativeZoom(page, worker, 1);
        await cdp.send("Browser.setWindowBounds", {
          windowId,
          bounds: { width: pixels, height: 1000 },
        });
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(pixels);
        const baseDpr = await page.evaluate(() => devicePixelRatio);
        await nativeZoom(page, worker, 2);
        await expect
          .poll(() => page.evaluate(() => innerWidth))
          .toBe(pixels / 2);
        await expect
          .poll(() => page.evaluate(() => devicePixelRatio))
          .toBe(baseDpr * 2);
        for (const name of [
          "Playground",
          "Guided",
          "Architecture",
          "Operation sequence",
          "Study",
          "Practice",
        ]) {
          const tab = page.getByRole("tab", { name, exact: true });
          await tab.focus();
          await page.keyboard.press("Enter");
          await expect(tab).toHaveAttribute("aria-selected", "true");
          if (name === "Playground") {
            await page
              .getByRole("button", {
                name: "Run reservation schedule",
                exact: true,
              })
              .click();
            await expect(
              page
                .getByRole("tabpanel", { name: "Playground", exact: true })
                .getByRole("article", { name: "Initial state", exact: true }),
            ).toBeVisible();
          }
          if (name === "Guided") {
            await page
              .getByRole("button", { name: "Run and reveal", exact: true })
              .click();
            await expect(
              page
                .getByRole("tabpanel", { name: "Guided", exact: true })
                .getByRole("article", {
                  name: "Evidence for read-b",
                  exact: true,
                }),
            ).toBeVisible();
          }
          if (name === "Architecture") {
            const inspect = page
              .getByRole("button", { name: /^Inspect / })
              .last();
            await inspect.focus();
            await page.keyboard.press("Enter");
            await expect(inspect).toBeFocused();
          }
          if (name === "Operation sequence") {
            const next = page.getByRole("button", {
              name: "Next path step",
              exact: true,
            });
            await next.focus();
            await page.keyboard.press("Enter");
            await expect(next).toBeFocused();
          }
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            )
            .toBe(true);
          observations.push({
            theme,
            view: name,
            physicalWidth: pixels,
            zoom: 2,
            cssWidth: await page.evaluate(() => innerWidth),
            dpr: await page.evaluate(() => devicePixelRatio),
          });
        }
        await page
          .getByRole("tab", { name: "Playground", exact: true })
          .click();
        const atomicity = page.getByRole("button", {
          name: /^Atomicity & abort/,
        });
        await atomicity.focus();
        await page.keyboard.press("Enter");
        await expect(atomicity).toBeFocused();
        await page
          .getByRole("button", {
            name: "Run atomicity experiment",
            exact: true,
          })
          .click();
        const selected = page.getByRole("region", {
          name: "Selected atomicity snapshot",
          exact: true,
        });
        await expect(selected).toBeVisible();
        await page
          .getByRole("slider", {
            name: "Atomicity snapshot position",
            exact: true,
          })
          .fill("3");
        await expect(selected).toContainText("Transaction aborted");
        await expect(
          selected.getByRole("definition").filter({ hasText: "Violated" }),
        ).toHaveCount(2);
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          )
          .toBe(true);
        observations.push({
          theme,
          view: "Atomicity & abort",
          physicalWidth: pixels,
          zoom: 2,
          cssWidth: await page.evaluate(() => innerWidth),
          dpr: await page.evaluate(() => devicePixelRatio),
        });
        for (const name of ["Guided", "Architecture", "Operation sequence"]) {
          const tab = page.getByRole("tab", { name, exact: true });
          await tab.focus();
          await page.keyboard.press("Enter");
          if (name === "Guided") {
            await page
              .getByRole("button", { name: "Run and reveal", exact: true })
              .click();
            await expect(
              page.getByRole("region", {
                name: "Selected atomicity snapshot",
                exact: true,
              }),
            ).toBeVisible();
          } else if (name === "Architecture") {
            const inspect = page.getByRole("button", {
              name: "Inspect One publication boundary",
              exact: true,
            });
            await inspect.focus();
            await page.keyboard.press("Enter");
            await expect(inspect).toBeFocused();
            await expect(
              page.getByRole("region", {
                name: "Selected atomicity responsibility",
                exact: true,
              }),
            ).toContainText("A mismatch aborts and discards");
          } else {
            await page
              .getByRole("radio", {
                name: "Discard a conflicting private proposal",
                exact: true,
              })
              .check();
            const next = page.getByRole("button", {
              name: "Next atomicity path step",
              exact: true,
            });
            await next.focus();
            await page.keyboard.press("Enter");
            await expect(next).toBeFocused();
            await page
              .getByText("Full atomicity text sequence", { exact: true })
              .click();
            await expect(
              page.getByRole("region", {
                name: "Authored atomicity sequence",
                exact: true,
              }),
            ).toBeVisible();
          }
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            )
            .toBe(true);
          observations.push({
            theme,
            view: `Atomicity ${name}`,
            physicalWidth: pixels,
            zoom: 2,
            cssWidth: await page.evaluate(() => innerWidth),
            dpr: await page.evaluate(() => devicePixelRatio),
          });
        }
      }
      await testInfo.attach("transaction-native-zoom-observations", {
        body: JSON.stringify(observations, null, 2),
        contentType: "application/json",
      });
    } finally {
      try {
        await context?.close();
      } finally {
        await rm(profile, { recursive: true, force: true });
      }
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`native 200% zoom keeps retry caller and work evidence usable in ${theme}`, async ({
    baseURL,
  }, info) => {
    test.setTimeout(90_000);
    const profile = await mkdtemp(join(tmpdir(), "hld-retry-zoom-"));
    const extension = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "fixtures/native-zoom",
    );
    let context: BrowserContext | undefined;
    try {
      context = await chromium.launchPersistentContext(profile, {
        baseURL,
        channel: "chromium",
        headless: true,
        viewport: null,
        args: [
          `--disable-extensions-except=${extension}`,
          `--load-extension=${extension}`,
          "--window-size=1440,1000",
        ],
      });
      const worker =
        context.serviceWorkers()[0] ??
        (await context.waitForEvent("serviceworker"));
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(
        (value) => localStorage.setItem("hld-theme", value),
        theme,
      );
      const cdp = await context.newCDPSession(page);
      const { windowId } = await cdp.send("Browser.getWindowForTarget");
      const observations: unknown[] = [];
      for (const pixels of [1440, 640]) {
        await page.goto("/draft/topics/timeouts-retries");
        await nativeZoom(page, worker, 1);
        await cdp.send("Browser.setWindowBounds", {
          windowId,
          bounds: { width: pixels, height: 1000 },
        });
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(pixels);
        const dpr = await page.evaluate(() => devicePixelRatio);
        await nativeZoom(page, worker, 2);
        await expect
          .poll(() => page.evaluate(() => innerWidth))
          .toBe(pixels / 2);
        await expect
          .poll(() => page.evaluate(() => devicePixelRatio))
          .toBe(dpr * 2);
        const run = page.getByRole("button", {
          name: "Run retry experiment",
          exact: true,
        });
        await run.focus();
        await page.keyboard.press("Enter");
        const summary = page.getByRole("region", {
          name: "Whole retry experiment summary",
          exact: true,
        });
        await expect(summary).toContainText("Completed server work");
        const slider = page.getByRole("slider", {
          name: "Retry snapshot position",
          exact: true,
        });
        await slider.fill((await slider.getAttribute("max")) ?? "0");
        await expect(
          page.getByRole("region", {
            name: "Selected retry snapshot",
            exact: true,
          }),
        ).toContainText("Timed out");
        for (const view of [
          "Playground",
          "Guided",
          "Architecture",
          "Request sequence",
          "Study",
          "Practice",
        ]) {
          const tab = page.getByRole("tab", { name: view, exact: true });
          await tab.focus();
          await page.keyboard.press("Enter");
          await expect(tab).toBeFocused();
          await expect(tab).toHaveAttribute("aria-selected", "true");
          const panel = page.getByRole("tabpanel", { name: view, exact: true });
          if (view === "Guided") {
            const reveal = panel.getByRole("button", {
              name: "Run and reveal",
              exact: true,
            });
            await reveal.focus();
            await page.keyboard.press("Enter");
            await expect(
              panel.getByRole("region", {
                name: "Java retry evidence at this checkpoint",
                exact: true,
              }),
            ).toBeVisible();
          } else if (view === "Architecture") {
            const inspect = panel.getByRole("button", {
              name: "Inspect Business-effect boundary",
              exact: true,
            });
            await inspect.focus();
            await page.keyboard.press("Enter");
            await expect(inspect).toBeFocused();
            await expect(
              panel.getByRole("region", {
                name: "Selected retry responsibility",
                exact: true,
              }),
            ).toContainText("business writes");
          } else if (view === "Request sequence") {
            const next = panel.getByRole("button", {
              name: "Next retry path step",
              exact: true,
            });
            await next.focus();
            await page.keyboard.press("Enter");
            await expect(next).toBeFocused();
            await expect(
              panel.getByRole("region", {
                name: "Selected retry path step",
                exact: true,
              }),
            ).toContainText("a-a1");
          }
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
              ),
            )
            .toBe(true);
          observations.push({
            theme,
            view,
            physicalWidth: pixels,
            zoom: 2,
            cssWidth: await page.evaluate(() => innerWidth),
            dpr: await page.evaluate(() => devicePixelRatio),
          });
        }
        await info.attach(`retry-native-${pixels}-${theme}`, {
          body: await page.screenshot(),
          contentType: "image/png",
        });
      }
      await info.attach("retry-native-zoom-observations", {
        body: JSON.stringify(observations, null, 2),
        contentType: "application/json",
      });
    } finally {
      try {
        await context?.close();
      } finally {
        await rm(profile, { recursive: true, force: true });
      }
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`native 200% zoom keeps idempotency effects and receipts usable in ${theme}`, async ({
    baseURL,
  }, info) => {
    test.setTimeout(90_000);
    const profile = await mkdtemp(join(tmpdir(), "hld-idempotency-zoom-"));
    const extension = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "fixtures/native-zoom",
    );
    let context: BrowserContext | undefined;
    try {
      context = await chromium.launchPersistentContext(profile, {
        baseURL,
        channel: "chromium",
        headless: true,
        viewport: null,
        args: [
          `--disable-extensions-except=${extension}`,
          `--load-extension=${extension}`,
          "--window-size=1440,1000",
        ],
      });
      const worker =
        context.serviceWorkers()[0] ??
        (await context.waitForEvent("serviceworker"));
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(
        (value) => localStorage.setItem("hld-theme", value),
        theme,
      );
      const cdp = await context.newCDPSession(page);
      const { windowId } = await cdp.send("Browser.getWindowForTarget");
      const observations: unknown[] = [];
      for (const pixels of [1440, 640]) {
        await page.goto("/draft/topics/idempotency");
        await nativeZoom(page, worker, 1);
        await cdp.send("Browser.setWindowBounds", {
          windowId,
          bounds: { width: pixels, height: 1000 },
        });
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(pixels);
        const dpr = await page.evaluate(() => devicePixelRatio);
        await nativeZoom(page, worker, 2);
        await expect
          .poll(() => page.evaluate(() => innerWidth))
          .toBe(pixels / 2);
        await expect
          .poll(() => page.evaluate(() => devicePixelRatio))
          .toBe(dpr * 2);
        const run = page.getByRole("button", {
          name: "Run idempotency experiment",
          exact: true,
        });
        await run.focus();
        await page.keyboard.press("Enter");
        await expect(
          page.getByRole("region", {
            name: "Java idempotency simulation results",
            exact: true,
          }),
        ).toBeVisible();
        const slider = page.getByRole("slider", {
          name: "Idempotency snapshot position",
          exact: true,
        });
        await slider.fill((await slider.getAttribute("max"))!);
        await expect(
          page.getByRole("region", {
            name: "Selected idempotency snapshot",
            exact: true,
          }),
        ).toContainText("effect-b");
        for (const view of [
          "Guided",
          "Architecture",
          "Call sequence",
          "Study",
          "Practice",
          "Playground",
        ]) {
          const tab = page.getByRole("tab", { name: view, exact: true });
          await tab.focus();
          await page.keyboard.press("Enter");
          await expect(tab).toBeFocused();
          await expect(tab).toHaveAttribute("aria-selected", "true");
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
              ),
            )
            .toBe(true);
          const panel = page.getByRole("tabpanel", { name: view, exact: true });
          if (view === "Guided") {
            await panel
              .getByRole("button", { name: "Run and reveal", exact: true })
              .click();
            await expect(
              panel.getByRole("region", {
                name: "Java idempotency evidence at this checkpoint",
                exact: true,
              }),
            ).toBeVisible();
          } else if (view === "Architecture") {
            const inspect = panel.getByRole("button", {
              name: "Inspect Publication boundary",
              exact: true,
            });
            await inspect.focus();
            await page.keyboard.press("Enter");
            await expect(inspect).toBeFocused();
            await expect(
              panel.getByRole("region", {
                name: "Selected idempotency responsibility",
                exact: true,
              }),
            ).toContainText("current");
          } else if (view === "Call sequence") {
            const next = panel.getByRole("button", {
              name: "Next idempotency path step",
              exact: true,
            });
            await next.focus();
            await page.keyboard.press("Enter");
            await expect(next).toBeFocused();
            await expect(
              panel.getByRole("region", {
                name: "Selected idempotency path step",
                exact: true,
              }),
            ).toBeVisible();
          }
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
              ),
            )
            .toBe(true);
          observations.push({
            theme,
            view,
            physicalWidth: pixels,
            zoom: 2,
            cssWidth: await page.evaluate(() => innerWidth),
            dpr: await page.evaluate(() => devicePixelRatio),
          });
        }
        await info.attach(`idempotency-native-${pixels}-${theme}`, {
          body: await page.screenshot(),
          contentType: "image/png",
        });
      }
      await info.attach("idempotency-native-zoom-observations", {
        body: JSON.stringify(observations, null, 2),
        contentType: "application/json",
      });
    } finally {
      try {
        await context?.close();
      } finally {
        await rm(profile, { recursive: true, force: true });
      }
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`native 200% zoom keeps all ten notification stages and related links usable in ${theme}`, async ({
    baseURL,
  }, info) => {
    test.setTimeout(120_000);
    const profile = await mkdtemp(join(tmpdir(), "hld-notification-zoom-"));
    const extension = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "fixtures/native-zoom",
    );
    let context: BrowserContext | undefined;
    try {
      context = await chromium.launchPersistentContext(profile, {
        baseURL,
        channel: "chromium",
        headless: true,
        viewport: null,
        args: [
          `--disable-extensions-except=${extension}`,
          `--load-extension=${extension}`,
          "--window-size=1440,1000",
        ],
      });
      const worker =
        context.serviceWorkers()[0] ??
        (await context.waitForEvent("serviceworker"));
      const page = await context.newPage();
      const posts: string[] = [];
      page.on("request", (request) => {
        if (request.method() === "POST") posts.push(request.url());
      });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(() =>
        localStorage.removeItem("hld-practice-v1"),
      );
      const cdp = await context.newCDPSession(page);
      const { windowId } = await cdp.send("Browser.getWindowForTarget");
      const observations: unknown[] = [];
      for (const pixels of [1440, 640]) {
        await page.goto(
          "/case-studies/notification-service?stage=requirements",
        );
        await nativeZoom(page, worker, 1);
        await cdp.send("Browser.setWindowBounds", {
          windowId,
          bounds: { width: pixels, height: 1000 },
        });
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(pixels);
        const dpr = await page.evaluate(() => devicePixelRatio);
        await nativeZoom(page, worker, 2);
        await expect
          .poll(() => page.evaluate(() => innerWidth))
          .toBe(pixels / 2);
        await expect
          .poll(() => page.evaluate(() => devicePixelRatio))
          .toBe(dpr * 2);
        for (const stage of notificationWorkshop.stages) {
          const choose = page
            .getByRole("navigation", { name: "Workshop stages", exact: true })
            .getByRole("button", { name: new RegExp(stage.title) });
          await choose.focus();
          await page.keyboard.press("Enter");
          await expect(
            page.getByRole("heading", {
              level: 2,
              name: stage.title,
              exact: true,
            }),
          ).toBeFocused();
          await page
            .getByRole("textbox", { name: "Your original answer", exact: true })
            .fill(
              `Explain ${stage.id} with explicit assumptions and evidence.`,
            );
          await page
            .getByRole("button", {
              name: "Reveal reference answer",
              exact: true,
            })
            .focus();
          await page.keyboard.press("Enter");
          const reference = page.getByRole("region", {
            name: "2. Compare with the reference",
            exact: true,
          });
          await expect(reference).toBeFocused();
          const tableCount = await reference.getByRole("table").count();
          if (!stage.walkthroughs?.length)
            expect(tableCount).toBeGreaterThan(0);
          if (tableCount > 0) {
            await expect(reference.getByRole("table").first()).toBeVisible();
            const table = reference
              .getByRole("region", {
                name: "Scrollable workshop reference table",
                exact: true,
              })
              .first();
            await table.focus();
            await expect(table).toBeFocused();
            if (pixels === 640) {
              await page.keyboard.press("ArrowRight");
              await expect
                .poll(() => table.evaluate((element) => element.scrollLeft))
                .toBeGreaterThan(0);
              await resetLocalScroll(table);
            }
          }
          if (stage.id === "api") {
            const blocks = reference.locator("pre");
            expect(await blocks.count()).toBeGreaterThan(0);
            for (const block of await blocks.all())
              expect(
                await block.evaluate(
                  (element) => element.scrollWidth <= element.clientWidth + 1,
                ),
              ).toBe(true);
          }
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
              ),
            )
            .toBe(true);
          await inspectNotificationWalkthroughs(page, stage, async (path) => {
            await settleDocumentTop(page);
            await info.attach(
              `notification-${stage.id}-${path.id}-native-${pixels}-${theme}`,
              {
                body: await page.screenshot(),
                contentType: "image/png",
              },
            );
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
          observations.push({
            stage: stage.id,
            walkthroughs: (stage.walkthroughs ?? []).map((path) => path.id),
            theme,
            physicalWidth: pixels,
            zoom: 2,
            cssWidth: await page.evaluate(() => innerWidth),
            dpr: await page.evaluate(() => devicePixelRatio),
          });
          if (!stage.walkthroughs?.length) {
            await settleDocumentTop(page);
            await info.attach(
              `notification-${stage.id}-native-${pixels}-${theme}`,
              { body: await page.screenshot(), contentType: "image/png" },
            );
          }
        }
      }
      expect(posts).toHaveLength(0);
      await info.attach("notification-native-observations", {
        body: JSON.stringify(observations, null, 2),
        contentType: "application/json",
      });
    } finally {
      try {
        await context?.close();
      } finally {
        await rm(profile, { recursive: true, force: true });
      }
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`native 200% zoom keeps scaling state evidence usable in ${theme}`, async ({
    baseURL,
  }) => {
    test.setTimeout(90000);
    const profile = await mkdtemp(join(tmpdir(), "hld-scaling-zoom-"));
    const extension = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "fixtures/native-zoom",
    );
    let context: BrowserContext | undefined;
    try {
      context = await chromium.launchPersistentContext(profile, {
        baseURL,
        channel: "chromium",
        headless: true,
        viewport: null,
        args: [
          `--disable-extensions-except=${extension}`,
          `--load-extension=${extension}`,
          "--window-size=1440,1000",
        ],
      });
      const worker =
        context.serviceWorkers()[0] ??
        (await context.waitForEvent("serviceworker"));
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(
        (value) => localStorage.setItem("hld-theme", value),
        theme,
      );
      const cdp = await context.newCDPSession(page),
        { windowId } = await cdp.send("Browser.getWindowForTarget");
      for (const pixels of [1440, 640]) {
        await page.goto("/draft/topics/scaling-state");
        await nativeZoom(page, worker, 1);
        await cdp.send("Browser.setWindowBounds", {
          windowId,
          bounds: { width: pixels, height: 1000 },
        });
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(pixels);
        const dpr = await page.evaluate(() => devicePixelRatio);
        await nativeZoom(page, worker, 2);
        await expect
          .poll(() => page.evaluate(() => devicePixelRatio))
          .toBe(dpr * 2);
        await expect
          .poll(() => page.evaluate(() => innerWidth))
          .toBe(pixels / 2);
        await page
          .getByLabel("Scenario", { exact: true })
          .selectOption("external-store-pressure");
        await page
          .getByRole("button", {
            name: "Run scaling and state experiment",
            exact: true,
          })
          .click();
        await expect(
          page.getByRole("region", { name: "Java scaling simulation results" }),
        ).toBeVisible();
        await page
          .getByRole("slider", { name: "Scaling snapshot position" })
          .fill("8");
        for (const name of [
          "Playground",
          "Guided",
          "Architecture",
          "Request sequence",
          "Study",
          "Practice",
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
          if (name === "Architecture") {
            await page
              .getByRole("radio", {
                name: "External preference owner",
                exact: true,
              })
              .check();
            await page
              .getByRole("button", {
                name: "Inspect State ownership",
                exact: true,
              })
              .click();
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
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
          ).toBe(true);
        }
        await page
          .getByRole("tab", { name: "Playground", exact: true })
          .click();
      }
    } finally {
      try {
        await context?.close();
      } finally {
        await rm(profile, { recursive: true, force: true });
      }
    }
  });
}
