import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import authored from "../../../../content/topics/scaling-state/checkpoints.json";
import descriptorJson from "../../../../contracts/examples/scaling-state-descriptor.json";
import type {
  GuidedCheckpoint,
  ScalingStateDescriptor,
  ScalingStateResult,
} from "../../api/types";
import { api } from "../../api/client";
import { assertScalingCheckpoints } from "../../api/scalingCompatibility";
import { createPracticeStore } from "../learning/practiceStorage";
import { ScalingGuided } from "./ScalingGuided";
import { resolveScalingCheckpoint } from "./checkpoints";
const checkpoints = authored as GuidedCheckpoint[],
  descriptor = descriptorJson as ScalingStateDescriptor;
const goldens = import.meta.glob<ScalingStateResult>(
  "../../../../contracts/examples/scaling-state-*-result.json",
  { eager: true, import: "default" },
);
const runFor = (checkpoint: GuidedCheckpoint) =>
  Object.entries(goldens).find(([file]) =>
    file.endsWith(`scaling-state-${checkpoint.presetId}-result.json`),
  )![1];
let store: ReturnType<typeof createPracticeStore>;
vi.mock("../learning/practiceStorage", async (original) => ({
  ...(await original<typeof import("../learning/practiceStorage")>()),
  getPracticeStore: () => store,
}));
vi.mock("../../api/client", () => ({ api: { runScalingState: vi.fn() } }));
beforeEach(() => {
  vi.resetAllMocks();
  let raw: string | null = null;
  store = createPracticeStore(() => ({
    getItem: () => raw,
    setItem: (_key, value) => {
      raw = value;
    },
  }));
});
const reveal = () =>
  fireEvent.click(screen.getByRole("button", { name: "Run and reveal" }));
const guided = (items: GuidedCheckpoint[]) => (
  <ScalingGuided
    checkpoints={items}
    descriptor={descriptor}
    contentVersion="1.1.0"
  />
);
it.each(checkpoints)(
  "reveals only the actual selected Java event for $id",
  async (checkpoint) => {
    const result = runFor(checkpoint);
    vi.mocked(api.runScalingState).mockResolvedValue(result);
    render(guided([checkpoint]));
    expect(api.runScalingState).not.toHaveBeenCalled();
    expect(screen.queryByText(checkpoint.explanation)).not.toBeInTheDocument();
    reveal();
    await screen.findByText(checkpoint.explanation);
    expect(api.runScalingState).toHaveBeenCalledExactlyOnceWith(result.input);
    const event =
      result.events[
        resolveScalingCheckpoint(result.events, checkpoint.target)
      ]!;
    const evidence = screen.getByRole("region", {
      name: "Selected scaling checkpoint event",
    });
    expect(evidence).toHaveTextContent(event.explanation);
    expect(evidence).toHaveTextContent(`${event.timeMs} ms`);
    if (event.scheduleId) {
      // A store fault names the shared store, never an application node.
      const store = event.kind.startsWith("STORE_");
      expect(evidence).toHaveTextContent(
        `Authored fault ${event.scheduleId} · ${store ? "shared store session-store" : `application node ${event.nodeId}`}`,
      );
      expect(evidence).not.toHaveTextContent("node session-store");
    }
    for (const request of event.postState.requests) {
      expect(
        screen.getByRole("article", {
          name: `Request ${request.id}`,
        }),
      ).toHaveTextContent(request.phase.toLowerCase().replaceAll("_", " "));
    }
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Java scaling simulation results" }),
    ).not.toBeInTheDocument();
  },
);
it("rejects ambiguous or cross-model selectors and unknown preset identities", () => {
  expect(() => assertScalingCheckpoints(checkpoints, descriptor)).not.toThrow();
  const first = checkpoints[0]!,
    result = runFor(first),
    position = resolveScalingCheckpoint(result.events, first.target);
  expect(position).toBeGreaterThanOrEqual(0);
  expect(
    resolveScalingCheckpoint(
      [...result.events, result.events[position]!],
      first.target,
    ),
  ).toBe(-1);
  for (const target of [
    { requestId: "missing", kind: "REQUEST_SUCCEEDED", occurrence: 1 },
    { requestId: "r6", kind: "REQUEST_SUCCEEDED", occurrence: 2 },
    { requestId: "r6", kind: "NODE_FAILED", occurrence: 1 },
    { scheduleId: "lose-a", kind: "REQUEST_SUCCEEDED", occurrence: 1 },
    {
      requestId: "r6",
      scheduleId: "lose-a",
      kind: "REQUEST_SUCCEEDED",
      occurrence: 1,
    },
    { stepId: "r6", kind: "REQUEST_SUCCEEDED", occurrence: 1 },
  ]) {
    const value = target as GuidedCheckpoint["target"];
    expect(resolveScalingCheckpoint(result.events, value)).toBe(-1);
    expect(() =>
      assertScalingCheckpoints([{ ...first, target: value }], descriptor),
    ).toThrow("incompatible");
  }
  const fault = checkpoints.find((cp) => "scheduleId" in cp.target)!;
  expect(() =>
    assertScalingCheckpoints(
      [{ ...fault, target: { ...fault.target, kind: "STORE_DOWN" } }],
      descriptor,
    ),
  ).toThrow("incompatible");
  expect(() =>
    assertScalingCheckpoints(
      [{ ...first, simulationId: "timeouts-retries" }],
      descriptor,
    ),
  ).toThrow("incompatible");
});
it("reuses cached Java evidence while keeping separate prediction activities", async () => {
  const first = checkpoints[0]!,
    second = {
      ...first,
      id: "scaling-repeat",
      title: "Explain this boundary again",
    };
  vi.mocked(api.runScalingState).mockResolvedValue(runFor(first));
  render(guided([first, second]));
  reveal();
  await screen.findByText(first.explanation);
  fireEvent.click(screen.getByRole("button", { name: "Next checkpoint →" }));
  fireEvent.change(screen.getByLabelText("Your prediction (optional)"), {
    target: { value: "State must be reachable." },
  });
  reveal();
  await screen.findByText(second.explanation);
  expect(api.runScalingState).toHaveBeenCalledTimes(1);
  expect(
    store
      .getSnapshot()
      .answers.some(
        (answer) => answer.activityId === "scaling-repeat-prediction",
      ),
  ).toBe(true);
});
it("withholds teaching on a failed run and retries explicitly", async () => {
  const first = checkpoints[0]!;
  vi.mocked(api.runScalingState)
    .mockRejectedValueOnce(new Error("Temporary run failure"))
    .mockResolvedValue(runFor(first));
  render(guided([first]));
  reveal();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Temporary run failure",
  );
  expect(screen.queryByText(first.explanation)).not.toBeInTheDocument();
  reveal();
  await screen.findByText(first.explanation);
  expect(api.runScalingState).toHaveBeenCalledTimes(2);
});
it("withholds explanations and saved activities when the actual Java event is missing", async () => {
  const first = checkpoints[0]!;
  vi.mocked(api.runScalingState).mockResolvedValue(runFor(first));
  render(
    guided([
      {
        ...first,
        target: {
          requestId: "absent",
          kind: "REQUEST_SUCCEEDED",
          occurrence: 1,
        },
      },
    ]),
  );
  reveal();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "no longer matches the Java evidence",
  );
  expect(screen.queryByText(first.explanation)).not.toBeInTheDocument();
  expect(screen.queryByText("4. Choose a tradeoff")).not.toBeInTheDocument();
  expect(store.getSnapshot().answers).toHaveLength(0);
});
