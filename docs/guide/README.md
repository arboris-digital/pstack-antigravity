# The pstack guide for Google Antigravity

`pstack` works best when you give Google Antigravity a clear goal and an observable check. You state what must change and how to prove that it works. `/poteto-mode` selects one of 22 playbooks, delegates code and verification to fresh Antigravity agents, and returns real evidence.

This guide covers how `pstack-antigravity` works in Google Antigravity, how to set up a repository for verified runs, and which commands to run during daily engineering work.

## Attribution

This guide adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [upstream pstack guide](https://github.com/cursor/plugins/tree/main/pstack/docs/guide) from [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack) (MIT License) for Google Antigravity. It also draws on her articles [The Complete Guide to pstack Pt. 1](https://x.com/poteto/status/2094457600259842065), [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506), [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493), and [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464).

## If you only remember one thing

This section adapts the "If you only remember one thing" rule from Lauren Tan's [upstream guide README](https://github.com/cursor/plugins/blob/main/pstack/docs/guide/README.md). Give the agent a concrete goal and an observable finish check in plain English:

```text
/poteto-mode the webhook parser rejects valid requests when the signature header is lowercase. reproduce it with a failing test first, fix the root cause, verify the running endpoint accepts lowercase headers, and open a PR.
```

You do not need to name a playbook or list individual skills. The instruction to reproduce the bug first and the real endpoint check give `/poteto-mode` all the routing signal it needs. The coordinator matches the Bug fix playbook, delegates the fix to a fresh `poteto-agent` worker, verifies the change independently with `pstack-verifier`, and opens a review-ready pull request through GitHub or Cursor Origin.

## Guide chapters

This guide separates into three chapters by Diátaxis mode so each page answers one kind of question:

1. [01-parity-and-differences.md](./01-parity-and-differences.md) is the explanation chapter. It documents how `pstack-antigravity` maps upstream Cursor `pstack` v0.15.50 (plus bundled `cursor-team-kit` and `thermos` skills) onto Google Antigravity, where parity is exact, what remains Cursor-only, and how to pick between single subagents, `swarm`, `run_workflow`, Remote Projects, and `pstack-agy`.
2. [02-project-setup-and-verification.md](./02-project-setup-and-verification.md) is the how-to chapter. It guides you through installing the plugin, configuring model tiers and your git forge, and setting up a project verification CLI so agents prove every change against the real application.
3. [03-commands-and-workflows.md](./03-commands-and-workflows.md) is the reference chapter. It lists daily prompts, slash commands, playbooks, native agent roles, helper scripts, and `pstack-agy` CLI subcommands for fast lookup during active work.

Read the three chapters in order during your first week with `pstack-antigravity`. After that, open any chapter on its own.

## Find the right skill first

When you do not know which skill fits a task, run [`/poteto-help`](../../pstack-antigravity/skills/poteto-help/SKILL.md) with your question:

```text
/poteto-help which skill should I use to review this branch before opening a PR?
```

`/poteto-help` answers your question, provides a prompt you can copy, and links to the skill file or guide page behind the answer. It does not start work or spawn subagents, so no run begins until you send the prompt.

## Quick links

Use these repository documents for system diagrams, multi-tool handoff contracts, and the archived upstream guide:

- [architecture.md](../architecture.md) shows the system topology diagram and maps upstream Cursor and Grok Bot concepts to Google Antigravity.
- [cross-harness-interop.md](../cross-harness-interop.md) defines the shared repository state and handoff steps between Cursor, Grok Bot, and Antigravity. The shared artifacts are `AGENTS.md`, `decisions.tsv`, `.pstack/resume.md`, `.pstack/plans/`, and `.agents/skills/verify-<app>/`.
- [pstack-antigravity/docs/guide/README.md](../../pstack-antigravity/docs/guide/README.md) holds the verbatim 10-chapter upstream Cursor `pstack` guide archived inside this repository.

Start with [01-parity-and-differences.md](./01-parity-and-differences.md).
