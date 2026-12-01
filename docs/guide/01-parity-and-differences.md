# Parity and differences between Cursor pstack and Google Antigravity

`pstack-antigravity` (`0.15.50-agy.2`) adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.50`), the upstream source of 59 core skills (including `/reframe`), 22 playbooks, and 24 engineering principles. It also bundles curated MIT skills from `cursor-team-kit` and `thermos`. Every upstream workflow rule and engineering standard runs in Google Antigravity. Runtime execution maps to native Antigravity tools, and several Cursor-hosted cloud services remain Cursor-only.

Here is the exact breakdown of what ships in this repository:

- **Skills (71 total).** 71 directories live under `pstack-antigravity/skills/`. 59 come from upstream `pstack` `v0.15.50`, consisting of 57 synced skills (24 `principle-*` skills and 33 workflow and meta skills, including `/reframe`) plus 2 Antigravity-adapted overrides (`setup-pstack` and `make-bot-ui`). Five MIT skills come from `cursor-team-kit` (`fix-ci`, `fix-merge-conflicts`, `get-pr-comments`, `make-pr-easy-to-review`, and `what-did-i-get-done`). Three MIT skills come from `thermos` (`thermos`, `thermo-nuclear-review`, and `thermo-nuclear-code-quality-review`, plus two subagent rubrics in `skills/thermos/references/`). Four skills are Antigravity-native additions (`origin-forge`, `remote-agent-dispatch`, `automate-goal`, and `deslop`).
- **Playbooks (22 total).** All 22 playbooks in `pstack-antigravity/skills/poteto-mode/playbooks/` are upstream copies. `pstack-antigravity/rules/AGENTS.md` translates Cursor tool names in those playbooks to Antigravity tools at runtime.
- **Native agents (5 total) or 1x quota-saver mode.** Five agent definitions live in `pstack-antigravity/agents/`. They are `poteto-agent`, `comment-sicko`, `pstack-orchestrator`, `pstack-verifier`, and `pstack-designer`. Under `--no-custom-agents`, the installer omits `agents/` so subagents run on Antigravity's built-in `self` and `research` roles at 1x standard Gemini quota (`google-antigravity/antigravity-cli#1890`) while keeping `skills/no-comments/references/comment-sicko.md` and `skills/thermos/references/`.
- **Hooks, tests, CI, and provenance.** One `SessionStart` hook lives in `pstack-antigravity/hooks.json` and runs `hooks/session-start.mjs` (opt out with `PSTACK_SESSION_HOOK=off` or `"sessionHook": false`). Six helper scripts support install, sync, validation (including Antigravity's 24,000-byte rule and skill body cap), model setup, git forge detection, and Remote Projects. Automated tests live in [tests/plugin.test.mjs](../../tests/plugin.test.mjs), GitHub Actions CI runs in [.github/workflows/ci.yml](../../.github/workflows/ci.yml), and MIT provenance and sync history live in [NOTICE.md](../../NOTICE.md) and [SYNC-LOG.md](../../SYNC-LOG.md). An optional Python package in `sdk-orchestrator/` provides the `pstack-agy` CLI.

Run this command from the repository root to verify those counts directly (`71` skills, `24` principles, `22` playbooks, `5` agents):

```bash
ls -1 pstack-antigravity/skills | wc -l
ls -1 pstack-antigravity/skills | grep '^principle-' | wc -l
ls -1 pstack-antigravity/skills/poteto-mode/playbooks/*.md | wc -l
ls -1 pstack-antigravity/agents/*.md | wc -l
```

## What works identically

These components behave the same way in Google Antigravity and Cursor. You do not need to change habits, prompts, or repository files when switching between the two tools.

| Area | What matches upstream v0.15.50 | Repository location |
| --- | --- | --- |
| Engineering principles | All 24 `principle-*` skills keep their exact names, triggers, and rules. | `pstack-antigravity/skills/principle-*/SKILL.md` |
| Core workflow and meta skills | All 33 non-adapted upstream workflow and meta skills (including `/reframe`) sync cleanly from `v0.15.50`, bringing synced upstream `pstack` skills to 57 of 59 alongside 2 adapted overrides. | `pstack-antigravity/skills/` |
| Playbooks | All 22 playbooks run the same phases, gates, and verification rules while `rules/AGENTS.md` maps tool names at runtime. | `pstack-antigravity/skills/poteto-mode/playbooks/` |
| Git forge workflow | Both GitHub (`gh` and `skills/poteto-mode/scripts/watch-pr/watch-pr`) and Cursor Origin (`origin pr` and `origin stack`) work out of the box. `git remote get-url origin` selects the forge automatically. A `github.com` remote selects `gh` with zero Cursor Origin dependency, and an `origin.cursor.com` remote selects `origin`. | `pstack-antigravity/skills/origin-forge/SKILL.md` |
| Shared repository state | Both tools read and write `AGENTS.md`, `decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`, `.audit/`, and `.agents/skills/verify-<app>/` symlinked to `.cursor/skills/verify-<app>/`. | See [cross-harness-interop.md](../cross-harness-interop.md) |

Because repository state stays in neutral paths, you can start a feature in Cursor, run verification in Antigravity, and resume in Cursor or Grok Bot without re-explaining the task.

## What works differently

Upstream playbooks name Cursor and Grok Bot tools directly. `pstack-antigravity/rules/AGENTS.md` translates those calls to native Google Antigravity counterparts so the same workflow runs cleanly.

| Upstream Cursor or Grok Bot tool | Google Antigravity counterpart | Key behavioral difference |
| --- | --- | --- |
| `Opt+Enter` Custom Mode | `pstack-orchestrator` agent (`mainAgent: true`) and the always-on `/poteto-mode` rule in `pstack-antigravity/rules/AGENTS.md` | Antigravity enforces `/poteto-mode` through a global rule and a dedicated coordinator agent instead of a UI keyboard toggle. |
| `Task` tool | `invoke_subagent` | `invoke_subagent` runs asynchronously by default and wakes the parent when done. It accepts coarse model tiers (`inherit`, `pro`, `flash`, `flash_lite`) rather than Cursor model slugs. |
| Custom subagent quota | Default 5 custom agents (`agents/*.md`) or `--no-custom-agents` 1x quota-saver mode | Custom plugin agents consume 4x Gemini quota (`google-antigravity/antigravity-cli#1890`). Installing with `--no-custom-agents` drops `agents/` and routes workers to built-in `self` and `research` at 1x quota using `skills/no-comments/references/comment-sicko.md` and `skills/thermos/references/`. |
| `TodoWrite` and large rules | `update_steps` (12-item cap) paired with `todo.md`, plus 24,000-byte rule and skill cap | Keep `update_steps` to 12 items or fewer and track larger multi-phase checklists in `todo.md` or `.pstack/plans/<slug>.md`. `scripts/validate-plugin.mjs` rejects any `rules/AGENTS.md` or `SKILL.md` body over 24,000 bytes. |
| `environment: "cloud"` (Cursor Cloud Agents) | Local `swarm` (`workspace: "share"` or `workspace: "branch"`) or Antigravity Remote Projects (`agy --remote-agent --new-project`) | Use `swarm` locally for fast isolated work. Use Remote Projects when you need a cloud VM that keeps running after your laptop sleeps. |
| `/loop` | `schedule` tool, `/schedule`, `/goal`, or `pstack-agy autopilot` | `schedule` supports one-shot timers with `TimerCondition` early wakeup and recurring cron schedules. `pstack-agy autopilot` runs an external shell loop until a verification command passes. |
| `cursor-team-kit` and `thermos` plugins | Bundled `/deslop`, 5 MIT `cursor-team-kit` skills, 3 MIT `thermos` skills, project `verify-<app>` CLIs, built-in `browser` subagent, and `run_command` | You do not install separate plugins for PR hygiene, diff cleanup, or deep reviews. Project verification CLIs come first, and `browser` covers visual checks before a CLI exists. |
| `~/.cursor/rules/pstack-models.mdc` and Cursor model slugs | `~/.config/pstack/antigravity-models.json` via `pstack-antigravity/scripts/configure-models.mjs`, plus `swarm(action="models", all=true)` | `configure-models.mjs` stores budget presets and updates agent frontmatter tiers. `swarm(action="models", all=true)` exposes exact model IDs for multi-model panels. |
| `~/.cursor/projects/<slug>/agent-transcripts/` | `<Artifact Directory Path>/.system_generated/logs/transcript.jsonl` | Antigravity writes compact and full JSONL logs per conversation. `/recall`, `/show-me-your-work`, and `/automate-me` read both Antigravity and Cursor transcript paths when accessible. |
| Grok Bot webhook routines and Dr Eggbot v2 | `pstack-agy webhook` over Tailscale, `pstack-designer` agent, and `/automate-goal` | Webhook handling runs on your own machine or Tailscale host instead of a hosted Grok Bot endpoint. `pstack-designer` and `/automate-goal` run the five-phase workflow interview locally. |

## What works in Cursor but not natively in Antigravity

Google Antigravity does not include Cursor-hosted services or Cursor desktop UI controls. Keep these six boundaries in mind before migrating a workflow.

| Cursor-only capability | Status in Google Antigravity | Practical workaround |
| --- | --- | --- |
| Cursor Bugbot hosted service and automatic PR triggers | Antigravity cannot register Bugbot or trigger automated Bugbot runs on pull requests. | Antigravity agents can still inspect, verify, and reply to existing Bugbot PR comments through `origin pr` or `gh`. |
| Cursor Automations hosted UI (`/automate`, `api2.cursor.sh/automations`, `update_state`, `SendToUser`) and hosted `benny` triggers | No hosted Cursor automation control plane exists in Antigravity. | Run local or Tailscale webhooks with `pstack-agy webhook`, schedule routines with `/schedule` or `/goal`, and keep `benny` configuration outside the plugin in `.pstack/benny/`. |
| Cursor Cloud Agent pre-built VM snapshots and Cursor dashboard URLs | Antigravity does not read Cursor VM snapshots or publish Cursor dashboard links. | Use Antigravity Remote Projects (`agy --remote-agent --new-project`). GitHub repositories connect via native OAuth automatically. On `origin.cursor.com` repositories, bootstrap the VM once with `pstack-antigravity/scripts/origin-cli.sh ensure`. |
| Cursor desktop UI controls (`Opt+Enter` Custom Mode toggle, built-in `/create-skill`, Cursor Plan Mode UI, external `cursor-team-kit` UI hooks) | None of these Cursor UI controls exist in Antigravity. | Use `pstack-orchestrator`, `pstack-antigravity/rules/AGENTS.md`, the `authoring-a-skill` playbook, `.pstack/plans/<slug>.md`, `/deslop`, and the bundled `cursor-team-kit` skills. |
| Hardcoded cross-vendor Cursor model slugs (`claude-opus-5-5-xhigh-fast`, `claude-fable-5-2-high`) on `invoke_subagent` | `invoke_subagent` rejects vendor slugs and accepts only `inherit`, `pro`, `flash`, and `flash_lite`. | Query `swarm(action="models", all=true)` for `/arena` and `/interrogate` panels. Cross-vendor diversity depends on the models entitled on your Antigravity account. |
| Hosted `x.ai` Grok Bot runtime | No hosted Grok Bot runtime executes inside Antigravity. | Use `pstack-orchestrator` inside the app or run `pstack-agy` from `sdk-orchestrator/` as a persistent local supervisor. |

## What works in Antigravity but not in upstream Cursor pstack

`pstack-antigravity` adds native Antigravity orchestration, lifecycle hooks, bundled companion skills, carried safety fixes, automated tests, and maintenance scripts that upstream Cursor `pstack` does not include on its own.

| Antigravity addition | Location in this repository | What it provides |
| --- | --- | --- |
| Native `swarm` orchestration | Built-in Antigravity tool | Spawns parallel workers with `share` (worktree-like) or `branch` (isolated clone) workspaces, a shared message board, and exact model pinning via `swarm(action="models")`. |
| Dynamic Python DAGs (`run_workflow`) | Built-in Antigravity tool | Executes multi-stage Python workflows with `parallel`, `pipeline`, and `phase` steps across independent agent tasks. |
| Built-in `browser` subagent | Built-in Antigravity tool | Runs live browser checks and visual verification out of the box before a project has its own `verify-<app>` CLI. |
| `SessionStart` orientation hook with opt-out | `pstack-antigravity/hooks.json` and `pstack-antigravity/hooks/session-start.mjs` | Runs fast local checks with zero network calls at session start. Detects the git remote (`github.com` or `origin.cursor.com`), the matching forge CLI (`gh` or `origin`), and handoff files (`decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`, `.audit/`). Disable with `PSTACK_SESSION_HOOK=off` or `"sessionHook": false`. |
| Five native agent roles and 1x quota-saver install | `pstack-antigravity/agents/` and `scripts/install-plugin.sh --no-custom-agents` | Defines dedicated roles for `pstack-orchestrator`, `poteto-agent`, `pstack-verifier`, `pstack-designer`, and `comment-sicko`, or omits them for 1x Gemini quota via built-in `self` and `research` (`google-antigravity/antigravity-cli#1890`). |
| Twelve extra bundled skills | `pstack-antigravity/skills/` | Bundles 4 Antigravity-native skills (`origin-forge`, `remote-agent-dispatch`, `automate-goal`, `deslop`), 5 MIT `cursor-team-kit` skills (`fix-ci`, `fix-merge-conflicts`, `get-pr-comments`, `make-pr-easy-to-review`, `what-did-i-get-done`), and 3 MIT `thermos` skills (`thermos`, `thermo-nuclear-review`, `thermo-nuclear-code-quality-review`). |
| Carried safety fixes | `scripts/sync-from-upstream.mjs`, `watch-pr`, and `skills/no-comments/SKILL.md` | Reapplies `watch-pr` fork-PR isolation and ANSI escape sanitization (`cursor/plugins#1194`) plus `/no-comments` `REVIEW` preservation for unverifiable external constraints on every upstream sync. |
| Validation, tests, CI, and provenance | `scripts/validate-plugin.mjs`, [tests/plugin.test.mjs](../../tests/plugin.test.mjs), [.github/workflows/ci.yml](../../.github/workflows/ci.yml), [NOTICE.md](../../NOTICE.md), [SYNC-LOG.md](../../SYNC-LOG.md) | Enforces Antigravity's 24,000-byte rule and skill cap, tests installer and hook modes in CI, and logs every upstream sync and MIT license. |
| Optional Python SDK orchestrator (`pstack-agy`) | `sdk-orchestrator/` | Provides CLI subcommands `doctor`, `origin-status`, `run`, `autopilot`, `babysit`, `remote-kickoff`, and `webhook` for persistent outer-loop supervision. |

## How to use Antigravity to its full potential

Choosing the right execution mechanism saves tokens, keeps context clean, and prevents merge conflicts. Match the shape of your task to the narrowest tool that fits.

| Execution option | Use it when | Avoid it when |
| --- | --- | --- |
| Single `invoke_subagent` (`poteto-agent`, `research`, `pstack-verifier`, `comment-sicko`, or `self` and `research` in 1x mode) | You have one focused code slice, one read-only audit, one independent verification pass, or one comment cleanup pass. | Three or more independent tasks need to run concurrently or compare competing designs. |
| Native `swarm` (`share` or `branch`) | You want parallel edits across separate slices, a multi-model `/arena` bakeoff, or an `/interrogate` review panel using `swarm(action="models", all=true)`. | Tasks depend strictly on one another in sequence. |
| `run_workflow` (`parallel`, `pipeline`, `phase`) | You have a repeatable multi-stage graph where downstream phases consume structured outputs from upstream parallel steps. | One subagent or a flat `swarm` solves the task with less setup. |
| Antigravity Remote Projects (`agy --remote-agent --new-project` and `remote-dispatch.sh`) | You have heavy builds, overnight queues, parallel PR owners, or work that must finish after your laptop sleeps. | You need fast interactive feedback on a local repo in under five minutes. |
| `sdk-orchestrator` (`pstack-agy`) | You want an external supervisor that runs `autopilot` until a shell predicate exits `0`, babysits a GitHub or Cursor Origin PR, or serves a Tailscale `webhook` endpoint. | A single interactive Antigravity chat session already covers the run. |

Three habits produce the largest gains when you combine `pstack` with Antigravity:

1. **Keep the parent chat thin.** Use `pstack-orchestrator` as your coordinator. Let it hold the playbook, gates, `update_steps` (capped at 12 items, backed by `todo.md` for longer plans), and `decisions.tsv` while fresh `poteto-agent` (or `self` in 1x mode) workers write multi-file diffs and `research` subagents handle large read-only scans.
2. **Separate authoring from verification.** Never ask the worker that wrote the code to sign off on the result. Spawn a fresh `pstack-verifier` against the real artifact using your project `verify-<app>` CLI, or fall back to the built-in `browser` subagent when no CLI exists yet.
3. **Write state to neutral repository paths.** Commit or update `AGENTS.md`, `decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`, and `.agents/skills/verify-<app>/` on your working branch. When you push verified units to GitHub or Cursor Origin, any Antigravity Remote Project, local Antigravity session, Cursor window, or Grok Bot run picks up from the same facts.

Next, follow [02-project-setup-and-verification.md](./02-project-setup-and-verification.md) to install `pstack-antigravity`, configure models, quota-saver options, and your git forge, and wire verification for your repository.
