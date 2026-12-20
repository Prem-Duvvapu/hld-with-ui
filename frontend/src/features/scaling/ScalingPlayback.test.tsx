import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ScalingStateResult } from "../../api/types";
import oneJson from "../../../../contracts/examples/scaling-state-independent-one-node-result.json";
import pressureJson from "../../../../contracts/examples/scaling-state-external-store-outage-result.json";
import orphanJson from "../../../../contracts/examples/scaling-state-orphan-running-result.json";
import { ScalingPlayback } from "./ScalingPlayback";
const result = oneJson as ScalingStateResult;
const outage = pressureJson as ScalingStateResult;
const orphan = orphanJson as ScalingStateResult;
let active = true;
vi.mock("../../components/ModuleShell", () => ({
  usePanelActive: () => active,
}));
afterEach(() => {
  vi.useRealTimers();
  active = true;
});
const seek = (position: number) =>
  fireEvent.change(
    screen.getByRole("slider", { name: "Scaling snapshot position" }),
    { target: { value: String(position) } },
  );
it("selects every equal-time Java event in order with stable next-button focus", () => {
  render(<ScalingPlayback result={result} />);
  const next = screen.getByRole("button", { name: "Next scaling event" });
  next.focus();
  for (const event of result.events) {
    fireEvent.click(next);
    expect(
      screen.getByRole("article", { name: "Selected scaling event" }),
    ).toHaveTextContent(event.explanation);
    expect(screen.getByRole("slider")).toHaveValue(String(event.sequence));
    for (const request of event.postState.requests)
      expect(
        screen.getByRole("article", { name: `Request ${request.id}` }),
      ).toHaveTextContent(request.phase.toLowerCase().replaceAll("_", " "));
  }
  expect(next).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Previous scaling event" }),
  );
  expect(screen.getByRole("slider")).toHaveValue(
    String(result.events.length - 1),
  );
  next.focus();
  fireEvent.click(next);
  expect(next).toHaveFocus();
  fireEvent.click(
    screen.getByRole("button", { name: "Reset scaling snapshot" }),
  );
  expect(screen.getByRole("slider")).toHaveValue("0");
});
it("keeps multi-request store failures in filtered trace and preserves the whole snapshot", () => {
  render(<ScalingPlayback result={outage} />);
  const event = outage.events.find((item) => item.kind === "STORE_DOWN")!;
  const id = event.affectedRequestIds![0]!;
  fireEvent.click(
    screen.getByText(/Inspect the full scaling trace/, { selector: "summary" }),
  );
  fireEvent.change(screen.getByLabelText("Scaling request filter"), {
    target: { value: id },
  });
  fireEvent.click(
    screen.getByRole("button", {
      name: `View scaling event ${event.sequence}`,
    }),
  );
  for (const member of event.affectedRequestIds ?? [])
    expect(
      screen.getByRole("article", { name: `Request ${member}` }),
    ).toHaveAttribute("data-selected", "true");
  expect(
    within(
      screen.getByRole("region", {
        name: "Request knowledge at this snapshot",
      }),
    ).getAllByRole("article"),
  ).toHaveLength(outage.input.requests.length);
});
it("invalidates even an already queued timer on seek, speed, hidden panel and new result", () => {
  vi.useFakeTimers();
  const callbacks: (() => void)[] = [];
  const native = window.setTimeout;
  vi.spyOn(window, "setTimeout").mockImplementation(((
    callback: TimerHandler,
    delay?: number,
  ) => {
    if (typeof callback === "function") callbacks.push(callback as () => void);
    return native(callback, delay);
  }) as typeof window.setTimeout);
  const view = render(<ScalingPlayback result={result} />);
  const play = () =>
    fireEvent.click(screen.getByRole("button", { name: "Play scaling trace" }));
  play();
  const queuedBeforeSeek = callbacks.at(-1)!;
  seek(2);
  act(() => queuedBeforeSeek());
  expect(screen.getByRole("slider")).toHaveValue("2");
  play();
  const queuedBeforeSpeed = callbacks.at(-1)!;
  fireEvent.change(screen.getByLabelText("Scaling playback speed"), {
    target: { value: "350" },
  });
  act(() => queuedBeforeSpeed());
  expect(screen.getByRole("slider")).toHaveValue("2");
  play();
  const queuedBeforeHide = callbacks.at(-1)!;
  active = false;
  view.rerender(<ScalingPlayback result={result} />);
  act(() => {
    queuedBeforeHide();
    vi.advanceTimersByTime(3000);
  });
  expect(screen.getByRole("slider")).toHaveValue("2");
  active = true;
  view.rerender(<ScalingPlayback result={result} />);
  expect(
    screen.getByRole("button", { name: "Play scaling trace" }),
  ).toBeVisible();
  play();
  const queuedBeforeResult = callbacks.at(-1)!;
  view.rerender(<ScalingPlayback result={orphan} />);
  act(() => queuedBeforeResult());
  expect(screen.getByRole("slider")).toHaveValue("0");
  vi.restoreAllMocks();
});
it("advances at selected speed and stops at the last observed event without inventing recovery", () => {
  vi.useFakeTimers();
  render(<ScalingPlayback result={orphan} />);
  seek(orphan.events.length - 1);
  fireEvent.change(screen.getByLabelText("Scaling playback speed"), {
    target: { value: "350" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Play scaling trace" }));
  act(() => vi.advanceTimersByTime(350));
  expect(screen.getByRole("slider")).toHaveValue(String(orphan.events.length));
  expect(
    screen.getByRole("button", { name: "Play scaling trace" }),
  ).toBeVisible();
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.getByRole("slider")).toHaveValue(String(orphan.events.length));
});
