# Set up pstack and build verification in Antigravity

This chapter adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [The Complete Guide to pstack Pt. 1](https://x.com/poteto/status/2094457600259842065) and [upstream setup guide](https://github.com/cursor/plugins/blob/main/pstack/docs/guide/01-setup.md) for Google Antigravity. It walks through installing the `pstack` plugin, configuring model budgets and your git forge (GitHub or Cursor Origin), connecting the optional Python orchestrator, and building a project verification CLI before running parallel agents.

## Install and configure the plugin once

Clone the repository from GitHub and install the plugin globally:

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

If you have not authenticated with Cursor Origin yet and plan to clone the Cursor Origin mirror, install the CLI via `curl -fsSL https://downloads.cursor.com/origin/install.sh | sh` and run `origin auth login` first. GitHub users never need to install `origin`.

### Choose global or per-repository installation

Pick the install target that matches where your sessions run:

- **Global workstation install.** Run `./scripts/install-plugin.sh --global --symlink` from your `pstack-antigravity` checkout. This links `~/.gemini/config/plugins/pstack` to `pstack-antigravity/` so every local Antigravity App, Antigravity CLI, and IDE workspace loads the plugin automatically.
- **1x quota-saver install (`--no-custom-agents`).** Custom plugin agents consume 4x Gemini quota compared to 1x standard quota on Antigravity's built-in `self` and `research` subagents (`google-antigravity/antigravity-cli#1890`). Pass `--no-custom-agents` to omit `agents/` while preserving `skills/no-comments/references/comment-sicko.md` and `skills/thermos/references/`:

```bash
./scripts/install-plugin.sh --global --no-custom-agents
```

`--no-custom-agents` requires a copied install and cannot be combined with `--symlink`, because stripping `agents/` must not modify your source checkout.
- **Per-repository install for Remote Projects.** Run `./scripts/install-plugin.sh --repo /path/to/app` (or add `--no-custom-agents` for 1x quota inside cloud VMs). This copies the plugin into `/path/to/app/.agents/plugins/pstack`. Antigravity Remote Project VMs do not read `~/.gemini/config/plugins/`, so committing `.agents/plugins/pstack` (or keeping it on your branch) lets every cloud VM load the exact same rules, agents, skills, and hooks.

If you plan to change agent model tiers locally without modifying your `pstack-antigravity` git checkout, omit `--symlink` during a global install:

```bash
./scripts/install-plugin.sh --global
```

Verify that Antigravity detects the plugin on your next turn. When you open a repository with a GitHub or Cursor Origin remote or shared handoff files, the `SessionStart` hook in [session-start.mjs](../../pstack-antigravity/hooks/session-start.mjs) prints a one-line to three-line orientation note.

To silence that orientation banner, set `PSTACK_SESSION_HOOK=off` in your shell environment (it also accepts `0` or `false`) or add `"sessionHook": false` to `~/.config/pstack/antigravity-models.json`.

### Run `/setup-pstack` to set budgets and model tiers

Open Antigravity and type `/setup-pstack`. The skill inspects your current model configuration, git forge status (`gh` and optional `origin`), Antigravity CLI readiness, and available `swarm` models via `swarm(action="models", all=true)`. It then asks you to pick a reasoning and cost budget.

The three presets defined in [configure-models.mjs](../../pstack-antigravity/scripts/configure-models.mjs) map each native agent and panel role to an Antigravity tier:

| Role | `large` | `medium` | `small` |
| --- | --- | --- | --- |
| `poteto-agent` | `inherit` | `inherit` | `flash` |
| `pstack-orchestrator` | `pro` | `pro` | `inherit` |
| `pstack-verifier` | `pro` | `flash` | `flash` |
| `pstack-designer` | `inherit` | `inherit` | `flash` |
| `comment-sicko` | `flash` | `flash` | `flash_lite` |
| `arena runners` | `inherit`, `pro`, `flash` | `inherit`, `flash` | `inherit`, `flash` |
| `arena cross-judge pool` | `pro`, `inherit` | `pro`, `inherit` | `flash`, `inherit` |
| `interrogate reviewers` | `inherit`, `pro`, `flash` | `inherit`, `flash` | `flash`, `flash` |
| `swarm workers` | `pro` | `flash` | `flash_lite` |

You can also inspect or change budgets directly from the terminal with [configure-models.mjs](../../pstack-antigravity/scripts/configure-models.mjs):

```bash
node pstack-antigravity/scripts/configure-models.mjs --show
node pstack-antigravity/scripts/configure-models.mjs --budget large --apply
node pstack-antigravity/scripts/configure-models.mjs --set pstack-verifier=flash --apply
node pstack-antigravity/scripts/configure-models.mjs --budget medium --dry-run
```

Pass `--config <path>` if you want to store the JSON file outside `~/.config/pstack/antigravity-models.json`. Running with `--apply` writes `~/.config/pstack/antigravity-models.json` and updates the `model:` frontmatter line in each file under `pstack-antigravity/agents/`.

If you installed globally with `--symlink`, check `git status` in your `pstack-antigravity` checkout after running `--apply`. Revert any unintended frontmatter edits before you commit plugin changes.

Start a fresh chat after changing model tiers so Antigravity loads the updated agent definitions.

### Keep Cursor and Antigravity side by side

Cursor and Antigravity store their own plugin and model files in separate paths, so both tools run on the same machine with zero conflicts:

| Setting | Cursor path | Antigravity path |
| --- | --- | --- |
| Global plugin | `~/.cursor/plugins/pstack/` | `~/.gemini/config/plugins/pstack/` |
| Repository plugin | `.cursor-plugin/` | `.agents/plugins/pstack/` |
| Model overrides | `~/.cursor/rules/pstack-models.mdc` | `~/.config/pstack/antigravity-models.json` |
| Project verification skill | `.cursor/skills/verify-<app>/` | `.agents/skills/verify-<app>/` |

Both tools read the same root `AGENTS.md`, `decisions.tsv`, `.pstack/` checkpoints, and shared GitHub or Cursor Origin branches. See [the cross-tool handoff protocol](../cross-harness-interop.md) for the complete handoff contract.

## Set up your git forge locally and in Remote Project VMs

`pstack` inspects `git remote get-url origin` and picks the forge automatically:

- A remote pointing to `github.com` selects `gh` and the bundled `pstack-antigravity/skills/poteto-mode/scripts/watch-pr/watch-pr` watcher. GitHub users never need to install Cursor Origin.
- A remote pointing to `origin.cursor.com` selects `origin` (`origin pr` and `origin stack`).

Run [origin-cli.sh](../../pstack-antigravity/scripts/origin-cli.sh) from any repository to confirm which remote and forge `pstack` detects:

```bash
./pstack-antigravity/scripts/origin-cli.sh detect --repo /path/to/app
```

### Set up GitHub locally and in Remote Project VMs (default)

GitHub works out of the box with zero Cursor Origin dependency.

On your workstation, authenticate the GitHub CLI once and verify your login:

```bash
gh auth login
gh auth status
```

Once `gh` is authenticated, `pstack` creates PRs with `gh pr create`, watches CI and review threads with `pstack-antigravity/skills/poteto-mode/scripts/watch-pr/watch-pr` (hardened for fork-PR isolation and ANSI escape sanitization per `cursor/plugins#1194`), and merges stacks with `gh pr merge --squash`.

In Antigravity Remote Project VMs, GitHub repositories connect through native OAuth automatically. You do not need to install extra forge binaries or credential helpers inside the VM. Before launching a Remote Project from the CLI, check that your local `agy` binary meets the `1.4.12` minimum version with [remote-dispatch.sh](../../pstack-antigravity/scripts/remote-dispatch.sh):

```bash
./pstack-antigravity/scripts/remote-dispatch.sh doctor
```

Follow the "Assume the VM dies" rule from Lauren Tan's upstream [autopilot-full.md](../../pstack-antigravity/skills/poteto-mode/playbooks/autopilot-full.md) playbook. Push your working branch soon after starting, log each checkpoint in `decisions.tsv`, and push with `git push --force-with-lease` after every verified unit. If a VM resets overnight, a fresh session picks up from the pushed branch and decision trail without redoing finished work.

### Set up Cursor Origin locally and in Remote Project VMs (optional)

Complete this section only if you work on repositories hosted at `origin.cursor.com`. The helper script [origin-cli.sh](../../pstack-antigravity/scripts/origin-cli.sh) searches `PATH`, `~/.local/bin/origin`, `/usr/local/bin/origin`, and `/opt/homebrew/bin/origin` so non-login shells find the `origin` binary reliably.

Run these commands on your workstation to detect, install, and authenticate `origin`:

```bash
./pstack-antigravity/scripts/origin-cli.sh detect --repo /path/to/app
./pstack-antigravity/scripts/origin-cli.sh ensure
```

Read the exit code of `origin-cli.sh ensure`:

- Exit code `0` means `origin` is installed and authenticated.
- Exit code `10` means `origin` is installed and waiting for login. Run `origin auth login` yourself in the terminal, then re-run `origin-cli.sh detect`. Never paste tokens or credentials into chat.

To run any `origin` subcommand from a script or shell whose `PATH` omits `~/.local/bin`, wrap it with `exec`:

```bash
./pstack-antigravity/scripts/origin-cli.sh exec pr list --author "@me" --state all --json number,status,headRef
```

Inside each fresh Antigravity Remote Project VM working on an `origin.cursor.com` repository, complete these three steps once:

1. Install the binary and verify auth with `./pstack-antigravity/scripts/origin-cli.sh ensure` (or `curl -fsSL https://downloads.cursor.com/origin/install.sh | sh` if you did not install the plugin in the repo).
2. Run `origin auth login` in the VM terminal so `git push`, `git pull`, `origin pr`, and `origin stack` work without further prompts.
3. Verify the remote with `./pstack-antigravity/scripts/origin-cli.sh detect`.

## Connect the optional Antigravity Python SDK

The `sdk-orchestrator` package provides the `pstack-agy` CLI built on the `google-antigravity` Python SDK.

### Install and verify `pstack-agy`

Install `pstack-agy` in a Python 3.10 or newer virtual environment from the root of `pstack-antigravity`:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -e ./sdk-orchestrator
```

Confirm that the SDK, `agy` CLI, plugin directory, and your git forge CLI (`gh` or `origin`) are ready:

```bash
pstack-agy doctor
```

On Cursor Origin repositories, you can also check PR status directly with `pstack-agy origin-status --list-prs`.

Pass `--workspace <Path>` and `--plugin-root <Path>` before any subcommand when targeting another repository. If you route the SDK through Vertex AI instead of personal Google AI Pro or Ultra auth, add `--vertex --gcp-project <id> --gcp-location <loc>`.

### Decide when to use `pstack-agy` versus the plugin alone

Most daily work runs directly inside the Antigravity App or CLI with zero Python setup. Add `pstack-agy` only when you need an outer process that stays alive across sessions:

| Goal | Use the Antigravity plugin alone | Add `pstack-agy` (`sdk-orchestrator`) |
| --- | --- | --- |
| Interactive `/poteto-mode` coding, debugging, and reviews | Yes | Not needed |
| Parallel local slices and multi-model `/arena` or `/interrogate` panels | Yes (`swarm` and `run_workflow`) | Not needed |
| Recurring local checks on a schedule | Yes (`/schedule` and `/goal`) | Optional |
| Headless overnight loop that retries until a shell command exits `0` | No | Yes (`pstack-agy autopilot`) |
| Scripted PR babysitting or Remote Project kickoff generation from CI or cron | No | Yes (`pstack-agy babysit` and `pstack-agy remote-kickoff`) |
| Custom Tailscale web dashboard that triggers agent turns via HTTP webhooks | No | Yes (`pstack-agy webhook` with `/make-bot-ui`) |

See [the SDK orchestrator README](../../sdk-orchestrator/README.md) for full subcommand examples.

## Build verification infrastructure first

This section adapts the verification approach from Lauren Tan's [The Complete Guide to pstack Pt. 1](https://x.com/poteto/status/2094457600259842065) and her reference repository [poteto/verification-skill-example](https://github.com/poteto/verification-skill-example). Parallel agents only speed up delivery when every agent can prove its change against the running app. Without an automated proof loop, running five agents in parallel produces five unverified diffs that you have to test by hand.

Treat verification like production code. Combine strict compiler and type checks, an isolated local dev environment that boots from an empty data directory, and a small deterministic CLI that drives the app like a user. In `pstack`, Lauren Tan calls this the ["Build the Lever"](../../pstack-antigravity/skills/principle-build-the-lever/SKILL.md) principle.

### Generate a verification CLI and feature map

Run `/create-verification-skill` inside Antigravity on your target project, or inspect [poteto/verification-skill-example](https://github.com/poteto/verification-skill-example) for a complete reference layout. The skill inspects the repository first and asks you only what it cannot observe from source. It generates two durable assets:

1. **An agent-friendly verification CLI and `SKILL.md`.** The skill documents exact commands for `Launch`, `Doctor`, `Drive`, `Evidence`, `Cleanup`, and `Helpers`. A solid CLI driver exposes narrow, composable commands such as `doctor`, `snapshot`, `screenshot`, `wait-settle`, `trace`, `cleanup`, and `--dry-run`. It returns machine-readable JSON on stdout and prints actionable errors on stderr so a cold-start agent knows what failed without guessing.
2. **A feature map as "materialized memory".** Using the term from [The Complete Guide to pstack Pt. 1](https://x.com/poteto/status/2094457600259842065), the skill creates an index alongside `SKILL.md` and one markdown file per user-facing feature (stored under `references/features/` or `features/`). Each feature file uses four headings:
   - `Sub-features`
   - `How to get to it (user POV)`
   - `Driving it with <cli>`
   - `Gotchas`

Before handing the skill back, `/create-verification-skill` executes its own instructions end to end on one mapped feature. It launches the app, runs `doctor`, drives the flow, saves evidence, runs `cleanup`, and confirms the evidence still exists on disk after teardown. Keep every `SKILL.md` file under Antigravity's 24,000-byte body cap by moving long feature maps and rubrics into `references/`. As upstream [create-verification-skill](../../pstack-antigravity/skills/create-verification-skill/SKILL.md) states, "A generated skill that was never executed is a draft, not a deliverable."

### Share one verification skill across Antigravity, Cursor, and Grok Bot

Store the canonical verification skill in `.agents/skills/verify-<app>/` and link `.cursor/skills/verify-<app>` to it. Antigravity, Cursor, and Grok Bot then run the exact same commands and read the exact same `Gotchas`.

If you created the skill in `.agents/skills/verify-<app>/`, add the Cursor symlink:

```bash
mkdir -p .cursor/skills
ln -s ../../.agents/skills/verify-<app> .cursor/skills/verify-<app>
```

If your repository already has a working `.cursor/skills/verify-<app>/` skill from Cursor, move it once or link it into `.agents/skills/`:

```bash
mkdir -p .agents/skills
ln -s ../../.cursor/skills/verify-<app> .agents/skills/verify-<app>
```

Commit both the canonical directory and the symlink so Remote Project VMs and teammates receive the same driver.

### Use the built-in browser subagent before writing a custom CLI

You do not need a custom Playwright or Chrome DevTools Protocol script on day one. For a web app that has no `verify-<app>` skill yet, Antigravity's built-in `browser` subagent (`TypeName: "browser"`, `Model: "flash"`) can open your local dev server, exercise clicks and forms, inspect the DOM, and capture screenshots.

Switch to `/create-verification-skill` once you test the same app twice. A deterministic CLI is faster, cheaper in tokens, and reproducible across Antigravity, Cursor, and CI.

### Schedule daily verification upkeep

Feature maps drift as routes, flags, and UI labels change. Run `/maintain-verification-skill` to keep the map honest.

During a maintenance pass, the skill checks index hygiene, launches one read-only source reader per feature file in parallel, drives every feature live in a single coordinated pass, and edits only the verification skill directory. It never modifies product code. Broken product behavior gets reported to you instead. Each run ends with one of three outcomes:

- **`clean`.** Every feature passed source and live checks with no drift. No branch or PR opens.
- **`changed`.** At most one PR ships proven doc or script fixes inside `verify-<app>/`.
- **`blocked`.** A prerequisite or broken base prevented full coverage, reported with exact commands.

Attach `/maintain-verification-skill` to a recurring `/schedule` routine (for example every weekday morning) so your feature map stays accurate without manual upkeep.

## Prepare a repository for multi-tool work

Complete this checklist once per repository before alternating between Antigravity, Cursor, and Grok Bot:

1. **Add a root `AGENTS.md`.** Document build, lint, typecheck, test, and architecture rules at the repo root. Antigravity, Cursor, Claude Code, and Codex all load it automatically.
2. **Update `.gitignore` for local run state.** Ignore `decisions.tsv`, `.audit/`, `.pstack/resume.md`, and `.pstack/plans/` by default. Force-add `decisions.tsv` only when a PR reviewer needs the audit trail.
3. **Verify your git remote and forge auth.** Confirm `git remote get-url origin` points to either `github.com` (verified with `gh auth status`) or `origin.cursor.com` (verified with `./pstack-antigravity/scripts/origin-cli.sh detect`).
4. **Commit your shared `verify-<app>` skill.** Keep `.agents/skills/verify-<app>/` and its `.cursor/skills/verify-<app>` symlink checked in so local sessions and Remote Project VMs share one driver.
5. **Vendor the plugin only when using Remote Projects.** Run `./scripts/install-plugin.sh --repo /path/to/app` (adding `--no-custom-agents` if you want 1x Gemini quota) on repos that execute inside cloud VMs.
6. **Respect Antigravity step and file limits.** Keep active `update_steps` lists at 12 items or fewer and track larger checklists in `todo.md` or `.pstack/plans/<slug>.md`. When updating the plugin itself, run `node scripts/validate-plugin.mjs` (which enforces Antigravity's 24,000-byte cap on `rules/AGENTS.md` and every `SKILL.md`) and `node --test tests/plugin.test.mjs`, matching the checks in [.github/workflows/ci.yml](../../.github/workflows/ci.yml). Review [NOTICE.md](../../NOTICE.md) and [SYNC-LOG.md](../../SYNC-LOG.md) after syncing upstream updates.

Next, read [03-commands-and-workflows.md](03-commands-and-workflows.md) for command selection tables, six complete workflows, and Antigravity pitfalls. For the full Cursor to Antigravity tool mapping, see [architecture.md](../architecture.md) and [antigravity.md](../../pstack-antigravity/docs/harness/antigravity.md).
