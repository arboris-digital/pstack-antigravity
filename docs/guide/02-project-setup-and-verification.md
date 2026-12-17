# Set up pstack and build verification in Antigravity

This chapter adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [The Complete Guide to pstack Pt. 1](https://x.com/poteto/status/2094457600259842065) and [upstream setup guide](https://github.com/cursor/plugins/blob/main/pstack/docs/guide/01-setup.md) for Google Antigravity (`pstack-antigravity` `0.15.51-agy.2`, Antigravity CLI `1.5.32`, Desktop App `v2.41.2`). Follow these steps to install and validate the plugin, set model budgets, configure GitHub or Cursor Origin locally and in Hosted Remote Agents, connect the optional `google-antigravity` `0.1.24` Python SDK, and build a project verification CLI before running parallel agents.

## Install and validate the plugin

Clone the repository from GitHub, validate the plugin bundle with the Antigravity CLI, and install it globally:

```bash
git clone https://github.com/arboris-digital/pstack-antigravity.git
cd pstack-antigravity
agy plugin validate ./pstack-antigravity --strict --json
agy plugin install ./pstack-antigravity
```

If you prefer a live symlinked checkout during local plugin edits, run the repository installer instead:

```bash
./scripts/install-plugin.sh --global --symlink
```

If your team hosts repositories on Cursor Origin, clone from the Cursor Origin mirror instead:

```bash
git clone https://origin.cursor.com/arboris-digital/pstack-antigravity.git
cd pstack-antigravity
agy plugin validate ./pstack-antigravity --strict --json
./scripts/install-plugin.sh --global --symlink
```

If you have not authenticated with Cursor Origin yet and plan to clone the Cursor Origin mirror, install the CLI with `curl -fsSL https://downloads.cursor.com/origin/install.sh | sh` and run `origin auth login` first. GitHub users never need to install `origin`.

### Choose global, built-in-only, or per-repository installation

Pick the install target that matches where your sessions run:

- **Global workstation install.** Run `agy plugin install ./pstack-antigravity` for a standard global install, or `./scripts/install-plugin.sh --global --symlink` to link `~/.gemini/config/plugins/pstack` directly to `pstack-antigravity/`. Every local Antigravity Desktop App, CLI, and IDE `agy acp` session loads the plugin automatically.
- **Minimal built-in-only install (`--no-custom-agents`).** If you prefer to run without custom agent files, pass `--no-custom-agents` to omit `agents/` while keeping `skills/no-comments/references/comment-sicko.md` and `skills/thermos/references/`. Under `--no-custom-agents`, `poteto-agent` and `comment-sicko` route to Antigravity's built-in `self` subagent, and `pstack-verifier` and `thermos` reviewers route to `research`:

```bash
./scripts/install-plugin.sh --global --no-custom-agents
```

Do not combine `--no-custom-agents` with `--symlink`. Omitting `agents/` requires a copied install so your source checkout stays intact.
- **Per-repository install for Remote Projects.** Run `./scripts/install-plugin.sh --repo /path/to/app` (or add `--no-custom-agents` for a built-in-only cloud copy), then validate the vendored copy:

```bash
./scripts/install-plugin.sh --repo /path/to/app
agy plugin validate /path/to/app/.agents/plugins/pstack --strict --json
```

Antigravity Remote Project VMs do not mount your workstation's `~/.gemini/config/plugins/` directory. Committing `.agents/plugins/pstack` (or installing via `agy plugin install` inside the VM's `setup.sh`) ensures every cloud VM loads the same rules, agents, skills, and hooks.

If you plan to change custom agent model tiers locally without touching your `pstack-antigravity` git working tree, install a global copy without `--symlink`:

```bash
./scripts/install-plugin.sh --global
```

Verify that Antigravity detects the plugin on your next turn. When you open a repository with a GitHub or Cursor Origin remote or shared handoff files, the `SessionStart` hook in [session-start.mjs](../../pstack-antigravity/hooks/session-start.mjs) prints a one-line to three-line orientation note.

To silence that orientation banner, set `PSTACK_SESSION_HOOK=off` in your environment (it also accepts `0` or `false`) or add `"sessionHook": false` to `~/.config/pstack/antigravity-models.json`.

### Run `/setup-pstack` to set budgets and model tiers

Open Antigravity and type `/setup-pstack`. The skill runs read-only checks on your current model file, git forge (`gh` and optional `origin`), Antigravity CLI login status, and live model catalog (`swarm(action="models", all=true)` or `agy models`), then asks you to pick a reasoning and cost budget.

The three presets defined in [configure-models.mjs](../../pstack-antigravity/scripts/configure-models.mjs) assign coarse `invoke_subagent` tiers to the five native agents and exact live model slugs from Antigravity's 20-slug catalog to the five `swarmPanels` roles:

| Role | `large` | `medium` | `small` |
| --- | --- | --- | --- |
| `poteto-agent` | `inherit` | `inherit` | `flash` |
| `pstack-orchestrator` | `pro` | `pro` | `inherit` |
| `pstack-verifier` | `pro` | `flash` | `flash` |
| `pstack-designer` | `inherit` | `inherit` | `flash` |
| `comment-sicko` | `flash` | `flash` | `flash_lite` |
| `arena runners` | `gemini-4-neon-xhigh`, `gemini-4-carbon-high`, `claude-opus-5-5-high` | `gemini-4-carbon-high`, `gemini-4-neon-high`, `claude-sonnet-5-5-high` | `gemini-4-hydrogen-high`, `gemini-4-carbon-medium`, `claude-sonnet-5-5-medium` |
| `arena cross-judge pool` | `claude-opus-5-5-high`, `gemini-4-carbon-high`, `gemini-4-neon-xhigh` | `claude-opus-5-5-medium`, `gemini-4-carbon-high`, `claude-sonnet-5-5-high` | `claude-sonnet-5-5-medium`, `gemini-4-carbon-medium`, `gemini-4-hydrogen-high` |
| `interrogate reviewers` | `gemini-4-neon-xhigh`, `gemini-4-carbon-high`, `claude-opus-5-5-high` | `gemini-4-carbon-high`, `gemini-4-neon-high`, `claude-sonnet-5-5-high` | `gemini-4-hydrogen-high`, `gemini-4-carbon-medium`, `claude-sonnet-5-5-medium` |
| `trail and code review` | `claude-opus-5-5-high`, `gemini-4-carbon-high`, `gemini-4-neon-xhigh` | `claude-sonnet-5-5-high`, `gemini-4-carbon-high`, `gemini-4-neon-high` | `claude-sonnet-5-5-medium`, `gemini-4-carbon-medium`, `gemini-4-hydrogen-high` |
| `swarm workers` | `gemini-4-neon-high`, `gemini-4-carbon-high` | `gemini-4-hydrogen-high`, `gemini-4-carbon-medium` | `gemini-4-hydrogen-medium`, `gemini-4-hydrogen-low` |

Inspect or update presets from the terminal with [configure-models.mjs](../../pstack-antigravity/scripts/configure-models.mjs):

```bash
node pstack-antigravity/scripts/configure-models.mjs --show
node pstack-antigravity/scripts/configure-models.mjs --budget large --apply
node pstack-antigravity/scripts/configure-models.mjs --set pstack-verifier=flash --apply
node pstack-antigravity/scripts/configure-models.mjs --budget medium --dry-run
```

`--show` on its own is strictly read-only and never creates files or mutates `updatedAt`. When you apply a preset, `configure-models.mjs` uses JSON Merge Patch semantics over `~/.config/pstack/antigravity-models.json` so user settings such as `"sessionHook": false` remain intact across budget changes, and updates only the `model:` frontmatter line in each file under `pstack-antigravity/agents/`. Pass `--config <path>` to target an alternate config file.

If you installed globally with `--symlink`, check `git status` in your `pstack-antigravity` checkout after running `--apply` and revert unintended frontmatter edits before committing plugin changes. Start a fresh chat after changing model tiers so Antigravity reloads the updated agent definitions.

### Keep Cursor and Antigravity side by side

Cursor and Antigravity store their own plugin and model files in separate paths, so both tools run on the same machine with zero conflicts:

| Setting | Cursor path | Antigravity path |
| --- | --- | --- |
| Global plugin | `~/.cursor/plugins/pstack/` | `~/.gemini/config/plugins/pstack/` |
| Repository plugin | `.cursor-plugin/` | `.agents/plugins/pstack/` |
| Model overrides | `~/.cursor/rules/pstack-models.mdc` | `~/.config/pstack/antigravity-models.json` |
| Project verification skill | `.cursor/skills/verify-<app>/` | `.agents/skills/verify-<app>/` |

Both tools read the same root `AGENTS.md`, `decisions.tsv`, `.pstack/` checkpoints, and shared GitHub or Cursor Origin branches. See [the cross-tool handoff protocol](../cross-harness-interop.md) for workspace-scoped transcript lookup and handoff steps.

## Set up your git forge and Hosted Remote Agents

`pstack` inspects `git remote get-url origin` and picks the forge automatically:

- A remote pointing to `github.com` selects `gh` and the bundled `pstack-antigravity/skills/poteto-mode/scripts/watch-pr/watch-pr` watcher. GitHub users never need to install Cursor Origin.
- A remote pointing to `origin.cursor.com` selects `origin` (`origin pr` and `origin stack`).

Run [origin-cli.sh](../../pstack-antigravity/scripts/origin-cli.sh) from any repository to confirm which remote and forge `pstack` detects:

```bash
./pstack-antigravity/scripts/origin-cli.sh detect --repo /path/to/app
```

### Set up GitHub locally and in Remote Project VMs (default)

On your workstation, authenticate the GitHub CLI once and verify your login:

```bash
gh auth login
gh auth status
```

Once `gh` is authenticated, `pstack` creates ready PRs with `gh pr create`, watches CI and review threads with `pstack-antigravity/skills/poteto-mode/scripts/watch-pr/watch-pr` (hardened for fork-PR isolation and ANSI escape sanitization per `cursor/plugins#1194`), and merges stacks with `gh pr merge --squash`. In Antigravity Remote Project VMs, GitHub repositories connect through native OAuth automatically with no extra forge CLI installation.

### Set up Cursor Origin locally (optional)

Complete this section only if you work on repositories hosted at `origin.cursor.com`. The helper script [origin-cli.sh](../../pstack-antigravity/scripts/origin-cli.sh) searches `PATH`, `~/.local/bin/origin`, `/usr/local/bin/origin`, and `/opt/homebrew/bin/origin` internally so non-login shells find the binary reliably.

Run these commands on your workstation to detect, install, and verify `origin`:

```bash
./pstack-antigravity/scripts/origin-cli.sh detect --repo /path/to/app
./pstack-antigravity/scripts/origin-cli.sh ensure
```

Read the exit code of `origin-cli.sh ensure`:

- Exit code `0` means `origin` is installed and authenticated.
- Exit code `10` means `origin` is installed and waiting for login. Run `origin auth login` yourself in the terminal, then re-run `origin-cli.sh detect`. Never paste tokens or credentials into chat.

Always invoke `origin` subcommands through `origin-cli.sh exec` or the direct binary path (`~/.local/bin/origin`), never by prepending inline `PATH=`, `HOME=`, or `PYTHONPATH=` assignments to the command line. In Antigravity CLI `1.5.30+`, POSIX command prefix allow rules match bare command prefixes, whereas commands prefixed with `PATH=`, `HOME=`, or `PYTHONPATH=` bypass prefix matching and fall back to exact-match confirmation prompts on every run:

```bash
./pstack-antigravity/scripts/origin-cli.sh exec pr list --author "@me" --state all --json number,status,headRef
```

### Provision Hosted Remote Agent VMs

Hosted Remote Agents require Google AI Pro, Google AI Ultra, Gemini Team, or Google Workspace pay-as-you-go with Hosted remote agents enabled. They are not available on Free, Google AI Plus, or Gemini Enterprise on Google Cloud.

1. **Verify CLI version and login state.** Confirm Antigravity CLI authentication (`1.5.28+`) and run the bundled readiness doctor in [remote-dispatch.sh](../../pstack-antigravity/scripts/remote-dispatch.sh):

```bash
agy login --status
./pstack-antigravity/scripts/remote-dispatch.sh doctor
```

Confirm `agyInstalled: true`, `authenticated: true`, and `agyVersion` at `1.4.12` or newer. Version `1.5.28+` enables `agy login --status` plus remote `/swarm` and `/swarm board`, `1.5.29+` supports 8 MiB file uploads, and `1.5.32` is current.
2. **Automate VM bootstrap with `.agents/environment.json` or `/projects` `setup.sh`.** Commit `.agents/environment.json` in your repository or configure a persistent `/projects` `setup.sh` script (`1.5.25+`, stored at `/home/antigravity/env-setup.sh` inside the cloud VM) to install project dependencies, `agy plugin install`, or the Cursor Origin CLI (`curl -fsSL https://downloads.cursor.com/origin/install.sh | sh` on `origin.cursor.com` repositories) automatically when the VM boots.
3. **Store secrets in `/credentials` (`/creds`).** Add API keys, test tokens, and forge credentials as masked Network secrets or Environment variables through `/credentials` (`/creds`, `1.5.26+`) instead of pasting secrets into prompts or shell scripts. On `origin.cursor.com` repositories without token auth in `/credentials`, run `origin auth login` once in the VM terminal and verify with `./.agents/plugins/pstack/scripts/origin-cli.sh detect`.
4. **Pick an approval preset and keep uploads within VM limits.** Choose `proceed-in-sandbox` for sandboxed autonomous execution or `always-proceed (turbo)` for trusted isolated VMs (`1.5.26+`). Keep direct project file uploads at or under 8 MiB per file, up to 50 files and 100 MiB total per project (`1.5.29+`), fetching larger datasets through git or `setup.sh`.
5. **Push checkpoints early.** Follow the "Assume the VM dies" rule from [autopilot-full.md](../../pstack-antigravity/skills/poteto-mode/playbooks/autopilot-full.md). Push your working branch soon after starting, log each checkpoint in `decisions.tsv`, and push with `git push --force-with-lease` after every verified unit so a recycled VM resumes without redoing finished work.

## Connect the optional Antigravity Python SDK (`0.1.24`)

The `sdk-orchestrator` package provides the `pstack-agy` CLI built on `google-antigravity>=0.1.24`.

### Install and authenticate `pstack-agy`

Install `pstack-agy` in a Python 3.10 or newer virtual environment from the root of `pstack-antigravity`:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -e ./sdk-orchestrator
```

`google-antigravity` `0.1.24` never uses consumer Google AI Pro or Google AI Ultra OAuth. Configure one of its supported SDK endpoints before running `pstack-agy`:

- **Gemini Developer API (default).** Set `GEMINI_API_KEY` in your shell environment.
- **Vertex AI or Gemini Enterprise.** Pass `--vertex --gcp-project <project-id> --gcp-location <region>` with Application Default Credentials (`gcloud auth application-default login`), or set `GOOGLE_GENAI_USE_VERTEXAI=true` or `GOOGLE_GENAI_USE_ENTERPRISE=true`. Express API keys also work, and custom Python scripts can instantiate `LiteRTAgentConfig` or `LocalOpenAIAgentConfig` for local models.

Place global flags (`--workspace`, `--plugin-root`, `--model`, `--no-sandbox`, `--vertex`, `--gcp-project`, `--gcp-location`) before the subcommand. Confirm SDK `0.1.24` readiness, model resolution, `skills_paths`, `agy` CLI status, and forge detection:

```bash
pstack-agy --workspace /path/to/repo doctor
```

Pass `--model <slug>` to pin an explicit Gemini SDK model slug on `LocalAgentConfig`, or pass `--no-sandbox` inside restricted Linux containers where OS-level `run_command` sandboxing cannot initialize (workspace path confinement stays active):

```bash
pstack-agy --workspace /path/to/repo --model gemini-4-hydrogen --no-sandbox doctor
pstack-agy --workspace /path/to/repo --vertex --gcp-project my-gcp-proj --gcp-location us-central1 doctor
```

To run the Tailscale webhook receiver (which drains queued failures from `failed-events.jsonl` on startup unless you pass `--no-drain-on-start`) or replay failed events manually:

```bash
pstack-agy --workspace /path/to/repo webhook \
	--host 0.0.0.0 \
	--port 8787 \
	--key-file ~/.config/pstack/bot-ui/sender.key

pstack-agy --workspace /path/to/repo drain-failed
```

On Cursor Origin or GitHub repositories, inspect detected forge status and open PRs with `pstack-agy --workspace /path/to/repo origin-status --list-prs`.

### Decide when to use `pstack-agy` versus the plugin alone

Most daily work runs directly inside the Antigravity Desktop App or CLI with zero Python setup. Add `pstack-agy` only when you need an external API-key or Vertex daemon across sessions:

| Goal | Use the Antigravity plugin alone | Add `pstack-agy` (`sdk-orchestrator`) |
| --- | --- | --- |
| Interactive `/poteto-mode` coding, debugging, and reviews | Yes | Not needed |
| Parallel local slices and multi-model `/arena` or `/interrogate` panels | Yes (`swarm` and `run_workflow` on App and CLI, or `invoke_subagent` on `agy acp`) | Not needed |
| Persistent background schedules on your workstation | Yes (`/automation` in Desktop App `v2.41.2`) | Optional |
| In-session wait timers and cron wakeups | Yes (`/schedule` and `/goal`) | Not needed |
| Headless API-key or Vertex loop that retries until a shell command exits `0` | No | Yes (`pstack-agy autopilot`) |
| Scripted PR babysitting or Remote Project kickoff generation from CI or cron | No | Yes (`pstack-agy babysit` and `pstack-agy remote-kickoff`) |
| Custom Tailscale web dashboard that triggers agent turns via HTTP webhooks | No | Yes (`pstack-agy webhook` and `pstack-agy drain-failed` with `/make-bot-ui`) |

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

If your repository already has a working `.cursor/skills/verify-<app>/` skill from Cursor, link it into `.agents/skills/`:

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

Attach `/maintain-verification-skill` to a persistent Desktop App `/automation` schedule (choosing **New conversation each run** every weekday morning) so your feature map stays accurate in the background, or use `/schedule` when running periodic checks inside an active chat session.

## Prepare a repository for multi-tool work

Complete this checklist once per repository before alternating between Antigravity, Cursor, and Grok Bot:

1. **Add a root `AGENTS.md`.** Document build, lint, typecheck, test, and architecture rules at the repo root. Antigravity, Cursor, Claude Code, and Codex all load it automatically.
2. **Update `.gitignore` for local run state.** Ignore `decisions.tsv`, `.audit/`, `.pstack/resume.md`, and `.pstack/plans/` by default. Force-add `decisions.tsv` only when a PR reviewer needs the audit trail.
3. **Verify your git remote and forge auth.** Confirm `git remote get-url origin` points to either `github.com` (verified with `gh auth status`) or `origin.cursor.com` (verified with `./pstack-antigravity/scripts/origin-cli.sh detect`).
4. **Commit your shared `verify-<app>` skill.** Keep `.agents/skills/verify-<app>/` and its `.cursor/skills/verify-<app>` symlink checked in so local sessions and Remote Project VMs share one driver.
5. **Configure Remote Project VMs.** Add `.agents/environment.json` or `/projects` `setup.sh` (`/home/antigravity/env-setup.sh`), store secrets in `/credentials`, and vendor `.agents/plugins/pstack` via `./scripts/install-plugin.sh --repo /path/to/app` on repositories that execute inside cloud VMs.
6. **Respect Antigravity step and file limits.** Keep active `update_steps` lists at 12 items or fewer and track larger checklists in `todo.md` or `.pstack/plans/<slug>.md`. When updating the plugin itself, run `agy plugin validate ./pstack-antigravity --strict --json`, `node scripts/validate-plugin.mjs`, and `node --test tests/plugin.test.mjs`, matching [.github/workflows/ci.yml](../../.github/workflows/ci.yml). Review [NOTICE.md](../../NOTICE.md) and [SYNC-LOG.md](../../SYNC-LOG.md) after syncing upstream updates.

Next, read [03-commands-and-workflows.md](./03-commands-and-workflows.md) for command reference tables, six complete workflows, `pstack-agy` CLI flags, and Antigravity pitfalls. For the full Cursor to Antigravity mapping, see [architecture.md](../architecture.md) and [antigravity.md](../../pstack-antigravity/docs/harness/antigravity.md).
