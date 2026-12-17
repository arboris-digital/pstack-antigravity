# Running Benny in Google Antigravity

Upstream `benny` targets Cursor Automations for Slack issue triage, real UI reproduction, and bounded draft pull requests. In Google Antigravity, keep the same two-stage fail-closed design:

1. Copy user-owned configuration outside this pack into `.pstack/benny/` (or `.cursor/benny/` when sharing configuration with Cursor). Adapt [`configuration.example.yaml`](./templates/configuration.example.yaml) and [`feature-map.example.md`](./skills/reproduce-and-fix-issues/references/feature-map.example.md).
2. Point `control-adapter` at your repository's shared `.agents/skills/verify-<app>/` verification skill, or use Antigravity's built-in `browser` subagent (`Model: "flash"`) when no project CLI exists yet.
3. Trigger Stage 1 ([`triage-issue-reports/SKILL.md`](./skills/triage-issue-reports/SKILL.md)) and Stage 2 ([`reproduce-and-fix-issues/SKILL.md`](./skills/reproduce-and-fix-issues/SKILL.md)) through a persistent background schedule or an event webhook:
   - **Persistent Desktop App background schedules (`/automation`).** Recommended for scheduled polling in Antigravity Desktop App `v2.41.2`. Configure `/automation` to run while the Desktop App stays active in the background, choosing **New conversation each run** for isolated triage sweeps or **Same conversation** when retaining rolling triage context. Do not use `/schedule` for unattended background polling, because `/schedule` wraps the in-session `schedule` tool timer or cron and runs only while that chat session stays open.
   - **Event-driven Slack webhooks (`pstack-agy webhook`).** Run the `sdk-orchestrator` webhook receiver (`google-antigravity >= 0.1.24`) inside an Antigravity Remote Project or on a persistent Tailscale host:

```bash
pstack-agy --workspace /path/to/repo webhook \
	--host 0.0.0.0 \
	--port 8787 \
	--key-file ~/.config/pstack/benny/sender.key
```

4. Route pull requests automatically from `git remote get-url origin`:
   - On `github.com` repositories, Stage 2 uses `gh pr` (`gh pr create --draft`).
   - On `origin.cursor.com` repositories, Stage 2 uses `origin pr` (`origin pr create --status draft`, invoked via `../../scripts/origin-cli.sh exec` or `~/.local/bin/origin`).
5. Preserve Benny's safety boundaries and intentional draft-PR exception:
   - Never post a root message in the source Slack channel. Keep every source-channel post inside the original report thread.
   - Keep Slack tokens and webhook keys out of subagents. Store secrets in `/credentials` (`/creds`) inside Remote Projects or in `0600` files outside the repository.
   - **Intentional draft-PR exception.** Standard `/poteto-mode` workflows open every pull request ready for review (`gh pr create` or `origin pr create --status open`) and never as a draft. Benny is an intentional exception because it runs as an autonomous bug scout triaging incoming Slack reports. Stage 2 always opens draft pull requests for human review and never auto-merges.
