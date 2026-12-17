---
name: automate-goal
description: >-
  Design and build goal-driven autonomous workflows, custom Antigravity agents, skills,
  feedback loops, and scheduled routines from messy manual processes. Antigravity port of
  Lauren Tan's "Automate Anything with Grok Bot" and Dr Eggbot v2 methodology.
  Use for /automate-goal, "automate this workflow", "build me a bot/agent for X", or "turn my process into a routine".
---

# Automate a goal (Antigravity Dr Eggbot v2 workflow)

This skill adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493) workflow and [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464) migration pattern for Google Antigravity.

Most automations fail because people automate a raw process step instead of owning the real goal, or skip surfacing tacit judgment. Walk through all five phases in order. Do not start executing or automating until Phase 2 is confirmed.

## Phase 1: Separate goal from process

An automation has two distinct parts:
- **Goal:** the measurable end result (for example "zero unverified regressions reach main", "every customer booking is confirmed within 10 minutes with zero double-bookings", or "weekly exec deck ready every Monday 8am").
- **Process:** the current steps you take to reach that goal.

Never confuse a process step ("send an email", "fill out a form", "run a script") with the goal.

- If the user's goal is vague, interview them (2 to 4 crisp questions via `ask_question` or short plain questions) until you both agree on one clear, verifiable goal.
- Ask the user if they want to name the new Antigravity agent or automation based on the goal, or propose a kebab-case name and role description.

## Phase 2: Capture the process and confirm before acting

Invite an unedited brain dump (text or voice transcript) covering six buckets:
1. **Steps** you normally take end to end.
2. **Signals you watch** (warnings, smells, numbers, anomalies).
3. **Tools and apps** involved (Origin or GitHub, Slack, Notion, email, browser, local CLIs, databases).
4. **How you verify** the work is actually done right.
5. **Information sources** (tickets, threads, docs, logs, dashboards).
6. **Feedback sources** (users, teammates, reviews, CI, monitoring).

Before executing or coding anything:
1. Restate both the goal and the process in plain English (apply `../unslop/SKILL.md`).
2. Wait for the user to confirm or correct the restatement.
3. Review the process against the original goal and propose concrete simplifications or eliminations ("what steps only exist because a human was doing this manually?").

## Phase 3: Surface tacit knowledge one question at a time

Ask one focused question at a time to uncover unwritten judgment calls:
- **Source-of-truth conflicts:** When two systems disagree (for example Slack thread vs. ticket vs. git history), which wins?
- **True completion criteria:** What proves the job is actually done (not just "message sent", such as record saved, confirmation sent, and verification check green)?
- **Pending-state tracking:** Where do in-flight or waiting items live so a recurring routine never duplicates work?
- **Escalation boundaries:** Which calls are reversible (do them and report) vs. irreversible (always pause and ask)?
- **Concrete examples:** Walk through 2 to 3 real examples, including at least one messy edge case or failure, and confirm how the agent should handle each before automating.

## Phase 4: Instrument data, unique IDs, and feedback loops

1. **Unique, consistent IDs:** Identify a single stable join key (such as PR number, ticket ID, customer ID, order ID, email, or commit SHA) carried across every tool so the agent can cross-reference state reliably without guessing.
2. **Build the Lever:** If key state or verification is trapped in a manual UI or spreadsheet, propose a small agent-friendly CLI, local tracking script, or Generative UI / Tailscale bot page (`../make-bot-ui/SKILL.md`).
3. **Close the feedback loop:** Connect the automation to downstream feedback channels (CI results, error logs, user reports, reviews) so it cross-references failures against its decision log (`decisions.tsv`) and periodically proposes process improvements.

## Phase 5: Ship as native Antigravity structure

Package the finalized automation cleanly:
1. **Dedicated agent or skill:** Author `agents/<name>.md` and/or `skills/<name>/SKILL.md` (bundled in a plugin if it has multiple components or hooks).
2. **Verification first:** Pair the automation with a `--dry-run` mode or project verification skill (`/create-verification-skill`) and prove one real run end to end before turning on schedules.
3. **Wire the trigger (choose between `/automation`, `/schedule`, and `sdk-orchestrator`):**
   - **Persistent Desktop App background schedule (`/automation`):** Use `/automation` (or **Automations** in the Antigravity Desktop App) for standing recurring jobs that persist across sessions. Choose **New conversation each run** for stateless sweeps or clean context windows, or **Same conversation each run** when accumulating ongoing thread state across runs.
   - **In-session timer or cron (`/schedule` / `schedule` tool):** Use the `schedule` tool (`DurationSeconds` or `CronExpression`, optional `TimerCondition` and `IsDaemon: true`) or `/schedule` for timers and polling loops tied to the active conversation.
   - **Event or webhook trigger:** Wire `sdk-orchestrator` (`webhook_server.py`) via `../make-bot-ui/SKILL.md` or an Antigravity lifecycle hook (`hooks.json`).
4. **Clean v2 template migration rule:** When upgrading an existing agent or automation to a substantially new template (such as Dr Eggbot to Dr Eggbot v2), install the new template cleanly alongside the old one rather than patching stale instructions in place, then migrate only the user-owned config, state, and memories the user wants to keep.
