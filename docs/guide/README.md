# The pstack guide for Google Antigravity

`pstack` works best when you give Google Antigravity a clear goal and an observable check. You state what must change and how to prove that it works. `/poteto-mode` selects one of 22 playbooks, delegates code and verification to fresh Antigravity agents, and returns real evidence.

This guide documents `pstack-antigravity` `0.15.51-agy.2` across Antigravity CLI `1.5.32`, Antigravity Desktop App `v2.41.2`, IDE ACP extensions (`agy acp`), Hosted Remote Agents, and the `google-antigravity` Python SDK `0.1.24`. It explains how the port maps upstream `pstack` `v0.15.51` onto Antigravity, how to configure a repository for verified runs, and which commands to run during daily engineering work.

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

1. [01-parity-and-differences.md](./01-parity-and-differences.md) is the explanation chapter. It documents how `pstack-antigravity` `0.15.51-agy.2` maps upstream Cursor `pstack` `v0.15.51` (plus bundled `cursor-team-kit` and `thermos` skills) onto Google Antigravity, covers the 20-slug live model catalog, Remote Agents, `/automation` versus `/schedule`, IDE `agy acp` boundaries, and `google-antigravity` `0.1.24`, and explains how to pick the right execution mode.
2. [02-project-setup-and-verification.md](./02-project-setup-and-verification.md) is the how-to chapter. It guides you through installing and validating the plugin, configuring live model presets and your git forge, provisioning Remote Project VMs and the Python SDK, and building a project verification CLI so agents prove every change against the real application.
3. [03-commands-and-workflows.md](./03-commands-and-workflows.md) is the reference chapter. It lists daily prompts, slash commands, playbooks, native agent roles, Remote Agent settings, helper scripts, and `pstack-agy` CLI flags for fast lookup during active work.

Read the three chapters in order during your first week with `pstack-antigravity`. After that, open any chapter on its own.

## Find the right skill first

When you do not know which skill fits a task, run [`/poteto-help`](../../pstack-antigravity/skills/poteto-help/SKILL.md) with your question:

```text
/poteto-help which skill should I use to review this branch before opening a PR?
```

`/poteto-help` answers your question, provides a prompt you can copy, and links to the skill file or guide page behind the answer. It does not start work or spawn subagents, so no run begins until you send the prompt.

## Quick links

Use these repository documents for system diagrams, printable quick-reference sheets, multi-tool handoff contracts, and the archived upstream guide:

- [architecture.md](../architecture.md) shows the system topology diagram and maps upstream Cursor and Grok Bot concepts to Google Antigravity.
- [desk-cheat-sheet/README.md](../desk-cheat-sheet/README.md) holds the print-ready, six-page plain-English desk manual for `pstack-antigravity` across all 72 skills, 22 playbooks, and 5 agents.
- [cross-harness-interop.md](../cross-harness-interop.md) defines the shared repository state, workspace-scoped transcript paths, and handoff steps between Cursor, Grok Bot, and Antigravity.
- [pstack-antigravity/docs/guide/README.md](../../pstack-antigravity/docs/guide/README.md) holds the verbatim 10-chapter upstream Cursor `pstack` guide archived inside this repository.

Start with [01-parity-and-differences.md](./01-parity-and-differences.md).
