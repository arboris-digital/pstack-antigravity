from __future__ import annotations

import asyncio
import importlib
import importlib.metadata
import os
import shutil
import subprocess
import sys
import uuid
from dataclasses import dataclass
from typing import Any, Callable, Optional

from .config import OrchestratorConfig
from .decision_log import DecisionLog
from .origin_bridge import OriginAuthRequiredError, OriginBridge

MINIMUM_SDK_VERSION = "0.1.24"


@dataclass(frozen=True)
class RunResult:
    run_id: str
    output: str
    verified: Optional[bool] = None
    verify_output: str = ""


class AntigravitySDKMissingError(RuntimeError):
    pass


def _load_sdk() -> Any:
    try:
        return importlib.import_module("google.antigravity")
    except ModuleNotFoundError as exc:
        raise AntigravitySDKMissingError(
            "The `google-antigravity` Python SDK (>=0.1.24) is not installed in this environment.\n"
            "Install it with:\n"
            "  pip install 'google-antigravity>=0.1.24'\n"
            "Note: use pip (not raw git clone) so the platform runtime binary wheel is installed."
        ) from exc


def _load_sdk_policy(sdk: Any) -> Any:
    return getattr(sdk, "policy", None) or importlib.import_module("google.antigravity.policy")


def _load_sdk_types(sdk: Any) -> Any:
    return getattr(sdk, "types", None) or importlib.import_module("google.antigravity.types")


def _try_import(module_name: str) -> Optional[Any]:
    if module_name in sys.modules:
        return sys.modules[module_name]
    try:
        return importlib.import_module(module_name)
    except ModuleNotFoundError:
        return None


def _try_resolve_sdk_and_types(sdk: Optional[Any] = None) -> tuple[Optional[Any], Optional[Any]]:
    resolved_sdk = sdk if sdk is not None else _try_import("google.antigravity")
    resolved_types = getattr(resolved_sdk, "types", None) if resolved_sdk is not None else None
    if resolved_types is None:
        resolved_types = _try_import("google.antigravity.types")
    return resolved_sdk, resolved_types


def _collect_exception_classes(candidates: list[Any]) -> tuple[type[BaseException], ...]:
    collected: list[type[BaseException]] = []
    for candidate in candidates:
        if isinstance(candidate, type) and issubclass(candidate, BaseException):
            if candidate not in (BaseException, KeyboardInterrupt, SystemExit, GeneratorExit):
                if candidate not in collected:
                    collected.append(candidate)
    return tuple(collected)


def sdk_cancelled_exception_types(sdk: Optional[Any] = None) -> tuple[type[BaseException], ...]:
    _, types_mod = _try_resolve_sdk_and_types(sdk)
    sdk_cancelled = getattr(types_mod, "AntigravityCancelledError", asyncio.CancelledError)
    return _collect_exception_classes([sdk_cancelled, asyncio.CancelledError])


def sdk_non_retryable_exception_types(sdk: Optional[Any] = None) -> tuple[type[BaseException], ...]:
    _, types_mod = _try_resolve_sdk_and_types(sdk)
    return _collect_exception_classes(
        [
            *sdk_cancelled_exception_types(sdk),
            getattr(types_mod, "AntigravityValidationError", None),
            AntigravitySDKMissingError,
            ValueError,
            TypeError,
        ]
    )


def sdk_runtime_exceptions(sdk: Optional[Any] = None) -> tuple[type[BaseException], ...]:
    sdk_mod, types_mod = _try_resolve_sdk_and_types(sdk)
    return _collect_exception_classes(
        [
            *sdk_cancelled_exception_types(sdk),
            getattr(types_mod, "AntigravityConnectionError", None),
            getattr(types_mod, "AntigravityExecutionError", None),
            getattr(types_mod, "AntigravityValidationError", None),
            getattr(sdk_mod, "ToolExecutionError", None),
            getattr(types_mod, "ToolExecutionError", None),
            AntigravitySDKMissingError,
            OriginAuthRequiredError,
            OSError,
            subprocess.SubprocessError,
            RuntimeError,
            ValueError,
            LookupError,
            TypeError,
        ]
    )


def format_sdk_error(exc: BaseException) -> str:
    name = type(exc).__name__
    raw_msg = getattr(exc, "message", None)
    msg = str(raw_msg) if raw_msg else str(exc)
    errors = getattr(exc, "errors", None)
    if errors:
        return f"{name}: {msg} (errors={errors})" if msg else f"{name} (errors={errors})"
    return f"{name}: {msg}" if msg else name


def run_async(coro: Any) -> Any:
    captured_cancel: list[BaseException] = []

    async def _runner() -> Any:
        try:
            return await coro
        except asyncio.CancelledError as exc:
            captured_cancel.append(exc)
            raise

    try:
        return asyncio.run(_runner())
    except asyncio.CancelledError:
        if captured_cancel:
            raise captured_cancel[0] from None
        raise


class PstackOrchestrator:
    def __init__(self, config: OrchestratorConfig) -> None:
        self.config = config
        self.origin = OriginBridge(config.workspace)
        self.log = DecisionLog(config.resolved_decision_log())

    def _build_sdk_config(
        self,
        sdk: Optional[Any] = None,
        playbook: Optional[str] = None,
    ) -> Any:
        resolved_sdk = sdk if sdk is not None else _load_sdk()
        policy = _load_sdk_policy(resolved_sdk)
        types = _load_sdk_types(resolved_sdk)

        workspaces = [str(self.config.workspace)]
        skills_paths = self.config.resolve_skills_paths()
        model = self.config.resolve_sdk_model()
        run_command_config = types.RunCommandConfig(enable_sandbox=self.config.enable_sandbox)
        capabilities = resolved_sdk.CapabilitiesConfig(run_command_config=run_command_config)

        policies = [policy.workspace_only(workspaces)]
        if self.config.enable_sandbox:
            policies.append(
                policy.deny(
                    types.BuiltinTools.RUN_COMMAND.value,
                    when=lambda args: bool(args.get("BypassSandbox")),
                    name="block-sandbox-bypass",
                    reason="Unsandboxed command execution is disabled.",
                )
            )
        policies.append(policy.allow_all())

        kwargs: dict[str, Any] = {
            "system_instructions": self.config.load_system_instructions(playbook=playbook),
            "capabilities": capabilities,
            "policies": policies,
            "workspaces": workspaces,
            "skills_paths": skills_paths,
            "model": model,
        }
        if self.config.vertex:
            kwargs["vertex"] = True
        if self.config.gcp_project:
            kwargs["project"] = self.config.gcp_project
        if self.config.gcp_location:
            kwargs["location"] = self.config.gcp_location
        return resolved_sdk.LocalAgentConfig(**kwargs)

    async def run_task(
        self,
        prompt: str,
        playbook: Optional[str] = None,
        stream_stdout: bool = True,
        on_token: Optional[Callable[[str], None]] = None,
    ) -> RunResult:
        sdk = _load_sdk()
        run_id = f"agy-sdk-{uuid.uuid4().hex[:8]}"
        self.log.start_run(run_id, note=f"sdk task ({playbook or 'auto-playbook'})")

        cancelled_types = sdk_cancelled_exception_types(sdk)
        recoverable_types = sdk_runtime_exceptions(sdk)
        chunks: list[str] = []

        try:
            agent_config = self._build_sdk_config(sdk, playbook=playbook)
            async with sdk.Agent(agent_config) as agent:
                response = await agent.chat(prompt)
                async for token in response:
                    chunks.append(token)
                    if on_token:
                        on_token(token)
                    elif stream_stdout:
                        sys.stdout.write(token)
                        sys.stdout.flush()
                if stream_stdout and not on_token:
                    sys.stdout.write("\n")
        except recoverable_types as exc:
            is_cancelled = isinstance(exc, cancelled_types)
            phase = "cancelled" if is_cancelled else "error"
            verb = "cancelled" if is_cancelled else "failed"
            self.log.append(
                phase=phase,
                decision=f"{verb} orchestrated turn ({playbook or 'auto'})",
                why=format_sdk_error(exc),
                evidence=run_id,
                result=phase,
            )
            raise

        output = "".join(chunks)
        self.log.append(
            phase="complete",
            decision=f"completed orchestrated turn ({playbook or 'auto'})",
            why="agent finished response",
            evidence=run_id,
            result="done",
        )
        return RunResult(run_id=run_id, output=output)

    async def run_autopilot_loop(
        self,
        goal: str,
        verify_cmd: str,
        max_iterations: int = 8,
    ) -> RunResult:
        """
        Closed-loop autonomous hillclimb / autopilot runner.

        Runs one Antigravity SDK turn per iteration, checks `verify_cmd` against the real
        workspace, logs every iteration to `decisions.tsv`, and stops only when `verify_cmd`
        exits 0 or `max_iterations` is reached.
        """
        sdk = _load_sdk()
        run_id = f"agy-loop-{uuid.uuid4().hex[:8]}"
        self.log.start_run(run_id, note=f"autopilot loop: {goal[:80]}")

        cancelled_types = sdk_cancelled_exception_types(sdk)
        non_retryable_types = sdk_non_retryable_exception_types(sdk)
        recoverable_types = sdk_runtime_exceptions(sdk)
        last_output = ""
        last_verify_output = ""

        try:
            agent_config = self._build_sdk_config(sdk, playbook="autonomous-run")
            async with sdk.Agent(agent_config) as agent:
                for iteration in range(1, max_iterations + 1):
                    turn_prompt = (
                        f"Iteration {iteration}/{max_iterations}.\n"
                        f"Goal: {goal}\n"
                        f"Finish predicate command: `{verify_cmd}`\n"
                        f"Prior verification output:\n{last_verify_output or '(first iteration)'}\n\n"
                        "Make the smallest evidence-justified change toward the finish predicate, "
                        "verify locally, and report concisely."
                    )
                    try:
                        response = await agent.chat(turn_prompt)
                        chunks: list[str] = []
                        async for token in response:
                            chunks.append(token)
                        last_output = "".join(chunks)
                    except recoverable_types as exc:
                        if isinstance(exc, non_retryable_types):
                            raise
                        err_summary = format_sdk_error(exc)
                        last_verify_output = err_summary
                        self.log.append(
                            phase=f"iter-{iteration}",
                            decision=f"iteration {iteration} sdk error",
                            why=err_summary,
                            evidence=run_id,
                            result="ERROR",
                        )
                        continue

                    proc = subprocess.run(
                        verify_cmd,
                        shell=True,
                        cwd=str(self.config.workspace),
                        capture_output=True,
                        text=True,
                    )
                    last_verify_output = (proc.stdout + "\n" + proc.stderr).strip()[-4000:]
                    passed = proc.returncode == 0

                    self.log.append(
                        phase=f"iter-{iteration}",
                        decision=f"ran iteration {iteration} toward goal",
                        why="closed-loop verification check",
                        evidence=f"cmd:{verify_cmd} exit:{proc.returncode}",
                        result="PASS" if passed else f"FAIL({proc.returncode})",
                    )
                    if passed:
                        return RunResult(
                            run_id=run_id,
                            output=last_output,
                            verified=True,
                            verify_output=last_verify_output,
                        )
        except recoverable_types as exc:
            is_cancelled = isinstance(exc, cancelled_types)
            phase = "cancelled" if is_cancelled else "error"
            verb = "cancelled" if is_cancelled else "failed"
            self.log.append(
                phase=phase,
                decision=f"{verb} autopilot loop",
                why=format_sdk_error(exc),
                evidence=run_id,
                result=phase,
            )
            raise

        return RunResult(
            run_id=run_id,
            output=last_output,
            verified=False,
            verify_output=last_verify_output,
        )

    async def babysit_pr(self, pr_number: int, mode: str = "check") -> RunResult:
        active_forge = self.config.resolve_active_forge()
        pr_snapshot = self.origin.view_pr(pr_number)
        prompt = (
            f"Mode: {mode}\n"
            f"Forge: {active_forge}\n"
            f"Target PR: #{pr_number}\n\n"
            f"Live PR snapshot:\n{pr_snapshot}\n\n"
            "Follow the Babysit playbook strictly. Never rebase, retarget, force-push, or merge."
        )
        return await self.run_task(prompt, playbook="babysit")

    def build_remote_kickoff(
        self,
        branch: str,
        goal: str,
        verify_cmd: Optional[str] = None,
        worker_path: Optional[str] = None,
    ) -> str:
        script = self.config.plugin_root / "scripts" / "remote-dispatch.sh"
        cmd = [str(script), "kickoff", "--branch", branch, "--goal", goal]
        if verify_cmd:
            cmd.extend(["--verify", verify_cmd])
        if worker_path:
            cmd.extend(["--worker-path", worker_path])
        proc = subprocess.run(cmd, capture_output=True, text=True, check=True)
        return proc.stdout

    def doctor(self) -> dict[str, Any]:
        sdk_installed = False
        sdk_path = ""
        sdk_version: Optional[str] = None
        try:
            mod = importlib.import_module("google.antigravity")
            sdk_installed = True
            sdk_path = getattr(mod, "__file__", "") or ""
            sdk_version = getattr(mod, "__version__", None) or None
            if sdk_version is None:
                try:
                    sdk_version = importlib.metadata.version("google-antigravity")
                except importlib.metadata.PackageNotFoundError:
                    sdk_version = None
        except ModuleNotFoundError:
            pass

        has_gemini_api_key = bool(os.environ.get("GEMINI_API_KEY", "").strip())
        vertex_env = os.environ.get("GOOGLE_GENAI_USE_VERTEXAI", "").strip().lower() in {"1", "true"}
        enterprise_env = os.environ.get("GOOGLE_GENAI_USE_ENTERPRISE", "").strip().lower() in {"1", "true"}
        use_vertex = bool(self.config.vertex or vertex_env or enterprise_env)
        project = (self.config.gcp_project or os.environ.get("GOOGLE_CLOUD_PROJECT") or "").strip() or None
        location = (self.config.gcp_location or os.environ.get("GOOGLE_CLOUD_LOCATION") or "").strip() or None
        auth_ready = (bool(project and location) or has_gemini_api_key) if use_vertex else has_gemini_api_key
        if use_vertex:
            auth_mode = "vertex"
        elif has_gemini_api_key:
            auth_mode = "gemini_api"
        else:
            auth_mode = "unconfigured"

        agy_bin = shutil.which("agy")
        forge = self.origin.detect()
        recommended_forge = self.config.forge_override or forge.forge
        return {
            "workspace": str(self.config.workspace),
            "pluginRoot": str(self.config.plugin_root),
            "pluginManifestExists": (self.config.plugin_root / "plugin.json").exists(),
            "sdkInstalled": sdk_installed,
            "sdkPath": sdk_path,
            "sdk_version": sdk_version,
            "minimum_sdk_version": MINIMUM_SDK_VERSION,
            "sdk_model": self.config.resolve_sdk_model(),
            "enable_sandbox": self.config.enable_sandbox,
            "skills_paths": self.config.resolve_skills_paths(),
            "auth_ready": auth_ready,
            "auth": {
                "mode": auth_mode,
                "auth_ready": auth_ready,
                "gemini_api_key": has_gemini_api_key,
                "vertex": use_vertex,
                "project": project,
                "location": location,
            },
            "agyCli": agy_bin or "",
            "forge": {
                "recommended": recommended_forge,
                "originBinary": forge.origin_binary or "",
                "ghBinary": forge.gh_binary or "",
                "remoteUrl": forge.remote_url,
                "isOriginRemote": forge.is_origin_remote,
                "isGitHubRemote": forge.is_github_remote,
                "originAuthenticated": forge.authenticated,
            },
            "decisionLog": str(self.config.resolved_decision_log()),
            "modelsConfig": str(self.config.models_config_path),
        }
