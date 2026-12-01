# pstack for Google Antigravity

This repository adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) MIT-licensed [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.46`), her upstream `pstack` guide, and her Grok Bot and Dr Eggbot v2 workflows for Google Antigravity.

It works out of the box on GitHub repositories using `gh` and `watch-pr` with zero Cursor Origin dependency, and it also supports Cursor Origin (`origin`) when a repository remote points to `origin.cursor.com`. Shared repository artifacts let you alternate between Grok Bot, Cursor, and Google Antigravity on either GitHub or Cursor Origin.

## What is inside

- **`pstack-antigravity/`** contains the native Antigravity plugin:
  - **62 skills.** Includes all 58 upstream `pstack` skills (`/poteto-mode` with 22 playbooks, 24 `principle-*` skills, `worker.md`, `scripts/watch-pr/watch-pr`, `worktree-audit.sh`, `docs/guide/`, and `automations/benny/`) plus 4 Antigravity-native skills:
    - `/origin-forge` selects the git forge from `git remote get-url origin`. It uses `gh` and `watch-pr` on `github.com` remotes and `origin pr` and `origin stack` on `origin.cursor.com` remotes, locally and in Antigravity Remote Project VMs.
    - `/remote-agent-dispatch` launches Antigravity Remote Projects (`agy --remote-agent`) as the counterpart to Cursor Cloud Agents.
    - `/automate-goal` runs the five-phase workflow interview adapted from Lauren Tan's [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493) and [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464).
    - `/deslop` replaces Cursor-only `cursor-team-kit`'s `/deslop`.
  - **5 native Antigravity agents (`agents/*.md`).** Defines `poteto-agent`, `comment-sicko`, `pstack-orchestrator`, `pstack-verifier`, and `pstack-designer`.
  - **Always-on tool adapter (`rules/AGENTS.md`) and `SessionStart` hook (`hooks.json`).** Maps Cursor and Grok Bot tool calls to Antigravity tools, detects GitHub and Cursor Origin remotes, and flags shared handoff state (`decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`).
- **`sdk-orchestrator/`** contains the optional Python package (`pstack-agy`) built on the [Antigravity Python SDK](https://github.com/google-antigravity/antigravity-sdk-python) (`google-antigravity`). It provides a persistent supervisor, a closed-loop autopilot runner, forge checks, a Remote Project kickoff builder, and a Tailscale webhook server.
- **`scripts/`** contains repository maintenance scripts (`install-plugin.sh`, `sync-from-upstream.mjs`, `validate-plugin.mjs`).

## Quick start

### 1. Clone and install the plugin

Clone from GitHub and install globally for every local Antigravity workspace:

```bash
git clone https://github.com/arboris-digital/pstack-antigravity.git
cd pstack-antigravity
./scripts/install-plugin.sh --global --symlink
```

If you use Cursor Origin, clone from the Cursor Origin mirror instead:

```bash
git clone https://origin.cursor.com/arboris-digital/pstack-antigravity.git
cd pstack-antigravity
./scripts/install-plugin.sh --global --symlink
```

To install into a single repository (required for Antigravity Remote Project VMs, which do not read `~/.gemini/config/plugins/`):

```bash
./scripts/install-plugin.sh --repo /path/to/your/project
```

Remote Project VMs need a real copy committed to the repo, not a local symlink.

Open Antigravity and run `/setup-pstack` to pick your reasoning budget (`large`, `medium`, or `small`) and check your forge CLI and Remote Projects status.

### 2. Configure your git forge

Automatic forge selection reads `git remote get-url origin`:

- A `github.com` remote selects `gh` and the bundled `pstack-antigravity/skills/poteto-mode/scripts/watch-pr/watch-pr` watcher.
- An `origin.cursor.com` remote selects `origin` (`origin pr` and `origin stack`).

Follow the path that matches your repositories:

- **GitHub (default, zero Cursor Origin dependency).** Run `gh auth login` once on your workstation. You never need to install `origin`. Antigravity Remote Projects connect GitHub repositories via native OAuth automatically.
- **Cursor Origin (optional, for `origin.cursor.com` repositories).** Run `./pstack-antigravity/scripts/origin-cli.sh ensure` (or install via `curl -fsSL https://downloads.cursor.com/origin/install.sh | sh`), then run `origin auth login`. Inside each fresh Antigravity Remote Project VM, run `./pstack-antigravity/scripts/origin-cli.sh ensure` and `origin auth login` once.

### 3. Connect the Antigravity Python SDK (optional)

Install `sdk-orchestrator` only if you want a persistent outer-loop supervisor or Tailscale webhook server. Requires Python 3.10 or newer. On macOS, system `/usr/bin/python3` may be 3.9, so use `python3.11` or Homebrew Python (`python3 >= 3.10`) to create `.venv`.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -e ./sdk-orchestrator
pstack-agy doctor
```

## Keep up with upstream `pstack`

Run these commands from your `pstack-antigravity` checkout to pull updates from upstream and validate the plugin:

```bash
git clone --depth 1 --filter=blob:none --sparse https://github.com/cursor/plugins.git /tmp/cursor-plugins
git -C /tmp/cursor-plugins sparse-checkout set pstack
node scripts/sync-from-upstream.mjs --source /tmp/cursor-plugins/pstack
node scripts/validate-plugin.mjs
```

## Documentation

- [Antigravity pstack user guide](./docs/guide/README.md)
  - [Part 1: Cursor and Antigravity parity and differences](./docs/guide/01-parity-and-differences.md)
  - [Part 2: Project setup, git forges, and verification](./docs/guide/02-project-setup-and-verification.md)
  - [Part 3: Commands, playbooks, and end-to-end workflows](./docs/guide/03-commands-and-workflows.md)
- [Architecture and tool mapping](./docs/architecture.md)
- [Cross-tool handoff protocol for Grok Bot, Cursor, and Antigravity](./docs/cross-harness-interop.md)
- [Antigravity adapter reference](./pstack-antigravity/docs/harness/antigravity.md)
- [SDK orchestrator guide](./sdk-orchestrator/README.md)

## Credits and upstream sources

This repository is an unofficial community port and is not affiliated with or endorsed by Cursor, Google, xAI, or Lauren Tan.

All `pstack` skills, playbooks, principles, and core workflow concepts originate from [Lauren Tan (`@poteto`)](https://x.com/poteto). The guide in [docs/guide/](./docs/guide/README.md) adapts her original `pstack` guide and articles for Google Antigravity.

- [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (MIT License, preserved in [LICENSE](./LICENSE) and [pstack-antigravity/LICENSE](./pstack-antigravity/LICENSE))
- [Upstream pstack guide](https://github.com/cursor/plugins/tree/main/pstack/docs/guide)
- [The Complete Guide to pstack Pt. 1](https://x.com/poteto/status/2094457600259842065)
- [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506)
- [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493)
- [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464)
- [poteto/verification-skill-example](https://github.com/poteto/verification-skill-example)

## License

MIT License. See [LICENSE](./LICENSE) and [pstack-antigravity/LICENSE](./pstack-antigravity/LICENSE).
