from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional


def default_models_config_path() -> Path:
    xdg = os.environ.get("XDG_CONFIG_HOME")
    base = Path(xdg) if xdg else Path.home() / ".config"
    return base / "pstack" / "antigravity-models.json"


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
    prefer_origin_forge: bool = True

    def resolved_decision_log(self) -> Path:
        if self.decision_log_path is not None:
            return self.decision_log_path
        return self.workspace / "decisions.tsv"

    def load_model_preferences(self) -> dict[str, Any]:
        if self.models_config_path.exists():
            return json.loads(self.models_config_path.read_text(encoding="utf-8"))
        return {
            "budget": "large",
            "agents": {
                "poteto-agent": "inherit",
                "pstack-orchestrator": "pro",
                "pstack-verifier": "pro",
                "pstack-designer": "inherit",
                "comment-sicko": "flash",
            },
        }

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
                    f"- Preferred forge: {'Cursor Origin (origin CLI)' if self.prefer_origin_forge else 'GitHub (gh)'}",
                ]
            )
        )
        return "\n\n---\n\n".join(parts)
