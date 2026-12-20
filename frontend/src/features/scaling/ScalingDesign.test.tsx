import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type {
  ScalingStateDescriptor,
  ScalingStateResult,
} from "../../api/types";
import descriptorJson from "../../../../contracts/examples/scaling-state-descriptor.json";
import { api } from "../../api/client";
import { ScalingArchitectureView } from "./ScalingArchitectureView";
import {
  authoredScalingPaths,
  ScalingSequenceView,
} from "./ScalingSequenceView";
const descriptor = descriptorJson as ScalingStateDescriptor;
const goldens = import.meta.glob<ScalingStateResult>(
  "../../../../contracts/examples/scaling-state-*-result.json",
  { eager: true, import: "default" },
);
vi.mock("../../api/client", () => ({ api: { runScalingState: vi.fn() } }));
const scene = () =>
  screen.getByRole("region", { name: "Selected scaling path step" });
const next = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "Next scaling path step" }),
  );
it("verifies all curated full states against unique semantic Java event identities", () => {
  expect(authoredScalingPaths).toHaveLength(3);
  let count = 0;
  for (const path of authoredScalingPaths)
    for (const step of path.steps) {
      const run = Object.entries(goldens).find(([file]) =>
        file.endsWith(`scaling-state-${step.presetId}-result.json`),
      )![1];
      if (!step.target) expect(step.state).toEqual(run.initialState);
      else {
        const target = step.target;
        const matches = run.events.filter(
          (event) =>
            event.kind === target.kind &&
            (target.requestId
              ? event.requestId === target.requestId
              : event.scheduleId === target.scheduleId),
        );
        expect(target.occurrence).toBe(1);
        expect(matches).toHaveLength(1);
        const { postState, ...event } = matches[0]!;
        expect(step.state).toEqual(postState);
        expect(step.event).toEqual(event);
      }
      expect(step.timeMs).toBe(step.state.timeMs);
      expect(step.detail).toContain(`At ${step.timeMs} ms,`);
      count++;
    }
  expect(count).toBe(25);
});
it("makes all three ownership alternatives inspectable with complete text and stable focus", () => {
  render(<ScalingArchitectureView />);
  expect(
    screen.getByRole("region", { name: "Scaling ownership topology" }),
  ).toHaveTextContent("Request-owned input");
  fireEvent.click(screen.getByRole("radio", { name: "Node-local owner" }));
  const router = screen.getByRole("button", {
    name: "Inspect Routing decision",
  });
  router.focus();
  fireEvent.click(router);
  expect(router).toHaveFocus();
  expect(router).toHaveAttribute("aria-pressed", "true");
  expect(
    screen.getByRole("region", { name: "Selected scaling responsibility" }),
  ).toHaveTextContent("Neither policy discovers");
  const text = screen.getByRole("region", {
    name: "Scaling architecture text equivalent",
  });
  expect(text).toHaveTextContent(
    "Recovery restores availability without restoring rows",
  );
  fireEvent.click(
    screen.getByRole("radio", { name: "External preference owner" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Inspect State ownership" }),
  );
  expect(
    screen.getByRole("region", { name: "Selected scaling responsibility" }),
  ).toHaveTextContent("explicit model assumption");
  expect(
    screen.getByRole("region", {
      name: "Scaling architecture text equivalent",
    }),
  ).toHaveTextContent("orphan reads can drain later");
  expect(api.runScalingState).not.toHaveBeenCalled();
});
it.each(authoredScalingPaths)(
  "walks $id with exact state and resets without a Java POST",
  (path) => {
    render(<ScalingSequenceView descriptor={descriptor} />);
    fireEvent.click(screen.getByRole("radio", { name: path.title }));
    for (let index = 0; index < path.steps.length; index++) {
      if (index) next();
      const step = path.steps[index]!;
      expect(scene()).toHaveTextContent(step.detail);
      const snapshot = within(scene()).getByRole("region", {
        name: "Selected scaling snapshot",
      });
      for (const request of step.state.requests) {
        const card = within(snapshot).getByRole("article", {
          name: `Request ${request.id}`,
        });
        expect(card).toHaveTextContent(
          request.phase.toLowerCase().replaceAll("_", " "),
        );
        const returned = within(card).getByText(
          "Returned page theme",
        ).nextElementSibling;
        expect(returned).toHaveTextContent(
          request.returnedTheme ?? "No successful page returned",
        );
      }
      for (const id of step.event?.affectedRequestIds ?? [])
        expect(
          within(snapshot).getByRole("article", { name: `Request ${id}` }),
        ).toHaveAttribute("data-selected", "true");
      for (const id of step.event?.affectedReadIds ?? [])
        expect(
          within(snapshot).getByRole("article", { name: `Store read ${id}` }),
        ).toHaveAttribute("data-selected", "true");
    }
    expect(
      screen.getByRole("button", { name: "Next scaling path step" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reset scaling path" }));
    expect(scene()).toHaveTextContent(path.steps[0]!.detail);
    fireEvent.click(
      screen.getByText("Full scaling text sequence", { selector: "summary" }),
    );
    const transcript = screen.getByRole("region", {
      name: "Authored scaling sequence",
    });
    for (const step of path.steps)
      expect(transcript).toHaveTextContent(step.detail);
    expect(api.runScalingState).not.toHaveBeenCalled();
  },
);
it("keeps keyboard focus on an enabled manual control at both endpoints", () => {
  render(<ScalingSequenceView descriptor={descriptor} />);
  const previous = screen.getByRole("button", {
    name: "Previous scaling path step",
  });
  const forward = screen.getByRole("button", {
    name: "Next scaling path step",
  });
  forward.focus();
  for (let i = 1; i < authoredScalingPaths[0]!.steps.length; i++)
    fireEvent.click(forward);
  expect(previous).toHaveFocus();
  for (let i = 1; i < authoredScalingPaths[0]!.steps.length; i++)
    fireEvent.click(previous);
  expect(forward).toHaveFocus();
});
it("explicitly restarts the boundary comparison and guards missing descriptor evidence", () => {
  const view = render(<ScalingSequenceView descriptor={descriptor} />);
  fireEvent.click(
    screen.getByRole("radio", { name: "App-node loss vs store outage" }),
  );
  for (let i = 0; i < 4; i++) next();
  expect(scene()).toHaveTextContent("Comparison B");
  expect(scene()).toHaveTextContent("separate run");
  expect(within(scene()).getByRole("status")).toHaveTextContent("at 0 ms");
  view.rerender(
    <ScalingSequenceView descriptor={{ ...descriptor, presets: [] }} />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("no matching scenario");
  expect(api.runScalingState).not.toHaveBeenCalled();
});
