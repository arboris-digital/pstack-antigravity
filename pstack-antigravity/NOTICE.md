# Third-Party Notices and MIT Provenance

This repository and the `pstack-antigravity` plugin (`0.15.51-agy.2`, `72` bundled skills total) incorporate and adapt MIT-licensed components from `https://github.com/cursor/plugins`. All upstream copyright notices and license texts are preserved in full.

## Upstream components

### 1. `cursor/plugins/pstack` (v0.15.51 @ `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`, pstack commit `aa9d1dfec8a1e0a24e6cd71fb4f85d8ce66e75cb`)

- **Author:** Lauren Tan
- **Upstream Source:** `https://github.com/cursor/plugins/tree/main/pstack`
- **License:** MIT (see [`LICENSE`](./LICENSE))
- **Scope (`60` skills):** Core `pstack` skills, playbooks (`22`), principles (`24`), scripts (`watch-pr`, `worktree-audit.sh`, `log.sh`), static guide docs, `automations/benny/`, and assets (`58` synced skills with declarative Antigravity leaf patches plus `2` Antigravity-adapted overrides in `PROTECTED_SKILLS`: `setup-pstack`, `make-bot-ui`).

### 2. `cursor/plugins/cursor-team-kit` (@ `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`)

- **Copyright:** Copyright (c) 2026 Cursor
- **Upstream Source:** `https://github.com/cursor/plugins/tree/main/cursor-team-kit`
- **License:** MIT (see [`LICENSE-cursor-team-kit`](./LICENSE-cursor-team-kit))
- **Synced Skills (`5`, `CURATED_TEAM_KIT_SKILLS`):**
  - `fix-ci`
  - `fix-merge-conflicts`
  - `get-pr-comments`
  - `make-pr-easy-to-review`
  - `what-did-i-get-done`

### 3. `cursor/plugins/thermos` (@ `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`)

- **Copyright:** Copyright (c) 2026 Cursor
- **Upstream Source:** `https://github.com/cursor/plugins/tree/main/thermos`
- **License:** MIT (see [`LICENSE-thermos`](./LICENSE-thermos))
- **Synced Skills (`3`, `CURATED_THERMOS_SKILLS`) and Reference Prompts (`2`, `THERMOS_AGENT_REFS`):**
  - `thermos`
  - `thermo-nuclear-review`
  - `thermo-nuclear-code-quality-review`
  - `skills/thermos/references/thermo-nuclear-review-subagent.md`
  - `skills/thermos/references/thermo-nuclear-code-quality-review-subagent.md`

## Antigravity port additions

Antigravity-native additions (`4` Antigravity-native skills in `PROTECTED_SKILLS` (`origin-forge`, `remote-agent-dispatch`, `automate-goal`, `deslop`), adapter `rules/AGENTS.md` and `docs/harness/antigravity.md`, `SessionStart` hook, `5` custom Antigravity agents, `sdk-orchestrator` (`pstack-agy`), desk cheat sheet, installer, validator, and sync/patch tooling) are licensed under the MIT License in [`LICENSE`](./LICENSE).
