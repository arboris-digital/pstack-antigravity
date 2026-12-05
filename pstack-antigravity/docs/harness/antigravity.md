# pstack in Google Antigravity: Complete Adapter Reference

This document is the Antigravity counterpart to `docs/harness/claude-code.md`. `rules/AGENTS.md` loads the condensed adapter automatically whenever the `pstack` plugin is enabled; this file records the full architecture, command mappings, Remote Project behavior, and SDK orchestrator integration.

## 1. Philosophy Alignment

Upstream `pstack` (Lauren Tan / `@poteto`, v0.15.51) is built on four pillars:
1. **Closed-loop verification** ("Build the Lever", giving agents an agent-friendly CLI and feature map so they prove behavior on the real artifact).
2. **Deep-first rigor before parallelism** (`/poteto-mode`, 22 playbooks, 24 principles, `/architect`, `/arena`, `/interrogate`, `/deslop`, `/no-comments`, `/no-prose`).
3. **Clean context separation** (persistent coordinator owns the playbook, gates, and decision trail; fresh subagents/cloud workers execute isolated units).
4. **Goal-first automation** (separate Goal vs Process, surface tacit knowledge, use unique IDs across tools, wire feedback loops and event/scheduled routines).

Google Antigravity provides native features for every pillar, often stronger than worktree-only workarounds:
- **Native Swarm (`swarm`)** gives workers isolated `share` (worktree-equivalent) or `branch` (clone) workspaces, a shared message board, and per-worker model pinning (`swarm(action="models")`).
- **Dynamic Workflows (`run_workflow`)** runs Python DAGs (`parallel`, `pipeline`, `phase`) over many independent agent tasks.
- **Remote Projects / Remote Agents** (`agy --remote-agent --new-project` or Antigravity App Remote Projects on Google AI Ultra) run agents inside isolated Google-managed cloud VMs that keep working after your laptop sleeps.
- **Built-in Browser Subagent (`browser`)** gives live visual UI verification out of the box when no project-specific CDP/Playwright CLI exists yet.
- **Scheduled Tasks (`schedule` / `/schedule` / `/goal`)** replace Cursor's `/loop` and Grok Bot's scheduled routines.
- **Antigravity Python SDK (`google-antigravity`)** provides a programmable persistent coordinator + Tailscale webhook server (replacing Grok Bot's outer-loop supervisor and `make-bot-ui` webhook routines).

## 2. Complete Mapping Table

### Tools & Slash Commands

| Cursor / Grok Bot | Antigravity Native | Notes |
| --- | --- | --- |
| `/poteto-mode` (`Opt+Enter` Custom Mode) | `/poteto-mode` skill + `pstack-orchestrator` agent (`agy --agent pstack-orchestrator`) | Selecting `pstack-orchestrator` as main agent keeps poteto-mode discipline pinned across every turn. |
| `Task` tool | `invoke_subagent` | Asynchronous by default; never poll in a loop. |
| `Task` fan-out (`environment: "cloud"`) | `swarm` (`workspace: "share"`/`"branch"`), `run_workflow`, or `remote-agent-dispatch` (`agy --remote-agent`) | Use `swarm`/`share` locally for speed; use Remote Projects for heavy builds, overnight runs, or laptop-closed parallelism. |
| `AskQuestion` | `ask_question` | Multi-choice with `(Recommended)` first. |
| Open a todolist / `TodoWrite` | `update_steps` + `todo.md` | Keep `update_steps` to 3 to 12 short phases; store granular checklists in `todo.md` or `.pstack/plans/<slug>.md`. |
| Run another pstack skill (`/name` or **name** skill) | `read_file` on `<plugin_root>/skills/<name>/SKILL.md` | Read the bundled skill file directly and follow it. |
| `/loop` | `schedule` tool (`DurationSeconds` / `CronExpression`), `/schedule`, `/goal` | Pair with `TimerCondition` to wake early when a subagent reports back. |
| `/deslop` (`cursor-team-kit`) | `skills/deslop/SKILL.md` | Bundled directly in this port. |
| `control-ui` (`cursor-team-kit`) | Project `verify-<app>` skill or `browser` subagent | Prefer project CLI (`control-<app>.mjs`) per "Build the Lever"; use `browser` when no CLI exists yet. |
| `control-cli` (`cursor-team-kit`) | Project `verify-<app>` skill or PTY / `run_command` | Capture real command output and exit codes. |
| `update_state` webhook routine + `SendToUser` | `sdk-orchestrator` `webhook_server.py` + `skills/make-bot-ui/SKILL.md` | Stores sender key outside browser/chat/git; binds `0.0.0.0:<port>` for Tailscale. |
| Cursor Automations (`benny`) | `sdk-orchestrator` + `/schedule` + `automations/benny/` | Keep user config outside the pack (`.pstack/benny/` or `.cursor/benny/`). |
| Dr Eggbot / Dr Eggbot v2 | `agents/pstack-designer.md` + `skills/automate-goal/SKILL.md` | Encodes the 5-step Goal/Process/Tacit-Knowledge/IDs/Routines interview + clean v2 migration. |

### Subagent Fields

| Cursor Field | Antigravity Equivalent | Notes |
| --- | --- | --- |
| `subagent_type: generalPurpose` | `TypeName: "self"` (write) or `TypeName: "research"` (read-only) | Use `poteto-agent` inside `/poteto-mode` playbooks. |
| `readonly: true` | `TypeName: "research"` or `pstack-verifier` | Read-only inspection or independent live verification. |
| `readonly: false` | `TypeName: "self"` or `TypeName: "poteto-agent"` | Keeps full tool and MCP access. |
| `environment: "cloud"` | `Workspace: "share"` / `"branch"` locally, or `remote-agent-dispatch` (`agy --remote-agent`) | Pick `share` for local speed and Remote Projects for cloud VM execution. |
| `cloud_base_branch: <b>` | Instruct the worker or Remote Agent to check out `<b>` first | Verify `git rev-parse HEAD` before starting work. |
| `run_in_background: true` | Omit | `invoke_subagent` and `swarm` run asynchronously by default; wait without polling. |
| `resume` | `send_message(Recipient=<conversationId>, Message=...)` | Prefer fresh subagents by default per `poteto-mode`. |
| `file_attachments` | Pass absolute paths in `Prompt`, or stage files under `<Artifact Directory Path>/browser_sandbox/references/` for `browser` | Never inline large binary payloads into prompts. |

### Agent Roles

| Upstream Role | Antigravity Agent File | Default Tier | Purpose |
| --- | --- | --- | --- |
| `poteto-agent` | `agents/poteto-agent.md` | `inherit` | Code-writing & playbook delegate; reads `poteto-mode/SKILL.md` & `worker.md` in full. |
| `comment-sicko` | `agents/comment-sicko.md` | `flash` | Read-only comment killer invoked by `/no-comments`. |
| Cursor Project Coordinator / Grok Bot | `agents/pstack-orchestrator.md` | `pro` | Persistent supervisor: owns playbook, gates, decision trail, and verification swarm. Never writes large diffs inline. |
| Independent PR Verifier | `agents/pstack-verifier.md` | `pro` | Independent verifier that never wrote the code; runs live checks and posts `PASS` / `PASS+NOTES` / `FAIL`. |
| Dr Eggbot v2 | `agents/pstack-designer.md` | `inherit` | Interviews the user to turn messy manual workflows into goal-driven agents, skills, and routines. |

### Model Tiers & Cross-Model Panels

Antigravity has two model surfaces:
1. **`invoke_subagent` `Model` parameter** (coarse tiers): `"inherit"`, `"pro"`, `"flash"`, `"flash_lite"`. Never pass Cursor model slugs (`claude-opus-5-5-xhigh-fast`, `claude-fable-5-2-high`, `grok-4`, `gpt-5`) to `invoke_subagent`.
2. **`swarm` `model` parameter** (exact model IDs): call `swarm(action="models", all=true)` to inspect every model available on your Google AI Ultra / Antigravity account.
3. **`inherit-parent` and `auto`**: map to `Model: "inherit"` on `invoke_subagent`, or omit `model` on `swarm` so workers run on the parent model.

Run `/setup-pstack` (or `node <plugin_root>/scripts/configure-models.mjs`) to write `~/.config/pstack/antigravity-models.json` and sync the `model:` frontmatter in `agents/*.md`.

### Blinded ablation, `/no-prose`, and multi-vendor `eval.md` runs

1. **`/no-prose` instruction inventory.** `/no-prose` inventories `GEMINI.md`, `.agents/rules/**`, `.agents/skills/**`, `.agent/**`, and plugin `rules/AGENTS.md` alongside `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/**`, and `.cursor/skills/**`. Antigravity enforces a 24,000-byte per-file context cap and a 20,000-token `defaultRulesBudget`. Convert mechanically enforceable rules into code, types, lints, tests, or `hooks.json` (`PreToolUse`, `PostToolUse`, `Stop`) runtime checks before keeping prose.
2. **In-session blinded candidates (`invoke_subagent` with `Workspace: "branch"` or `run_workflow`).** Use private isolated runs to measure repo-local prose deltas. Never put multiple blinded candidates on one shared `swarm` board because every swarm worker can read the shared board. Both `invoke_subagent` and `run_workflow` inherit global `~/.gemini/config/plugins/` rules and `SessionStart` hooks, and both accept coarse model tiers only (`inherit`, `pro`, `flash`, `flash_lite`).
3. **Headless multi-vendor blinded candidates (`agy`).** Run `agy --model <slug> --output-format json -p` (or `--output-format stream-json`) with `.agents/plugins.json` set to `{"exclude": [...]}` and `PSTACK_SESSION_HOOK=off`. Headless `agy` runs isolated blinded candidates across entitled Google and Anthropic models, keeps signed-in OAuth, suppresses named global plugins, and writes per-run transcripts to `~/.gemini/antigravity-cli/brain/<conversation_id>/.system_generated/logs/transcript.jsonl`.
4. **Post-hoc cross-vendor judge.** Spawn a single-worker `swarm(action="models")` and `swarm(action="add", model=...)` with zero candidates on the board, or run headless `agy --model <other-vendor>`. Fall back to `invoke_subagent(Model="pro")` (never `flash`) only when `swarm` is unavailable or third-party quota returns HTTP 429.
5. **Remaining isolation boundaries.** `.agents/plugins.json` `"exclude"` requires exact plugin names with no wildcards and does not hide `~/.gemini/antigravity-cli/skills/`, `~/.gemini/skills/`, or builtin plugins. Setting `HOME=<empty-dir>` isolates all plugins but drops cached Google OAuth. The `google-antigravity` Python SDK (`LocalAgentConfig`) supports only `GeminiAPIEndpoint` and `VertexEndpoint` (no Claude or consumer OAuth), though `CustomSystemInstructions` and `LocalAgentConfig().eval()` support Gemini-only hermetic runs.

### Paths & Transcripts

| Artifact | Cursor Path | Antigravity Path | Shared Interop Path |
| --- | --- | --- | --- |
| Global plugin | `~/.cursor/plugins/pstack/` | `~/.gemini/config/plugins/pstack/` | None |
| Workspace plugin | `.cursor-plugin/` | `.agents/plugins/pstack/` | None |
| Project verify skill | `.cursor/skills/verify-<app>/` | `.agents/skills/verify-<app>/` | Canonical in `.agents/skills/verify-<app>/`, symlinked into `.cursor/skills/` |
| Rules & instructions | `.cursor/rules/**`, always-applied rules | `.agents/rules/**`, `.agent/rules/**`, `GEMINI.md`, plugin `rules/AGENTS.md` | Keep always-on files concise under Antigravity's 24,000-byte cap and 20,000-token `defaultRulesBudget`. Use `hooks.json` (`PreToolUse`, `PostToolUse`, `Stop`) for enforceable runtime checks. |
| Model config | `~/.cursor/rules/pstack-models.mdc` | `~/.config/pstack/antigravity-models.json` | None |
| Session transcripts | `~/.cursor/projects/<slug>/agent-transcripts/<uuid>/<uuid>.jsonl` | `invoke_subagent` returns exact `logAbsoluteUri`. `run_workflow` logs exact child conversation UUIDs at `<appDataDir>/brain/<uuid>/.system_generated/logs/transcript.jsonl`. Headless `agy` returns `conversation_id` at `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl`. | Read exact workspace-scoped paths in `/recall`, `/session-pickup`, and `eval.md`. Never glob across `~/.gemini/antigravity/brain/*/` or `~/.gemini/antigravity-cli/brain/*/`. |
| Decision trail | `decisions.tsv` / `.audit/<slug>.tsv` | `decisions.tsv` / `.audit/<slug>.tsv` | Identical TSV format |
| Pause / resume note | `/tmp/<slug>-resume.md` | `.pstack/resume.md` (or `/tmp/<slug>-resume.md`) | Identical markdown checkpoint |

### Cursor-only features

Antigravity has no hosted Bugbot trigger or Cursor built-in PR tool, and it replaces Cursor Automations and Cloud Agent with native equivalents:

| Cursor Feature | Antigravity Behavior |
| --- | --- |
| `Bugbot` | No hosted Bugbot trigger. Triage existing GitHub Bugbot PR review threads with `gh pr` and `watch-pr`; skip steps that start or configure Bugbot when no Bugbot check exists. |
| `built-in PR tool` | Use `gh pr` on `github.com` remotes or `origin pr` on `origin.cursor.com` remotes. |
| `Cursor Automations` (`benny`, `update_state`, `api2.cursor.sh/automations`, `SendToUser`) | Use `sdk-orchestrator`, `schedule` / `/schedule`, and `skills/make-bot-ui/SKILL.md`. |
| `Cloud Agent` | Use `Workspace: "share"` / `"branch"` locally or `skills/remote-agent-dispatch/SKILL.md` (`agy --remote-agent`) for cloud VMs. |

## 3. Dual-Forge Integration: GitHub & Cursor Origin

GitHub (`gh`) and Cursor Origin (`origin`) are equal first-class git forges locally and inside Antigravity Remote Project VMs. Forge selection reads `git remote get-url origin` automatically so GitHub-only repositories never need `origin` installed:

- **GitHub (`github.com` remote).** Routes PR operations to `gh pr` and CI watching to the bundled `skills/poteto-mode/scripts/watch-pr/watch-pr` script. Antigravity Remote Projects connect GitHub repositories via native OAuth automatically.
- **Cursor Origin (`origin.cursor.com` remote).** Routes PR and stack operations to `origin pr` and `origin stack`, resolving `origin` from `PATH`, `~/.local/bin/origin`, `/usr/local/bin/origin`, or `/opt/homebrew/bin/origin`.
- **Helper script (`<plugin_root>/scripts/origin-cli.sh`).**
  - `origin-cli.sh detect [--repo <path>]` inspects `git remote get-url origin`, `gh`, and `origin` availability and auth state, then outputs JSON containing `isGitHubRemote`, `isOriginRemote`, and `recommendedForge` (`gh`, `origin`, or `none`).
  - `origin-cli.sh ensure [--dry-run]` installs `origin` inside a fresh VM if missing (`curl -fsSL https://downloads.cursor.com/origin/install.sh | sh`) and exits `10` with the `origin auth login` step when authentication is required.
  - `origin-cli.sh exec <args...>` runs the resolved `origin` binary with a clean `PATH`.
- **SessionStart hook (`hooks/session-start.mjs`).** Runs a fast, read-only check on session start (no network calls) and injects a 1 to 3 line orientation note reporting:
  1. For `origin.cursor.com` remotes, whether `origin` is installed (or how to install it via `scripts/origin-cli.sh ensure` and `origin auth login`) and to use `origin pr` and `origin stack`.
  2. For `github.com` remotes, whether `gh` is available on `PATH` and to use `gh pr` and `watch-pr`.
  3. Whether a shared `.pstack/resume.md`, `.pstack/plans/`, `.audit/`, or `decisions.tsv` handoff artifact exists from a prior Cursor, Grok Bot, or Antigravity run.
