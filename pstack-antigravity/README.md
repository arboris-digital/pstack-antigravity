# pstack for Google Antigravity

Native Google Antigravity port of Lauren Tan's (`@poteto`) [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.46`), optimized for:

- **Antigravity native primitives:** `invoke_subagent`, `swarm` (`share`/`branch` workspaces + multi-model pinning), `run_workflow`, `browser` subagent, `schedule` / `/schedule` / `/goal`, and **Antigravity Remote Projects / Remote Agents** (`agy --remote-agent`).
- **Cursor Origin CLI (`origin`) as preferred forge:** auto-discovers `~/.local/bin/origin` and `PATH`, bootstraps `origin` inside Remote Project VMs, and uses `origin pr` / `origin stack` with clean fallback to `gh` on GitHub-only repos.
- **Grok Bot ↔ Cursor ↔ Antigravity interop:** shared repo state (`AGENTS.md`, `decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`, and cross-harness `.agents/skills/verify-<app>/` mirrored to `.cursor/skills/`).
- **Goal-driven automation (Dr Eggbot v2 port):** `pstack-designer` agent + `/automate-goal` skill + `sdk-orchestrator` webhook & persistent supervisor layer.

## Quick Start

1. Run `/setup-pstack` to pick your reasoning budget (`large` / `medium` / `small`), verify `origin` CLI, and verify `agy --remote-agent` readiness.
2. Run `/poteto-mode <goal>` (or select the `pstack-orchestrator` agent) for rigorous engineering work.
3. Run `/automate-goal` (or select `pstack-designer`) to turn a recurring manual workflow into an Antigravity agent + scheduled routine.
4. See `docs/harness/antigravity.md` for the full Cursor/Grok → Antigravity mapping table.
