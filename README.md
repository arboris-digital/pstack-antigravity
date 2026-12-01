# pstack for Google Antigravity

A complete, Antigravity-native port of Lauren Tan's (`@poteto`) [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.46`) plus the workflows from her four guides on **pstack**, **Grok Bot**, and **Dr Eggbot v2** — engineered so you can seamlessly alternate between **Grok Bot**, **Cursor**, and **Google Antigravity** over **Cursor Origin** (`origin` CLI).

## What's Inside

- **`pstack-antigravity/`** — Ready-to-install native Antigravity plugin:
  - **62 skills**: all 58 upstream `pstack` skills (including `/poteto-mode` with all 22 playbooks, all 24 `principle-*` skills, `worker.md`, `watch-pr`, `worktree-audit.sh`, `docs/guide/`, and `automations/benny/`) + 4 Antigravity-native skills:
    - `/origin-forge` — First-class **Cursor Origin CLI** (`origin pr`, `origin stack`) for local macOS/Linux (`~/.local/bin/origin`) and Antigravity Remote Project VMs.
    - `/remote-agent-dispatch` — **Antigravity Remote Projects / Remote Agents** (`agy --remote-agent`) counterpart to Cursor Cloud Agents.
    - `/automate-goal` — Full 5-phase port of Lauren's *"Automate Anything with Grok Bot"* & **Dr Eggbot v2** methodology.
    - `/deslop` — Bundled replacement for Cursor-only `cursor-team-kit`'s `/deslop`.
  - **5 native Antigravity agents (`agents/*.md`)**: `poteto-agent`, `comment-sicko`, `pstack-orchestrator` (Grok Bot / Cursor Project coordinator equivalent), `pstack-verifier` (independent live-proof verifier), and `pstack-designer` (Dr Eggbot v2 equivalent).
  - **Always-on Harness Adapter (`rules/AGENTS.md`)** + **SessionStart hook (`hooks.json`)**: translates every Cursor/Grok primitive to Antigravity natively, detects Cursor Origin remotes & CLI, and flags cross-harness handoff state (`decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`).
- **`sdk-orchestrator/`** — Python package (`pstack-agy`) built on the official [Antigravity Python SDK](https://github.com/google-antigravity/antigravity-sdk-python) (`google-antigravity`): persistent supervisor, closed-loop autopilot runner, Cursor Origin CLI bridge, Remote Project kickoff builder, and Tailscale-ready webhook server (replacing Grok Bot webhook routines).
- **`scripts/`** — Reproducible tooling (`sync-from-upstream.mjs`, `validate-plugin.mjs`, `install-plugin.sh`).

## Quick Start

### 1. Install the Antigravity Plugin

Globally (all Antigravity workspaces):
```bash
./scripts/install-plugin.sh --global --symlink
```

Or per repository:
```bash
./scripts/install-plugin.sh --repo /path/to/your/project --symlink
```

Then in Antigravity, run `/setup-pstack` to configure your model tier budget (`large` / `medium` / `small`) and verify Cursor Origin + Remote Projects.

### 2. Connect the Antigravity Python SDK (Optional, for Persistent Orchestrator & Webhooks)

Requires Python 3.10+.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -e ./sdk-orchestrator
pstack-agy doctor
```

### 3. Authenticate Cursor Origin (Local & Remote Project VMs)

- **Locally:** Run `./pstack-antigravity/scripts/origin-cli.sh ensure` (or install via `curl -fsSL https://downloads.cursor.com/origin/install.sh | sh`), then run `origin auth login` once to sign in.
- **In an Antigravity Remote Project VM:** Run `pstack-antigravity/scripts/origin-cli.sh ensure` (installs `origin` via `https://downloads.cursor.com/origin/install.sh`), then run `origin auth login` in that VM.

## Keeping Up With Upstream `pstack`

```bash
git clone --depth 1 --filter=blob:none --sparse https://github.com/cursor/plugins.git /tmp/cursor-plugins
git -C /tmp/cursor-plugins sparse-checkout set pstack
node scripts/sync-from-upstream.mjs --source /tmp/cursor-plugins/pstack
node scripts/validate-plugin.mjs
```

## Documentation

- [Antigravity pstack User Guide](./docs/guide/README.md) (parity matrix, project setup, verification skills, command routing, and six end-to-end app workflows)
  - [Part 1: Cursor vs. Antigravity Parity and Differences](./docs/guide/01-parity-and-differences.md)
  - [Part 2: Project Setup, Cursor Origin, and Verification](./docs/guide/02-project-setup-and-verification.md)
  - [Part 3: Commands, Playbooks, and End-to-End Workflows](./docs/guide/03-commands-and-workflows.md)
- [Architecture & Full Cursor/Grok → Antigravity Mapping](./docs/architecture.md)
- [Cross-Harness Interop Protocol (Grok Bot ↔ Cursor ↔ Antigravity)](./docs/cross-harness-interop.md)
- [Antigravity Harness Reference](./pstack-antigravity/docs/harness/antigravity.md)
- [SDK Orchestrator Guide](./sdk-orchestrator/README.md)
