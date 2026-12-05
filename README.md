# pstack for Google Antigravity

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/architecture-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/architecture-light.svg">
  <img alt="pstack-antigravity architecture diagram showing Upstream cursor/plugins flowing to the Antigravity Plugin, execution environments, and GitHub or Cursor Origin git forges" src="./docs/assets/architecture-light.svg">
</picture>

This repository adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) MIT-licensed [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.51`, plugin release `0.15.51-agy.1`), curated MIT skills from `cursor-team-kit` and `thermos`, her upstream `pstack` guide, and her Grok Bot and Dr Eggbot v2 workflows for Google Antigravity.

It works out of the box on GitHub repositories with `gh` and `watch-pr` and needs no Cursor Origin setup. It also supports Cursor Origin (`origin`) automatically when a repository remote points to `origin.cursor.com`. Shared repository files let you alternate between Grok Bot, Cursor, and Google Antigravity on either GitHub or Cursor Origin.

## What is inside

- **`pstack-antigravity/`** contains the native Antigravity plugin (`0.15.51-agy.1`):
  - **72 skills.** Includes `60` skills from upstream `pstack` `v0.15.51` (`58` synced skills including `/no-prose` and `/reframe`, `24` `principle-*` skills, `/poteto-mode` with `22` playbooks, `worker.md`, `scripts/watch-pr/watch-pr` with fork-PR isolation and ANSI escape sanitization from `cursor/plugins#1194`, `worktree-audit.sh`, `docs/guide/`, and `automations/benny/`, plus `2` Antigravity-adapted overrides `setup-pstack` and `make-bot-ui`), `5` MIT skills from `cursor-team-kit` (`fix-ci`, `fix-merge-conflicts`, `get-pr-comments`, `make-pr-easy-to-review`, `what-did-i-get-done`), `3` MIT skills from `thermos` (`thermos`, `thermo-nuclear-review`, `thermo-nuclear-code-quality-review`, plus `2` subagent rubrics under `skills/thermos/references/`), and `4` Antigravity-native skills:
    - `/origin-forge` selects the git forge from `git remote get-url origin`. It uses `gh` and `watch-pr` on `github.com` remotes and `origin pr` and `origin stack` on `origin.cursor.com` remotes, locally and in Antigravity Remote Project VMs.
    - `/remote-agent-dispatch` launches Antigravity Remote Projects (`agy --remote-agent`) as the counterpart to Cursor Cloud Agents.
    - `/automate-goal` runs the five-phase workflow interview adapted from Lauren Tan's [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493) and [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464).
    - `/deslop` removes AI-generated defensive bloat, redundant wrappers, dead code, and style drift from a branch diff before commit.
  - **5 native Antigravity agents (`agents/*.md`) or 1x quota-saver mode.** Defines `poteto-agent`, `comment-sicko`, `pstack-orchestrator`, `pstack-verifier`, and `pstack-designer`. Pass `--no-custom-agents` at install time to omit `agents/` and run subagents on built-in `self` and `research` at 1x standard Gemini quota (`google-antigravity/antigravity-cli#1890`).
  - **Always-on tool adapter (`rules/AGENTS.md`) and `SessionStart` hook (`hooks.json`).** Maps Cursor and Grok Bot tool calls to Antigravity tools, enforces Antigravity's `update_steps` 12-item cap alongside `todo.md`, detects GitHub and Cursor Origin remotes, and flags shared handoff state (`decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`). Silence the hook any time with `PSTACK_SESSION_HOOK=off` or `"sessionHook": false` in `~/.config/pstack/antigravity-models.json`.
- **`sdk-orchestrator/`** contains the optional Python package (`pstack-agy`) built on the [Antigravity Python SDK](https://github.com/google-antigravity/antigravity-sdk-python) (`google-antigravity`). It provides a persistent supervisor, a closed-loop autopilot runner, forge checks, a Remote Project kickoff builder, and a Tailscale webhook server.
- **`scripts/`, `tests/`, and `.github/workflows/ci.yml`** contain repository tooling (`install-plugin.sh`, `sync-from-upstream.mjs` with declarative `LEAF_PATCH_RULES` and stateless `--prune`, and `validate-plugin.mjs` enforcing Antigravity's 24,000-byte cap, the 22-term `ADAPTER_TERM_RULES` coverage gate, `frontmatter.name === folderName`, and `UPSTREAM_SYNC.json` version alignment), automated tests in [tests/plugin.test.mjs](./tests/plugin.test.mjs), and GitHub Actions CI in [.github/workflows/ci.yml](./.github/workflows/ci.yml).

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

To save Gemini quota (`google-antigravity/antigravity-cli#1890`), install in 1x quota-saver mode. Custom plugin agents consume 4x quota compared to 1x standard quota on Antigravity's built-in `self` and `research` subagents. Passing `--no-custom-agents` installs a copy without `agents/` while keeping `skills/no-comments/references/comment-sicko.md` and `skills/thermos/references/` intact:

```bash
./scripts/install-plugin.sh --global --no-custom-agents
```

`--no-custom-agents` requires a copied install and cannot be combined with `--symlink`.

To install into a single repository (required for Antigravity Remote Project VMs, which do not read `~/.gemini/config/plugins/`):

```bash
./scripts/install-plugin.sh --repo /path/to/your/project
```

Add `--no-custom-agents` to the `--repo` command if you want 1x quota-saver mode inside Remote Project VMs as well. Remote Project VMs need a real copy committed to the repository, not a local symlink.

Open Antigravity and run `/setup-pstack` to pick your reasoning budget (`large`, `medium`, or `small`) and check your forge CLI and Remote Projects status.

If you want to disable the `SessionStart` orientation banner, set `PSTACK_SESSION_HOOK=off` in your shell environment (also accepts `0` or `false`) or add `"sessionHook": false` to `~/.config/pstack/antigravity-models.json`.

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

## Standalone versus co-dependent skills

Many bundled skills work on their own in any chat without loading `/poteto-mode`. Others compose with `/poteto-mode`, `/arena`, or `/unslop`.

| Mode | Skills | How they run |
| --- | --- | --- |
| Standalone (frame and learn) | `/reframe`, `/how`, `/why`, `/teach`, `/unslop` | Run directly on a prompt, codebase, or draft with no prerequisite workflow. |
| Standalone (code cleanup and deep review) | `/deslop`, `/no-prose`, `/thermos`, `/thermo-nuclear-review`, `/thermo-nuclear-code-quality-review` | Audit the active branch diff or repository agent instructions directly. `/no-prose` audits `GEMINI.md` and `.agents/**`, replaces enforceable rules with code, types, lints, tests, or `hooks.json`, and prunes surviving prose via 3-arm blinded ablation. `/thermos` runs both deep review rubrics in parallel via `skills/thermos/references/`. |
| Standalone (PR, CI, and git utilities) | `/fix-ci`, `/fix-merge-conflicts`, `/get-pr-comments`, `/make-pr-easy-to-review`, `/what-did-i-get-done`, `/origin-forge` | Operate directly on the current branch, commit range, or pull request on GitHub or Cursor Origin. |
| Standalone (verification and automation setup) | `/create-verification-skill`, `/automate-goal` | Bootstrap a repository `verify-<app>` CLI or run the five-phase routine interview on their own. |
| Co-dependent (orchestrated workflow) | `/poteto-mode`, 24 `principle-*` skills, `/tdd`, `/no-comments`, `/show-me-your-work`, `/ketchup`, `/ketchup-video` | `/poteto-mode` selects a playbook, loads `principle-*` rules on trigger, runs `/deslop` and `/no-comments`, and logs `decisions.tsv` for `/ketchup`. |
| Co-dependent (design and adversarial panels) | `/architect`, `/arena`, `/interrogate`, `/swarm`, `/technical-writing` | Compose with `/poteto-mode` and `swarm(action="models", all=true)`. `/technical-writing` applies `/unslop` to every draft. |
| Co-dependent (upkeep, cloud, and webhooks) | `/maintain-verification-skill`, `/remote-agent-dispatch`, `/make-bot-ui` | Pair with an existing `verify-<app>` skill, a repo-installed plugin plus `/origin-forge`, or `pstack-agy webhook`. |

## Keep up with upstream `cursor/plugins`

Run these commands from your `pstack-antigravity` checkout to pull updates from upstream `pstack`, `cursor-team-kit`, and `thermos`, reapply carried fixes, and run validation and tests:

```bash
git clone --depth 1 --filter=blob:none --sparse https://github.com/cursor/plugins.git /tmp/cursor-plugins
git -C /tmp/cursor-plugins sparse-checkout set pstack cursor-team-kit thermos
node scripts/sync-from-upstream.mjs \
	--source /tmp/cursor-plugins/pstack \
	--team-kit /tmp/cursor-plugins/cursor-team-kit \
	--thermos /tmp/cursor-plugins/thermos
node scripts/validate-plugin.mjs
node --test tests/plugin.test.mjs
```

Pass `--prune` to `scripts/sync-from-upstream.mjs` to delete upstream-owned skills removed from `cursor/plugins/pstack` without touching Antigravity-native, `cursor-team-kit`, `thermos`, or adapted override skills. See [SYNC-LOG.md](./SYNC-LOG.md) for the chronological record of synced commits, leaf-skill patches, and carried fixes.

## Documentation

- [Antigravity pstack user guide](./docs/guide/README.md)
  - [Part 1: Cursor and Antigravity parity and differences](./docs/guide/01-parity-and-differences.md)
  - [Part 2: Project setup, git forges, and verification](./docs/guide/02-project-setup-and-verification.md)
  - [Part 3: Commands, playbooks, and end-to-end workflows](./docs/guide/03-commands-and-workflows.md)
- [Architecture and tool mapping](./docs/architecture.md)
- [Cross-tool handoff protocol for Grok Bot, Cursor, and Antigravity](./docs/cross-harness-interop.md)
- [Antigravity adapter reference](./pstack-antigravity/docs/harness/antigravity.md)
- [SDK orchestrator guide](./sdk-orchestrator/README.md)
- [Upstream sync ledger](./SYNC-LOG.md)
- [Third-party notices and MIT provenance](./NOTICE.md)

## Credits and upstream sources

This repository is an unofficial community port and is not affiliated with or endorsed by Cursor, Google, xAI, or Lauren Tan.

All `pstack` skills, playbooks, principles, and core workflow concepts originate from [Lauren Tan (`@poteto`)](https://x.com/poteto). Curated companion skills from `cursor-team-kit` and `thermos` originate from Cursor under the MIT License. The guide in [docs/guide/](./docs/guide/README.md) adapts Lauren Tan's original `pstack` guide and articles for Google Antigravity.

- [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (MIT License, preserved in [LICENSE](./LICENSE) and [pstack-antigravity/LICENSE](./pstack-antigravity/LICENSE))
- [cursor/plugins/cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit) (MIT License, preserved in [LICENSE-cursor-team-kit](./LICENSE-cursor-team-kit))
- [cursor/plugins/thermos](https://github.com/cursor/plugins/tree/main/thermos) (MIT License, preserved in [LICENSE-thermos](./LICENSE-thermos))
- [Upstream pstack guide](https://github.com/cursor/plugins/tree/main/pstack/docs/guide)
- [The Complete Guide to pstack Pt. 1](https://x.com/poteto/status/2094457600259842065)
- [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506)
- [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493)
- [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464)
- [poteto/verification-skill-example](https://github.com/poteto/verification-skill-example)

## License

MIT License. See [NOTICE.md](./NOTICE.md), [LICENSE](./LICENSE), [LICENSE-cursor-team-kit](./LICENSE-cursor-team-kit), [LICENSE-thermos](./LICENSE-thermos), and [pstack-antigravity/LICENSE](./pstack-antigravity/LICENSE).
