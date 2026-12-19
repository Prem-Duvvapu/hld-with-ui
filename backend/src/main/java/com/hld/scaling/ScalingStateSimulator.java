package com.hld.scaling;

import static com.hld.scaling.ScalingStateInput.*;
import static com.hld.scaling.ScalingStateResult.*;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.PriorityQueue;

/** One invocation owns every mutable object. All times and failures are authored virtual input. */
public final class ScalingStateSimulator {
    public static final String SIMULATION_ID = "scaling-state";
    public static final List<String> ASSUMPTIONS = List.of(
            "This bounded read-only theme-preference model is not authentication, mutable business state, a database or an infrastructure benchmark.",
            "REQUEST_INPUT carries a complete non-sensitive theme; NODE_LOCAL reads only the selected node; EXTERNAL reads one separate logical store.",
            "Both complete-input requests and external state permit stateless application nodes; the external system still owns state.",
            "Workers are synchronous: an external lookup holds an application worker. FIFO capacities exclude running work, and idle slots work with zero waiting capacity.",
            "Round robin skips known-down nodes immediately. Affinity reuses an available binding and never searches the session-owner map.",
            "A failed node loses running/queued pages and local preference rows. Recovery restores empty capacity, not preferences or failed requests.",
            "Store outages fail admitted reads and refuse new ones. The external immutable map survives this availability toggle by assumption, not by a durability protocol.",
            "Node loss does not cancel an admitted read. Its independent store work drains, but cannot revive its failed caller.",
            "Completions precede DOWN, then UP, FIFO promotions, then input-ordered arrivals. App completions precede store completions; node/worker order breaks their ties.",
            "A completion exactly at failure resolves first; queued work is not promoted ahead of that same-time failure.",
            "Full snapshots include zero-time local response steps; scheduled finish times are not evidence of completed work.",
            "Successful latency and failure duration have separate populations. Worker-ms describes authored occupancy, not measured CPU use.",
            "No retries, timeouts, session writes, migration, replication, real networking, physical recovery, autoscaling or production capacity guarantee is modeled.");

    public ScalingStateResult run(ScalingStateInput input) {
        ScalingStateValidator.validate(input);
        return new Execution(input).run();
    }

    private enum CallbackKind { APP_COMPLETE, READ_COMPLETE, NODE_DOWN, STORE_DOWN, NODE_UP, STORE_UP, ARRIVAL }
    private record Callback(int time, CallbackKind kind, int nodeOrder, int slotOrder, int requestOrder,
            int insertion, Page page, Read read, NodeUnit node, NodeFailure failure, StoreOutage outage) {}

    private static final class Execution {
        private final ScalingStateInput input;
        private final List<NodeUnit> nodes = new ArrayList<>();
        private final List<Page> pages = new ArrayList<>();
        private final List<Read> reads = new ArrayList<>();
        private final LinkedHashMap<String, NodeUnit> bindings = new LinkedHashMap<>();
        private final List<Event> events = new ArrayList<>();
        private final StoreUnit store;
        private final PriorityQueue<Callback> callbacks = new PriorityQueue<>(Comparator
                .comparingInt(Callback::time).thenComparingInt(c -> c.kind().ordinal())
                .thenComparingInt(Callback::nodeOrder).thenComparingInt(Callback::slotOrder)
                .thenComparingInt(Callback::requestOrder).thenComparingInt(Callback::insertion));
        private int now;
        private int scheduled;
        private int cursor;
        private int lostSessions;

        private Execution(ScalingStateInput input) {
            this.input = input;
            for (int i = 0; i < input.nodes().size(); i++) nodes.add(new NodeUnit(i, input.nodes().get(i)));
            for (var session : input.initialSessions()) {
                if (input.placement() == Placement.NODE_LOCAL) node(session.ownerId()).sessions.put(session.id(), session);
            }
            store = input.placement() == Placement.EXTERNAL ? new StoreUnit(input.store(), input.initialSessions()) : null;
            for (int i = 0; i < input.requests().size(); i++) {
                var page = new Page(i, input.requests().get(i));
                pages.add(page);
                schedule(page.request.arrivalTimeMs(), CallbackKind.ARRIVAL, 0, 0, page, null, null, null, null);
            }
            for (int i = 0; i < input.nodeFailures().size(); i++) {
                var failure = input.nodeFailures().get(i);
                var target = node(failure.nodeId());
                schedule(failure.failAtMs(), CallbackKind.NODE_DOWN, target.index, i, null, null, target, failure, null);
                schedule(failure.recoverAtMs(), CallbackKind.NODE_UP, target.index, i, null, null, target, failure, null);
            }
            for (int i = 0; i < input.storeOutages().size(); i++) {
                var outage = input.storeOutages().get(i);
                schedule(outage.downAtMs(), CallbackKind.STORE_DOWN, 0, i, null, null, null, null, outage);
                schedule(outage.upAtMs(), CallbackKind.STORE_UP, 0, i, null, null, null, null, outage);
            }
        }

        private ScalingStateResult run() {
            State initial = snapshot();
            while (!finished()) {
                if (callbacks.isEmpty()) throw bug("unfinished work without a future callback");
                now = callbacks.peek().time();
                while (atNow() && callbacks.peek().kind() != CallbackKind.ARRIVAL) process(callbacks.remove());
                promote();
                while (atNow()) process(callbacks.remove());
                invariants();
            }
            State last = snapshot();
            List<Outcome> outcomes = pages.stream().map(page -> new Outcome(page.request.id(),
                    page.node == null ? null : page.node.config.id(), page.phase == Phase.SUCCEEDED ? OutcomeKind.SUCCESS : OutcomeKind.FAILED,
                    page.reason, page.request.arrivalTimeMs(), page.webStarted, page.finished,
                    page.finished - page.request.arrivalTimeMs(), webWait(page), storeWait(page), appWork(page),
                    page.resolvedTheme, page.returnedTheme)).toList();
            return new ScalingStateResult(SIMULATION_ID, SCHEMA_VERSION, MODEL_VERSION, "simulation", "completed",
                    input, initial, events, last, outcomes, metrics(outcomes), ASSUMPTIONS);
        }

        private boolean atNow() { return !callbacks.isEmpty() && callbacks.peek().time() == now; }
        private boolean finished() { return pages.stream().allMatch(Page::terminal) && reads.stream().noneMatch(Read::active); }
        private NodeUnit node(String id) { return nodes.stream().filter(n -> n.config.id().equals(id)).findFirst().orElseThrow(); }
        private void process(Callback callback) {
            switch (callback.kind()) {
                case ARRIVAL -> arrive(callback.page());
                case APP_COMPLETE -> completePage(callback.page());
                case READ_COMPLETE -> completeRead(callback.read());
                case NODE_DOWN -> failNode(callback.node(), callback.failure());
                case NODE_UP -> {
                    callback.node().available = true;
                    callback.node().recoveredAt = now;
                    emit(Kind.NODE_RECOVERED, null, null, callback.node().config.id(), null, callback.failure().id(),
                            null, null, null, null, "The node recovers with empty workers and no restored local preferences.");
                }
                case STORE_DOWN -> failStore(callback.outage());
                case STORE_UP -> {
                    store.available = true;
                    store.closedDownMs += now - store.downStarted;
                    store.downStarted = null;
                    emit(Kind.STORE_UP, null, null, STORE_ID, null, callback.outage().id(), null, null, null, null,
                            "The logical read service returns; its immutable rows were retained by the model's assumption.");
                }
            }
        }

        private NodeUnit choose(Page page) {
            if (input.routing() == Routing.SESSION_AFFINITY) {
                var existing = bindings.get(page.request.sessionId());
                if (existing != null && existing.available) return existing;
            }
            for (int offset = 0; offset < nodes.size(); offset++) {
                var candidate = nodes.get((cursor + offset) % nodes.size());
                if (!candidate.available) continue;
                cursor = (candidate.index + 1) % nodes.size();
                if (input.routing() == Routing.SESSION_AFFINITY) bindings.put(page.request.sessionId(), candidate);
                return candidate;
            }
            return null;
        }

        private void arrive(Page page) {
            page.phase = Phase.READY;
            emit(Kind.REQUEST_ARRIVED, page, null, null, null, null, null, null, null, null,
                    "The authored page request arrives; it has not completed or selected state yet.");
            page.node = choose(page);
            if (page.node == null) { fail(page, FailureReason.NO_HEALTHY_NODE, true); return; }
            emit(Kind.REQUEST_ROUTED, page, null, page.node.config.id(), null, null, null, null, null, null,
                    "Routing selects this available node without searching the preference-owner map.");
            var worker = page.node.idle();
            if (worker != null) startPage(page, worker);
            else if (page.node.queue.size() < page.node.config.queueCapacity()) {
                page.phase = Phase.WEB_QUEUED;
                page.wasQueued = true;
                page.node.queue.add(page);
                page.node.peakQueue = Math.max(page.node.peakQueue, page.node.queue.size());
                emit(Kind.WEB_QUEUED, page, null, page.node.config.id(), null, null, null, null, null, null,
                        "All selected-node workers are occupied, so this page waits in its finite FIFO.");
            } else fail(page, FailureReason.WEB_QUEUE_FULL, true);
        }

        private void startPage(Page page, WebWorker worker) {
            page.worker = worker;
            worker.page = page;
            page.webStarted = now;
            page.phase = Phase.READY;
            emit(Kind.WEB_STARTED, page, null, page.node.config.id(), worker.id, null, null, null, null, null,
                    "This page owns a synchronous application worker; any external lookup keeps it occupied.");
            if (input.placement() == Placement.EXTERNAL) { offerRead(page); return; }
            var session = page.node.sessions.get(page.request.sessionId());
            page.resolvedTheme = input.placement() == Placement.REQUEST_INPUT ? page.request.suppliedTheme()
                    : session == null ? null : session.theme();
            page.lookupResult = input.placement() == Placement.REQUEST_INPUT ? LookupResult.SUPPLIED
                    : session == null ? LookupResult.MISSING : LookupResult.FOUND;
            resolve(page);
        }

        private void resolve(Page page) {
            emit(Kind.SESSION_RESOLVED, page, page.read, page.node.config.id(), page.worker.id, null,
                    null, null, null, null, page.lookupResult == LookupResult.MISSING
                            ? "The selected state owner has no preference; this is a missing-state failure, not a fast successful page."
                            : "The page has resolved the theme, but application work and a successful response are still separate.");
            if (page.lookupResult == LookupResult.MISSING) { fail(page, FailureReason.SESSION_MISSING, true); return; }
            page.phase = Phase.APP_WORK;
            page.appStarted = now;
            page.appDue = Math.addExact(now, page.request.appTimeMs());
            schedule(page.appDue, CallbackKind.APP_COMPLETE, page.node.index, page.worker.index, page, null, null, null, null);
            emit(Kind.APP_WORK_STARTED, page, page.read, page.node.config.id(), page.worker.id, null,
                    null, null, null, null, "Authored application work starts; the scheduled finish is not an observed response.");
        }

        private void completePage(Page page) {
            if (page.phase != Phase.APP_WORK || page.appDue != now || page.worker.page != page) return;
            page.phase = Phase.SUCCEEDED;
            page.finished = now;
            page.returnedTheme = page.resolvedTheme;
            page.worker.page = null;
            emit(Kind.REQUEST_SUCCEEDED, page, page.read, page.node.config.id(), page.worker.id, null,
                    null, null, null, null, "The application work completes and returns the resolved theme for this page.");
        }

        private void fail(Page page, FailureReason reason, boolean individualEvent) {
            if (page.terminal()) throw bug("page terminated twice");
            page.phase = Phase.FAILED;
            page.reason = reason;
            page.finished = now;
            if (page.worker != null && page.worker.page == page) page.worker.page = null;
            if (individualEvent) emit(Kind.REQUEST_FAILED, page, page.read, page.node == null ? null : page.node.config.id(),
                    page.worker == null ? null : page.worker.id, null, null, null, null, reason,
                    "This page fails with " + reason + "; no automatic retry, state discovery or successful theme response is created.");
        }

        private void offerRead(Page page) {
            var read = new Read(page, now);
            reads.add(read);
            page.read = read;
            page.phase = Phase.WAITING_FOR_STORE;
            if (!store.available || store.idle() == null && store.queue.size() >= store.config.queueCapacity()) {
                read.phase = ReadPhase.REFUSED;
                read.finished = now;
                read.reason = store.available ? FailureReason.STORE_QUEUE_FULL : FailureReason.STORE_UNAVAILABLE;
                fail(page, read.reason, true);
                return;
            }
            read.admitted = now;
            var worker = store.idle();
            if (worker != null) startRead(read, worker);
            else {
                read.phase = ReadPhase.QUEUED;
                store.queue.add(read);
                store.peakQueue = Math.max(store.peakQueue, store.queue.size());
                emit(Kind.STORE_READ_QUEUED, page, read, STORE_ID, null, null, null, null, null, null,
                        "The admitted lookup waits in the store FIFO while its live caller still occupies an application worker.");
            }
        }

        private void startRead(Read read, ReadWorker worker) {
            read.worker = worker;
            worker.read = read;
            read.phase = ReadPhase.RUNNING;
            read.started = now;
            read.due = Math.addExact(now, store.config.readTimeMs());
            store.peakRunning = Math.max(store.peakRunning, (int) store.workers.stream().filter(w -> w.read != null).count());
            schedule(read.due, CallbackKind.READ_COMPLETE, 0, worker.index, read.page, read, null, null, null);
            emit(Kind.STORE_READ_STARTED, read.page, read, STORE_ID, worker.id, null, null, null, null, null,
                    "The store starts this owned read; an orphaned read can consume capacity without reviving its failed page.");
        }

        private void completeRead(Read read) {
            if (read.phase != ReadPhase.RUNNING || read.due != now || read.worker.read != read) return;
            read.phase = ReadPhase.COMPLETED;
            read.finished = now;
            var session = store.sessions.get(read.page.request.sessionId());
            read.theme = session == null ? null : session.theme();
            read.lookupResult = session == null ? LookupResult.MISSING : LookupResult.FOUND;
            read.worker.read = null;
            var page = read.page;
            boolean deliver = page.phase == Phase.WAITING_FOR_STORE && page.read == read && page.worker.page == page;
            if (deliver) {
                page.phase = Phase.READ_RESPONSE_READY;
                page.resolvedTheme = read.theme;
                page.lookupResult = read.lookupResult;
            }
            emit(Kind.STORE_READ_COMPLETED, page, read, STORE_ID, read.worker.id, null, null, null, null, null,
                    deliver ? "The read result is known; its live caller is ready for the separate local response step."
                            : "The independent read completes, but its already failed page stays failed.");
            if (deliver) resolve(page);
        }

        private void promote() {
            if (store != null && store.available) {
                while (!store.queue.isEmpty() && store.idle() != null) startRead(store.queue.remove(), store.idle());
            }
            for (var node : nodes) {
                if (!node.available) continue;
                while (!node.queue.isEmpty() && node.idle() != null) startPage(node.queue.remove(), node.idle());
            }
        }

        private void failNode(NodeUnit node, NodeFailure failure) {
            node.available = false;
            node.failedAt = now;
            var erased = input.initialSessions().stream().filter(s -> node.sessions.containsKey(s.id())).map(Session::id).toList();
            lostSessions += erased.size();
            node.sessions.clear();
            var affected = pages.stream().filter(p -> p.node == node && !p.terminal()).toList();
            var orphaned = new ArrayList<String>();
            for (var page : affected) {
                if (page.read != null && callerWaiting(page.read)) {
                    page.read.orphanedAt = now;
                    orphaned.add(page.read.id);
                }
                fail(page, FailureReason.NODE_LOST, false);
            }
            node.queue.clear();
            emit(Kind.NODE_FAILED, null, null, node.config.id(), null, failure.id(),
                    affected.stream().map(p -> p.request.id()).toList(), orphaned, erased, FailureReason.NODE_LOST,
                    "The node atomically loses assigned pages and local rows. Independent admitted store reads are not canceled.");
        }

        private void failStore(StoreOutage outage) {
            store.available = false;
            store.downStarted = now;
            var affectedReads = reads.stream().filter(Read::active)
                    .sorted(Comparator.comparingInt(read -> read.page.index)).toList();
            var affectedPages = pages.stream().filter(p -> p.phase == Phase.WAITING_FOR_STORE
                    && p.read != null && p.read.active()).toList();
            for (var read : affectedReads) {
                read.phase = ReadPhase.FAILED;
                read.reason = FailureReason.STORE_UNAVAILABLE;
                read.finished = now;
                if (read.worker != null && read.worker.read == read) read.worker.read = null;
            }
            for (var page : affectedPages) fail(page, FailureReason.STORE_UNAVAILABLE, false);
            store.queue.clear();
            emit(Kind.STORE_DOWN, null, null, STORE_ID, null, outage.id(),
                    affectedPages.stream().map(p -> p.request.id()).toList(), affectedReads.stream().map(r -> r.id).toList(),
                    null, FailureReason.STORE_UNAVAILABLE, "The store atomically fails admitted reads and their live waiting pages; retained rows are unchanged by assumption.");
        }

        private void schedule(int time, CallbackKind kind, int nodeOrder, int slotOrder, Page page,
                Read read, NodeUnit node, NodeFailure failure, StoreOutage outage) {
            if (time < now || time > MAX_VIRTUAL_TIME_MS || scheduled >= MAX_CALLBACKS) throw bug("callback bound exceeded");
            callbacks.add(new Callback(time, kind, nodeOrder, slotOrder, page == null ? 0 : page.index,
                    scheduled++, page, read, node, failure, outage));
        }

        private void emit(Kind kind, Page page, Read read, String nodeId, String workerId, String scheduleId,
                List<String> affectedPages, List<String> affectedReads, List<String> erased, FailureReason reason, String explanation) {
            if (events.size() >= MAX_EVENTS || explanation.length() > 400) throw bug("event bound exceeded");
            events.add(new Event(events.size() + 1, now, kind, page == null ? null : page.request.id(), nodeId,
                    page == null ? null : page.request.sessionId(), read == null ? null : read.id, workerId,
                    scheduleId, affectedPages, affectedReads, erased, reason, explanation, snapshot()));
        }

        private State snapshot() {
            return new State(now, nodes.stream().map(node -> new NodeState(node.config.id(), node.available,
                    node.workers.stream().map(w -> new WebWorkerState(w.id, w.page == null ? null : w.page.request.id(),
                            workerPhase(w.page), w.page != null && w.page.phase == Phase.APP_WORK ? w.page.appDue : null)).toList(),
                    node.queue.stream().map(p -> p.request.id()).toList(), List.copyOf(node.sessions.values()))).toList(),
                    bindings.entrySet().stream().map(e -> new Binding(e.getKey(), e.getValue().config.id())).toList(),
                    store == null ? null : new StoreState(store.available, List.copyOf(store.sessions.values()),
                            store.workers.stream().map(w -> new ReadWorkerState(w.id, w.read == null ? null : w.read.id,
                                    w.read == null ? null : w.read.due)).toList(),
                            store.queue.stream().map(r -> r.id).toList(), reads.stream().map(r -> new ReadState(r.id,
                                    r.page.request.id(), r.page.node.config.id(), r.page.request.sessionId(), r.phase,
                                    r.offered, r.admitted, r.started, r.finished, readWait(r), r.lookupResult, r.theme, r.reason,
                                    callerWaiting(r), r.orphanedAt != null, r.orphanedAt)).toList(),
                            (int) reads.stream().filter(r -> r.active() && r.orphanedAt != null).count()),
                    pages.stream().map(p -> new RequestState(p.request.id(), p.request.arrivalTimeMs(), p.phase,
                            p.node == null ? null : p.node.config.id(), p.worker == null ? null : p.worker.id,
                            p.webStarted, p.read == null ? null : p.read.id, p.appStarted, p.finished,
                            webWait(p), storeWait(p), appWork(p), p.lookupResult, p.resolvedTheme, p.returnedTheme, p.reason)).toList());
        }

        private WorkerPhase workerPhase(Page page) {
            if (page == null) return WorkerPhase.IDLE;
            return switch (page.phase) {
                case WAITING_FOR_STORE -> WorkerPhase.WAITING_FOR_STORE;
                case READ_RESPONSE_READY -> WorkerPhase.READ_RESPONSE_READY;
                case APP_WORK -> WorkerPhase.APP_WORK;
                default -> WorkerPhase.STARTING;
            };
        }
        private boolean callerWaiting(Read read) {
            return read.active() && read.page.phase == Phase.WAITING_FOR_STORE && read.page.read == read;
        }
        private int webWait(Page page) {
            return page.wasQueued ? (page.webStarted != null ? page.webStarted : page.finished != null ? page.finished : now)
                    - page.request.arrivalTimeMs() : 0;
        }
        private int storeWait(Page page) {
            if (page.read == null || page.read.admitted == null) return 0;
            int end = page.read.started != null ? page.read.started : page.read.finished != null ? page.read.finished : now;
            return Math.max(0, Math.min(end, page.finished == null ? now : page.finished) - page.read.admitted);
        }
        private int readWait(Read read) {
            return read.admitted == null ? 0 : (read.started != null ? read.started : read.finished != null ? read.finished : now) - read.admitted;
        }
        private int appWork(Page page) { return page.appStarted == null ? 0 : (page.finished == null ? now : page.finished) - page.appStarted; }
        private int occupied(Page page) { return page.webStarted == null ? 0 : (page.finished == null ? now : page.finished) - page.webStarted; }

        private Metrics metrics(List<Outcome> outcomes) {
            var successes = outcomes.stream().filter(o -> o.outcome() == OutcomeKind.SUCCESS).toList();
            var failures = outcomes.stream().filter(o -> o.outcome() == OutcomeKind.FAILED).toList();
            var nodeMetrics = nodes.stream().map(node -> {
                int down = node.failedAt == null ? 0 : (node.recoveredAt == null ? now : node.recoveredAt) - node.failedAt;
                int upWorkerMs = (now - down) * node.workers.size();
                int occupied = pages.stream().filter(p -> p.node == node).mapToInt(this::occupied).sum();
                int app = pages.stream().filter(p -> p.node == node).mapToInt(this::appWork).sum();
                return new NodeMetrics(node.config.id(), node.peakQueue, app, occupied, upWorkerMs - occupied,
                        upWorkerMs, down * node.workers.size());
            }).toList();
            StoreMetrics storeMetrics = null;
            if (store != null) {
                int down = store.closedDownMs + (store.downStarted == null ? 0 : now - store.downStarted);
                int upWorkerMs = (now - down) * store.workers.size();
                int busy = reads.stream().filter(r -> r.started != null).mapToInt(r -> r.finished - r.started).sum();
                storeMetrics = new StoreMetrics(reads.size(), (int) reads.stream().filter(r -> r.admitted != null).count(),
                        countRead(ReadPhase.COMPLETED), countRead(ReadPhase.FAILED), refused(FailureReason.STORE_UNAVAILABLE),
                        refused(FailureReason.STORE_QUEUE_FULL), (int) reads.stream().filter(r -> r.lookupResult == LookupResult.FOUND).count(),
                        (int) reads.stream().filter(r -> r.lookupResult == LookupResult.MISSING).count(), store.peakRunning,
                        store.peakQueue, (int) reads.stream().filter(r -> r.orphanedAt != null).count(), busy,
                        upWorkerMs - busy, upWorkerMs, down * store.workers.size());
            }
            return new Metrics(pages.size(), successes.size(), failures.size(), 0,
                    new FailureCounts(countFailure(FailureReason.SESSION_MISSING), countFailure(FailureReason.NO_HEALTHY_NODE),
                            countFailure(FailureReason.WEB_QUEUE_FULL), countFailure(FailureReason.STORE_QUEUE_FULL),
                            countFailure(FailureReason.STORE_UNAVAILABLE), countFailure(FailureReason.NODE_LOST)),
                    input.placement() == Placement.EXTERNAL ? (int) reads.stream().filter(r -> r.lookupResult == LookupResult.FOUND).count()
                            : (int) pages.stream().filter(p -> p.lookupResult == LookupResult.FOUND).count(),
                    input.placement() == Placement.EXTERNAL ? (int) reads.stream().filter(r -> r.lookupResult == LookupResult.MISSING).count()
                            : (int) pages.stream().filter(p -> p.lookupResult == LookupResult.MISSING).count(), lostSessions,
                    outcomes.stream().mapToInt(Outcome::finishedAtMs).max().orElseThrow(), now,
                    mean(successes), maximum(successes), mean(failures), maximum(failures), nodeMetrics, storeMetrics);
        }
        private int countFailure(FailureReason reason) { return (int) pages.stream().filter(p -> p.reason == reason).count(); }
        private int countRead(ReadPhase phase) { return (int) reads.stream().filter(r -> r.phase == phase).count(); }
        private int refused(FailureReason reason) { return (int) reads.stream().filter(r -> r.phase == ReadPhase.REFUSED && r.reason == reason).count(); }
        private Double mean(List<Outcome> rows) { return rows.isEmpty() ? null : rows.stream().mapToInt(Outcome::durationMs).average().orElseThrow(); }
        private Integer maximum(List<Outcome> rows) { return rows.isEmpty() ? null : rows.stream().mapToInt(Outcome::durationMs).max().orElseThrow(); }

        private void invariants() {
            var assigned = new HashSet<Page>();
            for (var node : nodes) {
                if (node.queue.size() > node.config.queueCapacity()) throw bug("web queue overflow");
                for (var worker : node.workers) if (worker.page != null) {
                    if (!node.available || worker.page.terminal() || worker.page.worker != worker || !assigned.add(worker.page)) throw bug("invalid web ownership");
                }
                for (var page : node.queue) if (!node.available || page.phase != Phase.WEB_QUEUED || !assigned.add(page)) throw bug("invalid web FIFO");
            }
            for (var page : pages) {
                boolean active = page.phase != Phase.NOT_ARRIVED && !page.terminal();
                if (active != assigned.contains(page)) throw bug("page ownership does not match live phase");
                if (page.phase == Phase.SUCCEEDED && (page.returnedTheme == null || page.reason != null)) throw bug("invalid successful page");
                if (page.phase == Phase.FAILED && (page.returnedTheme != null || page.reason == null)) throw bug("invalid failed page");
            }
            if (store != null) {
                var ownedReads = new HashSet<Read>();
                for (var worker : store.workers) if (worker.read != null) {
                    if (!store.available || worker.read.phase != ReadPhase.RUNNING || worker.read.worker != worker || !ownedReads.add(worker.read)) throw bug("invalid store ownership");
                }
                if (store.queue.size() > store.config.queueCapacity()) throw bug("store queue overflow");
                for (var read : store.queue) if (!store.available || read.phase != ReadPhase.QUEUED || !ownedReads.add(read)) throw bug("invalid store FIFO");
                for (var read : reads) if (read.active() != ownedReads.contains(read)) throw bug("read ownership does not match live phase");
            }
        }
    }

    private static final class Page {
        final int index;
        final Request request;
        Phase phase = Phase.NOT_ARRIVED;
        NodeUnit node;
        WebWorker worker;
        Read read;
        Integer webStarted;
        Integer appStarted;
        Integer appDue;
        Integer finished;
        boolean wasQueued;
        LookupResult lookupResult;
        Theme resolvedTheme;
        Theme returnedTheme;
        FailureReason reason;
        Page(int index, Request request) { this.index = index; this.request = request; }
        boolean terminal() { return phase == Phase.SUCCEEDED || phase == Phase.FAILED; }
    }
    private static final class NodeUnit {
        final int index;
        final Node config;
        final List<WebWorker> workers = new ArrayList<>();
        final ArrayDeque<Page> queue = new ArrayDeque<>();
        final LinkedHashMap<String, Session> sessions = new LinkedHashMap<>();
        boolean available = true;
        Integer failedAt;
        Integer recoveredAt;
        int peakQueue;
        NodeUnit(int index, Node config) {
            this.index = index; this.config = config;
            for (int i = 0; i < config.workers(); i++) workers.add(new WebWorker(i, config.id() + "-worker-" + (i + 1)));
        }
        WebWorker idle() { return workers.stream().filter(w -> w.page == null).findFirst().orElse(null); }
    }
    private static final class WebWorker {
        final int index;
        final String id;
        Page page;
        WebWorker(int index, String id) { this.index = index; this.id = id; }
    }
    private static final class StoreUnit {
        final Store config;
        final List<ReadWorker> workers = new ArrayList<>();
        final ArrayDeque<Read> queue = new ArrayDeque<>();
        final LinkedHashMap<String, Session> sessions = new LinkedHashMap<>();
        boolean available = true;
        int peakQueue;
        int peakRunning;
        Integer downStarted;
        int closedDownMs;
        StoreUnit(Store config, List<Session> sessions) {
            this.config = config;
            sessions.forEach(s -> this.sessions.put(s.id(), s));
            for (int i = 0; i < config.workers(); i++) workers.add(new ReadWorker(i, "store-worker-" + (i + 1)));
        }
        ReadWorker idle() { return workers.stream().filter(w -> w.read == null).findFirst().orElse(null); }
    }
    private static final class ReadWorker {
        final int index;
        final String id;
        Read read;
        ReadWorker(int index, String id) { this.index = index; this.id = id; }
    }
    private static final class Read {
        final String id;
        final Page page;
        final int offered;
        ReadPhase phase;
        Integer admitted;
        Integer started;
        Integer finished;
        Integer due;
        ReadWorker worker;
        LookupResult lookupResult;
        Theme theme;
        FailureReason reason;
        Integer orphanedAt;
        Read(Page page, int offered) { this.page = page; this.offered = offered; id = page.request.id() + "-read"; }
        boolean active() { return phase == ReadPhase.QUEUED || phase == ReadPhase.RUNNING; }
    }
    private static IllegalStateException bug(String message) {
        return new IllegalStateException("Scaling-state execution violated its finite model: " + message);
    }
}
