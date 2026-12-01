# Cross-Harness Interop Protocol (Grok Bot ↔ Cursor ↔ Antigravity)

The goal of this protocol is **zero-friction handoff**: start a feature in Cursor, run an overnight verification swarm or Remote Project in Antigravity, triage or babysit from Grok Bot, and pick back up in Cursor or Antigravity without re-explaining state.

## 1. Single Source of Truth on Cursor Origin

- Every repo uses **Cursor Origin** (`https://origin.cursor.com/<owner>/<repo>.git` or SSH) as the shared git remote.
- Every tool interacts with PRs and stacks through the same `origin` CLI (`origin pr`, `origin stack`) and pushes verified units frequently with `--force-with-lease`.
- In Antigravity Remote Project VMs, bootstrap `origin` once per VM with `scripts/origin-cli.sh ensure` and complete `origin auth login`.

## 2. Harness-Agnostic Repo Artifacts

Never bury active task state inside `.cursor/`-only or `.gemini/`-only directories. Keep shared workflow artifacts in neutral repo paths:

| Artifact | Path | Shared Contract |
| --- | --- | --- |
| Project rules | `AGENTS.md` at repo root | Read automatically by Antigravity, Cursor, Claude Code, and Codex. |
| Decision trail | `decisions.tsv` (or `.audit/<slug>.tsv`) | Append-only TSV (`ts`, `phase`, `decision`, `why`, `evidence`, `result`). Each new tool/run writes a `start` marker row naming the prior `ts` range so audits stay unambiguous across tools. |
| Pause / handoff checkpoint | `.pstack/resume.md` | Written by `playbooks/pause-safely.md` alongside a `wip:` commit. Read automatically by `hooks/session-start.mjs` in Antigravity and `session-pickup.md` in Cursor/Grok. |
| Multi-phase plans | `.pstack/plans/<slug>.md` | Checkboxed PR plan with unit, live, and perf verification gates; deleted once landed. |
| Verification CLI & Feature Map | `.agents/skills/verify-<app>/` (+ symlink `.cursor/skills/verify-<app>`) | One verification CLI (`control-<app>.mjs` or script) + `references/features/` shared verbatim across Antigravity, Cursor, and Grok Bot. |
| Benny automation config | `.pstack/benny/` | User-owned YAML & feature map outside the plugin pack so plugin syncs never overwrite local config. |

## 3. Clean Separation of Harness Plumbing

- **Antigravity plugin:** `~/.gemini/config/plugins/pstack/` (or `<repo>/.agents/plugins/pstack/`)
- **Cursor plugin:** `/add-plugin pstack` (managed by Cursor)
- **Grok Bot plugin:** `https://x.ai/bot/plugin/9717366`

Because all three read the same `AGENTS.md`, `decisions.tsv`, `.pstack/`, `verify-<app>`, and Cursor Origin PRs/branches, you can switch harnesses at any commit boundary.

## 4. Handoff Checklist

1. **Pausing in Cursor or Grok Bot → Resuming in Antigravity:**
   - Run `pause-safely` (commits `wip:`, writes `.pstack/resume.md`, pushes branch to Cursor Origin).
   - Open the repo (or Remote Project) in Antigravity. The `SessionStart` hook immediately announces the Cursor Origin remote and `.pstack/resume.md` / `decisions.tsv`.
   - Run `/poteto-mode pick up where the last session left off` (routes to `session-pickup.md`, which checks both Antigravity and Cursor transcripts + `.pstack/resume.md`).
2. **Pausing in Antigravity → Resuming in Cursor or Grok Bot:**
   - Tell Antigravity `pause safely` (commits `wip:`, updates `decisions.tsv` & `.pstack/resume.md`, pushes to Cursor Origin).
   - Open the same branch/PR in Cursor or send the Origin PR URL to Grok Bot and say `resume from .pstack/resume.md and decisions.tsv`.
