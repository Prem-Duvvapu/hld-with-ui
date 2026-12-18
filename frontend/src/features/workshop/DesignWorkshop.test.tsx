import workshopFixture from "../../../../content/case-studies/url-shortener/workshop.json";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExperimentDestination, Workshop } from "../../api/types";
import {
  createPracticeStore,
  serializeAnswers,
  type PracticeAnswer,
} from "../learning/practiceStorage";
import { DesignWorkshop } from "./DesignWorkshop";
import { notificationDetail, urlShortenerDetail } from "./workshopTestFixtures";

let store: ReturnType<typeof createPracticeStore>;
let raw: string | null;
vi.mock("../learning/practiceStorage", async (original) => ({
  ...(await original<typeof import("../learning/practiceStorage")>()),
  getPracticeStore: () => store,
}));
const workshop = workshopFixture as Workshop;
function makeStore(denied = false) {
  return createPracticeStore(() => ({
    getItem: () => raw,
    setItem: (_key, value) => {
      if (denied)
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      raw = value;
    },
  }));
}
function Location() {
  const location = useLocation();
  return <output aria-label="Current route">{location.search}</output>;
}
function view(
  route = "/case-studies/url-shortener",
  content: Workshop = workshop,
  experimentDestinations: readonly ExperimentDestination[] = urlShortenerDetail.experimentDestinations,
) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Location />
      <DesignWorkshop
        workshop={content}
        title="URL Shortener"
        draft
        experimentDestinations={experimentDestinations}
      />
    </MemoryRouter>,
  );
}
beforeEach(() => {
  raw = null;
  store = makeStore();
});
describe("Design workshop", () => {
  it("preserves an original attempt separately from revised reasoning and self-checks across reload", () => {
    const first = view();
    expect(
      screen.getByRole("region", { name: "Draft workshop" }),
    ).toHaveTextContent("10 authored stages");
    expect(raw).toBeNull();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Your original answer" }),
      { target: { value: "Create stable codes; only active links redirect." } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Reveal reference answer" }),
    );
    expect(
      screen.getByRole("textbox", { name: "Your original answer" }),
    ).toHaveAttribute("readonly");
    fireEvent.click(
      screen.getAllByRole("radio", { name: "Covered in my answer" })[0]!,
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: "Your revised answer" }),
      {
        target: {
          value:
            "Check expiry on cached reads and document ambiguous-create retries.",
        },
      },
    );
    first.unmount();
    store = makeStore();
    view();
    expect(
      screen.getByRole("textbox", { name: "Your original answer" }),
    ).toHaveValue("Create stable codes; only active links redirect.");
    expect(
      screen.getByRole("textbox", { name: "Your revised answer" }),
    ).toHaveValue(
      "Check expiry on cached reads and document ambiguous-create retries.",
    );
    expect(
      screen.getAllByRole("radio", { name: "Covered in my answer" })[0],
    ).toBeChecked();
    expect(store.getSnapshot().answers).toHaveLength(3);
  });
  it("distinguishes viewing the reference from writing an original attempt", () => {
    view();
    fireEvent.click(
      screen.getByRole("button", { name: "Reveal reference answer" }),
    );
    expect(
      screen.getByText(/Reference viewed without an original written attempt/),
    ).toBeVisible();
    expect(store.getSnapshot().answers[0]?.answer).toEqual({
      kind: "text",
      text: "",
    });
    fireEvent.click(screen.getByText("Import answers or reset this module"));
    fireEvent.click(screen.getByRole("button", { name: "Reset this module" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Delete module answers" }),
    );
    expect(
      screen.queryByRole("heading", { name: "2. Compare with the reference" }),
    ).not.toBeInTheDocument();
  });
  it("keeps older answers but requires a fresh reference review and self-check", () => {
    const old: PracticeAnswer = {
      topicId: workshop.id,
      activityId: "requirements-attempt",
      contentVersion: "0.9.0",
      updatedAt: "2026-10-01T00:00:00.000Z",
      answer: {
        kind: "text",
        text: "My previous requirements remain visible.",
      },
      referenceViewed: true,
    };
    raw = serializeAnswers([
      old,
      {
        ...old,
        activityId: "requirements-check-behavior",
        answer: { kind: "choice", optionId: "yes" },
      },
    ]);
    store = makeStore();
    view();
    expect(
      screen.getByRole("textbox", { name: "Your original answer" }),
    ).toHaveValue("My previous requirements remain visible.");
    expect(screen.getByRole("note")).toHaveTextContent("older lesson");
    expect(
      screen.queryByRole("heading", { name: "2. Compare with the reference" }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Review the current reference" }),
    );
    expect(
      screen.getAllByRole("radio", { name: "Covered in my answer" })[0],
    ).not.toBeChecked();
    expect(
      screen.getByRole("textbox", { name: "Your original answer" }),
    ).toHaveValue("My previous requirements remain visible.");
  });
  it("keeps learning usable with a clear session-only notice when durable saving fails", () => {
    store = makeStore(true);
    view();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Your original answer" }),
      { target: { value: "A stable destination and explicit expiry policy." } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Reveal reference answer" }),
    );
    expect(
      screen.getByRole("region", { name: "Workshop answer storage" }),
    ).toHaveTextContent("session only");
    expect(
      screen.getByRole("heading", { name: "2. Compare with the reference" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Download answers" }),
    ).toBeEnabled();
    expect(raw).toBeNull();
  });
  it("allows reading the reference with a full answer store and leaves accepted records untouched", () => {
    const accepted: PracticeAnswer[] = Array.from(
      { length: 200 },
      (_, index) => ({
        topicId: "retired-module",
        activityId: `answer-${index + 1}`,
        contentVersion: "1.0.0",
        updatedAt: "2026-10-01T00:00:00.000Z",
        answer: { kind: "text", text: "Preserved previous work." },
        referenceViewed: false,
      }),
    );
    raw = serializeAnswers(accepted);
    const previous = raw;
    store = makeStore();
    view();
    fireEvent.click(
      screen.getByRole("button", { name: "Reveal reference answer" }),
    );
    expect(
      screen.getByRole("heading", { name: "2. Compare with the reference" }),
    ).toBeVisible();
    expect(
      screen.getByRole("region", { name: "Workshop answer storage" }),
    ).toHaveTextContent("answer limit");
    expect(raw).toBe(previous);
    expect(store.getSnapshot().answers).toHaveLength(200);
    fireEvent.click(screen.getByRole("button", { name: "Next stage" }));
    expect(
      screen.queryByRole("heading", { name: "2. Compare with the reference" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous stage" }));
    expect(
      screen.getByRole("heading", { name: "2. Compare with the reference" }),
    ).toBeVisible();
    expect(raw).toBe(previous);
  });
  it("uses direct stage links, explains an unknown stage and preserves other query parameters", () => {
    const direct = view("/case-studies/url-shortener?stage=api&view=workshop");
    expect(screen.getByRole("button", { name: /03.*API/ })).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(screen.getByRole("button", { name: "Next stage" })).toBeEnabled();
    expect(
      screen.getByRole("heading", {
        name: workshop.stages[2]!.title,
      }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Previous stage" }));
    expect(screen.getByLabelText("Current route")).toHaveTextContent(
      "stage=estimates&view=workshop",
    );
    direct.unmount();
    view("/case-studies/url-shortener?stage=unavailable");
    expect(
      screen.getByText(/The requested stage is unavailable/),
    ).toHaveAttribute("role", "status");
    expect(
      screen.getByRole("button", { name: "Previous stage" }),
    ).toBeDisabled();
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });
  it("isolates stage attempts, revisions and self-checks across stage changes", () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: /01.*Requirements/ }));
    expect(screen.getByLabelText("Current route")).toBeEmptyDOMElement();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Your original answer" }),
      { target: { value: "Requirements reasoning" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Reveal reference answer" }),
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: "Your revised answer" }),
      { target: { value: "Requirements revision" } },
    );
    fireEvent.click(
      screen.getAllByRole("radio", { name: "Covered in my answer" })[0]!,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next stage" }));
    expect(
      screen.getByRole("textbox", { name: "Your original answer" }),
    ).toHaveValue("");
    expect(
      screen.queryByRole("textbox", { name: "Your revised answer" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: workshop.stages[1]!.title }),
    ).toHaveFocus();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Your original answer" }),
      { target: { value: "Estimate reasoning with units" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Reveal reference answer" }),
    );
    expect(
      screen.getAllByRole("radio", { name: "Covered in my answer" })[0],
    ).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Previous stage" }));
    expect(
      screen.getByRole("heading", { name: workshop.stages[0]!.title }),
    ).toHaveFocus();
    expect(
      screen.getByRole("textbox", { name: "Your original answer" }),
    ).toHaveValue("Requirements reasoning");
    expect(
      screen.getByRole("textbox", { name: "Your revised answer" }),
    ).toHaveValue("Requirements revision");
    expect(
      screen.getAllByRole("radio", { name: "Covered in my answer" })[0],
    ).toBeChecked();
    expect(
      store.getSnapshot().answers.map((answer) => answer.activityId),
    ).toContain("estimates-attempt");
  });
});

it("describes actual authored stages without promising unimplemented stages or a short-link service", () => {
  view();
  const banner = screen.getByRole("region", { name: "Draft workshop" });
  expect(banner).toHaveTextContent("10 authored stages");
  expect(banner).toHaveTextContent("not a live service");
  expect(banner).not.toHaveTextContent("still being built");
  expect(banner).not.toHaveTextContent("does not create short links");
});

it("keeps URL-shortener experiment destinations on their supplied published routes", () => {
  view();
  const related = screen.getByRole("complementary", {
    name: "Related experiments",
  });
  for (const experiment of workshop.stages[0]!.experimentLinks) {
    const link = within(related).getByRole("link", {
      name: `${experiment.label} →`,
    });
    expect(link).toHaveAttribute("href", `/topics/${experiment.topicId}`);
    expect(link).not.toHaveTextContent("Draft");
  }
});

it("uses Java-supplied draft destinations and marks them without relabeling published experiments", () => {
  view(
    "/case-studies/notification-service",
    notificationDetail.workshop,
    notificationDetail.experimentDestinations,
  );
  const related = screen.getByRole("complementary", {
    name: "Related experiments",
  });
  for (const experiment of notificationDetail.workshop.stages[0]!
    .experimentLinks) {
    const link = within(related).getByRole("link", {
      name: new RegExp(experiment.label),
    });
    const destination = notificationDetail.experimentDestinations.find(
      (item) => item.topicId === experiment.topicId,
    )!;
    expect(link).toHaveAttribute("href", destination.path);
    if (destination.status === "draft") expect(link).toHaveTextContent("Draft");
    else expect(link).not.toHaveTextContent("Draft");
  }
  expect(within(related).getAllByRole("link")).toHaveLength(4);
  const draftLinks = within(related).getAllByRole("link", { name: /Draft.*→/ });
  expect(draftLinks).toHaveLength(3);
  for (const link of draftLinks)
    expect(link.getAttribute("href")).toMatch(/^\/draft\/topics\//);
});

it("shows unavailable guidance instead of guessing a route when destination metadata is absent", () => {
  view("/case-studies/url-shortener", workshop, []);
  const related = screen.getByRole("complementary", {
    name: "Related experiments",
  });
  expect(within(related).queryByRole("link")).not.toBeInTheDocument();
  expect(within(related).getAllByRole("status")).toHaveLength(
    workshop.stages[0]!.experimentLinks.length,
  );
  expect(related).toHaveTextContent("is unavailable. Reopen this workshop");
});

it("renders the actual notification reference as a semantic keyboard-scrollable GFM table", () => {
  view(
    "/case-studies/notification-service",
    notificationDetail.workshop,
    notificationDetail.experimentDestinations,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Reveal reference answer" }),
  );
  const region = screen.getByRole("region", {
    name: "Scrollable workshop reference table",
  });
  expect(region).toHaveAttribute("tabindex", "0");
  const table = within(region).getByRole("table");
  const header = within(table).getByRole("columnheader", {
    name: "What it does not prove",
  });
  expect(header).toHaveAttribute("scope", "col");
  expect(within(table).getAllByRole("row").length).toBeGreaterThan(1);
  region.focus();
  expect(region).toHaveFocus();
});

it("keeps identical Requirements activity IDs separate for two workshops", () => {
  const first = view();
  fireEvent.change(
    screen.getByRole("textbox", { name: "Your original answer" }),
    { target: { value: "My URL-shortener requirements." } },
  );
  first.unmount();
  const notification = view(
    "/case-studies/notification-service",
    notificationDetail.workshop,
    notificationDetail.experimentDestinations,
  );
  expect(
    screen.getByRole("textbox", { name: "Your original answer" }),
  ).toHaveValue("");
  fireEvent.change(
    screen.getByRole("textbox", { name: "Your original answer" }),
    {
      target: {
        value: "Provider acceptance is separate from recipient delivery.",
      },
    },
  );
  notification.unmount();
  view();
  expect(
    screen.getByRole("textbox", { name: "Your original answer" }),
  ).toHaveValue("My URL-shortener requirements.");
  expect(
    store
      .getSnapshot()
      .answers.filter((answer) => answer.activityId === "requirements-attempt")
      .map((answer) => answer.topicId)
      .sort(),
  ).toEqual(["notification-service", "url-shortener"]);
});

it("keeps ten notification stages independently editable and preserves reviewed answers when navigating back", () => {
  const content = notificationDetail.workshop;
  expect(content.stages.map((stage) => stage.id)).toEqual([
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
  view(
    "/case-studies/notification-service?stage=requirements",
    content,
    notificationDetail.experimentDestinations,
  );
  expect(
    screen.getByRole("region", { name: "Draft workshop" }),
  ).toHaveTextContent("10 authored stages");
  const navigation = screen.getByRole("navigation", {
    name: "Workshop stages",
  });
  const focusedStage = (title: string) => {
    const article = document.activeElement?.closest("article");
    expect(article).toBeInstanceOf(HTMLElement);
    const scope = within(article!);
    expect(scope.getByRole("heading", { name: title, level: 2 })).toHaveFocus();
    return scope;
  };
  for (const stage of content.stages) {
    fireEvent.click(
      within(navigation).getByRole("button", { name: new RegExp(stage.title) }),
    );
    const currentStage = focusedStage(stage.title);
    expect(
      currentStage.getByRole("textbox", { name: "Your original answer" }),
    ).toHaveValue("");
    fireEvent.change(
      currentStage.getByRole("textbox", { name: "Your original answer" }),
      {
        target: { value: `Original ${stage.id}: explain the boundary.` },
      },
    );
    fireEvent.click(
      currentStage.getByRole("button", { name: "Reveal reference answer" }),
    );
    fireEvent.click(
      currentStage.getAllByRole("radio", { name: "Covered in my answer" })[0]!,
    );
    fireEvent.change(
      currentStage.getByRole("textbox", { name: "Your revised answer" }),
      {
        target: { value: `Revision ${stage.id}: state a changed condition.` },
      },
    );
  }
  expect(screen.getByRole("button", { name: "Next stage" })).toBeDisabled();
  for (const stage of content.stages) {
    fireEvent.click(
      within(navigation).getByRole("button", { name: new RegExp(stage.title) }),
    );
    const currentStage = focusedStage(stage.title);
    expect(
      currentStage.getByRole("textbox", { name: "Your original answer" }),
    ).toHaveValue(`Original ${stage.id}: explain the boundary.`);
    expect(
      currentStage.getByRole("textbox", { name: "Your revised answer" }),
    ).toHaveValue(`Revision ${stage.id}: state a changed condition.`);
    expect(
      currentStage.getAllByRole("radio", { name: "Covered in my answer" })[0],
    ).toBeChecked();
  }
  expect(store.getSnapshot().answers).toHaveLength(30);
  expect(
    new Set(store.getSnapshot().answers.map((answer) => answer.activityId))
      .size,
  ).toBe(30);
});

it("preserves foundation notification reasoning while requiring current reference and self-check review", () => {
  const content = notificationDetail.workshop;
  expect(content.contentVersion).toBe("1.4.0");
  const record = (
    activityId: string,
    answer: PracticeAnswer["answer"],
  ): PracticeAnswer => ({
    topicId: "notification-service",
    activityId,
    contentVersion: "1.0.0",
    updatedAt: "2026-12-07T00:00:00.000Z",
    answer,
    referenceViewed: true,
  });
  const previous = [
    record("requirements-attempt", {
      kind: "text",
      text: "Keep intent identity separate from send attempts.",
    }),
    record("requirements-revision", {
      kind: "text",
      text: "A provider timeout remains unknown.",
    }),
    ...content.stages[0]!.rubric.map((criterion) =>
      record(`requirements-check-${criterion.id}`, {
        kind: "choice",
        optionId: "yes",
      }),
    ),
  ];
  raw = serializeAnswers(previous);
  store = makeStore();
  view(
    "/case-studies/notification-service?stage=requirements",
    content,
    notificationDetail.experimentDestinations,
  );
  expect(
    screen.getByRole("textbox", { name: "Your original answer" }),
  ).toHaveValue("Keep intent identity separate from send attempts.");
  expect(screen.getByRole("note")).toHaveTextContent("older lesson");
  expect(
    screen.queryByRole("textbox", { name: "Your revised answer" }),
  ).not.toBeInTheDocument();
  expect(store.getSnapshot().answers).toEqual(previous);
  fireEvent.click(
    screen.getByRole("button", { name: "Review the current reference" }),
  );
  expect(
    screen.getByRole("textbox", { name: "Your revised answer" }),
  ).toHaveValue("A provider timeout remains unknown.");
  for (const radio of screen.getAllByRole("radio"))
    expect(radio).not.toBeChecked();
  expect(
    store
      .getSnapshot()
      .answers.filter((answer) =>
        answer.activityId.startsWith("requirements-check-"),
      ),
  ).toEqual(previous.slice(2));
  fireEvent.click(screen.getByRole("button", { name: "Next stage" }));
  expect(
    screen.getByRole("textbox", { name: "Your original answer" }),
  ).toHaveValue("");
  expect(screen.queryByRole("note")).not.toBeInTheDocument();
});
