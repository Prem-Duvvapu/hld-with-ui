import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import type { ReplicationResult } from "../../api/types";
import staleJson from "../../../../contracts/examples/replication-local-stale-read-result.json";
import lossJson from "../../../../contracts/examples/replication-local-ack-loss-result.json";
import uncertainJson from "../../../../contracts/examples/replication-uncertain-retained-result.json";
import { ReplicationResults } from "./ReplicationResults";

const stale = staleJson as ReplicationResult;
const loss = lossJson as ReplicationResult;
const uncertain = uncertainJson as ReplicationResult;

it("steps through the initial state and every Java snapshot without recomputing outcomes", () => {
  render(<ReplicationResults result={stale} pending={false} stale={false} />);
  const slider = screen.getByRole("slider");
  expect(slider).toHaveValue(String(stale.events.length));
  fireEvent.click(screen.getByRole("button", { name: "Initial" }));
  expect(screen.getByText("Before any action")).toBeInTheDocument();
  const next = screen.getByRole("button", { name: "Next" });
  for (const event of stale.events) {
    fireEvent.click(next);
    expect(screen.getByText(event.explanation)).toBeInTheDocument();
    const follower = screen.getByRole("article", { name: "Follower" });
    expect(follower).toHaveTextContent(
      `Visible value: ${event.postState.replica.visibleValue}`,
    );
  }
  expect(next).toBeDisabled();
});

it("shows a behind follower read next to an acknowledged caller", () => {
  render(<ReplicationResults result={stale} pending={false} stale={false} />);
  fireEvent.change(screen.getByRole("slider"), { target: { value: "2" } });
  const reads = screen.getByRole("table", { name: "Reads so far" });
  expect(within(reads).getByText("0")).toBeInTheDocument();
  expect(reads).toHaveTextContent("behind the active leader's applied prefix");
  const callers = screen.getByRole("table", {
    name: "Original callers (separate from copies)",
  });
  expect(callers).toHaveTextContent("Acknowledged");
});

it("reports Java missing-on-promotion evidence separately from caller status", () => {
  render(<ReplicationResults result={loss} pending={false} stale={false} />);
  expect(screen.getByRole("note")).toHaveTextContent(
    "Acknowledged before promotion but absent from the promoted prefix: w1",
  );
  expect(
    screen.getByRole("article", { name: "Original leader" }),
  ).toHaveTextContent("lost");
  expect(screen.getByText(/Time 15 ms · epoch 2/)).toBeInTheDocument();
});

it("keeps an uncertain caller distinct from a retained promoted value and labels stale results", () => {
  render(<ReplicationResults result={uncertain} pending={false} stale />);
  expect(screen.getByText(/inputs changed since this run/)).toBeInTheDocument();
  expect(
    screen.getByRole("table", {
      name: "Original callers (separate from copies)",
    }),
  ).toHaveTextContent("Uncertain");
  expect(screen.getByRole("article", { name: "Follower" })).toHaveTextContent(
    "Visible value: 7",
  );
});
