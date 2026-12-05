# pstack for Google Antigravity

This directory contains the Google Antigravity port (`0.15.51-agy.1`) of [Lauren Tan's (`@poteto`)](https://x.com/poteto) [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.51`), plus curated MIT skills from `cursor-team-kit` and `thermos`. All upstream licenses are preserved in [NOTICE.md](./NOTICE.md), [LICENSE](./LICENSE), [LICENSE-cursor-team-kit](./LICENSE-cursor-team-kit), and [LICENSE-thermos](./LICENSE-thermos).

- **72 bundled skills.** Ships `60` skills from upstream `pstack` `v0.15.51` (`58` synced skills including `/no-prose`, `/reframe`, `22` playbooks, and `24` `principle-*` skills, plus `2` Antigravity-adapted overrides `setup-pstack` and `make-bot-ui`), `5` MIT skills from `cursor-team-kit` (`fix-ci`, `fix-merge-conflicts`, `get-pr-comments`, `make-pr-easy-to-review`, `what-did-i-get-done`), `3` MIT skills from `thermos` (`thermos`, `thermo-nuclear-review`, `thermo-nuclear-code-quality-review` with prompt rubrics in `skills/thermos/references/`), and `4` Antigravity-native skills (`origin-forge`, `remote-agent-dispatch`, `automate-goal`, `deslop`).
- **Native Antigravity tools and 1x quota-saver mode.** Uses `invoke_subagent`, `swarm` (`share` and `branch` workspaces with multi-model pinning), `run_workflow`, the `browser` subagent, `schedule`, `/schedule`, `/goal`, and Antigravity Remote Projects (`agy --remote-agent`). Install with `--no-custom-agents` to omit `agents/` and run subagents on built-in `self` and `research` at 1x standard Gemini quota (`google-antigravity/antigravity-cli#1890`) instead of 4x custom agent quota.
- **Automatic GitHub and Cursor Origin support.** Inspects `git remote get-url origin`. A `github.com` remote selects `gh` and the bundled `skills/poteto-mode/scripts/watch-pr/watch-pr` watcher (hardened for fork-PR isolation and ANSI escape sanitization per `cursor/plugins#1194`) with zero Cursor Origin dependency. An `origin.cursor.com` remote selects `origin pr` and `origin stack`, locates `~/.local/bin/origin` or `PATH` locally, and bootstraps `origin` inside Remote Project VMs.
- **Optional `SessionStart` hook.** Announces the detected git forge and shared handoff files at session start with zero network calls. Set `PSTACK_SESSION_HOOK=off` (or `0` or `false`) or `"sessionHook": false` in `~/.config/pstack/antigravity-models.json` to silence it.
- **Cross-tool handoff.** Shares `AGENTS.md`, `decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`, and `.agents/skills/verify-<app>/` (linked to `.cursor/skills/verify-<app>`) across Grok Bot, Cursor, and Antigravity over either GitHub or Cursor Origin.
- **Goal-driven automation.** Ships the `pstack-designer` agent, the `/automate-goal` skill adapted from [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493) and [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464), and the optional `sdk-orchestrator` webhook and supervisor layer.

## Quick start

Clone the repository from GitHub and install the plugin globally:

```bash
git clone https://github.com/arboris-digital/pstack-antigravity.git
cd pstack-antigravity
./scripts/install-plugin.sh --global --symlink
```

For 1x quota-saver mode (`google-antigravity/antigravity-cli#1890`), install a copy without custom plugin agents (`--no-custom-agents` cannot be combined with `--symlink`):

```bash
./scripts/install-plugin.sh --global --no-custom-agents
```

Cursor Origin users can clone the mirror at `https://origin.cursor.com/arboris-digital/pstack-antigravity.git` and run the same install commands.

1. Run `/setup-pstack` in Antigravity to pick your reasoning budget (`large`, `medium`, or `small`), verify `gh` or `origin`, and check `agy --remote-agent` readiness.
2. Run `/poteto-mode <goal>` (or select the `pstack-orchestrator` agent) for engineering work.
3. Run standalone skills such as `/reframe`, `/no-prose`, `/deslop`, `/fix-ci`, `/thermos`, or `/what-did-i-get-done` directly when you want one focused pass.
4. Run `/automate-goal` (or select `pstack-designer`) to turn a recurring manual process into an Antigravity agent and scheduled routine.
5. Read [antigravity.md](./docs/harness/antigravity.md) for the full Cursor and Grok Bot to Antigravity mapping table.

## Upstream attribution and licenses

This plugin adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.51`) and [upstream pstack guide](https://github.com/cursor/plugins/tree/main/pstack/docs/guide), alongside curated MIT skills from [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit) and [thermos](https://github.com/cursor/plugins/tree/main/thermos), for Google Antigravity.

See [NOTICE.md](./NOTICE.md), [LICENSE](./LICENSE), [LICENSE-cursor-team-kit](./LICENSE-cursor-team-kit), and [LICENSE-thermos](./LICENSE-thermos) for full provenance and copyright notices.
