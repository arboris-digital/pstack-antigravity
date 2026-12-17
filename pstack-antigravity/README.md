# pstack for Google Antigravity

This directory contains the Google Antigravity port (`0.15.51-agy.2`) of [Lauren Tan's (`@poteto`)](https://x.com/poteto) [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.51`), plus curated MIT skills from `cursor-team-kit` and `thermos`. All upstream licenses are preserved in [NOTICE.md](./NOTICE.md), [LICENSE](./LICENSE), [LICENSE-cursor-team-kit](./LICENSE-cursor-team-kit), and [LICENSE-thermos](./LICENSE-thermos).

- **72 bundled skills.** Ships `60` skills from upstream `pstack` `v0.15.51` (`58` synced skills including `/no-prose`, `/reframe`, `22` playbooks, and `24` `principle-*` skills, plus `2` Antigravity-adapted overrides `setup-pstack` and `make-bot-ui`), `5` MIT skills from `cursor-team-kit` (`fix-ci`, `fix-merge-conflicts`, `get-pr-comments`, `make-pr-easy-to-review`, `what-did-i-get-done`), `3` MIT skills from `thermos` (`thermos`, `thermo-nuclear-review`, `thermo-nuclear-code-quality-review` with prompt rubrics in `skills/thermos/references/`), and `4` Antigravity-native skills (`origin-forge`, `remote-agent-dispatch`, `automate-goal`, `deslop`).
- **Native Antigravity tools, 5 custom agents, or built-in-only mode.** Uses `invoke_subagent`, `swarm` (`share` and `branch` workspaces, `/swarm board`, and 20-slug live `agy models` pinning on the built-in primary session agent), `run_workflow` (`handle.conversation_id` on `1.5.26+`), the `browser` subagent, Desktop App `/automation` persistent background schedules, in-session `schedule` / `/schedule` / `/goal` timers, and Hosted Remote Agents (`agy --remote-agent` on Google AI Pro, Google AI Ultra, Gemini Team, and Google Workspace pay-as-you-go with Hosted remote agents enabled). `comment-sicko` deletes non-exempt comments directly via `edit_file` (upstream PR `#1517` parity) while never editing application code. Install with `--no-custom-agents` when you want a minimal built-in-only copy that omits `agents/` and routes `poteto-agent` and `comment-sicko` to `self` and `pstack-verifier` and `thermos` to `research` via `references/`.
- **Automatic GitHub and Cursor Origin support.** Inspects `git remote get-url origin`. A `github.com` remote selects `gh` and the bundled `skills/poteto-mode/scripts/watch-pr/watch-pr` watcher (hardened for fork-PR isolation and ANSI escape sanitization per `cursor/plugins#1194`) with zero Cursor Origin dependency. An `origin.cursor.com` remote selects `origin pr` and `origin stack` through `scripts/origin-cli.sh` (`detect`, `ensure`, `exec`) without inline `PATH=` prefixes so CLI `1.5.30+` prefix allow rules keep matching.
- **Scoped `SessionStart` hook.** Announces the detected git forge and shared handoff files on primary workspace sessions with zero network calls, and automatically no-ops on child subagents and workspace-less sessions. Set `PSTACK_SESSION_HOOK=off` (or `0` or `false`) or `"sessionHook": false` in `~/.config/pstack/antigravity-models.json` to silence it.
- **Cross-tool handoff.** Shares `AGENTS.md`, `decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`, and `.agents/skills/verify-<app>/` (linked to `.cursor/skills/verify-<app>`) across Grok Bot, Cursor, and Antigravity over either GitHub or Cursor Origin.
- **Goal-driven automation and Python SDK `0.1.24+`.** Ships the `pstack-designer` agent, the `/automate-goal` skill adapted from [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493) and [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464), and the optional `sdk-orchestrator` (`google-antigravity >= 0.1.24`, authenticated via `GEMINI_API_KEY` or `--vertex` Vertex AI / Gemini Enterprise ADC).

## Quick start

Clone the repository from GitHub, validate, and install the plugin with `agy` (`1.5.25+`) or `scripts/install-plugin.sh`:

```bash
git clone https://github.com/arboris-digital/pstack-antigravity.git
cd pstack-antigravity
agy plugin validate ./pstack-antigravity --strict
agy plugin install ./pstack-antigravity
```

To symlink a live checkout into `~/.gemini/config/plugins/pstack`:

```bash
./scripts/install-plugin.sh --global --symlink
```

For a minimal built-in-only install without custom `agents/` (`--no-custom-agents` requires a copied install and cannot be combined with `--symlink`):

```bash
./scripts/install-plugin.sh --global --no-custom-agents
```

Cursor Origin users can clone `https://origin.cursor.com/arboris-digital/pstack-antigravity.git` and run the same commands.

1. Run `/setup-pstack` in Antigravity to pick your reasoning budget (`large`, `medium`, or `small`), verify `gh` or `origin`, and check `agy --remote-agent` eligibility and VM readiness.
2. Run `/poteto-mode <goal>` in the primary session (for native `/swarm` access) or select `pstack-orchestrator` (`run_workflow` and `invoke_subagent` orchestration).
3. Run standalone skills such as `/reframe`, `/no-prose`, `/deslop`, `/fix-ci`, `/thermos`, or `/what-did-i-get-done` directly when you want one focused pass.
4. Run `/automate-goal` (or select `pstack-designer`) to turn a recurring manual process into an Antigravity agent and `/automation` background schedule, `/schedule` timer, or `pstack-agy webhook` routine.
5. Read [antigravity.md](./docs/harness/antigravity.md) for the full Cursor and Grok Bot to Antigravity contract reference.

## Upstream attribution and licenses

This plugin adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (`v0.15.51`) and [upstream pstack guide](https://github.com/cursor/plugins/tree/main/pstack/docs/guide), alongside curated MIT skills from [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit) and [thermos](https://github.com/cursor/plugins/tree/main/thermos), for Google Antigravity.

See [NOTICE.md](./NOTICE.md), [LICENSE](./LICENSE), [LICENSE-cursor-team-kit](./LICENSE-cursor-team-kit), and [LICENSE-thermos](./LICENSE-thermos) for full provenance and copyright notices.
