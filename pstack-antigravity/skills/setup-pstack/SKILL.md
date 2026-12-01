---
name: setup-pstack
description: >-
  Configure pstack for Google Antigravity: select reasoning/cost budget and per-role model tiers,
  verify GitHub (`gh`) and Cursor Origin (`origin`) forge CLIs (local & VM), check Antigravity
  Remote Projects readiness, and optionally scaffold project-local verification skills. Use for
  /setup-pstack or "configure pstack".
---

# Setup pstack (Google Antigravity)

Configure per-role Antigravity model tiers, verify GitHub (`gh`) and Cursor Origin (`origin`) forge CLIs plus Remote Projects, and optionally seed project verification skills.

## Steps

### 1. Inspect Current Environment

Run these three read-only checks first:
1. Current model config:
   ```bash
   node <plugin_root>/scripts/configure-models.mjs --show
   ```
2. GitHub (`gh`) and Cursor Origin (`origin`) forge detection & git remote:
   ```bash
   <plugin_root>/scripts/origin-cli.sh detect
   ```
3. Antigravity CLI & Remote Agent readiness:
   ```bash
   <plugin_root>/scripts/remote-dispatch.sh doctor
   ```
4. If the `swarm` tool is available in this session, call `swarm(action="models", all=true)` to see which exact model IDs your account can pin for multi-model `/arena` and `/interrogate` panels.

### 2. Choose Reasoning / Cost Budget

Use `ask_question` with these exact options (marking `(Recommended)` on the first):
- `(Recommended) large — max rigor (pro/inherit for orchestrator, code, and verification)`
- `medium — balanced (pro orchestrator & code, flash verifiers/workers)`
- `small — fast & economical (flash / flash_lite delegates)`

### 3. Confirm Per-Role Assignments & Apply

Show the resulting table for:
- `poteto-agent` (code delegates)
- `pstack-orchestrator` (persistent supervisor)
- `pstack-verifier` (independent PR verifier)
- `pstack-designer` (goal-to-automation designer)
- `comment-sicko` (comment reviewer)
- Swarm panel roles (`arena runners`, `arena cross-judge pool`, `interrogate reviewers`, `swarm workers`)

Apply idempotently using:
```bash
node <plugin_root>/scripts/configure-models.mjs --budget <large|medium|small> --apply
```
(Add `--set <agent>=<tier>` for any custom overrides requested by the user.)

This writes `~/.config/pstack/antigravity-models.json` and updates only the `model:` frontmatter line in `<plugin_root>/agents/*.md`.

### 4. Git Forge (`gh` / `origin`) & Remote Projects Check

- **GitHub (`gh`) & Cursor Origin (`origin`):** Report `recommendedForge`, `ghAvailable` / `ghAuthStatus`, and whether `origin` is installed (e.g., `~/.local/bin/origin`).
  - If the repo uses `github.com` (`isGitHubRemote: true`), confirm `gh` is available and authenticated (`gh auth login` if needed). Never tell a GitHub-only user to install `origin`.
  - If the repo uses `origin.cursor.com` (`isOriginRemote: true`) and `origin` is missing (such as in a Remote Project VM), offer to run `<plugin_root>/scripts/origin-cli.sh ensure` and remind the user to run `origin auth login` themselves.
- **Remote Projects:** Report `agy --version` (needs `>= 1.4.12` for `agy --remote-agent`). Remind the user they can also create Remote Projects directly in the Antigravity App (**+ → New Remote Project**).
- **Antigravity Python SDK (`sdk-orchestrator`):** If the user wants the persistent Grok-Bot-style daemon or Tailscale webhook UI server, remind them to install `pip install google-antigravity` in their Python 3.11+ venv and run `pstack-agy doctor`.

### 5. Offer Cross-Harness Verification Skills (Optional)

1. Check if the current repo has `.agents/skills/verify-*/SKILL.md` or `.cursor/skills/verify-*/SKILL.md`. If neither exists, ask once:
   > "Want a project-local verification skill (`verify-<app>`) so Antigravity, Cursor, and Grok Bot can all drive the app like a user and prove changes work? I can generate one with `/create-verification-skill` (stored in `.agents/skills/` and mirrored to `.cursor/skills/`)."
2. If the repo has no formal verification skill, offer `/create-formal-verification-skill` once. On no, move on without pushing.
