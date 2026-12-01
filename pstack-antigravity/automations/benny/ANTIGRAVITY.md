# Running Benny in Google Antigravity

Upstream `benny` targets Cursor Automations for Slack issue triage + UI reproduction + draft PR fixes. In Google Antigravity, keep the same two-stage fail-closed design:

1. Copy user-owned config outside this pack into `.pstack/benny/` (adapt `templates/configuration.example.yaml` and `skills/reproduce-and-fix-issues/references/feature-map.example.md`).
2. Use your project's cross-harness `verify-<app>` skill (or Antigravity's `browser` subagent) as the `control-adapter`.
3. Trigger Stage 1 (`triage-issue-reports/SKILL.md`) and Stage 2 (`reproduce-and-fix-issues/SKILL.md`) via either:
   - Antigravity's `/schedule` recurring check, or
   - `sdk-orchestrator`'s `pstack-agy webhook` receiver (for event-driven Slack webhooks), running inside an **Antigravity Remote Project** or persistent host.
4. Keep the same safety boundaries: never post a root message in the source Slack channel, keep Slack credentials out of subagents, and open draft PRs only (never auto-merge).
