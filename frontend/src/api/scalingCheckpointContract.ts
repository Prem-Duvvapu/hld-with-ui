import schema from "../../../contracts/scaling-state.result.schema.json";

// Capabilities come from the frozen event contract, including its kind-specific required fields.
const kindsFor = (selector: string) =>
  new Set<string>(
    schema.$defs.Event.allOf
      .filter((rule) => rule.then.required.includes(selector))
      .map((rule) => rule.if.properties.kind.const),
  );
const requestKinds = kindsFor("requestId"),
  scheduleKinds = kindsFor("scheduleId");
export function scalingCheckpointIdentity(
  target: unknown,
): { selector: "requestId" | "scheduleId"; id: string; kind: string } | null {
  if (!target || typeof target !== "object" || Array.isArray(target))
    return null;
  const value = target as Record<string, unknown>;
  const selector = Object.hasOwn(value, "requestId")
    ? "requestId"
    : "scheduleId";
  if (
    Object.keys(value).sort().join(",") !==
      ["kind", "occurrence", selector].sort().join(",") ||
    value.occurrence !== 1 ||
    typeof value.kind !== "string" ||
    typeof value[selector] !== "string"
  )
    return null;
  const id = value[selector] as string;
  if (
    !/^[a-z][a-z0-9-]{0,31}$/.test(id) ||
    /\s/.test(id) ||
    !(selector === "requestId" ? requestKinds : scheduleKinds).has(value.kind)
  )
    return null;
  return { selector, id, kind: value.kind };
}
