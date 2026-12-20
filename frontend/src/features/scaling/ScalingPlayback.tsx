import { useEffect, useId, useState } from "react";
import type { ScalingStateResult } from "../../api/types";
import { usePanelActive } from "../../components/ModuleShell";
import { ScalingStateView } from "./ScalingStateView";

export function ScalingPlayback({ result }: { result: ScalingStateResult }) {
  const scope = useId();
  const active = usePanelActive();
  const [playback, setPlayback] = useState({
    position: 0,
    playing: false,
    active,
    session: 0,
    result,
  });
  const [intervalMs, setIntervalMs] = useState(700);
  const [filter, setFilter] = useState("");
  const { position, playing, session } = playback;
  const last = result.events.length;
  if (active !== playback.active || result !== playback.result) {
    if (result !== playback.result) setFilter("");
    setPlayback((current) => ({
      ...current,
      active,
      result,
      position: result !== current.result ? 0 : current.position,
      playing: false,
      session: current.session + 1,
    }));
  }
  useEffect(() => {
    if (!playing || !active) return;
    const timer = window.setTimeout(() => {
      setPlayback((current) => {
        if (!current.active || !current.playing || current.session !== session)
          return current;
        const next = Math.min(current.position + 1, last);
        return { ...current, position: next, playing: next < last };
      });
    }, intervalMs);
    return () => window.clearTimeout(timer);
  }, [playing, active, position, session, last, intervalMs]);
  const selectedEvent = position ? result.events[position - 1] : undefined;
  const caption = selectedEvent
    ? `Event ${selectedEvent.sequence} of ${last} · ${selectedEvent.timeMs} ms · ${selectedEvent.kind.toLowerCase().replaceAll("_", " ")}`
    : `Initial state · ${last} returned events`;
  function seek(next: number) {
    setPlayback((current) => ({
      ...current,
      position: Math.max(0, Math.min(last, next)),
      playing: false,
      session: current.session + 1,
    }));
  }
  function pause() {
    setPlayback((current) => ({
      ...current,
      playing: false,
      session: current.session + 1,
    }));
  }
  return (
    <section
      className="scaling-playback"
      aria-label="Scaling snapshot playback"
    >
      <header className="scaling-results-heading">
        <div>
          <p className="eyebrow">2 · Inspect the Java evidence</p>
          <h3>Follow capacity and state separately</h3>
        </div>
        <span className="scaling-muted">
          Model {result.modelVersion} · Virtual time
        </span>
      </header>
      <div className="scaling-playback-controls">
        <button
          type="button"
          aria-label={playing ? "Pause scaling trace" : "Play scaling trace"}
          onClick={() =>
            setPlayback((current) => ({
              ...current,
              position:
                !current.playing && current.position >= last
                  ? 0
                  : current.position,
              playing: current.active && !current.playing,
              session: current.session + 1,
            }))
          }
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          aria-label="Previous scaling event"
          disabled={!position}
          onClick={() => seek(position - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          aria-label="Next scaling event"
          disabled={position >= last}
          onClick={() => seek(position + 1)}
        >
          Next
        </button>
        <button type="button" onClick={() => seek(0)}>
          Reset scaling snapshot
        </button>
        <label>
          Playback speed
          <select
            aria-label="Scaling playback speed"
            value={intervalMs}
            onChange={(event) => {
              pause();
              setIntervalMs(Number(event.target.value));
            }}
          >
            <option value={1400}>0.5×</option>
            <option value={700}>1×</option>
            <option value={350}>2×</option>
          </select>
        </label>
      </div>
      <label htmlFor={`${scope}-position`}>Scaling snapshot position</label>
      <input
        className="scaling-slider"
        id={`${scope}-position`}
        type="range"
        min={0}
        max={last}
        value={position}
        aria-valuetext={caption}
        onChange={(event) => seek(Number(event.target.value))}
      />
      <p className="scaling-position" aria-live={playing ? "off" : "polite"}>
        {caption}
      </p>
      <article className="scaling-event" aria-label="Selected scaling event">
        <p className="eyebrow">
          {selectedEvent?.kind ?? "Before the first arrival"}
        </p>
        <p>
          {selectedEvent?.explanation ??
            "Configured rows are present, but no request has arrived or looked up a preference."}
        </p>
        {selectedEvent && (
          <>
            <p className="scaling-muted">
              {[
                selectedEvent.requestId && `Request ${selectedEvent.requestId}`,
                selectedEvent.nodeId && `node ${selectedEvent.nodeId}`,
                selectedEvent.readId && `read ${selectedEvent.readId}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {!!selectedEvent.affectedRequestIds?.length && (
              <p>
                Affected requests: {selectedEvent.affectedRequestIds.join(", ")}
              </p>
            )}
            {!!selectedEvent.affectedReadIds?.length && (
              <p>Affected reads: {selectedEvent.affectedReadIds.join(", ")}</p>
            )}
            {!!selectedEvent.erasedSessionIds?.length && (
              <p>
                Erased local preferences:{" "}
                {selectedEvent.erasedSessionIds.join(", ")}
              </p>
            )}
          </>
        )}
      </article>
      <p className="scaling-muted">
        Equal-time events remain distinct. Playback reads returned snapshots;
        scheduled finishes are plans. Future recovery is not shown unless Java
        observed it. Use manual steps to read without motion.
      </p>
      <ScalingStateView
        state={selectedEvent?.postState ?? result.initialState}
        input={result.input}
        selectedEvent={selectedEvent}
      />
      <details className="scaling-trace">
        <summary>Inspect the full scaling trace ({last} events)</summary>
        <label className="scaling-filter">
          Focus trace on a request
          <select
            aria-label="Scaling request filter"
            value={filter}
            onChange={(event) => {
              pause();
              setFilter(event.target.value);
            }}
          >
            <option value="">All requests</option>
            {result.input.requests.map((request) => (
              <option key={request.id} value={request.id}>
                {request.id}
              </option>
            ))}
          </select>
        </label>
        <p className="scaling-muted">
          Filtering changes visible event rows only. Atomic failure events
          include affected requests and their independent reads; the selected
          snapshot still shows the whole system.
        </p>
        <ol className="scaling-trace-list">
          {result.events
            .map((event, index) => ({ event, index }))
            .filter(
              ({ event }) =>
                !filter ||
                event.requestId === filter ||
                event.affectedRequestIds?.includes(filter) ||
                event.affectedReadIds?.some((id) =>
                  event.postState.store?.reads.some(
                    (read) => read.id === id && read.requestId === filter,
                  ),
                ),
            )
            .map(({ event, index }) => (
              <li key={event.sequence}>
                <button
                  type="button"
                  aria-label={`View scaling event ${event.sequence}`}
                  aria-pressed={position === index + 1}
                  onClick={() => seek(index + 1)}
                >
                  {event.sequence} · {event.timeMs} ms ·{" "}
                  {event.kind.toLowerCase().replaceAll("_", " ")}
                  {event.requestId ? ` · ${event.requestId}` : ""}
                </button>
                <p>{event.explanation}</p>
              </li>
            ))}
        </ol>
      </details>
    </section>
  );
}
