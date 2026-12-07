import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import authored from "../../../../content/case-studies/notification-service/workshop.json";
import type {
  Workshop,
  WorkshopWalkthrough as Walkthrough,
} from "../../api/types";
import { WorkshopWalkthrough } from "./WorkshopWalkthrough";

const workshop = authored as Workshop;
const baseline = workshop.stages.find(
  (stage) => stage.id === "baseline",
)!.walkthroughs!;
const flows = workshop.stages.find(
  (stage) => stage.id === "flows",
)!.walkthroughs!;
const cases = [
  { stage: "baseline", id: "state-and-hints", steps: 8 },
  { stage: "flows", id: "normal-send", steps: 14 },
  { stage: "flows", id: "preference-suppressed", steps: 12 },
  { stage: "flows", id: "provider-response-lost", steps: 15 },
];
function pathFor(stageId: string, id: string): Walkthrough {
  return workshop.stages
    .find((stage) => stage.id === stageId)!
    .walkthroughs!.find((path) => path.id === id)!;
}

it.each(cases)(
  "renders every authored participant and decision in $id without substituting model outcomes",
  ({ stage, id, steps }) => {
    const path = pathFor(stage, id);
    expect(path.nodes).toHaveLength(7);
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

it("retains different manual positions for each notification flow and includes its own complete transcript", () => {
  expect(baseline.map((path) => path.id)).toEqual(["state-and-hints"]);
  expect(flows.map((path) => path.id)).toEqual([
    "normal-send",
    "preference-suppressed",
    "provider-response-lost",
  ]);
  render(<WorkshopWalkthrough walkthroughs={flows} />);
  const picker = screen.getByRole("combobox", { name: "Choose a walkthrough" });
  flows.forEach((path, index) => {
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
  flows.forEach((path, index) => {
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
});
