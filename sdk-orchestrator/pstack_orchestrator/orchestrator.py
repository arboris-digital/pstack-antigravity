from __future__ import annotations

import importlib
import shutil
import subprocess
import sys
import uuid
from dataclasses import dataclass
from typing import Any, Callable, Optional

from .config import OrchestratorConfig
from .decision_log import DecisionLog
from .origin_bridge import OriginBridge


@dataclass(frozen=True)
class RunResult:
    run_id: str
    output: str
    verified: Optional[bool] = None
    verify_output: str = ""


class AntigravitySDKMissingError(RuntimeError):
    pass


def _import_antigravity() -> Any:
    try:
        return importlib.import_module("google.antigravity")
    except ModuleNotFoundError as exc:
        raise AntigravitySDKMissingError(
            "The `google-antigravity` Python SDK is not installed in this environment.\n"
            "Install it with:\n"
            "  pip install google-antigravity\n"
            "Note: use pip (not raw git clone) so the platform runtime binary wheel is installed."
        ) from exc


class PstackOrchestrator:
    def __init__(self, config: OrchestratorConfig) -> None:
        self.config = config
        self.origin = OriginBridge(config.workspace)
        self.log = DecisionLog(config.resolved_decision_log())

    def _build_sdk_config(self, sdk: Any, playbook: Optional[str] = None) -> Any:
        system_instructions = self.config.load_system_instructions(playbook=playbook)
        kwargs: dict[str, Any] = {
            "system_instructions": system_instructions,
            "capabilities": sdk.CapabilitiesConfig(),
        }
        if self.config.vertex:
            kwargs["vertex"] = True
            if self.config.gcp_project:
                kwargs["project"] = self.config.gcp_project
            if self.config.gcp_location:
                kwargs["location"] = self.config.gcp_location
        return sdk.LocalAgentConfig(**kwargs)

    async def run_task(
        self,
        prompt: str,
        playbook: Optional[str] = None,
        stream_stdout: bool = True,
        on_token: Optional[Callable[[str], None]] = None,
    ) -> RunResult:
        sdk = _import_antigravity()
        run_id = f"agy-sdk-{uuid.uuid4().hex[:8]}"
        self.log.start_run(run_id, note=f"sdk task ({playbook or 'auto-playbook'})")

        agent_config = self._build_sdk_config(sdk, playbook=playbook)
        chunks: list[str] = []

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
        sdk = _import_antigravity()
        run_id = f"agy-loop-{uuid.uuid4().hex[:8]}"
        self.log.start_run(run_id, note=f"autopilot loop: {goal[:80]}")

        agent_config = self._build_sdk_config(sdk, playbook="autonomous-run")
        last_output = ""
        last_verify_output = ""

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
                response = await agent.chat(turn_prompt)
                chunks: list[str] = []
                async for token in response:
                    chunks.append(token)
                last_output = "".join(chunks)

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
        try:
            mod = importlib.import_module("google.antigravity")
            sdk_installed = True
            sdk_path = getattr(mod, "__file__", "") or ""
        except ModuleNotFoundError:
            pass

        agy_bin = shutil.which("agy")
        forge = self.origin.detect()
        recommended_forge = self.config.forge_override or forge.forge
        return {
            "workspace": str(self.config.workspace),
            "pluginRoot": str(self.config.plugin_root),
            "pluginManifestExists": (self.config.plugin_root / "plugin.json").exists(),
            "sdkInstalled": sdk_installed,
            "sdkPath": sdk_path,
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
