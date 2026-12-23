import { describe, expect, it } from "vitest";
import descriptorJson from "../../../contracts/examples/replication-descriptor.json";
import inputJson from "../../../contracts/examples/replication-no-leader-reads-input.json";
import resultJson from "../../../contracts/examples/replication-no-leader-reads-result.json";
import {
  assertReplicationDescriptor,
  assertReplicationInput,
  assertReplicationResult,
} from "./replicationCompatibility";
import type { ReplicationInput } from "./types";

const input = inputJson as ReplicationInput;

describe("replication compatibility", () => {
  it("accepts the actual Java descriptor and a configured-Java result for its input", () => {
    expect(() => assertReplicationDescriptor(descriptorJson)).not.toThrow();
    expect(() => assertReplicationInput(input)).not.toThrow();
    expect(() => assertReplicationResult(resultJson, input)).not.toThrow();
  });

  it("treats explicit null inapplicable input fields as the same echoed program", () => {
    const withNulls = structuredClone(input);
    for (const action of withNulls.actions) {
      action.writeId ??= null;
      action.value ??= null;
      action.throughWriteId ??= null;
      action.target ??= null;
    }
    expect(() => assertReplicationResult(resultJson, withNulls)).not.toThrow();
  });

  it("rejects a result for a different program or with reordered evidence", () => {
    const other = structuredClone(input);
    other.initialValue = 1;
    expect(() => assertReplicationResult(resultJson, other)).toThrow(
      /incompatible/,
    );
    const reordered = structuredClone(resultJson);
    reordered.events.reverse();
    expect(() => assertReplicationResult(reordered, input)).toThrow(
      /incompatible/,
    );
    const unknown = structuredClone(resultJson) as Record<string, unknown>;
    unknown.hidden = true;
    expect(() => assertReplicationResult(unknown, input)).toThrow(
      /incompatible/,
    );
  });

  it("rejects descriptors and inputs outside the supported program", () => {
    const descriptor = structuredClone(descriptorJson);
    descriptor.defaultPresetId = "missing";
    expect(() => assertReplicationDescriptor(descriptor)).toThrow(
      /incompatible/,
    );
    const duplicate = structuredClone(input);
    duplicate.actions[1]!.id = duplicate.actions[0]!.id;
    expect(() => assertReplicationInput(duplicate)).toThrow(/Check the/);
    const unordered = structuredClone(input);
    unordered.actions[0]!.timeMs = 9999;
    expect(() => assertReplicationInput(unordered)).toThrow(/Check the/);
  });
});
