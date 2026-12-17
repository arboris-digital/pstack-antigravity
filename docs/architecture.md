# Architecture: Cursor and Grok Bot to Google Antigravity Mapping

This port preserves 100% of upstream `cursor/plugins/pstack` (`v0.15.51`, plugin release `0.15.51-agy.2`, `72` total skills including curated MIT skills from `cursor-team-kit` and `thermos`, plus `5` native agents or `--no-custom-agents` built-in mode) across Google Antigravity CLI `1.5.32`, Desktop App `v2.41.2`, IDE ACP extensions (`agy acp`), Hosted Remote Agents, and the `google-antigravity` Python SDK `0.1.24`, with automatic dual-forge routing for GitHub (`gh` and `watch-pr`) and Cursor Origin (`origin pr` and `origin stack`).

## 1. System topology

```mermaid
flowchart LR
    U["Operator (Desktop App v2.41.2 / CLI 1.5.32 / IDE ACP / Tailscale UI)"] --> ORCH["Primary Session (rules/AGENTS.md) / pstack-orchestrator / pstack-agy (SDK 0.1.24)"]
    ORCH --> SWARM["Native Swarm & run_workflow (share / branch workspaces, handle.conversation_id)"]
    ORCH --> REMOTE["Hosted Remote Agents (agy --remote-agent, setup.sh, /credentials)"]
    ORCH --> VERIFY["pstack-verifier + verify-<app> CLI / browser subagent"]
    SWARM --> FORGE["Dual Git Forge: GitHub (gh / watch-pr) or Cursor Origin (origin pr / origin stack)"]
    REMOTE --> FORGE
    VERIFY --> FORGE
    FORGE <--> OTHER["Cursor / Grok Bot (shared repo state: decisions.tsv, .pstack/, verify-<app>)"]
```

## 2. Account plans, execution surfaces, and SDK authentication

| Execution Surface | Eligible Plans and Auth | Tooling and Orchestration Boundary |
| --- | --- | --- |
| Local Desktop App (`v2.41.2+`) and CLI (`agy 1.5.32+`) | Google OAuth (`agy login`, `agy login --status` on `1.5.28+`) across Free, Google AI Plus, Google AI Pro, Google AI Ultra, Gemini Team, Google Workspace, and Gemini Enterprise. | Built-in primary sessions inject `swarm` (`/swarm board`) and `run_workflow` (`handle.conversation_id`). Custom `--agent <name>` sessions (`agy --agent pstack-orchestrator`) fan out via `run_workflow` or concurrent `invoke_subagent` calls. Desktop App `v2.41.2+` adds `/automation` persistent background schedules alongside in-session `/schedule` timers. |
| IDE extensions via ACP (`agy acp`) | Same signed-in Google OAuth account as local `agy`. | `swarm` and `run_workflow` are not exposed over ACP; parallel fan-outs, `/arena`, and `/interrogate` run via concurrent `invoke_subagent` calls (using the 5 custom agents or `self` and `research` in `--no-custom-agents` built-in mode). |
| Hosted Remote Agents (`agy --remote-agent` / Remote Projects) | Google AI Pro, Google AI Ultra, Gemini Team, and Google Workspace pay-as-you-go with Hosted remote agents enabled. Not available on Free, Google AI Plus, or Gemini Enterprise on Google Cloud. | Google-managed cloud VMs with `.agents/environment.json`, persistent `/projects` `setup.sh` (`/home/antigravity/env-setup.sh`, `1.5.25+`), masked `/credentials` (`/creds`, `1.5.26+`), `proceed-in-sandbox` and `always-proceed (turbo)` presets (`1.5.26+`), remote `/swarm` and `/swarm board` (`1.5.28+`), and 8 MiB file uploads (`1.5.29+`, 50 files / 100 MiB per project). |
| Python SDK (`google-antigravity >= 0.1.24` / `pstack-agy`) | `GEMINI_API_KEY` (Gemini Developer API default), Vertex AI or Gemini Enterprise Application Default Credentials (`--vertex`, `--gcp-project`, `--gcp-location`, or Express API key), or local Python configs (`LiteRTAgentConfig`, `LocalOpenAIAgentConfig`). Never uses consumer Google AI Pro or Ultra OAuth. | Defaults to `DEFAULT_MODEL = "gemini-4-hydrogen"` (`--model` override), enforces `policy.workspace_only(workspaces)` + `RunCommandConfig(enable_sandbox=True)` + `BypassSandbox` denial (`--no-sandbox` container fallback), handles `AntigravityCancelledError` (`BaseException`), and serves `GET /healthz` + `POST /webhook` with atomic `failed-events.jsonl` draining. |

## 3. Live 20-model catalog (`agy 1.5.32`)

`invoke_subagent` accepts only coarse tiers (`inherit`, `pro`, `flash`, `flash_lite`), while `swarm(action="add", model=...)` and headless `agy --model <slug>` pin exact slugs from the 20-slug live catalog across 5 model families (never `-fast`, `claude-fable-*`, or `xhigh` on Carbon or Opus):

- **Gemini 4 Neon (4):** `gemini-4-neon-low`, `gemini-4-neon-medium`, `gemini-4-neon-high`, `gemini-4-neon-xhigh`
- **Gemini 4 Carbon (3):** `gemini-4-carbon-low`, `gemini-4-carbon-medium`, `gemini-4-carbon-high`
- **Gemini 4 Hydrogen (4):** `gemini-4-hydrogen-low`, `gemini-4-hydrogen-medium`, `gemini-4-hydrogen-high`, `gemini-4-hydrogen-xhigh`
- **Gemini Pro Orchestrator (3):** `gemini-pro-orchestrator-neon`, `gemini-pro-orchestrator`, `gemini-pro-orchestrator-argon`
- **Anthropic Claude 5.5 (6):** `claude-opus-5-5-low`, `claude-opus-5-5-medium`, `claude-opus-5-5-high`, `claude-sonnet-5-5-low`, `claude-sonnet-5-5-medium`, `claude-sonnet-5-5-high`

## 4. Feature-by-feature mapping (upstream `pstack` and `@poteto` guides)

| Source Concept | Origin | Antigravity Implementation |
| --- | --- | --- |
| `/poteto-mode` + 60 upstream `pstack` skills (22 playbooks, 24 principles, `/no-prose`, `/reframe`) | `cursor/plugins/pstack` | Synced into `pstack-antigravity/skills/` (`58` synced via `LEAF_PATCH_RULES` across `18` patched files + `2` adapted overrides) + no-frontmatter adapter in `rules/AGENTS.md` |
| Cursor Custom Mode (`Opt+Enter` pin) | Pt. 1 Guide | Built-in primary session with `rules/AGENTS.md` (keeps native `swarm`) or `agents/pstack-orchestrator.md` (`mainAgent: true`, `run_workflow` / `invoke_subagent`) |
| Cursor Cloud Agents (`environment: "cloud"`) | Pt. 1 Guide + `swarm` / `shipping` / `autopilot-full` | Local fast isolation: `swarm` (`workspace: "share"` or `"branch"`). Hosted cloud VM: Remote Projects and Hosted Remote Agents (`skills/remote-agent-dispatch/SKILL.md`, `agy --remote-agent --new-project`, `setup.sh`, `/credentials`) |
| Grok Bot persistent coordinator / Chief of Staff | Pt. 1 & 3 Guides | `agents/pstack-orchestrator.md` (in-app) + `sdk-orchestrator` (`google-antigravity >= 0.1.24` Python SDK daemon) |
| Grok Bot webhook routines + Tailscale UI (`make-bot-ui`) | `skills/make-bot-ui` | `sdk-orchestrator/pstack_orchestrator/webhook_server.py` (`GET /healthz`, `POST /webhook`, `drain-failed`) + adapted `skills/make-bot-ui/SKILL.md` |
| Dr Eggbot / Dr Eggbot v2 ("Automate Anything") | Posts 3 & 4 | `agents/pstack-designer.md` + `skills/automate-goal/SKILL.md` (5-phase Goal, Process, Tacit Knowledge, IDs, and Routines interview + clean v2 template migration) |
| Verification CLI ("Build the Lever") + Feature Maps | Pt. 1 Guide (`create-verification-skill`) | Cross-harness `.agents/skills/verify-<app>/` (symlinked to `.cursor/skills/`) + Antigravity `browser` subagent when no CDP or Playwright CLI exists yet |
| `/no-comments` and `comment-sicko` (upstream PR `#1517`) | `skills/no-comments` | `agents/comment-sicko.md` (`edit_file`, `inheritMcp: false`, deletes non-exempt comments directly while never editing application code; routes to `self` with `references/comment-sicko.md` in `--no-custom-agents` built-in mode) |
| `cursor-team-kit` `/deslop`, `control-ui`, `control-cli` | `pstack` README | Bundled `skills/deslop/SKILL.md` + `browser` subagent / `run_command` PTY + 5 curated MIT `cursor-team-kit` skills and 3 MIT `thermos` skills |
| Cursor `/loop` & Grok Bot scheduled routines | `autonomous-run.md` / Post 3 | Desktop App `/automation` persistent background schedules, in-session `schedule` tool (`/schedule`, `/goal`), and `pstack-agy autopilot` closed-loop runner |
| Dual git forge: GitHub (`gh` / `watch-pr`) and Cursor Origin (`origin pr` / `origin stack`) | `shipping.md`, `babysit.md`, `opening-a-pr.md`, `worktree-audit.sh` | Automatic remote routing via `skills/origin-forge/SKILL.md`, `scripts/origin-cli.sh` (prefix-allow-clean `exec` without inline `PATH=`), `hooks/session-start.mjs`, and `OriginBridge` in SDK |
| Multi-model panels (`/arena`, `/interrogate`, `/no-prose`, `eval.md`, `show-me-your-work`) | Pt. 2 Guide + `arena` / `interrogate` / `no-prose` / `eval.md` | `swarm(action="models")` pinning across the 20-slug live catalog (including `swarmPanels["trail and code review"]`), `invoke_subagent(Workspace="branch")` or headless `agy --model <slug> --output-format json -p` with `.agents/plugins.json` `{"exclude": [...]}` and `PSTACK_SESSION_HOOK=off` for blinded candidates, and `scripts/configure-models.mjs` for subagent tiers |
