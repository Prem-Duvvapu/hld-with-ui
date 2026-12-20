import { useId, useLayoutEffect, useRef } from "react";
import type { ScalingStateDescriptor } from "../../api/types";
import {
  placementLabels,
  routingLabels,
  type ScalingForm,
} from "./scalingForm";
import "./ScalingControls.css";

type Field = {
  key: string;
  label: string;
  numeric?: boolean;
  choices?: Record<string, string>;
};
export function ScalingControls({
  descriptor,
  form,
  errors,
  pending,
  activePreset,
  update,
  selectPreset,
  run,
}: {
  descriptor: ScalingStateDescriptor;
  form: ScalingForm;
  errors: Record<string, string>;
  pending: boolean;
  activePreset: string;
  update: (form: ScalingForm) => void;
  selectPreset: (id: string) => void;
  run: () => void;
}) {
  const scope = useId(),
    region = useRef<HTMLElement>(null),
    serial = useRef(0),
    focusTarget = useRef<string | null>(null);
  const limits = descriptor.limits;
  function revealAndFocus(target?: HTMLElement | null) {
    if (!target) return;
    let ancestor = target.parentElement;
    while (ancestor && ancestor !== region.current) {
      if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
      ancestor = ancestor.parentElement;
    }
    target.focus();
  }
  useLayoutEffect(() => {
    if (!Object.keys(errors).length) return;
    const invalid = region.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]',
    );
    revealAndFocus(invalid ?? region.current);
  }, [errors]);
  useLayoutEffect(() => {
    if (focusTarget.current)
      revealAndFocus(document.getElementById(focusTarget.current));
    focusTarget.current = null;
  }, [form]);
  function field(
    label: string,
    value: string,
    idKey: string,
    errorKey: string,
    change: (value: string) => void,
    numeric = false,
    choices?: Record<string, string>,
  ) {
    const id = `${scope}-${idKey}`,
      error = errors[errorKey];
    const props = {
      id,
      "aria-labelledby": `${id}-label`,
      "aria-invalid": !!error,
      "aria-describedby": error ? `${id}-error` : undefined,
    };
    return (
      <label className="scaling-field" key={idKey} htmlFor={id}>
        <span id={`${id}-label`}>{label}</span>
        {choices ? (
          <select
            {...props}
            value={value}
            onChange={(event) => change(event.target.value)}
          >
            {!Object.hasOwn(choices, value) && (
              <option value={value}>
                {value
                  ? `${value} (choose an applicable value)`
                  : "Choose a value"}
              </option>
            )}
            {Object.entries(choices).map(([choice, text]) => (
              <option key={choice} value={choice}>
                {text}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...props}
            value={value}
            inputMode={numeric ? "numeric" : undefined}
            onChange={(event) => change(event.target.value)}
          />
        )}
        {error && (
          <small className="scaling-controls-error" id={`${id}-error`}>
            {error}
          </small>
        )}
      </label>
    );
  }
  function rows<T extends { uiKey: string }>(
    name: string,
    prefix: string,
    title: string,
    noun: string,
    values: T[],
    fields: Field[],
    min: number,
    max: number,
    change: (rows: T[]) => void,
    create: (uiKey: string) => T,
    help: string,
  ) {
    const addId = `${scope}-add-${name}`;
    return (
      <details className="scaling-controls-editor">
        <summary>
          {title} ({values.length})
        </summary>
        <p className="scaling-controls-help">{help}</p>
        {errors[name] && (
          <p className="scaling-controls-error">{errors[name]}</p>
        )}
        {!values.length && (
          <p className="scaling-controls-help">
            No {title.toLowerCase()} configured.
          </p>
        )}
        {values.map((row, i) => (
          <fieldset key={row.uiKey} className="scaling-controls-row">
            <legend>
              {noun} {i + 1}
            </legend>
            <div className="scaling-controls-fields">
              {fields.map((f) =>
                field(
                  `${noun} ${i + 1} ${f.label}`,
                  String(row[f.key as keyof T]),
                  `${row.uiKey}-${f.key}`,
                  `${prefix}-${i}-${f.key}`,
                  (value) =>
                    change(
                      values.map((item) =>
                        item.uiKey === row.uiKey
                          ? { ...item, [f.key]: value }
                          : item,
                      ),
                    ),
                  f.numeric,
                  f.choices,
                ),
              )}
            </div>
            <button
              type="button"
              disabled={values.length <= min}
              aria-label={`Remove ${noun.toLowerCase()} ${i + 1}`}
              onClick={() => {
                const neighbor = values[i - 1] ?? values[i + 1];
                focusTarget.current = neighbor
                  ? `${scope}-${neighbor.uiKey}-${fields[0]!.key}`
                  : addId;
                change(values.filter((item) => item.uiKey !== row.uiKey));
              }}
            >
              Remove {noun.toLowerCase()}
            </button>
          </fieldset>
        ))}
        <button
          id={addId}
          type="button"
          disabled={values.length >= max}
          onClick={() => {
            const uiKey = `custom-${name}-${serial.current++}`;
            focusTarget.current = `${scope}-${uiKey}-${fields[0]!.key}`;
            change([...values, create(uiKey)]);
          }}
        >
          Add {noun.toLowerCase()}
        </button>
        <p className="scaling-controls-help">
          Limit: {min}–{max}. IDs and references remain as authored when you
          edit or remove a row.
        </p>
      </details>
    );
  }
  const themes = { BLUE: "BLUE", GREEN: "GREEN" };
  return (
    <section
      className="scaling-controls"
      ref={region}
      tabIndex={-1}
      aria-label="Edit scaling and state experiment"
    >
      <p className="eyebrow">1 · Set up the experiment</p>
      <h2>Where does this request find its state?</h2>
      {Object.keys(errors).length > 0 && (
        <p role="alert" className="scaling-controls-error">
          Correct the marked fields before running.{" "}
          {Object.values(errors)
            .filter((value, index, all) => all.indexOf(value) === index)
            .join(" ")}
        </p>
      )}
      <fieldset className="scaling-controls-set" disabled={pending}>
        <legend className="sr-only">Scaling and state inputs</legend>
        {field(
          "Scenario",
          activePreset,
          "preset",
          "preset",
          selectPreset,
          false,
          Object.fromEntries(descriptor.presets.map((p) => [p.id, p.title])),
        )}
        <button
          type="button"
          onClick={() =>
            selectPreset(activePreset || descriptor.defaultPresetId)
          }
        >
          Restore {activePreset ? "selected scenario" : "baseline"}
        </button>
        {field(
          "State placement",
          form.placement,
          "placement",
          "placement",
          (placement) =>
            update({
              ...form,
              placement: placement as ScalingForm["placement"],
            }),
          false,
          placementLabels,
        )}
        {form.placement === "REQUEST_INPUT" ? (
          <p className="scaling-controls-help">
            Complete requests submit round robin routing and their supplied
            theme. Preference rows, session references, the external store and
            its outages are inactive and excluded. Their draft values stay
            available when you switch back.
          </p>
        ) : (
          field(
            "Routing policy",
            form.routing,
            "routing",
            "routing",
            (routing) =>
              update({ ...form, routing: routing as ScalingForm["routing"] }),
            false,
            routingLabels,
          )
        )}
        <p className="scaling-controls-help">
          Virtual timings are authored assumptions. Waiting slots exclude
          running work; zero waiting slots still allow an idle worker. Changes
          run only when you press Run.
        </p>
        {rows(
          "nodes",
          "node",
          "Application nodes",
          "Node",
          form.nodes,
          [
            { key: "id", label: "ID" },
            { key: "workers", label: "workers", numeric: true },
            { key: "queueCapacity", label: "waiting slots", numeric: true },
          ],
          limits.minNodes,
          limits.maxNodes,
          (nodes) => update({ ...form, nodes }),
          (uiKey) => ({ uiKey, id: "", workers: "1", queueCapacity: "12" }),
          `Use ${limits.minNodes}–${limits.maxNodes} nodes, 1–${limits.maxWorkersPerNode} workers and 0–${limits.maxQueueCapacity} waiting slots each. Node IDs reserve session-store for the external tier.`,
        )}
        {form.placement !== "REQUEST_INPUT" &&
          rows(
            "initialSessions",
            "session",
            "Initial preferences",
            "Preference",
            form.initialSessions,
            [
              { key: "id", label: "session ID" },
              { key: "theme", label: "theme", choices: themes },
              {
                key: "ownerId",
                label: "owner ID",
                choices:
                  form.placement === "EXTERNAL"
                    ? { "session-store": "session-store" }
                    : Object.fromEntries(
                        form.nodes.filter((n) => n.id).map((n) => [n.id, n.id]),
                      ),
              },
            ],
            0,
            limits.maxSessions,
            (initialSessions) => update({ ...form, initialSessions }),
            (uiKey) => ({ uiKey, id: "", theme: "BLUE", ownerId: "" }),
            "Rows are read-only initial state. Choose their owner explicitly: an app node for local placement or session-store for external placement. Switching placement does not migrate rows. An empty list is allowed; an unknown requested session is a legitimate miss.",
          )}
        {form.placement === "EXTERNAL" && (
          <details className="scaling-controls-editor">
            <summary>External store capacity</summary>
            <p className="scaling-controls-help">
              This shared read-only tier has its own finite capacity. An unused
              store starts with editable defaults: one worker, twelve waiting
              slots and 10 ms reads. Preference rows remain separate.
            </p>
            {field(
              "Store read workers",
              form.store.workers,
              "store-workers",
              "store-workers",
              (workers) =>
                update({ ...form, store: { ...form.store, workers } }),
              true,
            )}
            {field(
              "Store waiting slots",
              form.store.queueCapacity,
              "store-queueCapacity",
              "store-queueCapacity",
              (queueCapacity) =>
                update({ ...form, store: { ...form.store, queueCapacity } }),
              true,
            )}
            {field(
              "Store read time (ms)",
              form.store.readTimeMs,
              "store-readTimeMs",
              "store-readTimeMs",
              (readTimeMs) =>
                update({ ...form, store: { ...form.store, readTimeMs } }),
              true,
            )}
            <p className="scaling-controls-help">
              Workers: 1–{limits.maxStoreWorkers}; waiting slots: 0–
              {limits.maxQueueCapacity}; read time: 1–{limits.maxReadTimeMs} ms.
            </p>
          </details>
        )}
        {rows(
          "requests",
          "request",
          "Requests",
          "Request",
          form.requests,
          [
            { key: "id", label: "ID" },
            { key: "arrivalTimeMs", label: "arrival (ms)", numeric: true },
            { key: "appTimeMs", label: "app work (ms)", numeric: true },
            ...(form.placement === "REQUEST_INPUT"
              ? [
                  {
                    key: "suppliedTheme",
                    label: "supplied theme",
                    choices: themes,
                  },
                ]
              : [{ key: "sessionId", label: "session ID" }]),
          ],
          limits.minRequests,
          limits.maxRequests,
          (requests) => update({ ...form, requests }),
          (uiKey) => ({
            uiKey,
            id: "",
            arrivalTimeMs: form.requests.at(-1)?.arrivalTimeMs ?? "0",
            appTimeMs: "100",
            sessionId: "",
            suppliedTheme: "BLUE",
          }),
          `Arrival times: 0–${limits.maxInputTimeMs} ms in nondecreasing row order. App work: 1–${limits.maxAppTimeMs} ms. Equal arrivals keep this order. IDs must be unique. Only the state field for the selected placement submits.`,
        )}
        {rows(
          "nodeFailures",
          "failure",
          "Node failures",
          "Node failure",
          form.nodeFailures,
          [
            { key: "id", label: "ID" },
            {
              key: "nodeId",
              label: "node ID",
              choices: Object.fromEntries(
                form.nodes.filter((n) => n.id).map((n) => [n.id, n.id]),
              ),
            },
            { key: "failAtMs", label: "failure time (ms)", numeric: true },
            { key: "recoverAtMs", label: "recovery time (ms)", numeric: true },
          ],
          0,
          limits.maxNodeFailures,
          (nodeFailures) => update({ ...form, nodeFailures }),
          (uiKey) => ({
            uiKey,
            id: "",
            nodeId: "",
            failAtMs: "50",
            recoverAtMs: "400",
          }),
          `At most one positive interval per node; endpoints 0–${limits.maxInputTimeMs} ms. Recovery restores availability, not erased local rows or failed pages. Future recovery alone does not keep a completed run alive.`,
        )}
        {form.placement === "EXTERNAL" &&
          rows(
            "storeOutages",
            "outage",
            "Store outages",
            "Store outage",
            form.storeOutages,
            [
              { key: "id", label: "ID" },
              { key: "downAtMs", label: "down time (ms)", numeric: true },
              { key: "upAtMs", label: "up time (ms)", numeric: true },
            ],
            0,
            limits.maxStoreOutages,
            (storeOutages) => update({ ...form, storeOutages }),
            (uiKey) => ({ uiKey, id: "", downAtMs: "50", upAtMs: "250" }),
            `Use positive intervals, ordered with a strict gap after recovery; endpoints 0–${limits.maxInputTimeMs} ms. Read-only rows survive an outage by model assumption.`,
          )}
      </fieldset>
      <button
        className="button primary scaling-controls-run"
        type="button"
        disabled={pending}
        onClick={run}
      >
        {pending
          ? "Running scaling and state in Java…"
          : "Run scaling and state experiment"}
      </button>
      <p className="scaling-controls-help">
        Only Run submits these inputs. Playback reads the returned Java
        snapshots.
      </p>
    </section>
  );
}
