import { render, screen, within, cleanup } from "@testing-library/react";
import { expect, it } from "vitest";
import type { ScalingStateResult } from "../../api/types";
import runningJson from "../../../../contracts/examples/scaling-state-orphan-running-result.json";
import missingJson from "../../../../contracts/examples/scaling-state-orphan-queued-missing-result.json";
import externalJson from "../../../../contracts/examples/scaling-state-external-any-node-result.json";
import { ScalingStateView } from "./ScalingStateView";
import { ScalingResults } from "./ScalingResults";
const running = runningJson as ScalingStateResult;
const missing = missingJson as ScalingStateResult;
const external = externalJson as ScalingStateResult;
const fact = (scope: HTMLElement, label: string) =>
  within(scope).getByText(label, { exact: true }).nextElementSibling;
const goldens = import.meta.glob<ScalingStateResult>(
  "../../../../contracts/examples/scaling-state-*-result.json",
  { eager: true, import: "default" },
);
it.each(Object.entries(goldens))(
  "renders initial/final topology and request knowledge from Java %s",
  (_path, result) => {
    for (const state of [result.initialState, result.finalState]) {
      const view = render(
        <ScalingStateView state={state} input={result.input} />,
      );
      for (const node of state.nodes) {
        const card = screen.getByRole("article", {
          name: `Application node ${node.id}`,
        });
        expect(card).toHaveTextContent(
          node.available ? "Available" : "DOWN · unavailable",
        );
        for (const row of node.localSessions)
          expect(card).toHaveTextContent(`${row.id} · ${row.theme}`);
        for (const worker of node.workers)
          expect(card).toHaveTextContent(worker.id);
      }
      for (const request of state.requests) {
        const card = screen.getByRole("article", {
          name: `Request ${request.id}`,
        });
        expect(card).toHaveTextContent(
          request.phase.toLowerCase().replaceAll("_", " "),
        );
        expect(fact(card, "Resolved theme")).toHaveTextContent(
          request.resolvedTheme ?? "Not known",
        );
        expect(fact(card, "Returned page theme")).toHaveTextContent(
          request.returnedTheme ?? "No successful page returned",
        );
      }
      if (state.store) {
        const store = screen.getByRole("region", {
          name: "Shared preference store",
        });
        expect(store).toHaveTextContent(
          `Outstanding orphan reads: ${state.store.outstandingOrphanReads}`,
        );
        for (const read of state.store.reads) {
          const card = within(store).getByRole("article", {
            name: `Store read ${read.id}`,
          });
          expect(fact(card, "Caller waiting")).toHaveTextContent(
            read.callerWaiting ? "Yes" : "No",
          );
          expect(fact(card, "Ever orphaned by node loss")).toHaveTextContent(
            read.everOrphanedByNodeLoss ? "Yes" : "No",
          );
        }
      }
      view.unmount();
    }
  },
);
it("preserves historical assignment on node loss and highlights every atomic member", () => {
  const event = running.events.find((event) => event.kind === "NODE_FAILED")!;
  render(
    <ScalingStateView
      state={event.postState}
      input={running.input}
      selectedEvent={event}
    />,
  );
  expect(
    screen.getByRole("article", { name: `Application node ${event.nodeId}` }),
  ).toHaveTextContent("no spare capacity");
  for (const id of event.affectedRequestIds ?? []) {
    const card = screen.getByRole("article", { name: `Request ${id}` });
    expect(card).toHaveAttribute("data-selected", "true");
    const actual = event.postState.requests.find(
      (request) => request.id === id,
    )!;
    expect(fact(card, "Recorded assignment")).toHaveTextContent(
      actual.workerId ?? "No worker yet",
    );
    expect(fact(card, "Returned page theme")).toHaveTextContent(
      "No successful page returned",
    );
  }
  for (const id of event.affectedReadIds ?? [])
    expect(
      screen.getByRole("article", { name: `Store read ${id}` }),
    ).toHaveAttribute("data-selected", "true");
});
it("shows a completed lookup response before app work and separates resolved from returned", () => {
  const event = external.events.find(
    (event) => event.kind === "STORE_READ_COMPLETED",
  )!;
  render(
    <ScalingStateView
      state={event.postState}
      input={external.input}
      selectedEvent={event}
    />,
  );
  const request = screen.getByRole("article", {
    name: `Request ${event.requestId}`,
  });
  expect(request).toHaveTextContent("read response ready");
  expect(fact(request, "Resolved theme")).toHaveTextContent("BLUE");
  expect(fact(request, "Returned page theme")).toHaveTextContent(
    "No successful page returned",
  );
  expect(
    fact(
      screen.getByRole("article", { name: `Store read ${event.readId}` }),
      "Caller waiting",
    ),
  ).toHaveTextContent("No");
});
it("keeps a missing orphan observation after page failure and reports no success latency samples", () => {
  render(<ScalingResults result={missing} stale={false} pending={false} />);
  const summary = screen.getByRole("region", {
    name: "Whole scaling experiment summary",
  });
  expect(fact(summary, "Mean successful latency")).toHaveTextContent(
    "Unavailable · no success samples",
  );
  expect(fact(summary, "Mean failure duration")).toHaveTextContent(
    `${missing.metrics.meanFailureDurationMs} ms`,
  );
  expect(
    screen.getByRole("region", { name: "Selected scaling snapshot" }),
  ).toHaveTextContent("No read has been offered");
  cleanup();
  render(<ScalingStateView state={missing.finalState} input={missing.input} />);
  const orphan = missing.finalState.store!.reads.find(
    (read) => read.lookupResult === "MISSING" && read.everOrphanedByNodeLoss,
  )!;
  const card = screen.getByRole("article", { name: `Store read ${orphan.id}` });
  expect(fact(card, "Lookup observation")).toHaveTextContent("missing");
  expect(fact(card, "Ever orphaned by node loss")).toHaveTextContent("Yes");
  expect(
    screen.getByRole("region", { name: "Shared preference store" }),
  ).toHaveTextContent("Outstanding orphan reads: 0");
});
