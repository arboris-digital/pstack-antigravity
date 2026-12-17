from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

from .origin_bridge import OriginBridge

DEFAULT_SDK_MODEL = "gemini-4-hydrogen"
CLI_SUBAGENT_TIERS = frozenset({"inherit", "pro", "flash", "flash_lite", "inherit-parent", "auto"})
UNSUPPORTED_SDK_VENDOR_PREFIXES = ("claude-", "gpt-", "grok-")
BUDGET_SDK_MODELS: dict[str, str] = {
    "large": "gemini-4-carbon-high",
    "medium": "gemini-4-hydrogen-high",
    "small": "gemini-4-hydrogen",
}


def validate_sdk_model(model: str) -> str:
    cleaned = model.strip()
    if not cleaned:
        raise ValueError("SDK model cannot be empty.")
    if cleaned in CLI_SUBAGENT_TIERS:
        raise ValueError(
            f"Invalid SDK model '{model}'. CLI subagent tiers are not accepted by LocalAgentConfig."
        )
    if cleaned.startswith(UNSUPPORTED_SDK_VENDOR_PREFIXES):
        raise ValueError(
            f"Unsupported non-Gemini SDK model '{model}' for LocalAgentConfig."
        )
    return cleaned


def _is_gemini_sdk_slug(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    cleaned = value.strip()
    return cleaned.startswith("gemini-") and cleaned not in CLI_SUBAGENT_TIERS


def _panel_entries(raw: Any) -> list[str]:
    if isinstance(raw, str):
        return [raw.strip()]
    if isinstance(raw, list):
        return [item.strip() for item in raw if isinstance(item, str)]
    return []


def _pstack_config_dir() -> Path:
    xdg = os.environ.get("XDG_CONFIG_HOME")
    base = Path(xdg) if xdg else Path.home() / ".config"
    return base / "pstack"


def default_models_config_path() -> Path:
    return _pstack_config_dir() / "antigravity-models.json"


def default_failed_queue_path() -> Path:
    return _pstack_config_dir() / "bot-ui" / "failed-events.jsonl"


def default_plugin_root() -> Path:
    env_root = os.environ.get("PSTACK_PLUGIN_ROOT")
    if env_root:
        return Path(env_root).expanduser().resolve()

    repo_plugin = Path(__file__).resolve().parents[2] / "pstack-antigravity"
    if (repo_plugin / "plugin.json").exists():
        return repo_plugin

    global_plugin = Path.home() / ".gemini" / "config" / "plugins" / "pstack"
    if (global_plugin / "plugin.json").exists():
        return global_plugin

    return repo_plugin


@dataclass(frozen=True)
class OrchestratorConfig:
    workspace: Path
    plugin_root: Path = field(default_factory=default_plugin_root)
    models_config_path: Path = field(default_factory=default_models_config_path)
    decision_log_path: Optional[Path] = None
    vertex: bool = False
    gcp_project: Optional[str] = None
    gcp_location: Optional[str] = None
    forge_override: Optional[str] = None
    model: Optional[str] = None
    enable_sandbox: bool = True

    def __post_init__(self) -> None:
        if self.forge_override is not None and self.forge_override not in ("gh", "origin"):
            raise ValueError(
                f"Invalid forge_override '{self.forge_override}'. Expected 'gh', 'origin', or None."
            )
        if self.model is not None:
            validate_sdk_model(self.model)

    def resolved_decision_log(self) -> Path:
        if self.decision_log_path is not None:
            return self.decision_log_path
        return self.workspace / "decisions.tsv"

    def resolve_active_forge(self) -> str:
        if self.forge_override is not None:
            return self.forge_override
        return OriginBridge(self.workspace).detect().forge

    def active_forge_label(self) -> str:
        forge = self.resolve_active_forge()
        if forge == "gh":
            return "GitHub (gh)"
        if forge == "origin":
            return "Cursor Origin (origin CLI)"
        return "Auto-detected by git remote (gh / origin)"

    def load_model_preferences(self) -> dict[str, Any]:
        if not self.models_config_path.exists():
            return {}
        try:
            parsed = json.loads(self.models_config_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}
        return parsed if isinstance(parsed, dict) else {}

    def resolve_sdk_model(self) -> str:
        if self.model is not None:
            return self.model.strip()

        prefs = self.load_model_preferences()
        sdk_override = prefs.get("sdkModel")
        if _is_gemini_sdk_slug(sdk_override):
            return sdk_override.strip()

        panels = prefs.get("swarmPanels")
        if isinstance(panels, dict):
            for panel_key in ("swarm workers", "arena runners"):
                for candidate in _panel_entries(panels.get(panel_key)):
                    if _is_gemini_sdk_slug(candidate):
                        return candidate

        budget = prefs.get("budget")
        if isinstance(budget, str) and budget in BUDGET_SDK_MODELS:
            return BUDGET_SDK_MODELS[budget]

        return DEFAULT_SDK_MODEL

    def resolve_skills_paths(self) -> list[str]:
        paths: list[str] = []
        plugin_skills = self.plugin_root / "skills"
        if plugin_skills.is_dir():
            paths.append(str(plugin_skills))
        workspace_skills = self.workspace / ".agents" / "skills"
        if workspace_skills.is_dir():
            ws_str = str(workspace_skills)
            if ws_str not in paths:
                paths.append(ws_str)
        return paths

    def load_system_instructions(self, playbook: Optional[str] = None) -> str:
        parts: list[str] = []

        adapter = self.plugin_root / "rules" / "AGENTS.md"
        if adapter.exists():
            parts.append(adapter.read_text(encoding="utf-8"))

        poteto_mode = self.plugin_root / "skills" / "poteto-mode" / "SKILL.md"
        if poteto_mode.exists():
            parts.append(poteto_mode.read_text(encoding="utf-8"))

        if playbook:
            pb_path = (
                self.plugin_root
                / "skills"
                / "poteto-mode"
                / "playbooks"
                / f"{playbook}.md"
            )
            if pb_path.exists():
                parts.append(f"# Active Playbook: {playbook}\n\n" + pb_path.read_text(encoding="utf-8"))

        worker_path = self.plugin_root / "skills" / "poteto-mode" / "worker.md"
        parts.append(
            "\n".join(
                [
                    "# Orchestrator Runtime Context",
                    f"- Workspace: {self.workspace}",
                    f"- Plugin root: {self.plugin_root}",
                    f"- Worker rules path: {worker_path}",
                    f"- Decision log: {self.resolved_decision_log()}",
                    f"- Active forge: {self.active_forge_label()}",
                ]
            )
        )
        return "\n\n---\n\n".join(parts)
