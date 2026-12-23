import type { ReplicationDescriptor } from "../../api/types";
import {
  blankAction,
  kindLabels,
  policyLabels,
  replicationKinds,
  replicationPolicies,
  type ReplicationActionRow,
  type ReplicationForm,
  type ReplicationKind,
  type ReplicationPolicy,
  type ReplicationTarget,
} from "./replicationForm";

interface Props {
  descriptor: ReplicationDescriptor;
  form: ReplicationForm;
  errors: Record<string, string>;
  pending: boolean;
  activePreset: string;
  update: (next: ReplicationForm) => void;
  selectPreset: (id: string) => void;
  run: () => void;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <small id={id} className="replication-field-error">
      {message}
    </small>
  ) : null;
}

export function ReplicationControls({
  descriptor,
  form,
  errors,
  pending,
  activePreset,
  update,
  selectPreset,
  run,
}: Props) {
  const limits = descriptor.limits;
  const writeIds = form.actions
    .filter((action) => action.kind === "WRITE" && action.writeId.trim())
    .map((action) => action.writeId.trim());
  const setRow = (index: number, change: Partial<ReplicationActionRow>) =>
    update({
      ...form,
      actions: form.actions.map((row, at) =>
        at === index ? { ...row, ...change } : row,
      ),
    });
  const move = (index: number, offset: number) => {
    const target = index + offset;
    if (target < 0 || target >= form.actions.length) return;
    const actions = [...form.actions];
    [actions[index], actions[target]] = [actions[target]!, actions[index]!];
    update({ ...form, actions });
  };
  return (
    <section
      className="replication-controls"
      aria-label="Replication experiment inputs"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run();
        }}
      >
        <fieldset disabled={pending}>
          <legend>Scenario and response condition</legend>
          <label>
            <span>Preset</span>
            <select
              value={activePreset}
              onChange={(event) => selectPreset(event.target.value)}
            >
              {activePreset === "" && <option value="">Edited program</option>}
              {descriptor.presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Acknowledgment condition</span>
            <select
              value={form.ackPolicy}
              onChange={(event) =>
                update({
                  ...form,
                  ackPolicy: event.target.value as ReplicationPolicy,
                })
              }
            >
              {replicationPolicies.map((policy) => (
                <option key={policy} value={policy}>
                  {policyLabels[policy]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Initial value (0–{limits.maxValue})</span>
            <input
              inputMode="numeric"
              value={form.initialValue}
              aria-invalid={Boolean(errors.initialValue)}
              aria-describedby={
                errors.initialValue ? "replication-initial-error" : undefined
              }
              onChange={(event) =>
                update({ ...form, initialValue: event.target.value })
              }
            />
            <FieldError
              id="replication-initial-error"
              message={errors.initialValue}
            />
          </label>
        </fieldset>
        <fieldset disabled={pending}>
          <legend>
            Authored actions ({form.actions.length}/{limits.maxActions}; equal
            times run in list order)
          </legend>
          <FieldError id="replication-actions-error" message={errors.actions} />
          <ol className="replication-action-list">
            {form.actions.map((row, index) => {
              const at = (field: string) => `actions.${index}.${field}`;
              const errorId = (field: string) =>
                `replication-${row.key}-${field}-error`;
              const describe = (field: string) =>
                errors[at(field)] ? errorId(field) : undefined;
              return (
                <li key={row.key} className="replication-action-row">
                  <div className="replication-action-fields">
                    <label>
                      <span>Action {index + 1} ID</span>
                      <input
                        value={row.id}
                        aria-invalid={Boolean(errors[at("id")])}
                        aria-describedby={describe("id")}
                        onChange={(event) =>
                          setRow(index, { id: event.target.value })
                        }
                      />
                      <FieldError
                        id={errorId("id")}
                        message={errors[at("id")]}
                      />
                    </label>
                    <label>
                      <span>Time (ms)</span>
                      <input
                        inputMode="numeric"
                        value={row.timeMs}
                        aria-invalid={Boolean(errors[at("timeMs")])}
                        aria-describedby={describe("timeMs")}
                        onChange={(event) =>
                          setRow(index, { timeMs: event.target.value })
                        }
                      />
                      <FieldError
                        id={errorId("timeMs")}
                        message={errors[at("timeMs")]}
                      />
                    </label>
                    <label>
                      <span>Kind</span>
                      <select
                        value={row.kind}
                        onChange={(event) =>
                          setRow(index, {
                            kind: event.target.value as ReplicationKind,
                          })
                        }
                      >
                        {replicationKinds.map((kind) => (
                          <option key={kind} value={kind}>
                            {kindLabels[kind]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {row.kind === "WRITE" && (
                      <>
                        <label>
                          <span>Write ID</span>
                          <input
                            value={row.writeId}
                            aria-invalid={Boolean(errors[at("writeId")])}
                            aria-describedby={describe("writeId")}
                            onChange={(event) =>
                              setRow(index, { writeId: event.target.value })
                            }
                          />
                          <FieldError
                            id={errorId("writeId")}
                            message={errors[at("writeId")]}
                          />
                        </label>
                        <label>
                          <span>Value</span>
                          <input
                            inputMode="numeric"
                            value={row.value}
                            aria-invalid={Boolean(errors[at("value")])}
                            aria-describedby={describe("value")}
                            onChange={(event) =>
                              setRow(index, { value: event.target.value })
                            }
                          />
                          <FieldError
                            id={errorId("value")}
                            message={errors[at("value")]}
                          />
                        </label>
                      </>
                    )}
                    {(row.kind === "TRANSFER" || row.kind === "APPLY") && (
                      <label>
                        <span>Through write</span>
                        <select
                          value={row.throughWriteId}
                          aria-invalid={Boolean(errors[at("throughWriteId")])}
                          aria-describedby={describe("throughWriteId")}
                          onChange={(event) =>
                            setRow(index, {
                              throughWriteId: event.target.value,
                            })
                          }
                        >
                          <option value="">Choose a write</option>
                          {[...new Set(writeIds)].map((id) => (
                            <option key={id} value={id}>
                              {id}
                            </option>
                          ))}
                        </select>
                        <FieldError
                          id={errorId("throughWriteId")}
                          message={errors[at("throughWriteId")]}
                        />
                      </label>
                    )}
                    {row.kind === "READ" && (
                      <label>
                        <span>Read from</span>
                        <select
                          value={row.target}
                          onChange={(event) =>
                            setRow(index, {
                              target: event.target.value as ReplicationTarget,
                            })
                          }
                        >
                          <option value="LEADER">Original leader</option>
                          <option value="REPLICA">Follower</option>
                        </select>
                      </label>
                    )}
                  </div>
                  <div
                    className="replication-row-actions"
                    role="group"
                    aria-label={`Reorder or remove action ${index + 1}`}
                  >
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      Move up
                    </button>
                    <button
                      type="button"
                      disabled={index === form.actions.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      Move down
                    </button>
                    <button
                      type="button"
                      disabled={form.actions.length <= limits.minActions}
                      onClick={() =>
                        update({
                          ...form,
                          actions: form.actions.filter((_, at) => at !== index),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            disabled={form.actions.length >= limits.maxActions}
            onClick={() =>
              update({ ...form, actions: [...form.actions, blankAction(form)] })
            }
          >
            Add action
          </button>
        </fieldset>
        <button type="submit" className="primary-button" disabled={pending}>
          {pending ? "Running in Java…" : "Run replication experiment"}
        </button>
      </form>
    </section>
  );
}
