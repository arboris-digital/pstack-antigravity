# Third-Party Notices and MIT Provenance

This repository and the `pstack-antigravity` plugin incorporate and adapt MIT-licensed components from `https://github.com/cursor/plugins`. All upstream copyright notices and license texts are preserved in full.

## Upstream Components

### 1. `cursor/plugins/pstack` (v0.15.51 @ `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`, pstack commit `aa9d1dfec8a1e0a24e6cd71fb4f85d8ce66e75cb`)

- **Author:** Lauren Tan
- **Upstream Source:** `https://github.com/cursor/plugins/tree/main/pstack`
- **License:** MIT (see [`LICENSE`](./LICENSE))
- **Scope:** Core `pstack` skills, playbooks, principles, scripts, static guide docs, and assets (58 synced skills plus 2 Antigravity-adapted overrides: `setup-pstack`, `make-bot-ui`).

### 2. `cursor/plugins/cursor-team-kit` (@ `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`)

- **Copyright:** Copyright (c) 2026 Cursor
- **Upstream Source:** `https://github.com/cursor/plugins/tree/main/cursor-team-kit`
- **License:** MIT (see [`LICENSE-cursor-team-kit`](./LICENSE-cursor-team-kit))
- **Synced Skills (5):**
  - `fix-ci`
  - `fix-merge-conflicts`
  - `get-pr-comments`
  - `make-pr-easy-to-review`
  - `what-did-i-get-done`

### 3. `cursor/plugins/thermos` (@ `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`)

- **Copyright:** Copyright (c) 2026 Cursor
- **Upstream Source:** `https://github.com/cursor/plugins/tree/main/thermos`
- **License:** MIT (see [`LICENSE-thermos`](./LICENSE-thermos))
- **Synced Skills (3) and Reference Prompts (2):**
  - `thermos`
  - `thermo-nuclear-review`
  - `thermo-nuclear-code-quality-review`
  - `skills/thermos/references/thermo-nuclear-review-subagent.md`
  - `skills/thermos/references/thermo-nuclear-code-quality-review-subagent.md`

## Antigravity Port Additions

Antigravity-native additions (harness adapter `rules/AGENTS.md`, SessionStart hook, dual-forge `origin-forge`, `remote-agent-dispatch`, `automate-goal`, `deslop`, custom Antigravity agents, SDK orchestrator, installer, validator, and sync/patch tooling) are licensed under the MIT License in [`LICENSE`](./LICENSE).
