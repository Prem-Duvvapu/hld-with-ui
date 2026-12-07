import { expect, type Locator, type Page } from "@playwright/test";
import type { WorkshopStage, WorkshopWalkthrough } from "../src/api/types";

export async function selectAuthoredPath(
  viewer: Locator,
  path: WorkshopWalkthrough,
) {
  const picker = viewer.getByRole("combobox", {
    name: "Choose a walkthrough",
    exact: true,
  });
  if (await picker.count()) {
    await picker.focus();
    await picker.selectOption(path.id);
    await expect(picker).toBeFocused();
  }
  await expect(
    viewer.getByRole("heading", { name: path.title, exact: true }),
  ).toBeVisible();
  await expect(viewer.locator(".walkthrough-summary")).toHaveText(path.summary);
}

export async function selectAuthoredDecision(
  page: Page,
  viewer: Locator,
  path: WorkshopWalkthrough,
  index: number,
) {
  const step = path.steps[index]!;
  const button = viewer
    .getByRole("list", { name: "Choose a decision", exact: true })
    .getByRole("button")
    .nth(index);
  await expect(button).toContainText(step.title);
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute("aria-current", "step");
  await expect(
    viewer.getByLabel("Selected decision", { exact: true }),
  ).toContainText(step.detail);
  await expect(viewer.getByRole("status")).toContainText(
    `Step ${index + 1} of ${path.steps.length}`,
  );
}

export async function resetLocalScroll(region: Locator) {
  await expect
    .poll(() =>
      region.evaluate(async (element) => {
        element.scrollTo({ left: 0, behavior: "instant" });
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        return element.scrollLeft;
      }),
    )
    .toBe(0);
}

export async function settleDocumentTop(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: "instant" });
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
}

/** Inspect authored content and bounded layout. This never computes or requests model behavior. */
export async function inspectNotificationWalkthroughs(
  page: Page,
  stage: WorkshopStage,
  capture?: (path: WorkshopWalkthrough) => Promise<void>,
) {
  const paths = stage.walkthroughs ?? [];
  if (paths.length === 0) return;
  const reference = page.getByRole("region", {
    name: "2. Compare with the reference",
    exact: true,
  });
  const viewer = reference.locator(".workshop-walkthrough");
  await expect(viewer.getByText(/Illustrative, no execution/)).toBeVisible();
  for (const path of paths) {
    await selectAuthoredPath(viewer, path);
    await selectAuthoredDecision(page, viewer, path, 0);
    const diagram = viewer.getByRole("region", {
      name: "Participant diagram; scroll horizontally on narrow screens",
      exact: true,
    });
    await expect(diagram).toHaveAttribute("tabindex", "0");
    expect(
      await diagram.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      ),
    ).toBe(true);
    await diagram.focus();
    await expect(diagram).toBeFocused();
    await resetLocalScroll(diagram);
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => diagram.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
    await resetLocalScroll(diagram);
    // Changing the selected step lets the viewer position its own participants again.
    await selectAuthoredDecision(page, viewer, path, path.steps.length - 1);
    await expect(
      viewer.getByRole("button", { name: "Next decision", exact: true }),
    ).toBeDisabled();
    const transcript = viewer.locator(".walkthrough-transcript");
    if ((await transcript.getAttribute("open")) === null) {
      await transcript.locator("summary").focus();
      await page.keyboard.press("Enter");
    }
    await expect(transcript).toHaveAttribute("open", "");
    await expect(transcript.locator("dl > div")).toHaveCount(path.nodes.length);
    for (const node of path.nodes) {
      await expect(
        transcript.getByText(node.title, { exact: true }),
      ).toBeVisible();
      await expect(
        transcript.getByText(node.detail, { exact: true }),
      ).toBeVisible();
    }
    await expect(transcript).toContainText(path.steps[0]!.detail);
    await expect(transcript).toContainText(
      path.steps[path.steps.length - 1]!.detail,
    );
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      )
      .toBe(true);
    if (capture) await capture(path);
  }
}
