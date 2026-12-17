from __future__ import annotations

import asyncio
import contextlib
import enum
import importlib.metadata
import io
import json
import os
import subprocess
import sys
import tempfile
import threading
import types
import unittest
from pathlib import Path
from typing import Any, Callable, Iterator, Optional
from unittest import mock
from urllib import error, request

from pstack_orchestrator import cli
from pstack_orchestrator.config import DEFAULT_SDK_MODEL, OrchestratorConfig
from pstack_orchestrator.decision_log import DecisionLog, sanitize_cell
from pstack_orchestrator.orchestrator import PstackOrchestrator, run_async
from pstack_orchestrator.origin_bridge import OriginBridge
from pstack_orchestrator.webhook_server import (
    MAX_BODY_BYTES,
    _dispatch_event,
    append_failed_queue,
    build_prompt_for_event,
    create_webhook_server,
    drain_failed_events,
    load_sender_key,
    run_webhook_server,
    validate_payload,
    verify_request_key,
)


@contextlib.contextmanager
def mock_antigravity_sdk(
    *,
    version: Optional[str] = "0.1.24",
    attach_submodules_to_root: bool = True,
    chat_handler: Optional[Callable[[Any, str], list[str]]] = None,
) -> Iterator[types.SimpleNamespace]:
    google_pkg = types.ModuleType("google")
    sdk_mod = types.ModuleType("google.antigravity")
    policy_mod = types.ModuleType("google.antigravity.policy")
    types_mod = types.ModuleType("google.antigravity.types")

    class BuiltinTools(enum.Enum):
        RUN_COMMAND = "run_command"

    class RunCommandConfig:
        def __init__(self, *, enable_sandbox: bool = True) -> None:
            self.enable_sandbox = enable_sandbox

    class CapabilitiesConfig:
        def __init__(self, *, run_command_config: Optional[RunCommandConfig] = None) -> None:
            self.run_command_config = run_command_config or RunCommandConfig()

    class LocalAgentConfig:
        def __init__(self, **kwargs: Any) -> None:
            self.kwargs = kwargs
            for key, val in kwargs.items():
                setattr(self, key, val)

    class AntigravityConnectionError(Exception):
        pass

    class AntigravityExecutionError(Exception):
        pass

    class AntigravityValidationError(Exception):
        def __init__(self, message: str, errors: Optional[list[str]] = None) -> None:
            super().__init__(message)
            self.message = message
            self.errors = errors or []

    class ToolExecutionError(RuntimeError):
        pass

    class AntigravityCancelledError(asyncio.CancelledError):
        pass

    def workspace_only(workspaces: list[str]) -> dict[str, Any]:
        return {"kind": "workspace_only", "workspaces": list(workspaces)}

    def deny(
        tool: str,
        *,
        when: Optional[Callable[[dict[str, Any]], bool]] = None,
        name: Optional[str] = None,
        reason: Optional[str] = None,
    ) -> dict[str, Any]:
        return {
            "kind": "deny",
            "tool": tool,
            "when": when,
            "name": name,
            "reason": reason,
        }

    def allow_all() -> dict[str, Any]:
        return {"kind": "allow_all"}

    class _StreamResponse:
        def __init__(self, tokens: list[str]) -> None:
            self._tokens = list(tokens)

        def __aiter__(self) -> Iterator[str]:
            return self._aiter()

        async def _aiter(self) -> Any:
            for token in self._tokens:
                yield token

    created_configs: list[LocalAgentConfig] = []
    prompts_seen: list[str] = []

    class Agent:
        def __init__(self, config: LocalAgentConfig) -> None:
            self.config = config
            created_configs.append(config)

        async def __aenter__(self) -> Agent:
            return self

        async def __aexit__(self, exc_type: Any, exc: Any, tb: Any) -> bool:
            return False

        async def chat(self, prompt: str) -> _StreamResponse:
            prompts_seen.append(prompt)
            if chat_handler is not None:
                tokens = chat_handler(self.config, prompt)
            else:
                tokens = ["ok"]
            return _StreamResponse(tokens)

    types_mod.BuiltinTools = BuiltinTools
    types_mod.RunCommandConfig = RunCommandConfig
    types_mod.AntigravityConnectionError = AntigravityConnectionError
    types_mod.AntigravityExecutionError = AntigravityExecutionError
    types_mod.AntigravityValidationError = AntigravityValidationError
    types_mod.ToolExecutionError = ToolExecutionError
    types_mod.AntigravityCancelledError = AntigravityCancelledError

    policy_mod.workspace_only = workspace_only
    policy_mod.deny = deny
    policy_mod.allow_all = allow_all

    if version is not None:
        sdk_mod.__version__ = version
    sdk_mod.__file__ = "/mock/site-packages/google/antigravity/__init__.py"
    sdk_mod.CapabilitiesConfig = CapabilitiesConfig
    sdk_mod.LocalAgentConfig = LocalAgentConfig
    sdk_mod.ToolExecutionError = ToolExecutionError
    sdk_mod.Agent = Agent
    if attach_submodules_to_root:
        sdk_mod.policy = policy_mod
        sdk_mod.types = types_mod

    google_pkg.antigravity = sdk_mod

    patched = {
        "google": google_pkg,
        "google.antigravity": sdk_mod,
        "google.antigravity.policy": policy_mod,
        "google.antigravity.types": types_mod,
    }
    with mock.patch.dict(sys.modules, patched):
        yield types.SimpleNamespace(
            sdk=sdk_mod,
            policy=policy_mod,
            types=types_mod,
            created_configs=created_configs,
            prompts_seen=prompts_seen,
        )


class _SpyBufferedSocket:
    def __init__(self, raw_request: bytes) -> None:
        self._input = io.BytesIO(raw_request)
        self.output = io.BytesIO()
        self.read_mock = mock.Mock(side_effect=self._input.read)

    def makefile(self, mode: str, *args: Any, **kwargs: Any) -> Any:
        if "r" in mode:
            return types.SimpleNamespace(
                readline=self._input.readline,
                read=self.read_mock,
                close=lambda: None,
            )
        return _NonClosingBytesIO(self.output)

    def sendall(self, data: bytes) -> None:
        self.output.write(data)

    def close(self) -> None:
        return


class _NonClosingBytesIO:
    def __init__(self, target: io.BytesIO) -> None:
        self._target = target

    def write(self, data: bytes) -> int:
        return self._target.write(data)

    def flush(self) -> None:
        return

    def close(self) -> None:
        return


def _drive_handler(
    handler_cls: Any,
    raw_http_request: bytes,
) -> tuple[int, dict[str, Any], mock.Mock]:
    sock = _SpyBufferedSocket(raw_http_request)
    dummy_server = types.SimpleNamespace(server_name="localhost", server_port=8787)
    handler_cls(sock, ("127.0.0.1", 54321), dummy_server)
    raw_response = sock.output.getvalue().decode("utf-8")
    head, _, body = raw_response.partition("\r\n\r\n")
    status_line = head.splitlines()[0]
    status_code = int(status_line.split()[1])
    parsed_body = json.loads(body) if body else {}
    return status_code, parsed_body, sock.read_mock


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

    def test_list_my_prs_uses_mine_for_origin_and_author_me_for_gh(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bridge = OriginBridge(Path(tmp))
            seen_cmds: list[list[str]] = []

            def fake_run(cmd: list[str], timeout: int = 15) -> subprocess.CompletedProcess[str]:
                seen_cmds.append(list(cmd))
                if cmd[1:3] == ["auth", "status"]:
                    return subprocess.CompletedProcess(args=cmd, returncode=0, stdout="ok", stderr="")
                if os.path.basename(cmd[0]) == "origin" and cmd[1:3] == ["pr", "list"]:
                    return subprocess.CompletedProcess(
                        args=cmd,
                        returncode=0,
                        stdout=json.dumps([{"number": 4, "status": "merged", "headRef": "fix/origin"}]),
                        stderr="",
                    )
                if os.path.basename(cmd[0]) == "gh" and cmd[1:3] == ["pr", "list"]:
                    return subprocess.CompletedProcess(
                        args=cmd,
                        returncode=0,
                        stdout=json.dumps([{"number": 9, "state": "OPEN", "headRefName": "feat/gh"}]),
                        stderr="",
                    )
                raise AssertionError(f"Unexpected command: {cmd}")

            with (
                mock.patch.object(OriginBridge, "find_origin_binary", return_value="/usr/local/bin/origin"),
                mock.patch.object(OriginBridge, "find_gh_binary", return_value="/usr/local/bin/gh"),
                mock.patch.object(bridge, "git_remote_url", return_value="https://origin.cursor.com/org/repo.git"),
                mock.patch.object(bridge, "_run", side_effect=fake_run),
            ):
                origin_prs = bridge.list_my_prs()

            self.assertEqual(origin_prs, [{"number": 4, "state": "merged", "head": "fix/origin"}])
            origin_list_cmds = [c for c in seen_cmds if os.path.basename(c[0]) == "origin" and c[1:3] == ["pr", "list"]]
            self.assertEqual(len(origin_list_cmds), 1)
            self.assertIn("--mine", origin_list_cmds[0])
            self.assertNotIn("--author", origin_list_cmds[0])

            seen_cmds.clear()
            with (
                mock.patch.object(OriginBridge, "find_origin_binary", return_value="/usr/local/bin/origin"),
                mock.patch.object(OriginBridge, "find_gh_binary", return_value="/usr/local/bin/gh"),
                mock.patch.object(bridge, "git_remote_url", return_value="https://github.com/org/repo.git"),
                mock.patch.object(bridge, "_run", side_effect=fake_run),
            ):
                gh_prs = bridge.list_my_prs()

            self.assertEqual(gh_prs, [{"number": 9, "state": "open", "head": "feat/gh"}])
            gh_list_cmds = [c for c in seen_cmds if os.path.basename(c[0]) == "gh" and c[1:3] == ["pr", "list"]]
            self.assertEqual(len(gh_list_cmds), 1)
            self.assertIn("--author", gh_list_cmds[0])
            self.assertNotIn("--mine", gh_list_cmds[0])


class SDKContractTests(unittest.TestCase):
    def test_resolve_sdk_model_rejects_cli_tiers_and_non_gemini_slugs(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            for forbidden in ("inherit", "pro", "flash", "flash_lite", "claude-opus-5-5-high"):
                with self.assertRaises(ValueError):
                    OrchestratorConfig(
                        workspace=tmp_path,
                        plugin_root=repo_root / "pstack-antigravity",
                        model=forbidden,
                    )

            explicit = OrchestratorConfig(
                workspace=tmp_path,
                plugin_root=repo_root / "pstack-antigravity",
                model="gemini-4-neon-xhigh",
            )
            self.assertEqual(explicit.resolve_sdk_model(), "gemini-4-neon-xhigh")

            missing_cfg = OrchestratorConfig(
                workspace=tmp_path,
                plugin_root=repo_root / "pstack-antigravity",
                models_config_path=tmp_path / "does-not-exist.json",
            )
            self.assertEqual(missing_cfg.resolve_sdk_model(), DEFAULT_SDK_MODEL)

            xdg_dir = tmp_path / "xdg"
            models_file = xdg_dir / "pstack" / "antigravity-models.json"
            models_file.parent.mkdir(parents=True, exist_ok=True)
            models_file.write_text(
                json.dumps(
                    {
                        "budget": "small",
                        "agents": {"poteto-agent": "inherit", "pstack-orchestrator": "pro"},
                        "swarmPanels": {
                            "swarm workers": ["claude-opus-5-5-high", "pro"],
                            "arena runners": ["inherit", "claude-opus-5-5-high", "gemini-4-neon-xhigh"],
                        },
                    }
                ),
                encoding="utf-8",
            )
            with mock.patch.dict(os.environ, {"XDG_CONFIG_HOME": str(xdg_dir)}, clear=False):
                xdg_cfg = OrchestratorConfig(
                    workspace=tmp_path,
                    plugin_root=repo_root / "pstack-antigravity",
                )
            self.assertEqual(xdg_cfg.resolve_sdk_model(), "gemini-4-neon-xhigh")

            for budget, expected in (
                ("large", "gemini-4-carbon-high"),
                ("medium", "gemini-4-hydrogen-high"),
                ("small", "gemini-4-hydrogen"),
            ):
                models_file.write_text(
                    json.dumps(
                        {
                            "budget": budget,
                            "swarmPanels": {
                                "swarm workers": "pro",
                                "arena runners": ["inherit", "pro", "flash"],
                            },
                        }
                    ),
                    encoding="utf-8",
                )
                budget_cfg = OrchestratorConfig(
                    workspace=tmp_path,
                    plugin_root=repo_root / "pstack-antigravity",
                    models_config_path=models_file,
                )
                self.assertEqual(budget_cfg.resolve_sdk_model(), expected)

    def test_build_sdk_config_sandbox_policies_workspaces_and_skills_paths(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        plugin_root = repo_root / "pstack-antigravity"
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            ws_skills = workspace / ".agents" / "skills"
            ws_skills.mkdir(parents=True)

            cfg = OrchestratorConfig(
                workspace=workspace,
                plugin_root=plugin_root,
                models_config_path=workspace / "missing.json",
                enable_sandbox=True,
                vertex=True,
                gcp_project="demo-proj",
                gcp_location="us-central1",
            )
            orch = PstackOrchestrator(cfg)

            with mock_antigravity_sdk(attach_submodules_to_root=False):
                sdk_cfg = orch._build_sdk_config(playbook="bug-fix")

            self.assertEqual(sdk_cfg.workspaces, [str(workspace)])
            self.assertEqual(
                sdk_cfg.skills_paths,
                [str(plugin_root / "skills"), str(ws_skills)],
            )
            self.assertEqual(sdk_cfg.model, "gemini-4-hydrogen")
            self.assertTrue(sdk_cfg.capabilities.run_command_config.enable_sandbox)
            self.assertTrue(sdk_cfg.vertex)
            self.assertEqual(sdk_cfg.project, "demo-proj")
            self.assertEqual(sdk_cfg.location, "us-central1")

            self.assertEqual(len(sdk_cfg.policies), 3)
            self.assertEqual(
                sdk_cfg.policies[0],
                {"kind": "workspace_only", "workspaces": [str(workspace)]},
            )
            deny_policy = sdk_cfg.policies[1]
            self.assertEqual(deny_policy["kind"], "deny")
            self.assertEqual(deny_policy["tool"], "run_command")
            self.assertEqual(deny_policy["name"], "block-sandbox-bypass")
            self.assertTrue(deny_policy["when"]({"BypassSandbox": True}))
            self.assertFalse(deny_policy["when"]({"BypassSandbox": False}))
            self.assertFalse(deny_policy["when"]({}))
            self.assertEqual(sdk_cfg.policies[2], {"kind": "allow_all"})

            unsandboxed_cfg = OrchestratorConfig(
                workspace=workspace,
                plugin_root=plugin_root,
                models_config_path=workspace / "missing.json",
                enable_sandbox=False,
            )
            unsandboxed_orch = PstackOrchestrator(unsandboxed_cfg)
            with mock_antigravity_sdk():
                no_sandbox_sdk_cfg = unsandboxed_orch._build_sdk_config()

            self.assertFalse(no_sandbox_sdk_cfg.capabilities.run_command_config.enable_sandbox)
            self.assertEqual(
                no_sandbox_sdk_cfg.policies,
                [
                    {"kind": "workspace_only", "workspaces": [str(workspace)]},
                    {"kind": "allow_all"},
                ],
            )

    def test_doctor_reports_sdk_version_auth_permutations_model_and_skills(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        plugin_root = repo_root / "pstack-antigravity"
        clean_env = {
            k: v
            for k, v in os.environ.items()
            if k
            not in {
                "GEMINI_API_KEY",
                "GOOGLE_GENAI_USE_VERTEXAI",
                "GOOGLE_GENAI_USE_ENTERPRISE",
                "GOOGLE_CLOUD_PROJECT",
                "GOOGLE_CLOUD_LOCATION",
            }
        }

        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            cfg = OrchestratorConfig(
                workspace=workspace,
                plugin_root=plugin_root,
                models_config_path=workspace / "missing.json",
            )
            orch = PstackOrchestrator(cfg)

            with (
                mock.patch.dict(os.environ, clean_env, clear=True),
                mock.patch(
                    "importlib.import_module",
                    side_effect=ModuleNotFoundError("No module named 'google.antigravity'"),
                ),
            ):
                doc_no_sdk = orch.doctor()
                self.assertFalse(doc_no_sdk["sdkInstalled"])
                self.assertIsNone(doc_no_sdk["sdk_version"])
                self.assertEqual(doc_no_sdk["minimum_sdk_version"], "0.1.24")
                self.assertFalse(doc_no_sdk["auth_ready"])
                self.assertEqual(doc_no_sdk["sdk_model"], "gemini-4-hydrogen")
                self.assertEqual(doc_no_sdk["skills_paths"], [str(plugin_root / "skills")])

            with mock_antigravity_sdk(version="0.1.24"):
                with mock.patch.dict(
                    os.environ,
                    {**clean_env, "GEMINI_API_KEY": "gem-key-123"},
                    clear=True,
                ):
                    doc_gem = orch.doctor()
                    self.assertEqual(doc_gem["sdk_version"], "0.1.24")
                    self.assertTrue(doc_gem["auth_ready"])
                    self.assertEqual(doc_gem["auth"]["mode"], "gemini_api")

                with mock.patch.dict(
                    os.environ,
                    {**clean_env, "GOOGLE_GENAI_USE_VERTEXAI": "true", "GOOGLE_CLOUD_PROJECT": "proj-only"},
                    clear=True,
                ):
                    doc_vertex_incomplete = orch.doctor()
                    self.assertTrue(doc_vertex_incomplete["auth"]["vertex"])
                    self.assertFalse(doc_vertex_incomplete["auth_ready"])

                with mock.patch.dict(
                    os.environ,
                    {
                        **clean_env,
                        "GOOGLE_GENAI_USE_VERTEXAI": "1",
                        "GOOGLE_CLOUD_PROJECT": "proj-1",
                        "GOOGLE_CLOUD_LOCATION": "us-central1",
                    },
                    clear=True,
                ):
                    doc_vertex_ready = orch.doctor()
                    self.assertTrue(doc_vertex_ready["auth_ready"])
                    self.assertEqual(doc_vertex_ready["auth"]["project"], "proj-1")
                    self.assertEqual(doc_vertex_ready["auth"]["location"], "us-central1")

                with mock.patch.dict(
                    os.environ,
                    {
                        **clean_env,
                        "GOOGLE_GENAI_USE_ENTERPRISE": "true",
                        "GEMINI_API_KEY": "vertex-express-key",
                    },
                    clear=True,
                ):
                    doc_enterprise_express = orch.doctor()
                    self.assertTrue(doc_enterprise_express["auth"]["vertex"])
                    self.assertTrue(doc_enterprise_express["auth_ready"])

    def test_doctor_falls_back_to_importlib_metadata_when_dunder_version_absent(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            orch = PstackOrchestrator(
                OrchestratorConfig(
                    workspace=workspace,
                    plugin_root=repo_root / "pstack-antigravity",
                    models_config_path=workspace / "missing.json",
                )
            )

            with (
                mock_antigravity_sdk(version=None) as env,
                mock.patch("importlib.metadata.version", return_value="0.1.24") as meta_version,
            ):
                self.assertFalse(hasattr(env.sdk, "__version__"))
                doc_meta = orch.doctor()
                self.assertTrue(doc_meta["sdkInstalled"])
                self.assertEqual(doc_meta["sdk_version"], "0.1.24")
                meta_version.assert_called_once_with("google-antigravity")

            with (
                mock_antigravity_sdk(version=None),
                mock.patch(
                    "importlib.metadata.version",
                    side_effect=importlib.metadata.PackageNotFoundError("google-antigravity"),
                ),
            ):
                doc_pkg_missing = orch.doctor()
                self.assertTrue(doc_pkg_missing["sdkInstalled"])
                self.assertIsNone(doc_pkg_missing["sdk_version"])

            with (
                mock_antigravity_sdk(version="0.2.0"),
                mock.patch(
                    "importlib.metadata.version",
                    side_effect=importlib.metadata.PackageNotFoundError("google-antigravity"),
                ) as unused_meta,
            ):
                doc_dunder = orch.doctor()
                self.assertEqual(doc_dunder["sdk_version"], "0.2.0")
                unused_meta.assert_not_called()

    def test_run_task_and_autopilot_log_sdk_and_cancelled_errors(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            cfg = OrchestratorConfig(
                workspace=workspace,
                plugin_root=repo_root / "pstack-antigravity",
                models_config_path=workspace / "missing.json",
            )
            orch = PstackOrchestrator(cfg)

            cancel_holder: dict[str, Any] = {}

            def cancel_chat(_cfg: Any, _prompt: str) -> list[str]:
                raise cancel_holder["types"].AntigravityCancelledError("turn cancelled")

            with mock_antigravity_sdk(chat_handler=cancel_chat) as cancel_env:
                cancel_holder["types"] = cancel_env.types
                with self.assertRaises(cancel_env.types.AntigravityCancelledError):
                    run_async(orch.run_task("test cancel", stream_stdout=False))

            rows = orch.log.read_rows()
            self.assertEqual(rows[-1].phase, "cancelled")
            self.assertIn("AntigravityCancelledError", rows[-1].why)

            attempts = 0

            with tempfile.TemporaryDirectory() as tmp2:
                ws2 = Path(tmp2)
                orch2 = PstackOrchestrator(
                    OrchestratorConfig(
                        workspace=ws2,
                        plugin_root=repo_root / "pstack-antigravity",
                        models_config_path=ws2 / "missing.json",
                    )
                )
                holder: dict[str, Any] = {}

                def flaky_chat(_cfg: Any, _prompt: str) -> list[str]:
                    nonlocal attempts
                    attempts += 1
                    if attempts == 1:
                        raise holder["env"].types.AntigravityConnectionError("transient reset")
                    return ["fixed"]

                with mock_antigravity_sdk(chat_handler=flaky_chat) as flaky_env:
                    holder["env"] = flaky_env
                    res = asyncio.run(
                        orch2.run_autopilot_loop(
                            goal="pass check",
                            verify_cmd="true",
                            max_iterations=3,
                        )
                    )
                self.assertTrue(res.verified)
                loop_rows = orch2.log.read_rows()
                self.assertEqual([r.result for r in loop_rows], ["open", "ERROR", "PASS"])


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

    def test_content_length_boundary_rejects_before_reading_body(self) -> None:
        key = "super-secret-sender-key-123456"
        repo_root = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            cfg = OrchestratorConfig(
                workspace=tmp_path,
                plugin_root=repo_root / "pstack-antigravity",
                models_config_path=tmp_path / "missing.json",
            )
            with mock.patch.multiple(
                "pstack_orchestrator.webhook_server.ThreadingHTTPServer",
                server_bind=lambda self: None,
                server_activate=lambda self: None,
            ):
                server = create_webhook_server(
                    host="127.0.0.1",
                    port=0,
                    expected_key=key,
                    orchestrator_config=cfg,
                    queue_file=tmp_path / "failed.jsonl",
                )
            try:
                handler_cls = server.RequestHandlerClass

                raw_malformed = (
                    f"POST /webhook HTTP/1.1\r\n"
                    f"Host: localhost\r\n"
                    f"Authorization: Bearer {key}\r\n"
                    f"Content-Length: abc\r\n\r\n"
                    f'{{"action":"ping"}}'
                ).encode("utf-8")
                status, body, read_spy = _drive_handler(handler_cls, raw_malformed)
                self.assertEqual(status, 400)
                self.assertEqual(body["error"], "invalid_content_length")
                read_spy.assert_not_called()

                raw_negative = (
                    f"POST /webhook HTTP/1.1\r\n"
                    f"Host: localhost\r\n"
                    f"Authorization: Bearer {key}\r\n"
                    f"Content-Length: -5\r\n\r\n"
                    f'{{"action":"ping"}}'
                ).encode("utf-8")
                status, body, read_spy = _drive_handler(handler_cls, raw_negative)
                self.assertEqual(status, 400)
                self.assertEqual(body["error"], "invalid_content_length")
                read_spy.assert_not_called()

                oversized_len = MAX_BODY_BYTES + 1
                raw_oversized = (
                    f"POST /webhook HTTP/1.1\r\n"
                    f"Host: localhost\r\n"
                    f"Authorization: Bearer {key}\r\n"
                    f"Content-Length: {oversized_len}\r\n\r\n"
                    f"x"
                ).encode("utf-8")
                status, body, read_spy = _drive_handler(handler_cls, raw_oversized)
                self.assertEqual(status, 413)
                self.assertEqual(body["error"], "payload_too_large")
                read_spy.assert_not_called()

                valid_payload = b'{"action":"ping"}'
                raw_valid = (
                    f"POST /webhook HTTP/1.1\r\n"
                    f"Host: localhost\r\n"
                    f"Authorization: Bearer {key}\r\n"
                    f"Content-Length: {len(valid_payload)}\r\n\r\n"
                ).encode("utf-8") + valid_payload
                status, body, read_spy = _drive_handler(handler_cls, raw_valid)
                self.assertEqual(status, 200)
                self.assertEqual(body["action"], "ping")
                read_spy.assert_called_once_with(len(valid_payload))
            finally:
                server.server_close()

    def test_sdk_runtime_and_cancelled_failures_queue_and_drain_idempotently(self) -> None:
        repo_root = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            queue_file = tmp_path / "failed-events.jsonl"
            cfg = OrchestratorConfig(
                workspace=tmp_path,
                plugin_root=repo_root / "pstack-antigravity",
                models_config_path=tmp_path / "missing.json",
            )
            orch = PstackOrchestrator(cfg)

            failure_factories = [
                ("babysit", lambda t: t.AntigravityExecutionError("exec boom")),
                ("verify", lambda t: t.AntigravityConnectionError("conn dropped")),
                ("ketchup", lambda t: t.AntigravityValidationError("bad args", errors=["model"])),
                ("run_playbook", lambda t: t.AntigravityCancelledError("worker cancelled")),
            ]

            for idx, (action, make_err) in enumerate(failure_factories):
                holder: dict[str, Any] = {}

                def fail_once(_cfg: Any, _prompt: str) -> list[str]:
                    raise make_err(holder["types"])

                with mock_antigravity_sdk(chat_handler=fail_once) as env:
                    holder["types"] = env.types
                    self.assertTrue(issubclass(env.types.AntigravityCancelledError, BaseException))
                    self.assertFalse(issubclass(env.types.AntigravityCancelledError, Exception))
                    ok = _dispatch_event(orch, {"action": action, "seq": idx}, f"digest-{idx}", queue_file)
                    self.assertFalse(ok)

            queued_records = [
                json.loads(line)
                for line in queue_file.read_text(encoding="utf-8").splitlines()
                if line.strip()
            ]
            self.assertEqual(len(queued_records), 4)
            self.assertEqual(
                [rec["error_type"] for rec in queued_records],
                [
                    "AntigravityExecutionError",
                    "AntigravityConnectionError",
                    "AntigravityValidationError",
                    "AntigravityCancelledError",
                ],
            )
            self.assertEqual([rec["action"] for rec in queued_records], ["babysit", "verify", "ketchup", "run_playbook"])
            self.assertIn("errors=['model']", queued_records[2]["error"])

            holder2: dict[str, Any] = {}

            def fail_verify_only(_cfg: Any, prompt: str) -> list[str]:
                if '"action": "verify"' in prompt:
                    raise holder2["types"].AntigravityConnectionError("still offline")
                return ["recovered"]

            with mock_antigravity_sdk(chat_handler=fail_verify_only) as env2:
                holder2["types"] = env2.types
                first_drain = drain_failed_events(orch, queue_file)

            self.assertEqual(first_drain["replayed"], 4)
            self.assertEqual(first_drain["succeeded"], 3)
            self.assertEqual(first_drain["remaining"], 1)

            remaining_records = [
                json.loads(line)
                for line in queue_file.read_text(encoding="utf-8").splitlines()
                if line.strip()
            ]
            self.assertEqual(len(remaining_records), 1)
            self.assertEqual(remaining_records[0]["action"], "verify")
            self.assertEqual(remaining_records[0]["attempts"], 2)

            with mock_antigravity_sdk() as env3:
                second_drain = drain_failed_events(orch, queue_file)
                self.assertEqual(second_drain, {"replayed": 1, "succeeded": 1, "failed": 0, "remaining": 0})
                self.assertEqual(len(env3.prompts_seen), 1)

                third_drain = drain_failed_events(orch, queue_file)
                self.assertEqual(third_drain, {"replayed": 0, "succeeded": 0, "failed": 0, "remaining": 0})
                self.assertEqual(len(env3.prompts_seen), 1)

            self.assertEqual(queue_file.read_text(encoding="utf-8"), "")

            stale_draining = queue_file.with_name(f"{queue_file.name}.draining")
            stale_draining.write_text(
                json.dumps({"ts": 1, "action": "ketchup", "payload": {"action": "ketchup"}, "error": "prior crash"})
                + "\n",
                encoding="utf-8",
            )
            with mock_antigravity_sdk() as env4:
                recovered = drain_failed_events(orch, queue_file)
                self.assertEqual(recovered, {"replayed": 1, "succeeded": 1, "failed": 0, "remaining": 0})
                self.assertEqual(len(env4.prompts_seen), 1)
            self.assertFalse(stale_draining.exists())

    def test_cli_flags_and_drain_subcommand(self) -> None:
        parser = cli.build_parser()
        help_text = " ".join(parser.format_help().split())
        self.assertIn("GEMINI_API_KEY", help_text)
        self.assertIn("Consumer Google AI Pro/Ultra OAuth is never used", help_text)

        parsed = parser.parse_args(["--model", "gemini-4-carbon-high", "--no-sandbox", "doctor"])
        self.assertEqual(parsed.model, "gemini-4-carbon-high")
        self.assertTrue(parsed.no_sandbox)

        hook_default = parser.parse_args(["webhook", "--key-file", "/tmp/k"])
        self.assertTrue(hook_default.drain_on_start)
        hook_skip = parser.parse_args(["webhook", "--key-file", "/tmp/k", "--no-drain-on-start"])
        self.assertFalse(hook_skip.drain_on_start)

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            queue_file = tmp_path / "failed.jsonl"
            append_failed_queue(queue_file, {"action": "ketchup"}, "RuntimeError: offline")
            out_buf = io.StringIO()
            with mock_antigravity_sdk(), contextlib.redirect_stdout(out_buf):
                rc = cli.main(
                    [
                        "--workspace",
                        str(tmp_path),
                        "drain-failed",
                        "--queue-file",
                        str(queue_file),
                    ]
                )
            self.assertEqual(rc, 0)
            self.assertEqual(
                json.loads(out_buf.getvalue()),
                {"replayed": 1, "succeeded": 1, "failed": 0, "remaining": 0},
            )

            err_buf = io.StringIO()
            with contextlib.redirect_stderr(err_buf):
                bad_rc = cli.main(["--workspace", str(tmp_path), "--model", "pro", "doctor"])
            self.assertEqual(bad_rc, 2)

            append_failed_queue(queue_file, {"action": "ketchup"}, "RuntimeError: offline")
            fake_server = mock.MagicMock()
            with (
                mock_antigravity_sdk() as drain_env,
                mock.patch("pstack_orchestrator.webhook_server.create_webhook_server", return_value=fake_server),
            ):
                run_webhook_server(
                    host="127.0.0.1",
                    port=8787,
                    expected_key="super-secret-sender-key-123456",
                    orchestrator_config=OrchestratorConfig(
                        workspace=tmp_path,
                        plugin_root=Path(__file__).resolve().parents[2] / "pstack-antigravity",
                        models_config_path=tmp_path / "missing.json",
                    ),
                    queue_file=queue_file,
                    drain_on_start=True,
                )
            self.assertEqual(len(drain_env.prompts_seen), 1)
            fake_server.serve_forever.assert_called_once()
            fake_server.server_close.assert_called_once()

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
