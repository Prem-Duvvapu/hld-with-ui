"""Real jar/port integration checks plus mocked Docker harness failure checks."""

import argparse
import copy
import json
import importlib.util
import io
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import URLError
import zipfile


ROOT = Path(__file__).resolve().parent.parent
JAR = ROOT / "backend/target/hld-backend-0.1.0-SNAPSHOT.jar"
SMOKE = ROOT / "scripts/packaged-runtime-smoke.py"
spec = importlib.util.spec_from_file_location("runtime_smoke", SMOKE)
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)


def free_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


class WorkshopDestinations(unittest.TestCase):
    def setUp(self):
        self.catalog = [{"id": "draft-model", "status": "draft"}, {"id": "published-model", "status": "published"}]
        self.authored = {"stages": [{"experimentLinks": [{"topicId": "draft-model"}, {"topicId": "published-model"}]},
                                    {"experimentLinks": [{"topicId": "draft-model"}]}]}
        self.detail = {"experimentDestinations": [
            {"topicId": "draft-model", "status": "draft", "path": "/draft/topics/draft-model"},
            {"topicId": "published-model", "status": "published", "path": "/topics/published-model"}]}

    def test_destinations_preserve_first_reference_order_and_check_actual_topic_apis(self):
        with patch.object(smoke, "api", side_effect=[{"topic": self.catalog[0]}, {"topic": self.catalog[1]}]) as api:
            smoke.verify_workshop_destinations("http://example.invalid", self.catalog, self.authored, self.detail)
        self.assertEqual([call.args[1] for call in api.call_args_list],
                         ["/api/v1/draft/topics/draft-model", "/api/v1/topics/published-model"])

    def test_missing_extra_reordered_or_wrong_route_metadata_rejects_before_target_requests(self):
        for rows in [None, [], list(reversed(self.detail["experimentDestinations"])),
                     self.detail["experimentDestinations"] * 2,
                     [{"topicId": "draft-model", "status": "draft", "path": "/topics/draft-model"}, self.detail["experimentDestinations"][1]]]:
            with self.subTest(rows=rows), patch.object(smoke, "api") as api:
                with self.assertRaisesRegex(RuntimeError, "Workshop destinations differ"):
                    smoke.verify_workshop_destinations("http://example.invalid", self.catalog, self.authored,
                                                       {} if rows is None else {"experimentDestinations": rows})
                api.assert_not_called()

    def test_mismatched_target_identity_or_status_rejects(self):
        for topic in [{"id": "another", "status": "draft"}, {"id": "draft-model", "status": "published"}]:
            with self.subTest(topic=topic), patch.object(smoke, "api", return_value={"topic": topic}):
                with self.assertRaisesRegex(RuntimeError, "target is unavailable or mismatched"):
                    smoke.verify_workshop_destinations("http://example.invalid", self.catalog, self.authored, self.detail)


class PackagedRuntimeFailures(unittest.TestCase):
    def test_draft_data_access_executes_and_compares_the_full_canonical_baseline(self):
        fixture = ROOT / "contracts/examples"
        baseline_input = json.loads((fixture / "data-access-baseline-input.json").read_text())
        baseline_result = json.loads((fixture / "data-access-baseline-result.json").read_text())
        descriptor = {"presets": [{"id": "baseline", "input": baseline_input}]}
        with patch.object(smoke, "api", side_effect=[descriptor, baseline_result]) as api:
            smoke.verify_draft_model("http://example.invalid", "data-access-models")
        self.assertEqual(api.call_args_list[1].args, (
            "http://example.invalid", "/api/v1/simulations/data-access-models/runs", baseline_input))
        wrong = copy.deepcopy(baseline_result)
        wrong["totals"]["indexEntriesExamined"] += 1
        with patch.object(smoke, "api", side_effect=[descriptor, wrong]):
            with self.assertRaisesRegex(RuntimeError, "baseline full result differs"):
                smoke.verify_draft_model("http://example.invalid", "data-access-models")

    def test_draft_model_cannot_silently_skip_missing_evidence_or_run_changed_presets(self):
        with patch.object(smoke, "api") as api:
            with self.assertRaisesRegex(RuntimeError, "no packaged baseline evidence"):
                smoke.verify_draft_model("http://example.invalid", "unregistered-model")
            api.assert_not_called()
        for descriptor, message in [
            ({"presets": []}, "descriptor has no baseline"),
            ({"presets": [{"id": "baseline", "input": {}}]}, "baseline input differs"),
        ]:
            with self.subTest(message=message), patch.object(smoke, "api", return_value=descriptor) as api:
                with self.assertRaisesRegex(RuntimeError, message):
                    smoke.verify_draft_model("http://example.invalid", "data-access-models")
                self.assertEqual(api.call_count, 1)

    def test_reservation_variants_use_named_presets_and_compare_full_java_evidence(self):
        fixtures = ROOT / "contracts/examples"
        load = lambda variant, kind: json.loads((fixtures / f"transactions-isolation-{variant}-{kind}.json").read_text())
        unsafe, protected = load("baseline", "input"), load("protected", "input")
        unsafe_result, protected_result = load("baseline", "result"), load("protected", "result")
        descriptor = {"presets": [{"id": "protected-baseline", "input": protected}, {"id": "unsafe-baseline", "input": unsafe}]}
        with patch.object(smoke, "api", side_effect=[descriptor, unsafe_result, protected_result]) as api:
            smoke.verify_draft_model("http://example.invalid", "transactions-isolation")
        self.assertEqual(api.call_args_list[1].args[2], unsafe)
        self.assertEqual(api.call_args_list[2].args[2], protected)
        for variant, expected in [("baseline", unsafe_result), ("protected", protected_result)]:
            wrong = copy.deepcopy(expected)
            wrong["initialState"]["remainingUnits"] += 1
            responses = [descriptor, wrong] if variant == "baseline" else [descriptor, unsafe_result, wrong]
            with self.subTest(variant=variant), patch.object(smoke, "api", side_effect=responses):
                with self.assertRaisesRegex(RuntimeError, f"{variant} full result differs"):
                    smoke.verify_draft_model("http://example.invalid", "transactions-isolation")
        for presets, message in [
            ([{"id": "baseline", "input": unsafe}], "no unsafe-baseline"),
            ([{"id": "unsafe-baseline", "input": protected}], "baseline input differs"),
            ([{"id": "unsafe-baseline", "input": unsafe}], "no protected-baseline"),
        ]:
            with self.subTest(message=message), patch.object(smoke, "api", side_effect=[{"presets": presets}, unsafe_result]):
                with self.assertRaisesRegex(RuntimeError, message):
                    smoke.verify_draft_model("http://example.invalid", "transactions-isolation")

    def test_atomicity_named_comparisons_preserve_all_java_evidence(self):
        fixtures = ROOT / "contracts/examples"
        variants = [("baseline", "baseline"), ("protected-baseline", "protected"),
                    ("protected-conflict", "conflict")]
        inputs = [json.loads((fixtures / f"transaction-atomicity-{variant}-input.json").read_text())
                  for _, variant in variants]
        results = [json.loads((fixtures / f"transaction-atomicity-{variant}-result.json").read_text())
                   for _, variant in variants]
        presets = [{"id": identifier, "input": value} for (identifier, _), value in zip(variants, inputs)]
        descriptor = {"presets": list(reversed(presets))}
        with patch.object(smoke, "api", side_effect=[descriptor, *results]) as api:
            smoke.verify_draft_model("http://example.invalid", "transaction-atomicity")
        self.assertEqual([call.args[2] for call in api.call_args_list[1:]], inputs)
        for index, (identifier, variant) in enumerate(variants):
            missing = {"presets": [preset for preset in presets if preset["id"] != identifier]}
            with self.subTest(missing=identifier), patch.object(smoke, "api", side_effect=[missing, *results[:index]]):
                with self.assertRaisesRegex(RuntimeError, f"no {identifier}"):
                    smoke.verify_draft_model("http://example.invalid", "transaction-atomicity")
            changed = copy.deepcopy(descriptor)
            next(preset for preset in changed["presets"] if preset["id"] == identifier)["input"]["initialUnits"] += 1
            with self.subTest(changed=identifier), patch.object(smoke, "api", side_effect=[changed, *results[:index]]) as api:
                with self.assertRaisesRegex(RuntimeError, f"{variant} input differs"):
                    smoke.verify_draft_model("http://example.invalid", "transaction-atomicity")
                self.assertEqual(api.call_count, index + 1)
            wrong = copy.deepcopy(results[index])
            if variant == "baseline":
                wrong["finalState"]["invariants"]["abortedEffectsAbsent"] = True
            elif variant == "protected":
                wrong["finalState"]["transactions"][0]["workingRemaining"] = 0
            else:
                wrong["outcomes"][-1]["actualRevision"] = 0
            with self.subTest(stale=identifier), patch.object(smoke, "api", side_effect=[descriptor, *results[:index], wrong]):
                with self.assertRaisesRegex(RuntimeError, f"{variant} full result differs"):
                    smoke.verify_draft_model("http://example.invalid", "transaction-atomicity")

    def test_retry_named_presets_preserve_actual_inputs_and_all_snapshot_evidence(self):
        fixtures = ROOT / "contracts/examples"
        variants = [("late-work", "baseline"), ("backoff-recovery", "backoff"),
                    ("deadline-before-retry", "deadline"), ("jittered-recovery", "jitter")]
        descriptor = json.loads((fixtures / "timeouts-retries-descriptor.json").read_text())
        descriptor["presets"].reverse()  # Selection must use IDs, not descriptor order.
        inputs = [json.loads((fixtures / f"timeouts-retries-{variant}-input.json").read_text())
                  for _, variant in variants]
        results = [json.loads((fixtures / f"timeouts-retries-{variant}-result.json").read_text())
                   for _, variant in variants]
        with patch.object(smoke, "api", side_effect=[descriptor, *results]) as api:
            smoke.verify_draft_model("http://example.invalid", "timeouts-retries")
        self.assertEqual([call.args[2] for call in api.call_args_list[1:]], inputs)
        for index, (identifier, variant) in enumerate(variants):
            missing = copy.deepcopy(descriptor)
            missing["presets"] = [p for p in missing["presets"] if p["id"] != identifier]
            with self.subTest(missing=identifier), patch.object(smoke, "api", side_effect=[missing, *results[:index]]):
                with self.assertRaisesRegex(RuntimeError, f"no {identifier}"):
                    smoke.verify_draft_model("http://example.invalid", "timeouts-retries")
            changed = copy.deepcopy(descriptor)
            next(p for p in changed["presets"] if p["id"] == identifier)["input"]["seed"] += 1
            with self.subTest(changed=identifier), patch.object(smoke, "api", side_effect=[changed, *results[:index]]):
                with self.assertRaisesRegex(RuntimeError, f"{variant} input differs"):
                    smoke.verify_draft_model("http://example.invalid", "timeouts-retries")
            wrong = copy.deepcopy(results[index])
            wrong["events"][0]["postState"]["retryBudgetRemaining"] = 0
            with self.subTest(stale=identifier), patch.object(smoke, "api", side_effect=[descriptor, *results[:index], wrong]):
                with self.assertRaisesRegex(RuntimeError, f"{variant} full result differs"):
                    smoke.verify_draft_model("http://example.invalid", "timeouts-retries")

    def test_idempotency_presets_compare_complete_evidence_and_reject_changed_snapshots(self):
        identifiers = ["unprotected-response-loss", "split-crash-gap", "split-race",
                       "atomic-response-loss", "atomic-race", "payload-conflict",
                       "atomic-payload-race", "retention-boundary", "key-and-tenant-scope"]
        folder = ROOT / "contracts/examples"
        inputs = [json.loads((folder / f"idempotency-{key}-input.json").read_text()) for key in identifiers]
        results = [json.loads((folder / f"idempotency-{key}-result.json").read_text()) for key in identifiers]
        # Descriptor order is not preset identity.
        descriptor = {"presets": list(reversed([
            {"id": key, "input": value} for key, value in zip(identifiers, inputs)]))}
        with patch.object(smoke, "api", side_effect=[descriptor, *results]) as api:
            smoke.verify_draft_model("http://example.invalid", "idempotency")
        self.assertEqual([call.args[2] for call in api.call_args_list[1:]], inputs)
        for index, key in enumerate(identifiers):
            missing = copy.deepcopy(descriptor)
            missing["presets"] = [p for p in missing["presets"] if p["id"] != key]
            with self.subTest(missing=key), patch.object(smoke, "api", side_effect=[missing, *results[:index]]):
                with self.assertRaisesRegex(RuntimeError, f"no {key}"):
                    smoke.verify_draft_model("http://example.invalid", "idempotency")
            changed = copy.deepcopy(descriptor)
            next(p for p in changed["presets"] if p["id"] == key)["input"]["retentionMs"] += 1
            with self.subTest(changed=key), patch.object(smoke, "api", side_effect=[changed, *results[:index]]):
                with self.assertRaisesRegex(RuntimeError, f"{key} input differs"):
                    smoke.verify_draft_model("http://example.invalid", "idempotency")
            wrong = copy.deepcopy(results[index])
            wrong["outcomes"][0]["postState"]["publishedUnits"] += 1
            with self.subTest(snapshot=key), patch.object(smoke, "api", side_effect=[descriptor, *results[:index], wrong]):
                with self.assertRaisesRegex(RuntimeError, f"{key} full result differs"):
                    smoke.verify_draft_model("http://example.invalid", "idempotency")

    def test_readiness_retries_transient_connection_failures_then_cleans_its_container(self):
        for failure in (ConnectionResetError("starting"), TimeoutError("starting"), URLError("starting")):
            args = argparse.Namespace(jar=None, image="hld-test-image", port=free_port())
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as folder, patch.object(
                smoke.subprocess, "run", return_value=subprocess.CompletedProcess([], 0, "true\n", "")
            ) as run, patch.object(smoke, "api", side_effect=[
                failure, {"status": "ready", "service": "hld-with-ui"}
            ]) as api, patch.object(smoke.time, "sleep"), patch.object(smoke, "stop_container") as stop:
                with smoke.runtime(args, Path(folder), io.StringIO()) as base:
                    self.assertEqual(base, f"http://127.0.0.1:{args.port}")
                self.assertEqual(api.call_count, 2)
                launch = run.call_args_list[0].args[0]
                name = launch[launch.index("--name") + 1]
                self.assertEqual(stop.call_args.args[0], name)
                self.assertEqual(len(run.call_args_list), 3)  # Launch, two alive checks.

    def test_readiness_rejects_an_unexpected_health_identity_and_cleans_its_container(self):
        args = argparse.Namespace(jar=None, image="hld-test-image", port=free_port())
        with tempfile.TemporaryDirectory() as folder, patch.object(
            smoke.subprocess, "run", return_value=subprocess.CompletedProcess([], 0, "true\n", "")
        ) as run, patch.object(smoke, "api", return_value={"status": "ready", "service": "other"}) as api, patch.object(
            smoke, "stop_container"
        ) as stop:
            with self.assertRaisesRegex(RuntimeError, "Health identity differs"):
                with smoke.runtime(args, Path(folder), io.StringIO()):
                    self.fail("An unexpected service must never pass readiness")
            self.assertEqual(api.call_count, 1)
            launch = run.call_args_list[0].args[0]
            self.assertEqual(stop.call_args.args[0], launch[launch.index("--name") + 1])

    def test_closed_server_connections_do_not_block_a_subsequent_launch(self):
        with socket.socket() as listener:
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            port = listener.getsockname()[1]
            with socket.create_connection(("127.0.0.1", port), timeout=2) as client:
                connection, _ = listener.accept()
                with connection:
                    connection.shutdown(socket.SHUT_WR)  # Server actively closes first.
                    self.assertEqual(client.recv(1), b"")
        # No listening owner remains, although the server-side TCP tuple can be TIME_WAIT.
        smoke.check_port_available(port)

    def test_failed_log_collection_still_removes_only_the_owned_container(self):
        name = "hld-runtime-owned-test"
        for failure in [subprocess.TimeoutExpired(["docker", "logs", name], 10), OSError("log failure")]:
            with self.subTest(failure=failure), patch.object(smoke.subprocess, "run", side_effect=[
                failure, subprocess.CompletedProcess(["docker", "rm", "--force", name], 0, "", "")
            ]) as run, patch("sys.stderr", new_callable=io.StringIO):
                smoke.stop_container(name, io.StringIO())
                self.assertEqual(run.call_args_list[1].args[0], ["docker", "rm", "--force", name])

    def test_occupied_port_fails_without_disturbing_its_owner(self):
        for reuse in (0, 1):
            with self.subTest(reuse=reuse), socket.socket() as listener:
                listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, reuse)
                listener.bind(("127.0.0.1", 0))
                listener.listen()
                port = listener.getsockname()[1]
                result = subprocess.run(
                    [sys.executable, str(SMOKE), "--jar", str(JAR), "--port", str(port)],
                    capture_output=True, text=True, timeout=15,
                )
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Address already in use", result.stderr)
                self.assertNotIn("PASS", result.stdout)
                # The unrelated listener still accepts connections after the rejected launch.
                with socket.create_connection(("127.0.0.1", port), timeout=2):
                    connection, _ = listener.accept()
                    connection.close()

    def test_a_healthy_but_mismatched_artifact_fails_and_releases_its_port(self):
        self.assertTrue(JAR.is_file(), "Package the Java backend before running integration checks")
        with tempfile.TemporaryDirectory(prefix="hld-wrong-artifact-") as temporary:
            wrong = Path(temporary) / "old.jar"
            resource = "BOOT-INF/classes/content/catalog.json"
            with zipfile.ZipFile(JAR) as original, zipfile.ZipFile(wrong, "w") as mutated:
                self.assertIn(resource, original.namelist())
                for info in original.infolist():
                    data = original.read(info.filename)
                    if info.filename == resource:
                        entries = json.loads(data)
                        # A valid different version lets startup succeed, then fails real content comparison.
                        entries[0]["contentVersion"] = "9.9.9"
                        data = json.dumps(entries).encode("utf-8")
                    mutated.writestr(info, data)  # Preserve stored nested jars for the Boot loader.
            port = free_port()
            result = subprocess.run(
                [sys.executable, str(SMOKE), "--jar", str(wrong), "--port", str(port)],
                capture_output=True, text=True, timeout=90,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Old topic: request-flow", result.stderr)
            self.assertNotIn("PASS runtime cleanup", result.stdout)
            with socket.socket() as probe:
                self.assertNotEqual(probe.connect_ex(("127.0.0.1", port)), 0)


if __name__ == "__main__":
    unittest.main()
