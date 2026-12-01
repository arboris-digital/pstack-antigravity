# pstack for Google Antigravity

This directory contains the Google Antigravity port of [Lauren Tan's (`@poteto`)](https://x.com/poteto) [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.46`), adapted under the MIT License (see [LICENSE](./LICENSE)).

- **Native Antigravity tools.** Uses `invoke_subagent`, `swarm` (`share` and `branch` workspaces with multi-model pinning), `run_workflow`, the `browser` subagent, `schedule`, `/schedule`, `/goal`, and Antigravity Remote Projects (`agy --remote-agent`).
- **Automatic GitHub and Cursor Origin support.** Inspects `git remote get-url origin`. A `github.com` remote selects `gh` and the bundled `skills/poteto-mode/scripts/watch-pr/watch-pr` watcher with zero Cursor Origin dependency. An `origin.cursor.com` remote selects `origin pr` and `origin stack`, locates `~/.local/bin/origin` or `PATH` locally, and bootstraps `origin` inside Remote Project VMs.
- **Cross-tool handoff.** Shares `AGENTS.md`, `decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`, and `.agents/skills/verify-<app>/` (linked to `.cursor/skills/verify-<app>`) across Grok Bot, Cursor, and Antigravity over either GitHub or Cursor Origin.
- **Goal-driven automation.** Ships the `pstack-designer` agent, the `/automate-goal` skill adapted from [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493) and [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464), and the optional `sdk-orchestrator` webhook and supervisor layer.

## Quick start

Clone the repository from GitHub and install the plugin globally:

```bash
git clone https://github.com/arboris-digital/pstack-antigravity.git
cd pstack-antigravity
./scripts/install-plugin.sh --global --symlink
```

Cursor Origin users can clone the mirror at `https://origin.cursor.com/arboris-digital/pstack-antigravity.git` and run the same install command.

1. Run `/setup-pstack` in Antigravity to pick your reasoning budget (`large`, `medium`, or `small`), verify `gh` or `origin`, and check `agy --remote-agent` readiness.
2. Run `/poteto-mode <goal>` (or select the `pstack-orchestrator` agent) for engineering work.
3. Run `/automate-goal` (or select `pstack-designer`) to turn a recurring manual process into an Antigravity agent and scheduled routine.
4. Read [antigravity.md](./docs/harness/antigravity.md) for the full Cursor and Grok Bot to Antigravity mapping table.

## Upstream attribution and license

This plugin adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) and [upstream pstack guide](https://github.com/cursor/plugins/tree/main/pstack/docs/guide) for Google Antigravity. The upstream MIT license and copyright notice are preserved in [LICENSE](./LICENSE).
