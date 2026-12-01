from __future__ import annotations

import json
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock
from urllib import error, request

from pstack_orchestrator.config import OrchestratorConfig
from pstack_orchestrator.decision_log import DecisionLog, sanitize_cell
from pstack_orchestrator.orchestrator import PstackOrchestrator
from pstack_orchestrator.origin_bridge import OriginBridge
from pstack_orchestrator.webhook_server import (
    build_prompt_for_event,
    create_webhook_server,
    load_sender_key,
    validate_payload,
    verify_request_key,
)


class DecisionLogTests(unittest.TestCase):
    def test_sanitize_prevents_formula_injection_and_tabs(self) -> None:
        self.assertEqual(sanitize_cell("=SUM(A1:A2)"), "'=SUM(A1:A2)")
        self.assertEqual(sanitize_cell("+cmd\tfoo\nbar"), "'+cmd foo bar")
        self.assertEqual(sanitize_cell("normal text"), "normal text")

    def test_append_and_start_run(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            log = DecisionLog(Path(tmp) / "decisions.tsv")
            r1 = log.start_run("run-1", "initial run")
            self.assertEqual(r1.phase, "start")
            log.append("verify", "ran tests", "prove it works", "pytest", "PASS")
            r2 = log.start_run("run-2", "pickup run")
            self.assertIn("prior rows", r2.why)
            rows = log.read_rows()
            self.assertEqual(len(rows), 3)
            self.assertEqual(rows[1].result, "PASS")


class ConfigAndBridgeTests(unittest.TestCase):
    @staticmethod
    def _init_git_repo(path: Path, remote_url: str) -> None:
        subprocess.run(["git", "init", "-q"], cwd=str(path), check=True)
        subprocess.run(["git", "remote", "add", "origin", remote_url], cwd=str(path), check=True)

    def test_loads_pstack_system_instructions_with_github_workspace(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            self._init_git_repo(workspace, "https://github.com/arboris-digital/pstack-antigravity.git")
            cfg = OrchestratorConfig(
                workspace=workspace,
                plugin_root=repo_root / "pstack-antigravity",
            )
            instructions = cfg.load_system_instructions(playbook="shipping")
        self.assertIn("pstack in Google Antigravity", instructions)
        self.assertIn("Active Playbook: shipping", instructions)
        self.assertIn("- Active forge: GitHub (gh)", instructions)
        self.assertNotIn("- Active forge: Cursor Origin (origin CLI)", instructions)

    def test_loads_pstack_system_instructions_with_origin_workspace(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            self._init_git_repo(workspace, "https://origin.cursor.com/arboris-digital/pstack-antigravity.git")
            cfg = OrchestratorConfig(
                workspace=workspace,
                plugin_root=repo_root / "pstack-antigravity",
            )
            instructions = cfg.load_system_instructions(playbook="shipping")
        self.assertIn("pstack in Google Antigravity", instructions)
        self.assertIn("Active Playbook: shipping", instructions)
        self.assertIn("- Active forge: Cursor Origin (origin CLI)", instructions)
        self.assertNotIn("- Active forge: GitHub (gh)", instructions)

    def test_system_instructions_forge_override_and_fallback(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            self._init_git_repo(workspace, "https://origin.cursor.com/org/repo.git")
            forced_gh = OrchestratorConfig(
                workspace=workspace,
                plugin_root=repo_root / "pstack-antigravity",
                forge_override="gh",
            )
            self.assertIn("- Active forge: GitHub (gh)", forced_gh.load_system_instructions())

            with self.assertRaises(ValueError):
                OrchestratorConfig(
                    workspace=workspace,
                    plugin_root=repo_root / "pstack-antigravity",
                    forge_override="gitlab",
                )

        with tempfile.TemporaryDirectory() as tmp:
            cfg = OrchestratorConfig(
                workspace=Path(tmp),
                plugin_root=repo_root / "pstack-antigravity",
            )
            with (
                mock.patch.object(OriginBridge, "find_origin_binary", return_value=None),
                mock.patch.object(OriginBridge, "find_gh_binary", return_value=None),
            ):
                instructions = cfg.load_system_instructions()
            self.assertIn("- Active forge: Auto-detected by git remote (gh / origin)", instructions)

    def test_doctor_and_remote_kickoff(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        cfg = OrchestratorConfig(
            workspace=repo_root,
            plugin_root=repo_root / "pstack-antigravity",
        )
        orch = PstackOrchestrator(cfg)
        doc = orch.doctor()
        self.assertTrue(doc["pluginManifestExists"])
        self.assertIn("isGitHubRemote", doc["forge"])
        kickoff = orch.build_remote_kickoff("main", "Fix flaky auth test", verify_cmd="pytest")
        first_line = kickoff.splitlines()[0]
        self.assertEqual(
            first_line,
            "Read .agents/plugins/pstack/skills/poteto-mode/worker.md before anything else.",
        )
        self.assertNotIn(str(repo_root), first_line)
        self.assertIn("GitHub", kickoff)
        self.assertIn("origin auth login", kickoff)
        self.assertIn("pytest", kickoff)

        custom_kickoff = orch.build_remote_kickoff(
            "main",
            "Fix flaky auth test",
            worker_path="/opt/pstack/skills/poteto-mode/worker.md",
        )
        self.assertEqual(
            custom_kickoff.splitlines()[0],
            "Read /opt/pstack/skills/poteto-mode/worker.md before anything else.",
        )

    def test_origin_bridge_detect_does_not_crash_outside_git_repo(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bridge = OriginBridge(Path(tmp))
            status = bridge.detect()
            self.assertFalse(status.is_origin_remote)
            self.assertFalse(status.is_github_remote)

    def test_detect_routes_github_remote_to_gh_even_with_authenticated_origin_cli(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bridge = OriginBridge(Path(tmp))
            ok_proc = subprocess.CompletedProcess(args=["origin", "auth", "status"], returncode=0, stdout="", stderr="")
            with (
                mock.patch.object(OriginBridge, "find_origin_binary", return_value="/usr/local/bin/origin"),
                mock.patch.object(OriginBridge, "find_gh_binary", return_value="/usr/local/bin/gh"),
                mock.patch.object(bridge, "git_remote_url", return_value="https://github.com/org/repo.git"),
                mock.patch.object(bridge, "_run", return_value=ok_proc),
            ):
                status = bridge.detect()
            self.assertEqual(status.forge, "gh")
            self.assertTrue(status.is_github_remote)
            self.assertFalse(status.is_origin_remote)
            self.assertTrue(status.authenticated)

    def test_detect_routes_origin_remote_to_origin(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bridge = OriginBridge(Path(tmp))
            ok_proc = subprocess.CompletedProcess(args=["origin", "auth", "status"], returncode=0, stdout="", stderr="")
            with (
                mock.patch.object(OriginBridge, "find_origin_binary", return_value="/usr/local/bin/origin"),
                mock.patch.object(OriginBridge, "find_gh_binary", return_value="/usr/local/bin/gh"),
                mock.patch.object(bridge, "git_remote_url", return_value="https://origin.cursor.com/org/repo.git"),
                mock.patch.object(bridge, "_run", return_value=ok_proc),
            ):
                status = bridge.detect()
            self.assertEqual(status.forge, "origin")
            self.assertTrue(status.is_origin_remote)
            self.assertFalse(status.is_github_remote)

    def test_detect_falls_back_to_gh_when_origin_binary_missing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bridge = OriginBridge(Path(tmp))
            with (
                mock.patch.object(OriginBridge, "find_origin_binary", return_value=None),
                mock.patch.object(OriginBridge, "find_gh_binary", return_value="/usr/local/bin/gh"),
                mock.patch.object(bridge, "git_remote_url", return_value=""),
            ):
                status = bridge.detect()
            self.assertEqual(status.forge, "gh")
            self.assertIsNone(status.origin_binary)
            self.assertFalse(status.is_origin_remote)
            self.assertFalse(status.is_github_remote)


class WebhookServerTests(unittest.TestCase):
    def test_validate_payload_allowlist(self) -> None:
        self.assertEqual(validate_payload(b'{"action":"ping"}')["action"], "ping")
        with self.assertRaises(ValueError):
            validate_payload(b'{"action":"shell_exec"}')

    def test_build_prompt_wraps_untrusted_data(self) -> None:
        prompt, playbook = build_prompt_for_event({"action": "babysit", "pr": 42}, "deadbeef")
        self.assertEqual(playbook, "babysit")
        self.assertIn("UNTRUSTED DATA", prompt)
        self.assertIn("deadbeef", prompt)

    def test_verify_request_key_headers(self) -> None:
        key = "super-secret-sender-key-123456"
        self.assertTrue(verify_request_key({"Authorization": f"Bearer {key}"}, key))
        self.assertTrue(verify_request_key({"X-Automation-Key": key}, key))
        self.assertFalse(verify_request_key({"Authorization": "Bearer wrong"}, key))
        self.assertFalse(verify_request_key({}, key))

    def test_http_auth_ping_and_dispatch(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            key_file = tmp_path / "sender.key"
            key_file.write_text("super-secret-sender-key-123456\n", encoding="utf-8")
            key = load_sender_key(key_file)

            dispatched: list[tuple[dict, str]] = []
            done = threading.Event()

            def fake_dispatch(payload: dict, digest: str) -> None:
                dispatched.append((payload, digest))
                done.set()

            repo_root = Path(__file__).resolve().parents[2]
            cfg = OrchestratorConfig(
                workspace=tmp_path,
                plugin_root=repo_root / "pstack-antigravity",
            )
            try:
                server = create_webhook_server(
                    host="127.0.0.1",
                    port=0,
                    expected_key=key,
                    orchestrator_config=cfg,
                    queue_file=tmp_path / "failed.jsonl",
                    dispatcher=fake_dispatch,
                )
            except PermissionError as exc:
                self.skipTest(f"Loopback socket bind blocked by sandbox: {exc}")
            port = server.server_address[1]
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                req = request.Request(
                    f"http://127.0.0.1:{port}/webhook",
                    data=b'{"action":"ping"}',
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                try:
                    with self.assertRaises(error.HTTPError) as ctx:
                        request.urlopen(req)
                    self.assertEqual(ctx.exception.code, 401)
                except error.URLError as exc:
                    if isinstance(exc.reason, PermissionError):
                        self.skipTest(f"Loopback socket connect blocked by sandbox: {exc}")
                    raise

                req = request.Request(
                    f"http://127.0.0.1:{port}/webhook",
                    data=b'{"action":"ping"}',
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {key}",
                    },
                    method="POST",
                )
                with request.urlopen(req) as resp:
                    self.assertEqual(resp.status, 200)
                    body = json.loads(resp.read().decode("utf-8"))
                    self.assertEqual(body["action"], "ping")

                req = request.Request(
                    f"http://127.0.0.1:{port}/webhook",
                    data=b'{"action":"babysit","pr":7}',
                    headers={
                        "Content-Type": "application/json",
                        "X-Automation-Key": key,
                    },
                    method="POST",
                )
                with request.urlopen(req) as resp:
                    self.assertEqual(resp.status, 200)
                self.assertTrue(done.wait(timeout=2.0))
                self.assertEqual(dispatched[0][0]["pr"], 7)
            finally:
                server.shutdown()
                server.server_close()


if __name__ == "__main__":
    unittest.main()
