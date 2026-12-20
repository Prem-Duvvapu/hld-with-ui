import { afterEach, expect, it, vi } from "vitest";
import descriptorJson from "../../../contracts/examples/scaling-state-descriptor.json";
import resultJson from "../../../contracts/examples/scaling-state-external-store-outage-result.json";
import type {
  ScalingStateDescriptor,
  ScalingStateInput,
  ScalingStateResult,
} from "./types";
import {
  assertScalingDescriptor,
  assertScalingInput,
  assertScalingResult,
} from "./scalingCompatibility";
import { api } from "./client";
const descriptor = descriptorJson as ScalingStateDescriptor;
const result = resultJson as ScalingStateResult,
  input = result.input;
const goldens = import.meta.glob<ScalingStateResult>(
  "../../../contracts/examples/scaling-state-*-result.json",
  { eager: true, import: "default" },
);
afterEach(() => vi.unstubAllGlobals());
it.each(Object.entries(goldens))(
  "accepts every Java ownership/microstep snapshot in %s",
  (_path, value) => {
    expect(() => assertScalingInput(value.input)).not.toThrow();
    expect(() => assertScalingResult(value, value.input)).not.toThrow();
  },
);
it("accepts actual metadata and equivalent optional-null submitted inputs", () => {
  expect(() => assertScalingDescriptor(descriptor)).not.toThrow();
  for (const value of Object.values(goldens)) {
    const submitted = structuredClone(value.input);
    if (submitted.placement !== "EXTERNAL") submitted.store = null;
    submitted.requests.forEach((request) => {
      if (submitted.placement === "REQUEST_INPUT") request.sessionId = null;
      else request.suppliedTheme = null;
    });
    expect(() => assertScalingResult(value, submitted)).not.toThrow();
  }
});
it("rejects mismatched echoed input, foreign references, repeated identities and invalid interval programs", () => {
  const changed = structuredClone(input);
  changed.requests[0]!.appTimeMs++;
  expect(() => assertScalingResult(result, changed)).toThrow("incompatible");
  for (const change of [
    (value: ScalingStateInput) => {
      value.nodes[0]!.id = value.nodes[1]?.id ?? "session-store";
    },
    (value: ScalingStateInput) => {
      value.initialSessions[0]!.ownerId = "missing";
    },
    (value: ScalingStateInput) => {
      value.storeOutages[0]!.upAtMs = value.storeOutages[0]!.downAtMs;
    },
  ]) {
    const value = structuredClone(input);
    change(value);
    expect(() => assertScalingInput(value)).toThrow();
  }
});
it("rejects invented snapshots/ownership and unknown evidence without generating a fallback", () => {
  for (const change of [
    (value: ScalingStateResult) => {
      value.events[0]!.sequence = 2;
    },
    (value: ScalingStateResult) => {
      value.events[0]!.postState.timeMs++;
    },
    (value: ScalingStateResult) => {
      value.initialState.requests[0]!.nodeId = "missing";
    },
    (value: ScalingStateResult) => {
      value.events.find(
        (event) => event.kind === "WEB_STARTED",
      )!.postState.nodes[0]!.workers[0]!.requestId = "missing";
    },
    (value: ScalingStateResult) => {
      value.events.find(
        (event) => event.kind === "STORE_DOWN",
      )!.affectedReadIds = ["missing-read"];
    },
    (value: ScalingStateResult) => {
      value.finalState.requests[0]!.returnedTheme = "GREEN";
    },
  ]) {
    const value = structuredClone(result);
    change(value);
    expect(() => assertScalingResult(value, input)).toThrow("incompatible");
  }
  const duplicate = structuredClone(descriptor);
  duplicate.presets[1] = duplicate.presets[0]!;
  expect(() => assertScalingDescriptor(duplicate)).toThrow("incompatible");
});
function respond(body: unknown, status = 200) {
  const fetch = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
it("loads only metadata, captures submitted input before awaiting and sends one explicit run", async () => {
  let fetch = respond(descriptor);
  expect(await api.getScalingState()).toEqual(descriptor);
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0]![0]).toBe("/api/v1/simulations/scaling-state");
  fetch = respond(result);
  const draft = structuredClone(input),
    pending = api.runScalingState(draft);
  draft.requests[0]!.appTimeMs = 999;
  expect(await pending).toEqual(result);
  expect(fetch).toHaveBeenCalledOnce();
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual(input);
});
it("rejects invalid input before POST and identifies incompatible successful responses", async () => {
  const fetch = respond(result);
  await expect(api.runScalingState({ ...input, requests: [] })).rejects.toThrow(
    "Check the scaling input",
  );
  expect(fetch).not.toHaveBeenCalled();
  respond({ ...result, modelVersion: "2.0.0" });
  await expect(api.runScalingState(input)).rejects.toThrow("incompatible");
});
it.each([400, 413, 422, 500, 503])(
  "retains backend status %s with no automatic retry or fabricated trace",
  async (status) => {
    const fetch = respond(
      {
        message: "Keep these inputs and retry explicitly",
        fieldErrors: { nodes: "example" },
      },
      status,
    );
    await expect(api.runScalingState(input)).rejects.toMatchObject({
      name: "ApiClientError",
      status,
      fieldErrors: { nodes: "example" },
    });
    expect(fetch).toHaveBeenCalledOnce();
  },
);
