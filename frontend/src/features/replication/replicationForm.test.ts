import { describe, expect, it } from "vitest";
import type { ReplicationDescriptor, ReplicationInput } from "../../api/types";
import descriptorJson from "../../../../contracts/examples/replication-descriptor.json";
import {
  blankAction,
  parseReplicationForm,
  toReplicationForm,
} from "./replicationForm";

const descriptor = descriptorJson as ReplicationDescriptor;
const limits = descriptor.limits;

describe("replication form", () => {
  it("round-trips every actual Java preset input exactly", () => {
    for (const preset of descriptor.presets) {
      const parsed = parseReplicationForm(
        toReplicationForm(preset.input as ReplicationInput),
        limits,
      );
      expect(parsed.errors).toEqual({});
      expect(parsed.input).toEqual(preset.input);
    }
  });

  it("keeps invalid drafts and reports field-specific errors without an input", () => {
    const form = toReplicationForm(descriptor.presets[0]!.input);
    form.initialValue = "101";
    form.actions[0]!.value = "7.5";
    form.actions[1]!.timeMs = "-1";
    form.actions[2]!.id = "Copy";
    const parsed = parseReplicationForm(form, limits);
    expect(parsed.input).toBeUndefined();
    expect(Object.keys(parsed.errors).sort()).toEqual(
      [
        "actions.0.value",
        "actions.1.timeMs",
        "actions.2.id",
        "initialValue",
      ].sort(),
    );
    expect(form.actions[0]!.value).toBe("7.5");
  });

  it("rejects decreasing time, duplicate identities and unknown through writes", () => {
    const form = toReplicationForm(descriptor.presets[0]!.input);
    form.actions[2]!.timeMs = "0";
    form.actions[3]!.id = form.actions[2]!.id;
    form.actions[3]!.throughWriteId = "missing";
    const parsed = parseReplicationForm(form, limits);
    expect(parsed.errors["actions.2.timeMs"]).toMatch(/must not decrease/);
    expect(parsed.errors["actions.3.id"]).toMatch(/unique/);
    expect(parsed.errors["actions.3.throughWriteId"]).toMatch(/write named/);
  });

  it("enforces action and write bounds from the Java descriptor", () => {
    const form = toReplicationForm(descriptor.presets[0]!.input);
    while (form.actions.length <= limits.maxActions)
      form.actions.push(blankAction(form));
    expect(parseReplicationForm(form, limits).errors.actions).toMatch(/1–32/);
    const writes = toReplicationForm(descriptor.presets[0]!.input);
    writes.actions = Array.from(
      { length: limits.maxWrites + 1 },
      (_, index) => ({
        ...blankAction(writes, "WRITE"),
        id: `write-${index}`,
        writeId: `w${index}`,
        value: "1",
      }),
    );
    expect(parseReplicationForm(writes, limits).errors.actions).toMatch(
      /at most 12/,
    );
  });

  it("only submits the fields that apply to each action kind", () => {
    const form = toReplicationForm(descriptor.presets[0]!.input);
    form.actions[1] = {
      ...form.actions[1]!,
      kind: "PROMOTE",
      target: "LEADER",
      writeId: "stale",
    };
    const parsed = parseReplicationForm(form, limits);
    expect(parsed.input?.actions[1]).toEqual({
      id: form.actions[1]!.id,
      timeMs: Number(form.actions[1]!.timeMs),
      kind: "PROMOTE",
    });
  });
});
