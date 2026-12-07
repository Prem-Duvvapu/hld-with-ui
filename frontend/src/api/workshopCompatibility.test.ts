import { expect, it } from "vitest";
import { urlShortenerDetail } from "../features/workshop/workshopTestFixtures";
import { notificationDetail } from "./notificationWorkshopTestFixture";
import type { CaseStudyDetail } from "./types";
import {
  assertCaseStudyDetail,
  CaseStudyCompatibilityError,
} from "./workshopCompatibility";

it.each([urlShortenerDetail, notificationDetail])(
  "accepts actual canonical $entry.id content and its ordered destinations without changing it",
  (detail) => {
    const before = JSON.stringify(detail);
    expect(() => assertCaseStudyDetail(detail, detail.entry.id)).not.toThrow();
    expect(JSON.stringify(detail)).toBe(before);
  },
);
it("supports no experiment links and collapses repeated references across stages only", () => {
  const empty = structuredClone(urlShortenerDetail);
  for (const stage of empty.workshop.stages) stage.experimentLinks = [];
  empty.experimentDestinations = [];
  expect(() => assertCaseStudyDetail(empty, "url-shortener")).not.toThrow();
  // Existing URL-shortener links repeat across its ten stages but resolve to four destinations.
  expect(
    urlShortenerDetail.workshop.stages.flatMap((stage) => stage.experimentLinks)
      .length,
  ).toBeGreaterThan(4);
  expect(urlShortenerDetail.experimentDestinations).toHaveLength(4);
});
it.each([null, [], {}, false, "workshop"])(
  "rejects malformed detail %j",
  (body) => {
    expect(() => assertCaseStudyDetail(body, "url-shortener")).toThrow(
      CaseStudyCompatibilityError,
    );
  },
);
type Change = (detail: CaseStudyDetail) => unknown;
const invalid: [string, Change][] = [
  [
    "missing destinations",
    (d) => ({ ...d, experimentDestinations: undefined }),
  ],
  ["null destinations", (d) => ({ ...d, experimentDestinations: null })],
  ["extra response field", (d) => ({ ...d, untrusted: true })],
  [
    "wrong case identity",
    (d) => ({ ...d, entry: { ...d.entry, id: "another-case" } }),
  ],
  [
    "wrong workshop identity",
    (d) => ({ ...d, workshop: { ...d.workshop, id: "another-case" } }),
  ],
  [
    "topic instead of case",
    (d) => ({ ...d, entry: { ...d.entry, kind: "topic" } }),
  ],
  ["planned case", (d) => ({ ...d, entry: { ...d.entry, status: "planned" } })],
  [
    "missing capability",
    (d) => ({ ...d, entry: { ...d.entry, capabilities: [] } }),
  ],
  [
    "mismatched versions",
    (d) => ({ ...d, workshop: { ...d.workshop, contentVersion: "2.0.0" } }),
  ],
  [
    "wrong content path",
    (d) => ({
      ...d,
      entry: { ...d.entry, workshopPath: "case-studies/other/workshop.json" },
    }),
  ],
  [
    "invalid review date",
    (d) => ({ ...d, entry: { ...d.entry, reviewedAt: "2026-13-40" } }),
  ],
  [
    "missing destination",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.slice(1),
    }),
  ],
  [
    "extra destination",
    (d) => ({
      ...d,
      experimentDestinations: [
        ...d.experimentDestinations,
        { topicId: "unused", status: "published", path: "/topics/unused" },
      ],
    }),
  ],
  [
    "duplicate topic with different metadata",
    (d) => ({
      ...d,
      experimentDestinations: [
        ...d.experimentDestinations,
        {
          topicId: d.experimentDestinations[0]!.topicId,
          status: "draft",
          path: `/draft/topics/${d.experimentDestinations[0]!.topicId}`,
        },
      ],
    }),
  ],
  [
    "reordered destinations",
    (d) => ({
      ...d,
      experimentDestinations: [...d.experimentDestinations].reverse(),
    }),
  ],
  [
    "unknown destination field",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.map((item, i) =>
        i ? item : { ...item, href: item.path },
      ),
    }),
  ],
  [
    "wrong status",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.map((item, i) =>
        i ? item : { ...item, status: "planned" },
      ),
    }),
  ],
  [
    "wrong path status",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.map((item, i) =>
        i ? item : { ...item, path: `/draft/topics/${item.topicId}` },
      ),
    }),
  ],
  [
    "wrong path identity",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.map((item, i) =>
        i ? item : { ...item, path: "/topics/another" },
      ),
    }),
  ],
  [
    "foreign route",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.map((item, i) =>
        i ? item : { ...item, path: `/case-studies/${item.topicId}` },
      ),
    }),
  ],
  [
    "absolute external URL",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.map((item, i) =>
        i
          ? item
          : { ...item, path: "https://example.com/topics/capacity-estimation" },
      ),
    }),
  ],
  [
    "protocol relative URL",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.map((item, i) =>
        i
          ? item
          : { ...item, path: "//example.com/topics/capacity-estimation" },
      ),
    }),
  ],
  [
    "query in route",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.map((item, i) =>
        i ? item : { ...item, path: item.path + "?next=other" },
      ),
    }),
  ],
  [
    "whitespace identity",
    (d) => ({
      ...d,
      experimentDestinations: d.experimentDestinations.map((item, i) =>
        i ? item : { ...item, topicId: item.topicId + "\n" },
      ),
    }),
  ],
  [
    "duplicate stage",
    (d) => ({
      ...d,
      workshop: {
        ...d.workshop,
        stages: [...d.workshop.stages, d.workshop.stages[0]!],
      },
    }),
  ],
  [
    "unknown stage source",
    (d) => {
      d.workshop.stages[0]!.sourceIds = ["unknown"];
      return d;
    },
  ],
  [
    "duplicate reference inside one stage",
    (d) => {
      d.workshop.stages[0]!.experimentLinks.push(
        d.workshop.stages[0]!.experimentLinks[0]!,
      );
      return d;
    },
  ],
  [
    "unbounded saved activity identity",
    (d) => {
      d.workshop.stages[0]!.id = "s".repeat(100);
      return d;
    },
  ],
];
it.each(invalid)("rejects %s without guessing a route", (_name, change) => {
  expect(() =>
    assertCaseStudyDetail(
      change(structuredClone(urlShortenerDetail)),
      "url-shortener",
    ),
  ).toThrow(CaseStudyCompatibilityError);
});
it("rejects draft destinations for a published workshop", () => {
  const detail = structuredClone(notificationDetail);
  detail.entry.status = "published";
  expect(() => assertCaseStudyDetail(detail, "notification-service")).toThrow(
    CaseStudyCompatibilityError,
  );
});
it("rejects a response for another requested case and malformed requested IDs", () => {
  for (const id of [
    "notification-service",
    "URL-shortener",
    "url-shortener\n",
    "x".repeat(101),
  ])
    expect(() => assertCaseStudyDetail(urlShortenerDetail, id)).toThrow(
      CaseStudyCompatibilityError,
    );
});
