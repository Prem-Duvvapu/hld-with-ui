import catalogFixture from "../../../content/catalog.json";
import workshopFixture from "../../../content/case-studies/url-shortener/workshop.json";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { api, ApiClientError } from "../api/client";
import type { CaseStudyDetail } from "../api/types";
import { WorkshopPage } from "./WorkshopPage";
import {
  notificationDetail,
  urlShortenerDetail,
} from "../features/workshop/workshopTestFixtures";
vi.mock("../api/client", async (original) => ({
  ...(await original<typeof import("../api/client")>()),
  api: { caseStudy: vi.fn() },
}));
const detail: CaseStudyDetail = {
  entry: catalogFixture.find(
    (entry) => entry.id === "url-shortener",
  )! as CaseStudyDetail["entry"],
  workshop: workshopFixture as CaseStudyDetail["workshop"],
  experimentDestinations: urlShortenerDetail.experimentDestinations,
};
function view(id = "url-shortener") {
  return render(
    <MemoryRouter initialEntries={[`/case-studies/${id}`]}>
      <Routes>
        <Route path="/case-studies/:id" element={<WorkshopPage />} />
      </Routes>
    </MemoryRouter>,
  );
}
beforeEach(() => vi.resetAllMocks());
it("loads one implemented design tab and marks the workshop as draft", async () => {
  vi.mocked(api.caseStudy).mockResolvedValue(detail);
  view();
  expect(
    await screen.findByRole("heading", { name: detail.entry.title, level: 1 }),
  ).toBeVisible();
  expect(screen.getAllByRole("tab")).toHaveLength(1);
  expect(screen.getByRole("region", { name: "Draft workshop" })).toBeVisible();
});
it("provides a working retry after a failed Java content request", async () => {
  vi.mocked(api.caseStudy)
    .mockRejectedValueOnce(new ApiClientError("Workshop unavailable."))
    .mockResolvedValueOnce(detail);
  view();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Workshop unavailable.",
  );
  fireEvent.click(screen.getByRole("button", { name: /try again/i }));
  expect(
    await screen.findByRole("heading", { name: detail.entry.title, level: 1 }),
  ).toBeVisible();
  expect(api.caseStudy).toHaveBeenCalledTimes(2);
});
it("handles an unknown case without presenting a substitute workshop", async () => {
  vi.mocked(api.caseStudy).mockRejectedValue(
    new ApiClientError("Unknown case.", 404),
  );
  view("missing");
  expect(
    await screen.findByRole("heading", {
      name: "That route is outside the system.",
    }),
  ).toBeVisible();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});
it("rejects a content-version mismatch before an answer can be changed", async () => {
  vi.mocked(api.caseStudy).mockResolvedValue({
    ...detail,
    workshop: { ...detail.workshop, contentVersion: "9.0.0" },
  });
  view();
  expect(await screen.findByRole("alert")).toHaveTextContent("incompatible");
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

it("opens ten authored notification stages with supplied draft experiment routes", async () => {
  vi.mocked(api.caseStudy).mockResolvedValue(notificationDetail);
  view("notification-service");
  expect(
    await screen.findByRole("heading", {
      name: notificationDetail.entry.title,
      level: 1,
    }),
  ).toBeVisible();
  expect(screen.getAllByRole("tab")).toHaveLength(1);
  expect(
    screen.getByRole("region", { name: "Draft workshop" }),
  ).toHaveTextContent("10 authored stages");
  expect(screen.getByRole("button", { name: "Next stage" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Previous stage" })).toBeDisabled();
  expect(notificationDetail.workshop.stages.map((stage) => stage.id)).toEqual([
    "requirements",
    "estimates",
    "api",
    "data",
    "baseline",
    "flows",
    "evolution",
    "failures",
    "operations",
    "defense",
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Next stage" }));
  expect(
    screen.getByRole("heading", { name: "Estimates", level: 2 }),
  ).toHaveFocus();
  expect(
    screen.getByRole("textbox", { name: "Your original answer" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Previous stage" }));
  expect(
    screen
      .getAllByRole("link", { name: /Draft.*→/ })
      .map((link) => link.getAttribute("href")),
  ).toEqual([
    "/draft/topics/queues-delivery",
    "/draft/topics/idempotency",
    "/draft/topics/timeouts-retries",
  ]);
  expect(api.caseStudy).toHaveBeenCalledExactlyOnceWith("notification-service");
});

it("keeps an API compatibility failure visible and retries without presenting editable content first", async () => {
  vi.mocked(api.caseStudy)
    .mockRejectedValueOnce(
      new Error(
        "This workshop response is incompatible with this app. Refresh and try again.",
      ),
    )
    .mockResolvedValueOnce(notificationDetail);
  view("notification-service");
  expect(await screen.findByRole("alert")).toHaveTextContent("incompatible");
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /try again/i }));
  expect(
    await screen.findByRole("heading", {
      name: notificationDetail.entry.title,
      level: 1,
    }),
  ).toBeVisible();
  expect(api.caseStudy).toHaveBeenCalledTimes(2);
});

it("does not label a published workshop as a draft or alter its experiment paths", async () => {
  vi.mocked(api.caseStudy).mockResolvedValue({
    ...detail,
    entry: { ...detail.entry, status: "published" },
  });
  view();
  expect(
    await screen.findByRole("heading", { name: detail.entry.title, level: 1 }),
  ).toBeVisible();
  expect(
    screen.queryByRole("region", { name: "Draft workshop" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", {
      name: "Estimate the stated workload →",
    }),
  ).toHaveAttribute("href", "/topics/capacity-estimation");
});
