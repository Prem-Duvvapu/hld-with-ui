import { describe, expect, it } from "vitest";
import descriptorJson from "../../../../contracts/examples/scaling-state-descriptor.json";
import independentJson from "../../../../contracts/examples/scaling-state-independent-one-node-input.json";
import localJson from "../../../../contracts/examples/scaling-state-local-node-loss-input.json";
import externalJson from "../../../../contracts/examples/scaling-state-external-store-outage-input.json";
import type {
  ScalingStateDescriptor,
  ScalingStateInput,
} from "../../api/types";
import { parseScalingForm, toScalingForm } from "./scalingForm";

const limits = (descriptorJson as ScalingStateDescriptor).limits;
const independent = independentJson as ScalingStateInput;
const local = localJson as ScalingStateInput;
const external = externalJson as ScalingStateInput;
const inputs = Object.entries(
  import.meta.glob<ScalingStateInput>(
    "../../../../contracts/examples/scaling-state-*-input.json",
    { eager: true, import: "default" },
  ),
);
const parse = (form = toScalingForm(independent)) =>
  parseScalingForm(form, limits);

describe("author scaling inputs without executing routing or state lookups", () => {
  it.each(inputs)(
    "round-trips actual Java fixture %s and strips UI keys",
    (_, input) => {
      const form = toScalingForm(input),
        before = structuredClone(form);
      expect(parse(form)).toEqual({ input, errors: {} });
      expect(form).toEqual(before);
    },
  );
  it.each(["", " ", "-1", "1.5", "1e2", "0x10", "10001"])(
    "retains an invalid numeric draft %j",
    (value) => {
      const form = toScalingForm(independent);
      form.requests[0]!.arrivalTimeMs = value;
      expect(parse(form).errors["request-0-arrivalTimeMs"]).toMatch(
        /whole number/,
      );
      expect(parse(form).input).toBeUndefined();
      expect(form.requests[0]!.arrivalTimeMs).toBe(value);
    },
  );
  it.each(["", "A", " a", "a\n", "é", "a".repeat(33)])(
    "rejects malformed IDs %j without trimming",
    (value) => {
      const form = toScalingForm(local);
      form.nodes[0]!.id = value;
      form.requests[0]!.id = value;
      form.initialSessions[0]!.id = value;
      expect(parse(form).errors["node-0-id"]).toBeTruthy();
      expect(parse(form).errors["request-0-id"]).toBeTruthy();
      expect(parse(form).errors["session-0-id"]).toBeTruthy();
    },
  );
  it("accepts boundary values and meaningful changes without predicting outcomes", () => {
    const form = toScalingForm(external);
    form.nodes[0]!.workers = String(limits.maxWorkersPerNode);
    form.nodes[0]!.queueCapacity = "0";
    form.store = {
      workers: String(limits.maxStoreWorkers),
      queueCapacity: "0",
      readTimeMs: String(limits.maxReadTimeMs),
    };
    form.requests.forEach((r) => {
      r.arrivalTimeMs = String(limits.maxInputTimeMs);
      r.appTimeMs = String(limits.maxAppTimeMs);
      r.sessionId = "unknown-but-valid";
    });
    expect(parse(form).input).toMatchObject({
      store: {
        workers: limits.maxStoreWorkers,
        queueCapacity: 0,
        readTimeMs: limits.maxReadTimeMs,
      },
      requests: [
        {
          id: "r1",
          arrivalTimeMs: limits.maxInputTimeMs,
          appTimeMs: limits.maxAppTimeMs,
          sessionId: "unknown-but-valid",
        },
        expect.anything(),
        expect.anything(),
      ],
    });
    form.nodes[0]!.workers = "0";
    form.store.readTimeMs = "0";
    expect(parse(form).errors["node-0-workers"]).toBeTruthy();
    expect(parse(form).errors["store-readTimeMs"]).toBeTruthy();
  });
  it("preserves stale references and stable UI identities after a node ID edit", () => {
    const form = toScalingForm(local),
      before = structuredClone(form);
    form.nodes[0]!.id = "renamed";
    const errors = parse(form).errors;
    expect(errors["session-0-ownerId"]).toMatch(/does not rewrite/);
    expect(errors["failure-0-nodeId"]).toMatch(/retained/);
    expect(form.nodes[0]!.uiKey).toBe(before.nodes[0]!.uiKey);
    expect(form.initialSessions).toEqual(before.initialSessions);
    expect(form.nodeFailures).toEqual(before.nodeFailures);
  });
  it("changes placement without moving preferences or inventing request state", () => {
    const form = toScalingForm(local),
      before = structuredClone(form);
    form.placement = "EXTERNAL";
    expect(parse(form).errors["session-0-ownerId"]).toMatch(/session-store/);
    expect(form.initialSessions).toEqual(before.initialSessions);
    form.initialSessions[0]!.ownerId = "session-store";
    expect(parse(form).input?.store).toEqual({
      workers: 1,
      queueCapacity: 12,
      readTimeMs: 10,
    });
    form.placement = "REQUEST_INPUT";
    expect(parse(form).errors["request-0-suppliedTheme"]).toMatch(/Choose/);
    form.requests.forEach((r) => {
      r.suppliedTheme = "GREEN";
    });
    const submitted = parse(form).input!;
    expect(submitted.routing).toBe("ROUND_ROBIN");
    expect(submitted.initialSessions).toEqual([]);
    expect(submitted.storeOutages).toEqual([]);
    expect(submitted).not.toHaveProperty("store");
    expect(submitted.requests[0]).not.toHaveProperty("sessionId");
    expect(form.requests[0]!.sessionId).toBe(before.requests[0]!.sessionId);
    expect(form.routing).toBe(before.routing);
  });
  it("ignores inactive drafts and restores them when their placement returns", () => {
    const form = toScalingForm(external);
    form.store.workers = "unfinished";
    form.storeOutages[0]!.upAtMs = "unfinished";
    form.placement = "NODE_LOCAL";
    form.initialSessions[0]!.ownerId = form.nodes[0]!.id;
    expect(parse(form).input).toBeDefined();
    expect(parse(form).input).not.toHaveProperty("store");
    form.placement = "EXTERNAL";
    form.initialSessions[0]!.ownerId = "session-store";
    expect(parse(form).errors["store-workers"]).toBeTruthy();
    expect(parse(form).errors["outage-0-upAtMs"]).toBeTruthy();
    expect(form.store.workers).toBe("unfinished");
  });
  it("rejects duplicates, reserved node identity and unsorted requests", () => {
    const form = toScalingForm(independent);
    form.nodes[0]!.id = "session-store";
    form.requests[1]!.id = form.requests[0]!.id;
    form.requests[0]!.arrivalTimeMs = "1";
    expect(parse(form).errors["node-0-id"]).toMatch(/reserved/);
    expect(parse(form).errors["request-1-id"]).toMatch(/unique/);
    expect(parse(form).errors["request-1-arrivalTimeMs"]).toMatch(
      /nondecreasing/,
    );
  });
  it("rejects zero, reversed, duplicate-node and touching outage intervals", () => {
    const form = toScalingForm(local);
    form.nodeFailures[0]!.recoverAtMs = form.nodeFailures[0]!.failAtMs;
    form.nodeFailures.push({
      ...form.nodeFailures[0]!,
      uiKey: "second",
      id: "second",
    });
    expect(parse(form).errors["failure-0-recoverAtMs"]).toMatch(/after/);
    expect(parse(form).errors["failure-1-nodeId"]).toMatch(/no other failure/);
    const storeForm = toScalingForm(external);
    storeForm.storeOutages.push({
      uiKey: "second",
      id: "second",
      downAtMs: storeForm.storeOutages[0]!.upAtMs,
      upAtMs: "500",
    });
    expect(parse(storeForm).errors["outage-1-downAtMs"]).toMatch(
      /strictly separated/,
    );
    storeForm.storeOutages[1]!.downAtMs = "251";
    expect(parse(storeForm).input).toBeDefined();
  });
  it("bounds all collections and permits an intentionally empty preference list", () => {
    const form = toScalingForm(external);
    form.initialSessions = [];
    expect(parse(form).input).toBeDefined();
    form.nodes = [];
    form.requests = [];
    expect(parse(form).errors.nodes).toBeTruthy();
    expect(parse(form).errors.requests).toBeTruthy();
    const tooMany = toScalingForm(external);
    tooMany.initialSessions = Array.from(
      { length: limits.maxSessions + 1 },
      (_, i) => ({
        uiKey: `s-${i}`,
        id: `s-${i}`,
        ownerId: "session-store",
        theme: "BLUE",
      }),
    );
    tooMany.storeOutages = Array.from(
      { length: limits.maxStoreOutages + 1 },
      (_, i) => ({
        uiKey: `o-${i}`,
        id: `o-${i}`,
        downAtMs: String(i * 2),
        upAtMs: String(i * 2 + 1),
      }),
    );
    expect(parse(tooMany).errors.initialSessions).toBeTruthy();
    expect(parse(tooMany).errors.storeOutages).toBeTruthy();
  });
});
