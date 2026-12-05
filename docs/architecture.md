# Architecture: Cursor / Grok Bot → Google Antigravity Mapping

This port preserves 100% of upstream `cursor/plugins/pstack` (`v0.15.51`, plugin release `0.15.51-agy.1`, `72` total skills including curated MIT skills from `cursor-team-kit` and `thermos`) and runs on **Google Antigravity** (Google AI Ultra personal account, Remote Projects, and the Antigravity Python SDK) with automatic dual-forge routing for **GitHub** (`gh` and `watch-pr`) and **Cursor Origin** (`origin pr` and `origin stack`).

## 1. System Topology

```mermaid
flowchart LR
    U["Operator (Antigravity App / CLI / Web / Tailscale UI)"] --> ORCH["pstack-orchestrator / pstack-agy (Antigravity SDK)"]
    ORCH --> SWARM["Native Swarm & run_workflow (share / branch workspaces)"]
    ORCH --> REMOTE["Antigravity Remote Projects (agy --remote-agent cloud VMs)"]
    ORCH --> VERIFY["pstack-verifier + verify-<app> CLI / browser subagent"]
    SWARM --> FORGE["Dual Git Forge: GitHub (gh / watch-pr) or Cursor Origin (origin pr / origin stack)"]
    REMOTE --> FORGE
    VERIFY --> FORGE
    FORGE <--> OTHER["Cursor / Grok Bot (shared repo state: decisions.tsv, .pstack/, verify-<app>)"]
```

## 2. Feature-by-Feature Mapping (Upstream `pstack` + `@poteto` Guides)

| Source Concept | Origin | Antigravity Implementation |
| --- | --- | --- |
| `/poteto-mode` + 60 upstream `pstack` skills (22 playbooks, 24 principles, `/no-prose`, `/reframe`) | `cursor/plugins/pstack` | Synced into `pstack-antigravity/skills/` (58 synced via `LEAF_PATCH_RULES` + 2 adapted overrides) + always-on adapter in `rules/AGENTS.md` |
| Cursor Custom Mode (`Opt+Enter` pin) | Pt. 1 Guide | `agents/pstack-orchestrator.md` (`mainAgent: true`, keeps `poteto-mode` pinned across every turn) |
| Cursor Cloud Agents (`environment: "cloud"`) | Pt. 1 Guide + `swarm` / `shipping` / `autopilot-full` | Local fast isolation: `swarm` (`workspace: "share"`/`"branch"`). True cloud VM: **Antigravity Remote Projects** (`skills/remote-agent-dispatch/SKILL.md`, `agy --remote-agent --new-project`) |
| Grok Bot persistent coordinator / Chief of Staff | Pt. 1 & 3 Guides | `agents/pstack-orchestrator.md` (in-app) + `sdk-orchestrator` (`google-antigravity` Python SDK daemon) |
| Grok Bot webhook routines + Tailscale UI (`make-bot-ui`) | `skills/make-bot-ui` | `sdk-orchestrator/pstack_orchestrator/webhook_server.py` + adapted `skills/make-bot-ui/SKILL.md` |
| Dr Eggbot / Dr Eggbot v2 ("Automate Anything") | Posts 3 & 4 | `agents/pstack-designer.md` + `skills/automate-goal/SKILL.md` (5-phase Goal/Process/Tacit-Knowledge/IDs/Routines interview + clean v2 template migration) |
| Verification CLI ("Build the Lever") + Feature Maps | Pt. 1 Guide (`create-verification-skill`) | Cross-harness `.agents/skills/verify-<app>/` (symlinked to `.cursor/skills/`) + Antigravity `browser` subagent when no CDP/Playwright CLI exists yet |
| `cursor-team-kit` `/deslop`, `control-ui`, `control-cli` | `pstack` README | Bundled `skills/deslop/SKILL.md` + `browser` subagent / `run_command` PTY |
| Cursor `/loop` & Grok Bot scheduled routines | `autonomous-run.md` / Post 3 | Antigravity `schedule` tool (`/schedule`, `/goal`) + `pstack-agy autopilot` closed-loop runner |
| Dual git forge: GitHub (`gh` / `watch-pr`) and Cursor Origin (`origin pr` / `origin stack`) | `shipping.md`, `babysit.md`, `opening-a-pr.md`, `worktree-audit.sh` | Automatic remote routing via `skills/origin-forge/SKILL.md`, `scripts/origin-cli.sh`, `hooks/session-start.mjs`, and `OriginBridge` in SDK (GitHub uses `gh` and bundled `watch-pr`; `origin.cursor.com` uses `origin pr` and `origin stack`) |
| Multi-model panels (`/arena`, `/interrogate`, `/no-prose`, `eval.md`, cross-judge) | Pt. 2 Guide + `arena` / `interrogate` / `no-prose` / `eval.md` | `swarm(action="models")` multi-model pinning for open panels and post-hoc single-worker judging, `invoke_subagent(Workspace="branch")` or headless `agy --model <slug> --output-format json -p` with `.agents/plugins.json` `{"exclude": [...]}` and `PSTACK_SESSION_HOOK=off` for blinded candidates, and `scripts/configure-models.mjs` for subagent tiers |
