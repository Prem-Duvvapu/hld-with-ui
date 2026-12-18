import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import authored from "../../../../content/case-studies/notification-service/workshop.json";
import type {
  Workshop,
  WorkshopWalkthrough as Walkthrough,
} from "../../api/types";
import { WorkshopWalkthrough } from "./WorkshopWalkthrough";

const workshop = authored as Workshop;
const expectedPaths = [
  {
    stage: "baseline",
    paths: [{ id: "state-and-hints", nodes: 7, steps: 8 }],
  },
  {
    stage: "flows",
    paths: [
      { id: "normal-send", nodes: 7, steps: 14 },
      { id: "preference-suppressed", nodes: 7, steps: 12 },
      { id: "provider-response-lost", nodes: 7, steps: 15 },
    ],
  },
  {
    stage: "evolution",
    paths: [
      { id: "channel-isolation-and-fairness", nodes: 8, steps: 14 },
      { id: "guarded-policy-migration", nodes: 7, steps: 12 },
    ],
  },
  {
    stage: "failures",
    paths: [
      { id: "retry-known-no-effect", nodes: 7, steps: 16 },
      { id: "unknown-reconciliation", nodes: 7, steps: 18 },
      { id: "backlog-admission", nodes: 8, steps: 12 },
      { id: "decision-deadline-and-old-holder", nodes: 6, steps: 10 },
    ],
  },
  {
    stage: "operations",
    paths: [
      { id: "diagnose-channel-pressure", nodes: 7, steps: 12 },
      { id: "reconcile-late-evidence", nodes: 7, steps: 12 },
    ],
  },
  {
    stage: "defense",
    paths: [{ id: "interview-tradeoff-review", nodes: 6, steps: 10 }],
  },
];
function pathFor(stageId: string, id: string): Walkthrough {
  return workshop.stages
    .find((stage) => stage.id === stageId)!
    .walkthroughs!.find((path) => path.id === id)!;
}
const cases = expectedPaths.flatMap(({ stage, paths }) =>
  paths.map((path) => ({
    stage,
    ...path,
    path: pathFor(stage, path.id),
  })),
);

it("preserves the authored ownership, flow, evolution, failure, operations and defense path identities", () => {
  expect(
    workshop.stages
      .filter((stage) => stage.walkthroughs?.length)
      .map((stage) => ({
        stage: stage.id,
        paths: stage.walkthroughs!.map((path) => ({
          id: path.id,
          nodes: path.nodes.length,
          steps: path.steps.length,
        })),
      })),
  ).toEqual(expectedPaths);
});

it.each(cases)(
  "renders every authored participant and decision in $id without substituting model outcomes",
  ({ path, nodes, steps }) => {
    expect(path.nodes).toHaveLength(nodes);
    expect(path.steps).toHaveLength(steps);
    render(<WorkshopWalkthrough walkthroughs={[path]} />);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByText(/Illustrative, no execution/)).toBeVisible();
    expect(
      screen.getByRole("region", { name: /Participant diagram/ }),
    ).toHaveAttribute("tabindex", "0");
    const transcript = screen
      .getByText("Complete text equivalent: participants and steps")
      .closest("details")!;
    const participants = transcript.querySelectorAll("dl > div");
    expect(participants).toHaveLength(path.nodes.length);
    path.nodes.forEach((node, index) => {
      expect(participants[index]!.querySelector("dt")).toHaveTextContent(
        node.title,
      );
      expect(participants[index]!.querySelector("dd")).toHaveTextContent(
        node.detail,
      );
    });
    const textSteps = transcript.querySelectorAll("ol > li");
    expect(textSteps).toHaveLength(path.steps.length);
    const controls = within(
      screen.getByRole("list", { name: "Choose a decision" }),
    ).getAllByRole("button");
    expect(controls).toHaveLength(path.steps.length);
    const inspector = screen.getByLabelText("Selected decision");
    expect(
      screen.getByRole("button", { name: "Previous decision" }),
    ).toBeDisabled();
    path.steps.forEach((step, index) => {
      const from = path.nodes.find((node) => node.id === step.from)!;
      const to = path.nodes.find((node) => node.id === step.to)!;
      expect(controls[index]).toHaveTextContent(step.title);
      fireEvent.click(controls[index]!);
      expect(controls[index]).toHaveAttribute("aria-current", "step");
      expect(inspector).toHaveTextContent(step.title);
      expect(inspector).toHaveTextContent(step.detail);
      expect(inspector).toHaveTextContent(
        from.id === to.id
          ? `${from.title} · Internal decision`
          : `${from.title} → ${to.title}`,
      );
      expect(screen.getByRole("status")).toHaveTextContent(
        `Step ${index + 1} of ${path.steps.length}`,
      );
      expect(textSteps[index]!.querySelector("strong")).toHaveTextContent(
        step.title,
      );
      expect(textSteps[index]).toHaveTextContent(
        `${from.title} → ${to.title}. ${step.detail}`,
      );
      expect(
        Array.from(
          document.querySelectorAll(".walkthrough-node.active text"),
        ).map((label) => label.textContent),
      ).toEqual(
        path.nodes
          .filter((node) => node.id === step.from || node.id === step.to)
          .map((node) => node.title),
      );
    });
    expect(
      screen.getByRole("button", { name: "Next decision" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Previous decision" }));
    expect(inspector).toHaveTextContent(
      path.steps[path.steps.length - 2]!.detail,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next decision" }));
    expect(inspector).toHaveTextContent(
      path.steps[path.steps.length - 1]!.detail,
    );
  },
);

it.each(expectedPaths.filter((stage) => stage.paths.length > 1))(
  "retains independent manual positions and complete text for every $stage path",
  ({ stage, paths: expected }) => {
    const paths = expected.map((path) => pathFor(stage, path.id));
    render(<WorkshopWalkthrough walkthroughs={paths} />);
    const picker = screen.getByRole("combobox", {
      name: "Choose a walkthrough",
    });
    paths.forEach((path, index) => {
      fireEvent.change(picker, { target: { value: path.id } });
      expect(screen.getByRole("status")).toHaveTextContent(
        `Step 1 of ${path.steps.length}`,
      );
      const decisions = within(
        screen.getByRole("list", { name: "Choose a decision" }),
      ).getAllByRole("button");
      fireEvent.click(decisions[index + 1]!);
      expect(screen.getByLabelText("Selected decision")).toHaveTextContent(
        path.steps[index + 1]!.detail,
      );
    });
    paths.forEach((path, index) => {
      fireEvent.change(picker, { target: { value: path.id } });
      expect(screen.getByRole("status")).toHaveTextContent(
        `Step ${index + 2} of ${path.steps.length}`,
      );
      expect(screen.getByLabelText("Selected decision")).toHaveTextContent(
        path.steps[index + 1]!.detail,
      );
      const transcript = screen
        .getByText("Complete text equivalent: participants and steps")
        .closest("details")!;
      for (const node of path.nodes)
        expect(transcript).toHaveTextContent(node.detail);
      for (const step of path.steps)
        expect(transcript).toHaveTextContent(step.detail);
    });
  },
);
