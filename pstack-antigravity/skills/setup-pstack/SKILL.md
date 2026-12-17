---
name: setup-pstack
description: >-
  Configure pstack for Google Antigravity: select reasoning/cost budget and per-role model tiers,
  verify GitHub (`gh`) and Cursor Origin (`origin`) forge CLIs (local & VM), check Antigravity
  Remote Projects readiness, and optionally scaffold project-local verification skills. Use for
  /setup-pstack or "configure pstack".
---

# Setup pstack (Google Antigravity)

Configure per-role Antigravity model tiers, verify GitHub (`gh`) and Cursor Origin (`origin`) forge CLIs plus Remote Agents, and optionally seed project verification skills.

## Steps

### 1. Inspect current environment

Run these read-only checks first:

1. Current model config (never writes to disk or mutates timestamps):
   ```bash
   node <plugin_root>/scripts/configure-models.mjs --show
   ```
2. GitHub (`gh`) and Cursor Origin (`origin`) forge detection and git remote:
   ```bash
   <plugin_root>/scripts/origin-cli.sh detect
   ```
3. Antigravity CLI, `agy login --status` (`1.5.28+`), and Remote Agent readiness:
   ```bash
   <plugin_root>/scripts/remote-dispatch.sh doctor
   ```
4. Live model catalog and plugin health:
   - If the `swarm` tool is available in this session, call `swarm(action="models", all=true)` (or run `agy models` from the terminal) to inspect the exact live model slugs your account can pin for multi-model `/arena`, `/interrogate`, and `show-me-your-work` review panels.
   - When verifying an installed or local plugin checkout, run `agy plugin validate <plugin_root> --strict --json` (and install or update via `agy plugin install <path-or-repo>` or `scripts/install-plugin.sh`).

### 2. Choose reasoning and cost budget

Use `ask_question` with these exact options (marking `(Recommended)` on the first):
- `(Recommended) large: max rigor (pro/inherit delegates; Neon XHigh, Carbon High, and Opus 5.5 High swarm panels)`
- `medium: balanced (pro orchestrator & code, flash verifiers; Carbon High, Neon High, and Sonnet 5.5 High swarm panels)`
- `small: fast & economical (flash / flash_lite delegates; Hydrogen High, Carbon Medium, and Sonnet 5.5 Medium swarm panels)`

### 3. Confirm per-role assignments and apply

Show the resulting table for:
- `poteto-agent` (code delegates)
- `pstack-orchestrator` (persistent supervisor)
- `pstack-verifier` (independent PR verifier)
- `pstack-designer` (goal-to-automation designer)
- `comment-sicko` (comment reviewer)
- Swarm panel roles (`arena runners`, `arena cross-judge pool`, `interrogate reviewers`, `trail and code review`, `swarm workers`)

Apply idempotently using:
```bash
node <plugin_root>/scripts/configure-models.mjs --budget <large|medium|small> --apply
```
Add `--set <agent>=<tier>` for any custom `invoke_subagent` tier overrides (`inherit`, `pro`, `flash`, `flash_lite`).

`configure-models.mjs` uses JSON Merge Patch semantics over `~/.config/pstack/antigravity-models.json` so user settings such as `"sessionHook": false` survive preset switches, and updates only the `model:` frontmatter line in `<plugin_root>/agents/*.md`.

### 4. Git forge (`gh` or `origin`) and Remote Agents check

- **GitHub (`gh`) and Cursor Origin (`origin`).** Report `recommendedForge`, `ghAvailable`, `ghAuthStatus`, and whether `origin` is installed (for example at `~/.local/bin/origin`).
  - If the repo uses `github.com` (`isGitHubRemote: true`), confirm `gh` is available and authenticated (`gh auth login` if needed). Never tell a GitHub-only user to install `origin`.
  - If the repo uses `origin.cursor.com` (`isOriginRemote: true`) and `origin` is missing (such as inside a fresh Remote Project VM), offer to run `<plugin_root>/scripts/origin-cli.sh ensure` and remind the user to run `origin auth login` themselves. Invoke Origin via `<plugin_root>/scripts/origin-cli.sh exec ...` or its direct binary path rather than inline `PATH=...` prefixes.
- **Remote Agents and Remote Projects.** Report `agyVersion` (`>= 1.4.12` for `agy --remote-agent`, `>= 1.5.28` for `agy login --status` and remote `/swarm` + `/swarm board`) and `authenticated`.
  - **Account eligibility:** Remote Agents require Google AI Pro, Google AI Ultra, Gemini Team, or Google Workspace pay-as-you-go with Hosted remote agents enabled. They are not available on Free, Google AI Plus, or Gemini Enterprise on Google Cloud.
  - **VM environment and secrets:** Remote Project VMs support `.agents/environment.json`, persistent `/projects` `setup.sh` (`1.5.25+`, stored at `/home/antigravity/env-setup.sh`), `/credentials` (`/creds`, `1.5.26+`, masked Network secrets and Environment variables), `proceed-in-sandbox` and `always-proceed (turbo)` presets (`1.5.26+`), and file uploads up to 8 MiB per file (50 files / 100 MiB per project, `1.5.29+`).
- **Antigravity Python SDK (`sdk-orchestrator`).** If the user wants the persistent headless coordinator or Tailscale webhook UI server, remind them to install `pip install google-antigravity` in a Python 3.10+ venv and run `pstack-agy doctor`.

### 5. Offer cross-harness verification skills (optional)

1. Check if the current repo has `.agents/skills/verify-*/SKILL.md` or `.cursor/skills/verify-*/SKILL.md`. If neither exists, ask once:
   > "Want a project-local verification skill (`verify-<app>`) so Antigravity, Cursor, and Grok Bot can all drive the app like a user and prove changes work? I can generate one with `/create-verification-skill` (stored in `.agents/skills/` and mirrored to `.cursor/skills/`)."
2. If the repo has no formal verification skill, offer `/create-formal-verification-skill` once. On no, move on without pushing.
