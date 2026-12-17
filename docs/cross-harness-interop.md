# Cross-tool handoff protocol for Grok Bot, Cursor, and Antigravity

Start a feature in Cursor, run an overnight verification swarm or Remote Project in Antigravity, triage from Grok Bot, and pick back up in Cursor or Antigravity without re-explaining state. This protocol works identically over GitHub or Cursor Origin as the shared git remote.

## 1. Single source of truth on GitHub or Cursor Origin

- Every repository uses one shared git remote, either GitHub (`https://github.com/<owner>/<repo>.git` or SSH) or Cursor Origin (`https://origin.cursor.com/<owner>/<repo>.git` or SSH).
- Automatic forge selection inspects `git remote get-url origin`:
  - On `github.com` repositories, all three tools manage PRs with `gh` (`gh pr create`, `gh pr edit`, `gh pr merge --squash`) and `pstack-antigravity/skills/poteto-mode/scripts/watch-pr/watch-pr` with zero Cursor Origin dependency. Antigravity Remote Project VMs connect GitHub repositories through native OAuth automatically.
  - On `origin.cursor.com` repositories, all three tools manage PRs and stacks with `origin` (`origin pr` and `origin stack`). In Antigravity Remote Project VMs, pre-install `origin` in `.agents/environment.json` or `/projects` `setup.sh` (`/home/antigravity/env-setup.sh`), or bootstrap once per VM with `pstack-antigravity/scripts/origin-cli.sh ensure`. Configure masked secrets through `/credentials` (`/creds`) or run `origin auth login`, and invoke `origin` through `pstack-antigravity/scripts/origin-cli.sh exec` or `~/.local/bin/origin`.
- Push verified units frequently with `git push --force-with-lease` so any tool or fresh VM resumes from the latest commit.

## 2. Tool-neutral repository artifacts

Keep active task state in shared repository paths instead of `.cursor/`-only or `.gemini/`-only directories:

| Artifact | Path | Shared contract |
| --- | --- | --- |
| Project rules | `AGENTS.md` at repo root | Read automatically by Antigravity, Cursor, Claude Code, and Codex. |
| Decision trail | `decisions.tsv` (or `.audit/<slug>.tsv`) | Append-only TSV (`ts`, `phase`, `decision`, `why`, `evidence`, `result`). Each new tool run writes a `start` marker row naming the prior `ts` range so audits stay clear across tools. |
| Pause and handoff checkpoint | `.pstack/resume.md` | Written by `playbooks/pause-safely.md` alongside a `wip:` commit. Read automatically by `hooks/session-start.mjs` in Antigravity and `session-pickup.md` in Cursor and Grok Bot. |
| Multi-phase plans | `.pstack/plans/<slug>.md` | Checkboxed PR plan with unit, live, and perf verification gates. Delete the plan once the stack lands. |
| Verification CLI and feature map | `.agents/skills/verify-<app>/` (linked to `.cursor/skills/verify-<app>`) | One verification CLI (`control-<app>.mjs` or script) and `references/features/` shared verbatim across Antigravity, Cursor, and Grok Bot. |
| Benny automation config | `.pstack/benny/` | User-owned YAML and feature map stored outside the plugin directory so upstream syncs never overwrite local config. |

## 3. Workspace-scoped transcript lookup

When `/recall`, `/session-pickup`, `/show-me-your-work`, or `/automate-me` reconstructs prior work across tools, resolve exact conversation transcripts from the active workspace only:

- **Antigravity Desktop App (`v2.41.2`).** `~/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl` (start with compact `transcript.jsonl`, and open `transcript_full.jsonl` only for truncated lines). `invoke_subagent` returns the exact `logAbsoluteUri`, and `run_workflow` (`1.5.26+`) exposes child conversation UUIDs on `handle.conversation_id`.
- **Antigravity CLI and IDE ACP (`1.5.32`).** `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl`, keyed by the `conversation_id` emitted in headless `agy` JSON output or the active IDE `agy acp` session.
- **Cursor.** `~/.cursor/projects/<slug>/agent-transcripts/` (`<uuid>/<uuid>.jsonl` under the active workspace project slug).

**Strict workspace-scoping guard.** Only read transcript paths tied to known conversation IDs for the current workspace or explicitly supplied by the operator. Never glob across unrelated workspace conversations (`~/.gemini/antigravity/brain/*/`, `~/.gemini/antigravity-cli/brain/*/`, or `~/.cursor/projects/*/`), because broad directory globs cross project boundaries and read private transcripts from other repositories.

## 4. Separate plugin installations

Each tool keeps its plugin installation in its own path:

- **Antigravity plugin.** `~/.gemini/config/plugins/pstack/` for global workstation installs, or `<repo>/.agents/plugins/pstack/` for repository-vendored installs. Install and validate with the native Antigravity CLI (`1.5.32`) or the repository installer:

```bash
agy plugin validate ./pstack-antigravity --strict
agy plugin install ./pstack-antigravity
```

```bash
./scripts/install-plugin.sh --global --symlink
./scripts/install-plugin.sh --repo /path/to/app
```

Pass `--no-custom-agents` to `scripts/install-plugin.sh` (without `--symlink`) when you want a minimal built-in-only install that omits `agents/` and routes workers to Antigravity's built-in `self` and `research` subagents.

- **Cursor plugin.** `/add-plugin pstack` (managed by Cursor)
- **Grok Bot plugin.** `https://x.ai/bot/plugin/9717366`

Because all three tools read the same `AGENTS.md`, `decisions.tsv`, `.pstack/`, `verify-<app>`, and shared GitHub or Cursor Origin branches, you can switch tools at any commit boundary.

## 5. Handoff checklist

### Pause in Cursor or Grok Bot and resume in Antigravity

1. Run `pause-safely` in Cursor or Grok Bot. It commits `wip:`, writes `.pstack/resume.md`, and updates `decisions.tsv`. Push the branch to GitHub or Cursor Origin if it is not pushed yet.
2. Open the repository (or Remote Project) in Antigravity. The `SessionStart` hook announces your git remote (`github.com` or `origin.cursor.com`) and flags `.pstack/resume.md` and `decisions.tsv`.
3. Run `/poteto-mode pick up where the last session left off`. That prompt triggers `session-pickup.md`, which reads workspace-scoped Antigravity Desktop App, Antigravity CLI or ACP, and Cursor transcripts alongside `.pstack/resume.md` and `decisions.tsv`.

### Pause in Antigravity and resume in Cursor or Grok Bot

1. Tell Antigravity `pause safely`. It commits `wip:`, updates `decisions.tsv` and `.pstack/resume.md`, and prepares the branch. Push the branch to GitHub or Cursor Origin.
2. Open the same branch or PR URL (on GitHub or Cursor Origin) in Cursor or Grok Bot and tell it to resume from `.pstack/resume.md` and `decisions.tsv`.
