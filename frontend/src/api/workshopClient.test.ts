import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { api, ApiClientError } from "./client";
import { notificationDetail } from "./notificationWorkshopTestFixture";
import { urlShortenerDetail } from "../features/workshop/workshopTestFixtures";

// The client lazily loads this module and compiles its Ajv schemas on first use. That
// one-time setup took 3.5-3.8 s locally and exceeded the 5 s per-test limit under load,
// so warm it with an explicit hook budget instead of charging it to one behavior test.
beforeAll(() => import("./workshopCompatibility"), 30_000);
afterEach(() => vi.unstubAllGlobals());
const response = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});
function respond(body: unknown, status = 200) {
  const fetch = vi.fn().mockResolvedValue(response(body, status));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
it.each([urlShortenerDetail, notificationDetail])(
  "loads validated $entry.id metadata in one explicit GET",
  async (detail) => {
    const fetch = respond(detail);
    expect(await api.caseStudy(detail.entry.id)).toEqual(detail);
    expect(fetch).toHaveBeenCalledOnce();
    const [path, init] = fetch.mock.calls[0]!;
    expect(path).toBe(`/api/v1/case-studies/${detail.entry.id}`);
    expect(init.method).toBeUndefined();
  },
);
it("reports incompatible successful JSON separately from connectivity failure", async () => {
  for (const body of [
    null,
    { ...notificationDetail, experimentDestinations: undefined },
    {
      ...notificationDetail,
      experimentDestinations: [
        {
          topicId: "idempotency",
          status: "draft",
          path: "https://example.com/",
        },
      ],
    },
  ]) {
    const fetch = respond(body);
    await expect(api.caseStudy("notification-service")).rejects.toMatchObject({
      name: "ApiClientError",
      message: expect.stringContaining("incompatible"),
    });
    expect(fetch).toHaveBeenCalledOnce();
  }
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  await expect(api.caseStudy("notification-service")).rejects.toEqual(
    new ApiClientError(
      "Cannot reach the Java backend. Start it and try again.",
    ),
  );
});
it("retains HTTP errors and never performs a hidden retry", async () => {
  for (const status of [404, 500, 503]) {
    const fetch = respond({ message: "The workshop is unavailable." }, status);
    await expect(api.caseStudy("notification-service")).rejects.toMatchObject({
      name: "ApiClientError",
      status,
      message: "The workshop is unavailable.",
    });
    expect(fetch).toHaveBeenCalledOnce();
  }
});
it("permits explicit retry after incompatible metadata without restoring a stale detail", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      response({ ...notificationDetail, experimentDestinations: [] }),
    )
    .mockResolvedValueOnce(response(notificationDetail));
  vi.stubGlobal("fetch", fetch);
  await expect(api.caseStudy("notification-service")).rejects.toThrow(
    "incompatible",
  );
  expect(await api.caseStudy("notification-service")).toEqual(
    notificationDetail,
  );
  expect(fetch).toHaveBeenCalledTimes(2);
});
