# pstack in Google Antigravity: Complete Adapter Reference

This document is the Antigravity counterpart to `docs/harness/claude-code.md`. `rules/AGENTS.md` loads the condensed adapter automatically whenever the `pstack` plugin is enabled; this file records the full architecture, command mappings, Remote Project behavior, and SDK orchestrator integration.

## 1. Philosophy Alignment

Upstream `pstack` (Lauren Tan / `@poteto`, v0.15.46) is built on four pillars:
1. **Closed-loop verification** ("Build the Lever", giving agents an agent-friendly CLI and feature map so they prove behavior on the real artifact).
2. **Deep-first rigor before parallelism** (`/poteto-mode`, 22 playbooks, 24 principles, `/architect`, `/arena`, `/interrogate`, `/deslop`, `/no-comments`).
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
| `/loop` | `schedule` tool (`DurationSeconds` / `CronExpression`), `/schedule`, `/goal` | Pair with `TimerCondition` to wake early when a subagent reports back. |
| `/deslop` (`cursor-team-kit`) | `skills/deslop/SKILL.md` | Bundled directly in this port. |
| `control-ui` (`cursor-team-kit`) | Project `verify-<app>` skill or `browser` subagent | Prefer project CLI (`control-<app>.mjs`) per "Build the Lever"; use `browser` when no CLI exists yet. |
| `control-cli` (`cursor-team-kit`) | Project `verify-<app>` skill or PTY / `run_command` | Capture real command output and exit codes. |
| `update_state` webhook routine + `SendToUser` | `sdk-orchestrator` `webhook_server.py` + `skills/make-bot-ui/SKILL.md` | Stores sender key outside browser/chat/git; binds `0.0.0.0:<port>` for Tailscale. |
| Cursor Automations (`benny`) | `sdk-orchestrator` + `/schedule` + `automations/benny/` | Keep user config outside the pack (`.pstack/benny/` or `.cursor/benny/`). |
| Dr Eggbot / Dr Eggbot v2 | `agents/pstack-designer.md` + `skills/automate-goal/SKILL.md` | Encodes the 5-step Goal/Process/Tacit-Knowledge/IDs/Routines interview + clean v2 migration. |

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
1. **`invoke_subagent` `Model` parameter** (coarse tiers): `"inherit"`, `"pro"`, `"flash"`, `"flash_lite"`.
2. **`swarm` `model` parameter** (exact model IDs): call `swarm(action="models", all=true)` to inspect every model available on your Google AI Ultra / Antigravity account.

Run `/setup-pstack` (or `node <plugin_root>/scripts/configure-models.mjs`) to write `~/.config/pstack/antigravity-models.json` and sync the `model:` frontmatter in `agents/*.md`.

### Paths & Transcripts

| Artifact | Cursor Path | Antigravity Path | Shared Interop Path |
| --- | --- | --- | --- |
| Global plugin | `~/.cursor/plugins/pstack/` | `~/.gemini/config/plugins/pstack/` | None |
| Workspace plugin | `.cursor-plugin/` | `.agents/plugins/pstack/` | None |
| Project verify skill | `.cursor/skills/verify-<app>/` | `.agents/skills/verify-<app>/` | Canonical in `.agents/skills/verify-<app>/`, symlinked into `.cursor/skills/` |
| Model config | `~/.cursor/rules/pstack-models.mdc` | `~/.config/pstack/antigravity-models.json` | None |
| Session transcripts | `~/.cursor/projects/<slug>/agent-transcripts/<uuid>/<uuid>.jsonl` | `<Artifact Directory Path>/.system_generated/logs/transcript.jsonl` (`~/.gemini/antigravity/brain/<id>/...`) | Read both in `/recall` and `/session-pickup` |
| Decision trail | `decisions.tsv` / `.audit/<slug>.tsv` | `decisions.tsv` / `.audit/<slug>.tsv` | Identical TSV format |
| Pause / resume note | `/tmp/<slug>-resume.md` | `.pstack/resume.md` (or `/tmp/<slug>-resume.md`) | Identical markdown checkpoint |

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
