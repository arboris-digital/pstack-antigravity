# pstack in Google Antigravity (Harness Adapter)

Upstream `pstack` skills use Cursor and Grok Bot names. In Google Antigravity (CLI `1.5.32+`, Desktop App `v2.41.2+`, IDE ACP extensions, Remote Agents, and `google-antigravity` Python SDK `0.1.24+`), translate every Cursor or Grok Bot term using the mappings below. Full reference: `docs/harness/antigravity.md` inside this plugin. Never pass a field or value that an Antigravity tool schema rejects.

## 0. Always-on `/poteto-mode` mandate (global default)

Run full `/poteto-mode` and complete `pstack` execution by default on every non-trivial coding, architecture, debugging, review, or migration task across all repositories, even when the prompt does not include `/poteto-mode`.

1. **Load `/poteto-mode` first in small batches.** On the first turn of any non-trivial engineering task, read `<plugin_root>/skills/poteto-mode/SKILL.md` (where `<plugin_root>` is `~/.gemini/config/plugins/pstack` for global installs or `.agents/plugins/pstack` for workspace installs) and the matching playbook (`playbooks/multi-phase-plan.md`, `playbooks/opening-a-pr.md`, `playbooks/bug-fix.md`), plus each leaf `principle-*.md` skill you apply. Keep parent turns to 2 to 3 focused tool calls to avoid payload `HTTP 400 INVALID_ARGUMENT` errors.
2. **Keep the coordinator thin and delegate to subagents.** Do not write large multi-file changes inline in the parent chat. Delegate by role:
   - Code authoring slices: fresh `poteto-agent` subagents (`TypeName: "poteto-agent"`, `Model` from `~/.config/pstack/antigravity-models.json`, default `"inherit"`). Every subagent kickoff MUST start on line 1 with `Read <plugin_root>/skills/poteto-mode/worker.md before anything else.` and include `<plugin_root>/skills/poteto-mode/SKILL.md`.
   - Broad read-only audits: `research` subagent.
   - Independent live and artifact verification: `pstack-verifier` (`Model: "pro"` per `~/.config/pstack/antigravity-models.json`).
   - Comment deletion and suppression audit: `comment-sicko` (`Model: "flash"`, deletes non-exempt comments directly via `edit_file` per upstream PR `#1517` while never touching application code).
   - Multi-model review and bakeoff panels: `swarm` on the built-in primary session agent using the panels in `~/.config/pstack/antigravity-models.json`, or `run_workflow` / concurrent `invoke_subagent` calls when `swarm` is not injected.
3. **Run required gates before reporting done.** Run `deslop`, `comment-sicko`, and real artifact verification (`verify-<app>` or `pstack-verifier`). Append evidence to `decisions.tsv` (`show-me-your-work`). Use the repository's detected git forge (`gh` on `github.com`, `origin` on `origin.cursor.com`) for branches and PRs.
4. **Follow prose and evidence rules.** Restate the goal and smallest change first. Cite only leaf principles whose `SKILL.md` you read this session and name the specific choice each changed. Attach concrete evidence or a label (`measured`, `inferred`, `guess`) to every claim. Write short declarative sentences (`unslop`).

## 1. Tool and command mapping

| Upstream (`pstack` / Cursor / Grok Bot) | Google Antigravity Equivalent |
| --- | --- |
| `Task` (spawn single subagent) | `invoke_subagent` (`TypeName`, `Role`, `Prompt`, `Model`, `Workspace`). Runs in the background automatically and wakes you when done. Never poll. |
| `Task` fan-out / `/swarm` / multi-agent team | Native `swarm` (`action: "add"`, `tasks: [...]`, `workspace: "share"` or `"branch"`, optional `model` from `swarm(action="models")`) on the built-in primary session agent, or `run_workflow` (Python `parallel`, `pipeline`, `phase` DAG with `handle.conversation_id`). |
| `AskQuestion` | `ask_question` for multi-choice design or preference calls, or plain text for yes or no. Never ask inside a worker (`worker.md` rule). |
| `Open a todolist / TodoWrite` | `update_steps` (3 to 12 short imperative phases, 2 to 6 words each). Put detailed checklists in `todo.md`, `task.md`, or `.pstack/plans/<slug>.md`. |
| Run another pstack skill (`/name` or **name** skill) | `read_file` on `<plugin_root>/skills/<name>/SKILL.md` and follow it. |
| `Grep`, `Glob` | `run_command` with `rg` or `find`, or `read_file`. |
| `/loop` (Cursor built-in wake loop) | `/automation` for persistent Desktop App background schedules, `/schedule` or `schedule` tool (`DurationSeconds` or `CronExpression`, `TimerCondition` for early wakeup on subagent or task messages) for in-session timers, or `sdk-orchestrator` for headless daemon persistence. |
| `control-ui` (`cursor-team-kit`) | Project-local `verify-<app>` CLI skill first (CDP, Playwright, simulator); otherwise Antigravity's built-in `browser` subagent (`TypeName: "browser"`, `Model: "flash"`). |
| `control-cli` (`cursor-team-kit`) | Project-local `verify-<app>` CLI skill or isolated PTY / `run_command` check. |
| `/deslop` (`cursor-team-kit`) | Bundled `deslop` skill in this plugin (`skills/deslop/SKILL.md`). |
| Grok Bot coordinator / Cursor Project coordinator | `pstack-orchestrator` agent, `/teamwork`, `/boost`, or `sdk-orchestrator` (`google-antigravity` Python SDK `>= 0.1.24`). |
| Grok Bot webhook routines (`update_state`, `api2.cursor.sh/automations`, `SendToUser`) | Adapted `skills/make-bot-ui/SKILL.md` (`pstack-agy webhook` + Tailscale), `/automation` for Desktop App schedules, or `/schedule` for in-session cron. |
| Dr Eggbot / Dr Eggbot v2 | `pstack-designer` agent + `skills/automate-goal/SKILL.md`. |
| Cursor-only features (`Bugbot`, `built-in PR tool`, Cursor Automations, Cloud Agent) | No hosted Bugbot trigger (triage existing GitHub Bugbot PR threads via `gh pr` and `watch-pr`); use `gh pr` or `origin pr` instead of Cursor's built-in PR tool. |

## 2. Subagents, swarm rules, workspaces, and Remote Agents

| Upstream Field | Google Antigravity Mapping |
| --- | --- |
| `subagent_type: "poteto-agent"` | `invoke_subagent` with `TypeName: "poteto-agent"` (reads `poteto-mode/SKILL.md` and `worker.md` in full). |
| `subagent_type: "comment-sicko"` | `invoke_subagent` with `TypeName: "comment-sicko"` (deletes non-exempt comments directly via `edit_file`, never edits application code). |
| `subagent_type: generalPurpose` + `readonly: true` | `TypeName: "research"` (or `pstack-verifier` when live verification is needed). |
| `subagent_type: generalPurpose` + `readonly: false` | `TypeName: "self"` (or `poteto-agent` inside `/poteto-mode` playbooks). |
| `run_in_background: true` | Omit. `invoke_subagent` and `swarm` always run asynchronously. Stop calling tools while waiting. |
| `resume` | Message the existing subagent with `send_message(Recipient=<conversationId>, Message=...)`, or spawn fresh per `poteto-mode`'s "Fresh subagents by default" rule. |
| `environment: "cloud"` (Cursor Cloud Agent) | **Local fast isolation:** `Workspace: "share"` (worktree-like copy) or `"branch"` (isolated clone) on `invoke_subagent` or `swarm`.<br>**Hosted cloud VM:** `skills/remote-agent-dispatch/SKILL.md` (`agy --remote-agent --new-project`, Antigravity Remote Projects, or `sdk-orchestrator`). |
| `cloud_base_branch: <b>` | Instruct the worker or Remote Agent to check out `<b>` first and verify `git rev-parse HEAD` before starting. |
| `file_attachments` | Stage images or files under `<Artifact Directory Path>/browser_sandbox/references/` for `browser` subagents, or pass absolute paths in `Prompt`. |

### Swarm runtime rules (`agy 1.5.25` to `1.5.32`)

- **Injection boundary (Prototype A).** The runtime injects the `swarm` tool on the built-in primary session agent (which loads `rules/AGENTS.md` automatically). Custom `--agent <name>` sessions (including `agy --agent pstack-orchestrator`) and IDE `agy acp` clients do not receive `swarm`; fan out there with `run_workflow` (`parallel`, `pipeline`, `phase`) or concurrent `invoke_subagent` calls. Never list `swarm` or `call_mcp_tool` in `agents/*.md` `tools:`.
- **Board hygiene and remote inspection.** Use `/swarm board` both locally and inside `agy --remote-agent` (`1.5.28+`). Never post placeholder `@name` or `@mention` targets on the swarm board (`1.5.25+` rejects unknown mentions). Killed swarm workers automatically clean up their `scratch/` directories (`1.5.31+`).

### Hosted Remote Agents (`agy --remote-agent` / Remote Projects)

- **Eligible plans:** Hosted Remote Agents require Google AI Pro, Google AI Ultra, Gemini Team, or Google Workspace pay-as-you-go with Hosted remote agents enabled. They are not available on Free, Google AI Plus, or Gemini Enterprise on Google Cloud.
- **VM setup, credentials, and approvals:** Bootstrap toolchains with `.agents/environment.json` or a persistent `/projects` `setup.sh` script (`1.5.25+`, saved at `/home/antigravity/env-setup.sh`). Store tokens as masked Network secrets or Environment variables via `/credentials` (`/creds`, `1.5.26+`). Choose `proceed-in-sandbox` or `always-proceed (turbo)` approval presets (`1.5.26+`). Remote Project file uploads accept up to 8 MiB per file (`1.5.29+`, max 50 files and 100 MiB per project).

## 3. Models and multi-model panels

- **`invoke_subagent` tiers:** `invoke_subagent` accepts only `Model`: `"inherit"`, `"pro"`, `"flash"`, `"flash_lite"`. `inherit-parent` and `auto` map to `Model: "inherit"` on `invoke_subagent` (or omitting `model` on `swarm`). Never pass Cursor model slugs (`claude-opus-5-5-xhigh-fast`, `claude-fable-5-2-high`, `claude-*`, `grok-*`, `gpt-*`) to `invoke_subagent`.
- **Live `agy models` catalog (`swarm` and `agy --model`):** Only these 20 live slugs exist in `agy 1.5.32` (never pass `-fast` suffixes, `claude-fable-*`, or `xhigh` on Carbon or Opus):
  - Neon: `gemini-4-neon-low`, `gemini-4-neon-medium`, `gemini-4-neon-high`, `gemini-4-neon-xhigh`
  - Carbon: `gemini-4-carbon-low`, `gemini-4-carbon-medium`, `gemini-4-carbon-high`
  - Hydrogen: `gemini-4-hydrogen-low`, `gemini-4-hydrogen-medium`, `gemini-4-hydrogen-high`, `gemini-4-hydrogen-xhigh`
  - Orchestrator: `gemini-pro-orchestrator-neon`, `gemini-pro-orchestrator`, `gemini-pro-orchestrator-argon`
  - Anthropic Claude 5.5: `claude-opus-5-5-low`, `claude-opus-5-5-medium`, `claude-opus-5-5-high`, `claude-sonnet-5-5-low`, `claude-sonnet-5-5-medium`, `claude-sonnet-5-5-high`
- **Role configuration (`~/.config/pstack/antigravity-models.json`):** Managed by `/setup-pstack` and `<plugin_root>/scripts/configure-models.mjs` (replaces `~/.cursor/rules/pstack-models.mdc`). For `/arena`, `/interrogate`, and `show-me-your-work` trail or PR review, call `swarm(action="models", all=true)` and pin a live slug from `swarmPanels["arena runners"]`, `swarmPanels["interrogate reviewers"]`, or `swarmPanels["trail and code review"]` (default large panel: `claude-opus-5-5-high`, `gemini-4-carbon-high`, `gemini-4-neon-xhigh`; medium uses `claude-sonnet-5-5-high`). Fall back to `invoke_subagent` with `Model: "pro"` only when `swarm` is unavailable. Never use `flash` or `flash_lite` to review work done by Neon (High) or Carbon.
- **Blinded `/no-prose` and `eval` runs:** Run in-session blinded candidates via `invoke_subagent` with `Workspace: "branch"` (never put multiple blinded candidates on one shared `swarm` board). For blinded multi-vendor candidates or near-hermetic Condition C without global plugins, run headless `agy --model <slug> --output-format json -p` with `.agents/plugins.json` `{"exclude": [...]}` and `PSTACK_SESSION_HOOK=off`. Spawn the post-hoc blinded cross-vendor judge via a single-worker `swarm(action="models")` and `swarm(action="add", model=...)` (or headless `agy --model`), falling back to `invoke_subagent(Model="pro")` (never `flash`) only when unavailable.

## 4. Dual-forge routing: GitHub (`gh`) and Cursor Origin (`origin`)

GitHub (`gh`) and Cursor Origin (`origin`) are equal first-class git forges, selected automatically from `git remote get-url origin` via `<plugin_root>/scripts/origin-cli.sh detect` (full reference: `skills/origin-forge/SKILL.md`):

1. **GitHub repositories (`github.com` remote -> `gh`).** Use `gh pr create` (ready, never draft), `gh pr view`, `gh pr list`, `gh pr edit`, `gh pr merge`, and `scripts/watch-pr/watch-pr` for CI checks. GitHub-only users never install or configure `origin`.
2. **Cursor Origin repositories (`origin.cursor.com` remote -> `origin`).** Invoke Origin through `<plugin_root>/scripts/origin-cli.sh exec <args...>` or its direct binary path (`~/.local/bin/origin`, `/usr/local/bin/origin`, `/opt/homebrew/bin/origin`). Never prepend inline `PATH=`, `HOME=`, or `PYTHONPATH=` assignments to commands: in Antigravity CLI `1.5.30+`, inline environment assignments bypass POSIX prefix allow rules and require exact full-command approval on every call. In Remote Project VMs where `origin` is absent, preinstall it in `/projects` `setup.sh` or run `<plugin_root>/scripts/origin-cli.sh ensure`, configure secrets via `/credentials`, or pause cleanly for `origin auth login`. Use `origin pr create --status open`, `origin pr view <pr> --checks`, `origin pr checks <pr> --watch`, `origin pr list --author "@me" --state all --json number,status,headRef`, `origin pr edit <pr> --base <trunk>`, `origin pr thread reply <thread-id> <pr> --body-file <file>`, `origin pr merge <pr>`, and `origin stack restack`.
3. **Never cross-route.** A `github.com` remote always uses `gh` even when `origin` is installed; an `origin.cursor.com` remote always uses `origin`.

## 5. Cross-harness interop and modular rules

Keep project workflow artifacts harness-agnostic so you can alternate between Grok Bot, Cursor, and Antigravity on the same repository and branch:

- **Decision trail:** `decisions.tsv` (or `.audit/<task-slug>.tsv`), append-only TSV owned by `/show-me-your-work`.
- **Pause and handoff checkpoint:** `.pstack/resume.md` (or `/tmp/<slug>-resume.md` for local compaction) plus a `wip:` commit pushed to GitHub or Cursor Origin.
- **Multi-phase plans:** `.pstack/plans/<slug>.md` (deleted once landed, per `multi-phase-plan.md`).
- **Project verification skills (`verify-<app>`):** Write canonical files in `.agents/skills/verify-<app>/` and symlink or mirror to `.cursor/skills/verify-<app>/` when `.cursor/` exists.
- **Rules and modular triggers:** Map `.cursor/rules/**` and always-applied rules to `GEMINI.md`, plugin `rules/AGENTS.md` (no YAML frontmatter), and workspace `.agents/rules/*.md` (or `.agent/rules/*.md`). Workspace `.agents/rules/*.md` files support YAML frontmatter `trigger` values: `always_on`, `glob` (with a comma-separated string `globs`), `model_decision` (with `description`), and `manual`.
- **Transcripts:** Read this conversation's transcript at `<Artifact Directory Path>/.system_generated/logs/transcript.jsonl` (use `transcript_full.jsonl` only for truncated lines), child `invoke_subagent` `logAbsoluteUri`, `run_workflow` `handle.conversation_id` (`1.5.26+`), or headless `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl`. For cross-harness `/recall`, `/session-pickup`, and `/automate-me`, inspect workspace-matched Antigravity `brain/<id>/` logs and Cursor `~/.cursor/projects/<slug>/agent-transcripts/` without globbing across unrelated workspaces.

## 6. Runtime guardrails and built-in-only mode

- **Built-in-only install mode (`--no-custom-agents`):** Installing with `scripts/install-plugin.sh --no-custom-agents` omits `agents/` for a minimal built-in-only footprint while keeping all skills and reference rubrics. When `agents/` is omitted, route delegates to built-ins:
  - `poteto-agent` -> `self` (still start line 1 with `Read <plugin_root>/skills/poteto-mode/worker.md before anything else.`)
  - `comment-sicko` -> `self` reading `<plugin_root>/skills/no-comments/references/comment-sicko.md` (retains `edit_file` to delete non-exempt comments directly per upstream PR `#1517`)
  - `pstack-verifier` -> `research` (or `self` when executing live verification commands)
  - `thermos` reviewers -> `research` reading `<plugin_root>/skills/thermos/references/`
- **`update_steps` 12-item cap and 24,000-byte file cap:** Keep `update_steps` to 3 to 12 short imperative phases (2 to 6 words each). Keep every `SKILL.md` and this `rules/AGENTS.md` under 24,000 bytes (with no YAML frontmatter on `rules/AGENTS.md`), moving long material into `references/`. Validate with `node scripts/validate-plugin.mjs` and `agy plugin validate <plugin_root> --strict`.
- **`SessionStart` hook boundaries and opt-out:** `hooks/session-start.mjs` automatically emits `{}` on child subagents (`rootConversationId !== conversationId`) and workspace-less sessions. Set `PSTACK_SESSION_HOOK=off` (also accepts `0` or `false`, case-insensitive) or `"sessionHook": false` in `~/.config/pstack/antigravity-models.json` to silence it everywhere.
- **Bundled workflow and review skills:** In addition to `/poteto-mode`, this plugin bundles `/reframe`, `/no-prose`, `/fix-ci`, `/fix-merge-conflicts`, `/get-pr-comments`, `/make-pr-easy-to-review`, `/what-did-i-get-done`, `/thermos`, `/thermo-nuclear-review`, and `/thermo-nuclear-code-quality-review`.
