#!/usr/bin/env python3
"""Exercise packaged content and API behavior with no checkout mounted at runtime."""

import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
import uuid


ROOT = Path(__file__).resolve().parent.parent
MAX_RESPONSE_BYTES = 5 * 1024 * 1024
# Golden examples exercise actual model output, separate from catalog publication metadata.
MODEL_BASELINE_FIXTURES = {
    "queues-tail-latency": "queue-capacity",
    "queues-delivery": "queue-delivery",
    "data-access-models": "data-access",
    "transactions-isolation": "transactions-isolation",
    "transaction-atomicity": "transaction-atomicity",
    "timeouts-retries": "timeouts-retries",
    "idempotency": "idempotency",
    "scaling-state": "scaling-state",
    "replication": "replication",
}


def check(condition, message):
    if not condition:
        raise RuntimeError(message)


def source_json(relative):
    return json.loads((ROOT / "content" / relative).read_text(encoding="utf-8"))


def api(base, path, data=None, expected=200, timeout=10):
    body = None if data is None else json.dumps(data).encode("utf-8")
    request = Request(base + path, data=body, headers={"Content-Type": "application/json"})
    try:
        response = urlopen(request, timeout=timeout)
    except HTTPError as error:
        response = error
    with response:
        raw = response.read(MAX_RESPONSE_BYTES + 1)
        check(len(raw) <= MAX_RESPONSE_BYTES, f"Unbounded smoke response: {path}")
        check(response.status == expected, f"{path}: expected {expected}, got {response.status}")
        check(response.headers.get_content_type() == "application/json", f"{path}: expected JSON")
        return json.loads(raw)


def normalized(value):
    """Java omits null optional fields and fills omitted walkthroughs with an empty list."""
    if isinstance(value, dict):
        return {key: normalized(item) for key, item in value.items()
                if item is not None and not (key == "walkthroughs" and item == [])}
    if isinstance(value, list):
        return [normalized(item) for item in value]
    return value


def verify_draft_model(base, model_id):
    fixture = MODEL_BASELINE_FIXTURES.get(model_id)
    check(fixture is not None, f"Draft model has no packaged baseline evidence: {model_id}")
    path = f"/api/v1/simulations/{quote(model_id, safe='')}"
    descriptor = api(base, path)
    if model_id == "transactions-isolation":
        variants = [("unsafe-baseline", "baseline"), ("protected-baseline", "protected")]
    elif model_id == "transaction-atomicity":
        variants = [("baseline", "baseline"), ("protected-baseline", "protected"),
                    ("protected-conflict", "conflict")]
    elif model_id == "timeouts-retries":
        variants = [("late-work", "baseline"), ("backoff-recovery", "backoff"),
                    ("deadline-before-retry", "deadline"), ("jittered-recovery", "jitter")]
    elif model_id == "scaling-state":
        variants = [(identifier, identifier) for identifier in (
            "independent-one-node", "independent-two-nodes", "local-round-robin-miss",
            "local-affinity-skew", "external-any-node", "local-node-loss", "external-node-loss",
            "external-store-pressure", "external-store-outage")]
    elif model_id == "replication":
        variants = [(identifier, identifier) for identifier in (
            "local-stale-read", "received-not-visible", "wait-for-apply", "local-ack-loss",
            "received-survives", "uncertain-retained", "replica-loss-waits", "new-epoch-write",
            "equal-time-copy-loss")]
    elif model_id == "idempotency":
        variants = [(identifier, identifier) for identifier in (
            "unprotected-response-loss", "split-crash-gap", "split-race",
            "atomic-response-loss", "atomic-race", "payload-conflict",
            "atomic-payload-race", "retention-boundary", "key-and-tenant-scope")]
    else:
        variants = [("baseline", "baseline")]
    for preset_id, variant in variants:
        preset = next((preset for preset in descriptor["presets"] if preset["id"] == preset_id), None)
        check(preset is not None, f"Packaged {fixture} descriptor has no {preset_id}")
        expected_input = json.loads((ROOT / f"contracts/examples/{fixture}-{variant}-input.json").read_text(encoding="utf-8"))
        expected_result = json.loads((ROOT / f"contracts/examples/{fixture}-{variant}-result.json").read_text(encoding="utf-8"))
        check(preset["input"] == expected_input, f"Packaged {fixture} {variant} input differs")
        result = api(base, path + "/runs", preset["input"])
        check(result == expected_result, f"Packaged {fixture} {variant} full result differs")
        print(f"PASS packaged draft {fixture} {variant} model", flush=True)


def verify_workshop_destinations(base, catalog, authored, detail):
    targets = {topic["id"]: topic for topic in catalog}
    ids = list(dict.fromkeys(link["topicId"] for stage in authored["stages"] for link in stage["experimentLinks"]))
    expected_destinations = [{"topicId": identifier, "status": targets[identifier]["status"],
                              "path": ("/draft/topics/" if targets[identifier]["status"] == "draft" else "/topics/") + identifier}
                             for identifier in ids]
    check(detail.get("experimentDestinations") == expected_destinations, "Workshop destinations differ from canonical targets")
    for destination in expected_destinations:
        prefix = "/api/v1/draft/topics/" if destination["status"] == "draft" else "/api/v1/topics/"
        topic = api(base, prefix + quote(destination["topicId"], safe=""))
        check(topic["topic"]["id"] == destination["topicId"] and topic["topic"]["status"] == destination["status"],
              "Workshop experiment target is unavailable or mismatched")


def verify(base):
    catalog = source_json("catalog.json")
    draft_topic_ids = {entry["id"] for entry in catalog if entry["kind"] == "topic" and entry["status"] == "draft"}
    published = [entry for entry in catalog if entry["status"] == "published"]
    topics = sorted((entry for entry in published if entry["kind"] == "topic"), key=lambda entry: (entry["order"], entry["id"]))
    cases = sorted((entry for entry in published if entry["kind"] == "case-study"), key=lambda entry: (entry["order"], entry["id"]))
    delivered = api(base, "/api/v1/topics")
    check([entry["id"] for entry in delivered] == [entry["id"] for entry in topics], "Published topic discovery differs from catalog")
    for entry in topics:
        detail = api(base, f"/api/v1/topics/{quote(entry['id'], safe='')}")
        check(detail["topic"]["contentVersion"] == entry["contentVersion"], f"Old topic: {entry['id']}")
        check(normalized(detail["topic"]) == normalized(entry), f"Topic metadata differs: {entry['id']}")
        check(detail["lessonMarkdown"] == (ROOT / "content" / entry["lessonPath"]).read_text(encoding="utf-8"), f"Lesson bytes differ: {entry['id']}")
        check(normalized(detail["questions"]) == normalized(source_json(entry["questionsPath"])), f"Question content differs: {entry['id']}")
        checkpoints = source_json(entry["checkpointsPath"]) if "checkpointsPath" in entry else []
        check(normalized(detail["checkpoints"]) == normalized(checkpoints), f"Checkpoint content differs: {entry['id']}")
        print(f"PASS packaged topic {entry['id']} content={entry['contentVersion']}", flush=True)
        for model_id in entry["simulationIds"]:
            path = f"/api/v1/simulations/{quote(model_id, safe='')}"
            descriptor = api(base, path)
            result = api(base, path + "/runs", descriptor["presets"][0]["input"])
            check(result["status"] == "completed", f"Baseline did not complete: {model_id}")
            check(result["modelVersion"] == descriptor["modelVersion"], f"Model version mismatch: {model_id}")
            if model_id == "request-flow":
                check(result["metrics"]["completed"] == 6 and result["metrics"]["meanLatencyMs"] == 200, "Request-flow hand fixture changed")
            print(f"PASS packaged simulation {model_id} model={result['modelVersion']}", flush=True)
        for estimator_id in entry["estimatorIds"]:
            path = f"/api/v1/estimators/{quote(estimator_id, safe='')}"
            descriptor = api(base, path)
            result = api(base, path + "/calculations", descriptor["presets"][0]["input"])
            check(result["status"] == "estimated" and result["estimatorId"] == estimator_id, f"Estimator unavailable: {estimator_id}")
            print(f"PASS packaged estimator {estimator_id}", flush=True)
    for entry in catalog:
        if entry["kind"] != "topic" or entry["status"] != "draft":
            continue
        identifier = quote(entry["id"], safe="")
        api(base, f"/api/v1/topics/{identifier}", expected=404)
        detail = api(base, f"/api/v1/draft/topics/{identifier}")
        check(normalized(detail["topic"]) == normalized(entry), f"Draft topic metadata differs: {entry['id']}")
        check(detail["lessonMarkdown"] == (ROOT / "content" / entry["lessonPath"]).read_text(encoding="utf-8"), f"Draft lesson bytes differ: {entry['id']}")
        check(normalized(detail["questions"]) == normalized(source_json(entry["questionsPath"])), f"Draft questions differ: {entry['id']}")
        checkpoints = source_json(entry["checkpointsPath"]) if "checkpointsPath" in entry else []
        check(normalized(detail["checkpoints"]) == normalized(checkpoints), f"Draft checkpoints differ: {entry['id']}")
        print(f"PASS packaged draft topic {entry['id']} content={entry['contentVersion']}", flush=True)
        for model_id in entry["simulationIds"]:
            verify_draft_model(base, model_id)
            api(base, "/api/v1/draft/topics/request-flow", expected=404)
            for query in ("queues", "delivery", "ACK", "data", "models", "transactions", "isolation", "timeouts", "retries", "idempotency", "receipts"):
                check(all(hit["entry"]["status"] == "published" and hit["entry"]["id"] not in draft_topic_ids
                          for hit in api(base, f"/api/v1/search?q={query}")["results"]), "Draft topic leaked into published search")
    check([entry["id"] for entry in api(base, "/api/v1/case-studies")] == [entry["id"] for entry in cases], "Case publication differs from catalog")
    for entry in catalog:
        if entry["kind"] != "case-study" or entry["status"] == "planned":
            continue
        authored = source_json(entry["workshopPath"])
        detail = api(base, f"/api/v1/case-studies/{quote(entry['id'], safe='')}")
        check(detail["entry"]["status"] == entry["status"], "Case publication changed")
        check(normalized(detail["entry"]) == normalized(entry), "Case metadata differs")
        check(detail["workshop"]["contentVersion"] == authored["contentVersion"] == entry["contentVersion"], "Workshop version differs")
        check([stage["id"] for stage in detail["workshop"]["stages"]] == [stage["id"] for stage in authored["stages"]], "Workshop stages missing")
        check(normalized(detail["workshop"]) == normalized(authored), "Workshop content differs")
        verify_workshop_destinations(base, catalog, authored, detail)
        print(f"PASS packaged case {entry['id']} status={entry['status']} stages={len(authored['stages'])}", flush=True)
    by_id = {entry["id"]: entry for entry in catalog}
    for authored in source_json("learning-paths.json"):
        path = api(base, f"/api/v1/learning-paths/{quote(authored['id'], safe='')}")
        check([step["moduleId"] for step in path["steps"]] == [step["moduleId"] for step in authored["steps"]], "Path steps differ")
        for step in path["steps"]:
            check(step["available"] == (by_id[step["moduleId"]]["status"] == "published"), "Unavailable path step advertised")
            if step["moduleId"] in draft_topic_ids:
                check(not step["available"] and "entry" not in step and not step["activities"], "Draft queue has a runnable path destination")
        check([entry["id"] for entry in path["optionalModules"]] == [module_id for module_id in authored["optionalModuleIds"] if by_id[module_id]["status"] == "published"], "Optional path modules differ")
        check(all(entry["id"] not in draft_topic_ids for entry in path["optionalModules"]), "Draft queue leaked into optional path modules")
        print(f"PASS packaged learning path {authored['id']}", flush=True)
    search = api(base, "/api/v1/search?q=cache")
    check(search["results"] and all(hit["entry"]["status"] == "published" for hit in search["results"]), "Published search missing or leaked a draft")
    problem = api(base, "/api/v1/case-studies/unknown", expected=404)
    check(set(problem) == {"code", "message", "fieldErrors", "timestamp"} and problem["code"] == "not_found", "Unknown case error differs")
    print("PASS packaged discovery, search, path availability and structured 404", flush=True)


def stop_container(container, log):
    try:
        try:
            subprocess.run(["docker", "logs", container], stdout=log, stderr=subprocess.STDOUT, timeout=10)
        except (subprocess.TimeoutExpired, OSError) as error:
            print(f"Could not collect owned container logs: {error}", file=sys.stderr)
    finally:
        # Diagnostics must never prevent removal, even if docker run timed out after creation.
        result = subprocess.run(["docker", "rm", "--force", container], capture_output=True, text=True, timeout=15)
        check(result.returncode == 0 or "No such container" in result.stderr,
              f"Could not remove owned container {container}: {result.stderr}")


@contextmanager
def runtime(args, folder, log):
    process = None
    container = None
    try:
        if args.jar:
            jar = Path(args.jar).resolve(strict=True)
            shutil.copyfile(jar, folder / "app.jar")
            environment = os.environ.copy()
            # Isolate the smoke from the contributor's app-specific overrides.
            for key in list(environment):
                if key.startswith(("HLD_", "SPRING_", "SERVER_")) or key in {"PORT", "BACKEND_PORT", "JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS", "_JAVA_OPTIONS"}:
                    environment.pop(key)
            environment["PORT"] = str(args.port)
            process = subprocess.Popen(["java", "-jar", "app.jar"], cwd=folder, env=environment, stdout=log, stderr=subprocess.STDOUT)
        else:
            name = "hld-runtime-" + uuid.uuid4().hex[:12]
            container = name  # Track ownership even when the launch command fails or times out.
            subprocess.run(["docker", "run", "--detach", "--name", name,
                                        "--publish", f"127.0.0.1:{args.port}:8080", "--memory", "512m", "--cpus", "1",
                                        "--env", "PORT=8080", args.image], check=True, capture_output=True, text=True, timeout=30)
        base = f"http://127.0.0.1:{args.port}"
        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            if process is not None:
                check(process.poll() is None, "Packaged Java process exited during startup")
            else:
                state = subprocess.run(["docker", "inspect", "--format", "{{.State.Running}}", container], check=True, capture_output=True, text=True, timeout=min(10, max(0.1, deadline - time.monotonic())))
                check(state.stdout.strip() == "true", "Container exited during startup")
            try:
                check(api(base, "/api/v1/health", timeout=min(10, max(0.1, deadline - time.monotonic()))) == {"status": "ready", "service": "hld-with-ui"}, "Health identity differs")
                break
            except (URLError, TimeoutError, ConnectionError):
                time.sleep(0.2)  # Startup polling only; no simulator timing.
        else:
            raise RuntimeError("Packaged runtime did not become ready within 60 seconds")
        yield base
    finally:
        if container is not None:
            stop_container(container, log)
        if process is not None:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
        # A successful HTTP check alone must not hide a process/port leak.
        with socket.socket() as probe:
            probe.settimeout(2)
            check(probe.connect_ex(("127.0.0.1", args.port)) != 0, "Owned runtime port still occupied after cleanup")


def check_port_available(port):
    with socket.socket() as probe:
        # Permit reuse after an owned server closes active connections (TCP TIME_WAIT).
        # Listening port owners still prevent this bind; never stop an unrelated process.
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        probe.bind(("127.0.0.1", port))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--jar", help="Built executable Spring Boot jar")
    source.add_argument("--image", help="Existing Docker image, built from backend/Dockerfile")
    parser.add_argument("--port", type=int, default=18480)
    args = parser.parse_args()
    check(1 <= args.port <= 65535, "Port must be 1–65535")
    check_port_available(args.port)  # Refuse occupied listeners before launching anything.
    with tempfile.TemporaryDirectory(prefix="hld-runtime-") as temporary:
        folder = Path(temporary)
        with (folder / "server.log").open("w+", encoding="utf-8") as log:
            try:
                with runtime(args, folder, log) as base:
                    verify(base)
            except Exception:
                log.flush()
                print("\nRuntime log tail:")
                print("\n".join((folder / "server.log").read_text(encoding="utf-8").splitlines()[-40:]))
                raise
    print("PASS runtime cleanup: owned process/container stopped and port released", flush=True)


if __name__ == "__main__":
    main()
