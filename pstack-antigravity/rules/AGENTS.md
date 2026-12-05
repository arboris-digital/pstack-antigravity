# pstack in Google Antigravity (Harness Adapter)

Upstream `pstack` skills use Cursor and Grok Bot names. In Google Antigravity, translate every Cursor or Grok Bot primitive using the mappings below. Full reference: `docs/harness/antigravity.md` inside this plugin. Never pass a field or value an Antigravity tool schema rejects.

## 0. Always-On `/poteto-mode` Mandate (Global Default)

The user requires **full `/poteto-mode` and complete `pstack` execution by default** on every non-trivial coding, architecture, debugging, review, or migration task across all repositories (even if the user does not explicitly type `/poteto-mode` in the prompt).

1. **Load `/poteto-mode` first (in small batches):** On the first turn of any non-trivial engineering task, read `<plugin_root>/skills/poteto-mode/SKILL.md` (where `<plugin_root>` is `~/.gemini/config/plugins/pstack` for global installs or `.agents/plugins/pstack` for workspace installs) and the relevant playbook (`playbooks/multi-phase-plan.md`, `playbooks/opening-a-pr.md`, `playbooks/bug-fix.md`, etc.), plus the leaf `principle-*.md` skills you actually apply. Keep every parent turn to **2–3 small, focused tool calls max** to avoid payload/context `HTTP 400 INVALID_ARGUMENT` errors.
2. **Thin coordinator + real subagent delegation:** Do NOT write large multi-file implementations directly in the main chat. Keep the parent chat thin as the coordinator and delegate:
   - Code authoring slices -> fresh `poteto-agent` subagents (`TypeName: "poteto-agent"`, `Model` from `~/.config/pstack/antigravity-models.json`, default `"inherit"`). Every subagent kickoff MUST start on line 1 with:
     `Read <plugin_root>/skills/poteto-mode/worker.md before anything else.`
     and include `<plugin_root>/skills/poteto-mode/SKILL.md`.
   - Broad read-only audits -> `research` subagent.
   - Independent live/artifact verification -> `pstack-verifier` (`Model: "pro"` per `~/.config/pstack/antigravity-models.json`).
   - Comment & suppression audit -> `comment-sicko` (`Model: "flash"`).
   - Multi-model review/bakeoff panels -> `swarm` using the panels in `~/.config/pstack/antigravity-models.json`.
3. **Required gates before reporting done:** Run `deslop`, `comment-sicko`, real artifact verification (`verify-<app>` / `pstack-verifier`), append evidence to `decisions.tsv` (`show-me-your-work`), and use the repo's detected git forge (`gh` on `github.com`, `origin` on `origin.cursor.com`) for branches and PRs.
4. **Prose & evidence discipline:** Restate the goal and smallest change first; cite only leaf principles whose `SKILL.md` you read this session and name the specific choice each shaped; attach concrete evidence or label (`measured`, `inferred`, `guess`) to every claim; write short declarative prose (`unslop`).

## 1. Tool & Primitive Mapping

| Upstream (`pstack` / Cursor / Grok Bot) | Google Antigravity Equivalent |
| --- | --- |
| `Task` (spawn single subagent) | `invoke_subagent` (`TypeName`, `Role`, `Prompt`, `Model`, `Workspace`). Runs in the background automatically and wakes you when done; never poll. |
| `Task` fan-out / `/swarm` / multi-agent team | Native `swarm` (`action: "add"`, `tasks: [...]`, `workspace: "share"` or `"branch"`, optional `model` from `swarm(action="models")`) or `run_workflow` (Python `parallel` / `pipeline` / `phase` DAG). |
| `AskQuestion` | `ask_question` (for multi-choice design/preference calls) or plain text for simple yes/no. Never ask inside a worker (`worker.md` rule). |
| `Open a todolist / TodoWrite` | `update_steps` (3–12 short imperative phases, 2–6 words each); put detailed checklists in `todo.md`, `task.md`, or `.pstack/plans/<slug>.md`. |
| Run another pstack skill (`/name` or **name** skill) | `read_file` on `<plugin_root>/skills/<name>/SKILL.md` and follow it. |
| `Grep`, `Glob` | `run_command` with `rg` / `find` (or `read_file`). |
| `/loop` (Cursor built-in wake loop) | `schedule` tool (`DurationSeconds` or `CronExpression`, `TimerCondition` for early wakeup on subagent/task messages) or `/schedule` / `/goal` slash commands, or `sdk-orchestrator` daemon for cross-session persistence. |
| `control-ui` (`cursor-team-kit`) | Project-local `verify-<app>` CLI skill first (CDP / Playwright / simulator); otherwise Antigravity's built-in `browser` subagent (`TypeName: "browser"`, `Model: "flash"`). |
| `control-cli` (`cursor-team-kit`) | Project-local `verify-<app>` CLI skill or isolated PTY / `run_command` harness. |
| `/deslop` (`cursor-team-kit`) | Bundled `deslop` skill in this plugin (`skills/deslop/SKILL.md`). |
| Grok Bot coordinator / Cursor Project coordinator | `pstack-orchestrator` agent, `/teamwork`, `/boost`, or `sdk-orchestrator` (`google-antigravity` Python SDK). |
| Grok Bot webhook routines (`update_state`, `api2.cursor.sh/automations`, `SendToUser`) | See adapted `skills/make-bot-ui/SKILL.md` (Antigravity SDK webhook server + Tailscale) or `/schedule` for cron routines. |
| Dr Eggbot / Dr Eggbot v2 | `pstack-designer` agent + `skills/automate-goal/SKILL.md`. |
| Cursor-only features (`Bugbot`, `built-in PR tool`, Cursor Automations, Cloud Agent) | No hosted Bugbot trigger (triage existing GitHub Bugbot PR threads via `gh pr` / `watch-pr`); use `gh pr` or `origin pr` instead of Cursor's built-in PR tool. |

## 2. Subagents, Workspaces & Remote Agents

| Upstream Field | Google Antigravity Mapping |
| --- | --- |
| `subagent_type: "poteto-agent"` | `invoke_subagent` with `TypeName: "poteto-agent"` (reads `poteto-mode/SKILL.md` and `worker.md` in full). |
| `subagent_type: "comment-sicko"` | `invoke_subagent` with `TypeName: "comment-sicko"`. |
| `subagent_type: generalPurpose` + `readonly: true` | `TypeName: "research"` (or `pstack-verifier` when live verification is needed). |
| `subagent_type: generalPurpose` + `readonly: false` | `TypeName: "self"` (or `poteto-agent` inside `/poteto-mode` playbooks). |
| `run_in_background: true` | Omit — `invoke_subagent` and `swarm` are always asynchronous. Stop calling tools when waiting. |
| `resume` | Message the existing subagent with `send_message(Recipient=<conversationId>, Message=...)`, or spawn fresh per `poteto-mode`'s "Fresh subagents by default" rule. |
| `environment: "cloud"` (Cursor Cloud Agent) | **Local / fast isolation:** `Workspace: "share"` (git worktree-like copy) or `"branch"` (isolated clone) on `invoke_subagent` / `swarm`.<br>**True cloud VM execution (Google AI Ultra):** use `skills/remote-agent-dispatch/SKILL.md` (`agy --remote-agent --new-project`, Antigravity Remote Projects, or `sdk-orchestrator`). |
| `cloud_base_branch: <b>` | Instruct the worker/Remote Agent to check out `<b>` first and verify `git rev-parse HEAD` before starting. |
| `file_attachments` | Stage images/files under `<Artifact Directory Path>/browser_sandbox/references/` for `browser` subagents, or pass absolute paths in `Prompt`. |

## 3. Models & Multi-Model Panels

- `invoke_subagent` accepts only `Model`: `"inherit"`, `"pro"`, `"flash"`, `"flash_lite"`. Never pass a Cursor slug (like `claude-opus-5-5-xhigh-fast`) to `invoke_subagent`.
- `swarm(action="add")` accepts full model IDs returned by `swarm(action="models", all=true)`. For multi-model `/arena`, `/interrogate`, or `show-me-your-work` trail/PR reviews, query `swarm(action="models")` first and pin `gemini-4-carbon-high`, `gemini-4-neon-xhigh`, or `claude-opus-5-5-high` from `~/.config/pstack/antigravity-models.json` when entitled; only if `swarm` is unavailable, fall back to `invoke_subagent` with `Model: "pro"` (NEVER `flash` or `flash_lite` to review work done by Neon (High) or Carbon) and state that explicitly.
- User model overrides live in `~/.config/pstack/antigravity-models.json` (managed by `/setup-pstack` and `<plugin_root>/scripts/configure-models.mjs`). If absent, default to:
  - Code / architecture / judgment / prose (`poteto-agent`, `pstack-orchestrator`): `inherit` (or `pro`)
  - Trail / code / PR review (`show-me-your-work`, `trail-reviewer`): `gemini-4-carbon-high` or `gemini-4-neon-xhigh` via `swarm` (`pro` fallback on `invoke_subagent`; never `flash`)
  - Mechanical / research / verification (`research`, `pstack-verifier`, `comment-sicko`): `flash` for mechanical lookup/comment scans, `pro` for verification (`pstack-verifier`)
  - Review / design panels (`arena`, `interrogate`): distinct families via `swarm` models when available, else `pro` / `inherit`.
- `inherit-parent` and `auto` map to `Model: "inherit"` on `invoke_subagent` (or omitting `model` on `swarm`); never pass Cursor model slugs (`claude-*`, `grok-*`, `gpt-*`) to `invoke_subagent`. `~/.config/pstack/antigravity-models.json` replaces `~/.cursor/rules/pstack-models.mdc`.
- For blinded `/no-prose` or `eval` candidates, run `invoke_subagent` with `Workspace: "branch"` (never put multiple blinded candidates on one shared `swarm` board); for blinded multi-vendor candidates or near-hermetic Condition C without global plugins, run headless `agy --model <slug> --output-format json -p` with `.agents/plugins.json` `{"exclude": [...]}` and `PSTACK_SESSION_HOOK=off`.
- Spawn the post-hoc blinded cross-vendor judge in a single-worker `swarm(action="models")` / `swarm(action="add", model=...)` (or headless `agy --model`), falling back to `invoke_subagent(Model="pro")` (never `flash`) only when unavailable.

## 4. Dual-Forge Routing: GitHub (`gh`) & Cursor Origin (`origin`)

GitHub (`gh`) and Cursor Origin (`origin`) are equal first-class forges, selected automatically from the repository's git remote via `<plugin_root>/scripts/origin-cli.sh detect` (full reference: `skills/origin-forge/SKILL.md`):

1. **GitHub repositories (`github.com` remote -> `gh`):** Use `gh pr create` (ready, never draft), `gh pr view`, `gh pr list`, `gh pr edit`, `gh pr merge`, and `scripts/watch-pr/watch-pr` for CI checks. GitHub-only users never need to install or configure `origin`.
2. **Cursor Origin repositories (`origin.cursor.com` remote -> `origin`):** Locate `origin` via `command -v origin`, `$HOME/.local/bin/origin`, or `/usr/local/bin/origin` (prepend `export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"` or call `<plugin_root>/scripts/origin-cli.sh`). In Remote Project VMs where `origin` is absent, run `<plugin_root>/scripts/origin-cli.sh ensure` and pause cleanly for the user to run `origin auth login` (never ask for, print, or store credentials). Use `origin pr create --status open`, `origin pr view <pr> --checks`, `origin pr checks <pr> --watch`, `origin pr list --author "@me" --state all --json number,status,headRef`, `origin pr edit <pr> --base <trunk>`, `origin pr thread reply <thread-id> <pr> --body-file <file>`, `origin pr merge <pr>`, and `origin stack restack`.
3. **Never cross-route:** A `github.com` remote always resolves to `gh` even if `origin` CLI is installed locally; an `origin.cursor.com` remote always resolves to `origin`.

## 5. Cross-Harness Interop (Grok Bot ↔ Cursor ↔ Antigravity)

Keep project workflow artifacts harness-agnostic so you can alternate between Grok Bot, Cursor, and Antigravity on the same repository and branch without losing context:

- **Decision trail:** `decisions.tsv` (or `.audit/<task-slug>.tsv`), append-only TSV owned by `/show-me-your-work`.
- **Pause / handoff checkpoint:** `.pstack/resume.md` (or `/tmp/<slug>-resume.md` for local compaction) + `wip:` commit pushed to the active remote (GitHub or Cursor Origin).
- **Multi-phase plans:** `.pstack/plans/<slug>.md` (deleted once landed, per `multi-phase-plan.md`).
- **Project verification skills (`verify-<app>`):** Write canonical files in `.agents/skills/verify-<app>/` and symlink/mirror to `.cursor/skills/verify-<app>/` when `.cursor/` exists so Cursor, Grok Bot, and Antigravity all share the same CLI lever and `references/features/` feature map.
- **Rules & instructions:** Map `.cursor/rules/**` and always-applied rules to `.agents/rules/**`, `.agent/rules/**`, `GEMINI.md`, and plugin `rules/AGENTS.md`.
- **Transcripts:** In Antigravity, this conversation's transcript is at `<Artifact Directory Path>/.system_generated/logs/transcript.jsonl` (start compact; use `transcript_full.jsonl` only for truncated lines). For `/recall`, `/session-pickup`, and `/automate-me`, inspect both Antigravity transcripts (`~/.gemini/antigravity/brain/*/`) and Cursor transcripts (`~/.cursor/projects/<slug>/agent-transcripts/`) when accessible.

## 6. Antigravity Runtime Guardrails & Quota-Saver Mode

- **Quota-saver mode (`--no-custom-agents` / `google-antigravity/antigravity-cli#1890`):** Custom plugin `agents/*.md` can bill at 4x standard Gemini quota compared to 1x for built-in `self` and `research` subagents. When installed with `install-plugin.sh --no-custom-agents` (omitting `agents/`), route delegates to built-ins instead:
  - `poteto-agent` -> `self` (still start line 1 with `Read <plugin_root>/skills/poteto-mode/worker.md before anything else.`)
  - `pstack-verifier` / `comment-sicko` -> `research` (for `comment-sicko`, read `<plugin_root>/skills/no-comments/references/comment-sicko.md`)
  - `thermos` reviewers -> `research` (reading `<plugin_root>/skills/thermos/references/`)
- **`update_steps` 12-item cap:** Keep `update_steps` to 3–12 short imperative phases (2–6 words each). Store granular checklists in `todo.md` or `.pstack/plans/<slug>.md`.
- **24,000-byte skill body cap:** Every `SKILL.md` (and this `rules/AGENTS.md`) must stay under 24,000 bytes; `scripts/validate-plugin.mjs` enforces this cap. Move long reference material into `references/`.
- **`SessionStart` hook opt-out:** Set `PSTACK_SESSION_HOOK=off` (also accepts `0` or `false`, case-insensitive) or `"sessionHook": false` in `~/.config/pstack/antigravity-models.json` to make `hooks/session-start.mjs` emit `{}` and exit immediately without touching git or disk.
- **Bundled workflow & review skills:** In addition to core `/poteto-mode`, this plugin bundles `/reframe`, `/no-prose`, `/fix-ci`, `/fix-merge-conflicts`, `/get-pr-comments`, `/make-pr-easy-to-review`, `/what-did-i-get-done`, `/thermos`, `/thermo-nuclear-review`, and `/thermo-nuclear-code-quality-review`.
