# pstack in Google Antigravity: Complete Adapter Reference

This document is the Antigravity counterpart to `docs/harness/claude-code.md`. `rules/AGENTS.md` loads the condensed adapter automatically whenever the `pstack` plugin (`0.15.51-agy.2`) is enabled. This file records the complete contract for Antigravity CLI `1.5.32`, Desktop App `v2.41.2`, IDE ACP extensions, Hosted Remote Agents, and the `google-antigravity` Python SDK `0.1.24`.

## 1. Philosophy alignment

Upstream `pstack` (Lauren Tan / `@poteto`, `v0.15.51`) rests on four pillars:
1. **Closed-loop verification** ("Build the Lever", giving agents an agent-friendly CLI and feature map so they prove behavior on the real artifact).
2. **Deep-first rigor before parallelism** (`/poteto-mode`, 22 playbooks, 24 principles, `/architect`, `/arena`, `/interrogate`, `/deslop`, `/no-comments`, `/no-prose`).
3. **Clean context separation** (a persistent coordinator owns the playbook, gates, and decision trail while fresh subagents or cloud workers execute isolated units).
4. **Goal-first automation** (separate goal from process, surface tacit knowledge, use unique IDs across tools, and wire feedback loops plus event or scheduled routines).

Google Antigravity provides native capabilities for every pillar:
- **Native Swarm (`swarm`)** gives workers isolated `share` (worktree-equivalent) or `branch` (clone) workspaces, a shared message board (`/swarm board` locally and in `--remote-agent` on `1.5.28+`), automatic cleanup of killed worker `scratch/` directories (`1.5.31+`), and per-worker model pinning (`swarm(action="models", all=true)`).
- **Dynamic Workflows (`run_workflow`)** executes Python DAGs (`parallel`, `pipeline`, `phase`) over independent `agent()` tasks and exposes `handle.conversation_id` (`1.5.26+`) for direct child transcript lookup.
- **Remote Projects and Hosted Remote Agents** (`agy --remote-agent --new-project` or Desktop App Remote Projects on eligible plans) run agents inside isolated Google-managed cloud VMs that continue running after your laptop sleeps.
- **Built-in Browser Subagent (`browser`)** provides live visual UI verification when no project-specific CDP or Playwright CLI exists yet.
- **Persistent and in-session scheduling** separates Desktop App background schedules (`/automation`) from in-session timers and cron jobs (`/schedule`, `/goal`, and the `schedule` tool).
- **Antigravity Python SDK (`google-antigravity >= 0.1.24`)** powers `sdk-orchestrator` (`pstack-agy`), providing a workspace-confined, sandboxed persistent supervisor and Tailscale webhook server.

## 2. Complete mapping table

### Tools and slash commands

| Cursor / Grok Bot | Antigravity Native | Notes |
| --- | --- | --- |
| `/poteto-mode` (`Opt+Enter` Custom Mode) | `/poteto-mode` skill + built-in primary session (`rules/AGENTS.md`) or `pstack-orchestrator` (`agy --agent pstack-orchestrator`) | Built-in primary sessions get `swarm` injected automatically; `--agent pstack-orchestrator` pins coordinator prompts and fans out via `run_workflow` or `invoke_subagent`. |
| `Task` tool | `invoke_subagent` | Asynchronous by default. Never poll in a loop. |
| `Task` fan-out (`environment: "cloud"`) | `swarm` (`workspace: "share"` or `"branch"`), `run_workflow`, or `remote-agent-dispatch` (`agy --remote-agent`) | Use `swarm` or `run_workflow` locally for speed; use Remote Projects for heavy builds, overnight queues, or laptop-closed parallelism. |
| `AskQuestion` | `ask_question` | Multi-choice with `(Recommended)` first. Never call inside a worker (`worker.md`). |
| Open a todolist / `TodoWrite` | `update_steps` + `todo.md` | Keep `update_steps` to 3 to 12 short phases; store detailed checklists in `todo.md` or `.pstack/plans/<slug>.md`. |
| Run another pstack skill (`/name` or **name** skill) | `read_file` on `<plugin_root>/skills/<name>/SKILL.md` | Read the bundled skill file directly and follow it. |
| `/loop` | `/automation` (Desktop App background schedules) or `schedule` tool (`DurationSeconds` / `CronExpression`), `/schedule`, `/goal` | Pair `schedule` with `TimerCondition` to wake early when a subagent reports back; use `/automation` or `sdk-orchestrator` across sessions. |
| `/deslop` (`cursor-team-kit`) | `skills/deslop/SKILL.md` | Bundled directly in this plugin. |
| `control-ui` (`cursor-team-kit`) | Project `verify-<app>` skill or `browser` subagent | Prefer a project CLI (`control-<app>.mjs`) per "Build the Lever"; use `browser` (`Model: "flash"`) when no CLI exists yet. |
| `control-cli` (`cursor-team-kit`) | Project `verify-<app>` skill or PTY / `run_command` | Capture real command output and exit codes. |
| `update_state` webhook routine + `SendToUser` | `sdk-orchestrator` `webhook_server.py` + `skills/make-bot-ui/SKILL.md` | Stores `0600` sender key outside browser, chat, and git; binds `0.0.0.0:8787` with `GET /healthz` and `POST /webhook`. |
| Cursor Automations (`benny`) | `/automation`, `sdk-orchestrator`, `/schedule`, and `automations/benny/` | Keep user state outside the plugin pack (`.pstack/benny/` or `.cursor/benny/`). |
| Dr Eggbot / Dr Eggbot v2 | `agents/pstack-designer.md` + `skills/automate-goal/SKILL.md` | Encodes the 5-phase Goal, Process, Tacit Knowledge, IDs, and Routines interview plus clean v2 template upgrades. |

### Subagent fields

| Cursor Field | Antigravity Equivalent | Notes |
| --- | --- | --- |
| `subagent_type: generalPurpose` | `TypeName: "self"` (write) or `TypeName: "research"` (read-only) | Use `poteto-agent` inside `/poteto-mode` playbooks. |
| `readonly: true` | `TypeName: "research"` or `pstack-verifier` | Read-only inspection or independent live verification. |
| `readonly: false` | `TypeName: "self"` or `TypeName: "poteto-agent"` | Retains file editing and MCP access. |
| `environment: "cloud"` | `Workspace: "share"` or `"branch"` locally, or `remote-agent-dispatch` (`agy --remote-agent`) | Pick `share` for local speed and Hosted Remote Agents for cloud VMs. |
| `cloud_base_branch: <b>` | Instruct the worker or Remote Agent to check out `<b>` first | Verify `git rev-parse HEAD` before starting work. |
| `run_in_background: true` | Omit | `invoke_subagent` and `swarm` run asynchronously by default. Wait without polling. |
| `resume` | `send_message(Recipient=<conversationId>, Message=...)` | Prefer fresh subagents by default per `poteto-mode`. |
| `file_attachments` | Pass absolute paths in `Prompt`, or stage files under `<Artifact Directory Path>/browser_sandbox/references/` for `browser` | Never inline binary payloads into prompts. |

### Agent roles and `--no-custom-agents` built-in-only mode

| Upstream Role | Antigravity Agent File | Default Tier | `--no-custom-agents` Built-in Fallback | Purpose |
| --- | --- | --- | --- | --- |
| `poteto-agent` | `agents/poteto-agent.md` | `inherit` | `self` (line 1: `Read <plugin_root>/skills/poteto-mode/worker.md before anything else.`) | Code-writing and playbook delegate; reads `poteto-mode/SKILL.md` and `worker.md` in full. |
| `comment-sicko` | `agents/comment-sicko.md` | `flash` | `self` reading `skills/no-comments/references/comment-sicko.md` | Deletes non-exempt comments directly (`edit_file` per upstream PR `#1517`), flags `MUST KILL` symbols, and never edits application code. |
| Cursor Project Coordinator / Grok Bot | `agents/pstack-orchestrator.md` | `pro` | Built-in primary session agent with `rules/AGENTS.md` | Persistent supervisor: owns playbooks, gates, decision trail, and verification fan-out. |
| Independent PR Verifier | `agents/pstack-verifier.md` | `pro` | `research` (or `self` when running live artifact checks) | Independent verifier that never wrote the code; emits `PASS`, `PASS+NOTES`, or `FAIL`. |
| Dr Eggbot v2 | `agents/pstack-designer.md` | `inherit` | `self` reading `skills/automate-goal/SKILL.md` | Interviews the user to turn manual workflows into goal-driven agents, skills, and routines. |
| `thermos` deep reviewers | `skills/thermos/references/*.md` | `inherit` / `pro` | `research` reading `skills/thermos/references/` | Parallel adversarial risk and code-quality reviewers. |

Installing with `scripts/install-plugin.sh --no-custom-agents` creates a minimal built-in-only copy that omits `agents/` while keeping `skills/no-comments/references/comment-sicko.md` and `skills/thermos/references/` intact. Never list `swarm` or `call_mcp_tool` in `agents/*.md` `tools:`: per Prototype A verification on `agy 1.5.32`, the runtime injects `swarm` only on the built-in primary session agent, whereas custom `--agent <name>` sessions and IDE `agy acp` extensions fan out through `run_workflow` or concurrent `invoke_subagent` calls. On the swarm board, never send placeholder `@name` or `@mention` targets (`1.5.25+` rejects unknown mentions); killed worker `scratch/` directories are cleaned up automatically (`1.5.31+`).

### Model tiers and live `agy models` catalog

Antigravity separates subagent tiers from exact multi-model slugs:
1. **`invoke_subagent` `Model` parameter (coarse tiers):** `"inherit"`, `"pro"`, `"flash"`, `"flash_lite"`. Never pass upstream Cursor model slugs (`claude-opus-5-5-xhigh-fast`, `claude-fable-5-2-high`, `grok-4`, `gpt-5`) to `invoke_subagent`.
2. **Live `agy models` catalog (`swarm` `model` parameter and `agy --model`):** Call `swarm(action="models", all=true)` (or run `agy models`) to verify account entitlements. Across `agy 1.5.32`, the complete 20-model catalog consists of:
   - **Gemini 4 Neon (4):** `gemini-4-neon-{low,medium,high,xhigh}`
   - **Gemini 4 Carbon (3):** `gemini-4-carbon-{low,medium,high}`
   - **Gemini 4 Hydrogen (4):** `gemini-4-hydrogen-{low,medium,high,xhigh}`
   - **Gemini Pro Orchestrator (3):** `gemini-pro-orchestrator-neon`, `gemini-pro-orchestrator`, `gemini-pro-orchestrator-argon`
   - **Anthropic Claude 5.5 (6):** `claude-{opus,sonnet}-5-5-{low,medium,high}`
   Upstream Cursor model slugs such as `claude-opus-5-5-xhigh-fast` and `claude-fable-5-2-high` do not exist in Antigravity (never pass `-fast` suffixes, `claude-fable-*`, or `xhigh` on Carbon or Opus); translate them to the live `agy models` slugs above.
3. **`inherit-parent` and `auto`:** Map to `Model: "inherit"` on `invoke_subagent`, or omit `model` on `swarm` so workers inherit the parent model.
4. **Preset panels (`~/.config/pstack/antigravity-models.json`):** Managed by `/setup-pstack` and `node <plugin_root>/scripts/configure-models.mjs` using JSON Merge Patch semantics (preserving keys such as `"sessionHook": false` and `"sdkModel"`). Includes `swarmPanels["arena runners"]`, `swarmPanels["arena cross-judge pool"]`, `swarmPanels["interrogate reviewers"]`, `swarmPanels["trail and code review"]`, and `swarmPanels["swarm workers"]`. Never use `flash` or `flash_lite` to review work authored by Neon (High) or Carbon.

### Blinded ablation, `/no-prose`, and multi-vendor `eval.md` runs

1. **`/no-prose` instruction inventory and modular rules.** `/no-prose` inventories `GEMINI.md`, `.agents/rules/**`, `.agents/skills/**`, `.agent/**`, and plugin `rules/AGENTS.md` alongside `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/**`, and `.cursor/skills/**`. Antigravity enforces a 24,000-byte per-file context cap and a 20,000-token `defaultRulesBudget`. Workspace `.agents/rules/*.md` files support YAML frontmatter `trigger` modes (`always_on`, `glob` with a comma-separated string `globs`, `model_decision` with `description`, and `manual`), while plugin `rules/AGENTS.md` must have no YAML frontmatter. Convert mechanically enforceable rules into code, types, lints, tests, or `hooks.json` (`PreToolUse`, `PostToolUse`, `Stop`) checks before keeping prose.
2. **In-session blinded candidates (`invoke_subagent` with `Workspace: "branch"` or `run_workflow`).** Use isolated clones to measure repo-local prose deltas. Never place multiple blinded candidates on one shared `swarm` board because every worker can read the board. Inspect child transcripts via `invoke_subagent`'s `logAbsoluteUri` or `run_workflow`'s `handle.conversation_id` (`1.5.26+`) at `<appDataDir>/brain/<handle.conversation_id>/.system_generated/logs/transcript.jsonl`.
3. **Headless multi-vendor blinded candidates (`agy`).** Run `agy --model <slug> --output-format json -p` (or `--output-format stream-json`) with `.agents/plugins.json` set to `{"exclude": [...]}` and `PSTACK_SESSION_HOOK=off`. Headless `agy` runs isolated candidates across entitled Google and Anthropic slugs, preserves signed-in OAuth, suppresses named global plugins, and writes transcripts to `~/.gemini/antigravity-cli/brain/<conversation_id>/.system_generated/logs/transcript.jsonl`.
4. **Post-hoc cross-vendor judge.** Spawn a single-worker `swarm(action="models")` and `swarm(action="add", model=...)` with zero candidates on the board, or run headless `agy --model <other-vendor>`. Fall back to `invoke_subagent(Model="pro")` (never `flash`) only when `swarm` is unavailable or third-party quota returns HTTP 429.
5. **Remaining isolation boundaries.** `.agents/plugins.json` `"exclude"` requires exact plugin names with no wildcards and does not hide `~/.gemini/antigravity-cli/skills/`, `~/.gemini/skills/`, or built-in plugins. Setting `HOME=<empty-dir>` isolates all plugins but drops cached Google OAuth.

### Paths, hooks, and transcripts

| Artifact | Cursor Path | Antigravity Path | Shared Interop Notes |
| --- | --- | --- | --- |
| Global plugin | `~/.cursor/plugins/pstack/` | `~/.gemini/config/plugins/pstack/` | Install with `agy plugin install` or `scripts/install-plugin.sh --global` |
| Workspace plugin | `.cursor-plugin/` | `.agents/plugins/pstack/` | Validate with `agy plugin validate <dir> --strict` |
| Project verify skill | `.cursor/skills/verify-<app>/` | `.agents/skills/verify-<app>/` | Canonical in `.agents/skills/verify-<app>/`, symlinked into `.cursor/skills/` |
| Rules and instructions | `.cursor/rules/**`, always-applied rules | `.agents/rules/**` (YAML `trigger`), `.agent/rules/**`, `GEMINI.md`, plugin `rules/AGENTS.md` (no frontmatter) | Keep files under the 24,000-byte cap and 20,000-token `defaultRulesBudget` |
| Model config | `~/.cursor/rules/pstack-models.mdc` | `~/.config/pstack/antigravity-models.json` | JSON Merge Patch managed by `configure-models.mjs` |
| Session transcripts | `~/.cursor/projects/<slug>/agent-transcripts/<uuid>/<uuid>.jsonl` | `invoke_subagent` `logAbsoluteUri`; `run_workflow` `handle.conversation_id` (`1.5.26+`) at `<appDataDir>/brain/<handle.conversation_id>/.system_generated/logs/transcript.jsonl`; headless `agy` at `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl` | Read exact workspace-scoped paths in `/recall`, `/session-pickup`, and `eval.md`. Never glob across `brain/*/` |
| Decision trail | `decisions.tsv` / `.audit/<slug>.tsv` | `decisions.tsv` / `.audit/<slug>.tsv` | Identical append-only TSV format |
| Pause / resume note | `/tmp/<slug>-resume.md` | `.pstack/resume.md` (or `/tmp/<slug>-resume.md`) | Identical markdown checkpoint |

### Hooks runtime semantics (`hooks.json`)

- **`SessionStart` boundary guards (`hooks/session-start.mjs`):** Automatically returns `{}` without touching git or disk when `PSTACK_SESSION_HOOK` is `off`, `0`, or `false`, when `"sessionHook": false` is set in `~/.config/pstack/antigravity-models.json`, when invoked for a child subagent (`rootConversationId !== conversationId`), or when a hook event payload arrives without a workspace (`cwd` and `workspacePaths` both empty).
- **`PreToolUse` and `PostToolUse` (`1.5.25` to `1.5.30`):** User and workspace `PreToolUse` hooks fail open on hook errors, and returning `{}` defaults to `"allow"` (`1.5.30+`). `PostToolUse` hooks support `overwriteResult` to sanitize or replace tool output before it enters model context.

### Cursor-only features

Antigravity has no hosted Bugbot trigger or Cursor built-in PR tool, and it replaces Cursor Automations and Cloud Agent with native equivalents:

| Cursor Feature | Antigravity Behavior |
| --- | --- |
| `Bugbot` | No hosted Bugbot trigger. Triage existing GitHub Bugbot PR review threads with `gh pr` and `watch-pr`; skip steps that start or configure Bugbot when no Bugbot check exists. |
| `built-in PR tool` | Use `gh pr` on `github.com` remotes or `origin pr` on `origin.cursor.com` remotes. |
| `Cursor Automations` (`benny`, `update_state`, `api2.cursor.sh/automations`, `SendToUser`) | Use `/automation` (Desktop App persistent background schedules), `sdk-orchestrator` (`pstack-agy`), `schedule` / `/schedule`, and `skills/make-bot-ui/SKILL.md`. |
| `Cloud Agent` | Use `Workspace: "share"` or `"branch"` locally, or `skills/remote-agent-dispatch/SKILL.md` (`agy --remote-agent`) on eligible plans. |

## 3. Dual-forge integration, Remote Agents, and Python SDK `0.1.24`

### Dual-forge git routing (`gh` and `origin`)

GitHub (`gh`) and Cursor Origin (`origin`) are equal first-class git forges locally and inside Antigravity Remote Project VMs:
- **GitHub (`github.com` remote):** Routes PR operations to `gh pr` and CI watching to `skills/poteto-mode/scripts/watch-pr/watch-pr` (hardened for fork-PR isolation and ANSI escape sanitization per `cursor/plugins#1194`). GitHub-only repositories never require `origin`.
- **Cursor Origin (`origin.cursor.com` remote):** Routes PR and stack operations to `origin pr` and `origin stack` via `<plugin_root>/scripts/origin-cli.sh` (`detect`, `ensure`, `exec`) or direct binary paths (`~/.local/bin/origin`, `/usr/local/bin/origin`, `/opt/homebrew/bin/origin`).
- **CLI `1.5.30+` POSIX prefix allow-rule hygiene:** Never prepend inline `PATH=`, `HOME=`, or `PYTHONPATH=` environment assignments to `run_command` calls. In Antigravity CLI `1.5.30+`, inline environment assignments bypass POSIX command-prefix allow rules and force exact full-command approval on every invocation.

### Hosted Remote Agents (`agy --remote-agent` / Remote Projects)

- **Account eligibility:** Available on Google AI Pro, Google AI Ultra, Gemini Team, and Google Workspace pay-as-you-go with Hosted remote agents enabled. Not available on Free, Google AI Plus, or Gemini Enterprise on Google Cloud.
- **VM bootstrap, secrets, and approvals:** Commit `.agents/environment.json` or configure a persistent `/projects` `setup.sh` script (`1.5.25+`, stored at `/home/antigravity/env-setup.sh`), vendor the plugin via `scripts/install-plugin.sh --repo <repo>` (or `agy plugin install`), store secrets as masked Network secrets or Environment variables via `/credentials` (`/creds`, `1.5.26+`), and select `proceed-in-sandbox` or `always-proceed (turbo)` (`1.5.26+`). Remote file uploads support up to 8 MiB per file (`1.5.29+`, 50 files and 100 MiB total per project), and remote `/swarm` plus `/swarm board` work inside `--remote-agent` sessions (`1.5.28+`).

### Antigravity Python SDK `0.1.24` (`sdk-orchestrator` / `pstack-agy`)

- **Authentication and agent configs:** `google-antigravity >= 0.1.24` defaults to `GEMINI_API_KEY` on the Gemini Developer API, and also supports Vertex AI or Gemini Enterprise (`--vertex`, `GOOGLE_GENAI_USE_VERTEXAI=true`, or `GOOGLE_GENAI_USE_ENTERPRISE=true` with Application Default Credentials `--gcp-project` / `--gcp-location` or an Express API key), plus local Python configs `LiteRTAgentConfig` and `LocalOpenAIAgentConfig`. Consumer Google AI Pro or Ultra OAuth is never used by the Python SDK.
- **Model, sandboxing, and policy confinement:** SDK `0.1.24` sets `DEFAULT_MODEL = "gemini-4-hydrogen"` (matched by `pstack-agy` `DEFAULT_SDK_MODEL = "gemini-4-hydrogen"` and overridable via `--model` or `"sdkModel"` in `~/.config/pstack/antigravity-models.json`). `PstackOrchestrator` configures `RunCommandConfig(enable_sandbox=True)` (disable only for restricted containers with `--no-sandbox`) alongside `[policy.workspace_only(workspaces), policy.deny(RUN_COMMAND, when=BypassSandbox), policy.allow_all()]`.
- **Exception hierarchy:** In `google.antigravity.types`, `AntigravityCancelledError` subclasses `asyncio.CancelledError` (`BaseException`, not `Exception`), so orchestrator loops and webhook workers catch `sdk_cancelled_exception_types()` explicitly and treat cancellation and `AntigravityValidationError` as non-retryable.
