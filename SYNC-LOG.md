# Upstream Sync Ledger

Chronological record of upstream `cursor/plugins` syncs, curated companion skill imports, Antigravity leaf-skill path patches, and carried community fixes applied by `scripts/sync-from-upstream.mjs`.

## `0.15.51 @ a0ddd1a` (pstack commit `aa9d1df`, 2026-12-05)

- **Plugin version:** `0.15.51-agy.1` (bumped from `0.15.50-agy.2`)
- **Upstream commit:** `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e` (`https://github.com/cursor/plugins`, `pstack` PR `#1422` commit `aa9d1dfec8a1e0a24e6cd71fb4f85d8ce66e75cb`)
- **Skill counts:**
  - Total skills in `pstack-antigravity/skills/`: **72** (up from 71)
  - Synced from upstream `pstack`: **58** (`24` `principle-*` skills and `34` workflow and meta skills; adds `/no-prose`, upgrades `poteto-mode/playbooks/eval.md` blinding and statistical controls, and adds the `/reframe` recipe to `poteto-help/references/recipes.md`)
  - Preserved Antigravity-adapted overrides: **2** (`setup-pstack`, `make-bot-ui`)
  - Antigravity-only skills: **4** (`automate-goal`, `deslop`, `origin-forge`, `remote-agent-dispatch`)
  - Imported from `cursor/plugins/cursor-team-kit` (MIT): **5** (`fix-ci`, `fix-merge-conflicts`, `get-pr-comments`, `make-pr-easy-to-review`, `what-did-i-get-done`)
  - Imported from `cursor/plugins/thermos` (MIT): **3** (`thermos`, `thermo-nuclear-review`, `thermo-nuclear-code-quality-review`) plus 2 subagent prompt references in `skills/thermos/references/`
- **Declarative leaf patching and stateless `--prune` (`scripts/sync-from-upstream.mjs`):**
  - Replaced ad-hoc leaf edits with the declarative `LEAF_PATCH_RULES` registry (`13` leaf patches applied cleanly, including `show-me-your-work/SKILL.md:67` for explicit `swarm` trail-review model pinning, `no-prose/SKILL.md:15,39` for Antigravity instruction paths, `hooks.json`, and cross-vendor judging, `poteto-mode/playbooks/eval.md:20-22` for headless `agy` blinded multi-vendor runs, single-worker `swarm` judging, and exact transcript lookup, and `poteto-mode/playbooks/session-pickup.md:5` for Antigravity transcript lookup).
  - Added stateless `--prune` support via `classifySkillOwner` so removed upstream skills can be deleted without touching Antigravity-native, `cursor-team-kit`, `thermos`, or adapted override skills (`prunedSkills: []`).
- **Validator hardening (`scripts/validate-plugin.mjs`):**
  - Added the 22-term `ADAPTER_TERM_RULES` coverage gate across `docs/harness/antigravity.md` and `rules/AGENTS.md`, `--plugin-root <dir>` support, strict `frontmatter.name === folderName` enforcement, and `UPSTREAM_SYNC.json` to `plugin.json` version alignment (`0.15.51-agy.*`).
- **Carried fixes (re-applied idempotently by `scripts/sync-from-upstream.mjs`):**
  - **Fix A (`watch-pr-fork-and-ansi`, `cursor/plugins#1194`):** Re-applied cleanly to `skills/poteto-mode/scripts/watch-pr/github.ts`, `render.ts`, `github.test.ts`, and `cli.test.ts`.
  - **Fix B (`no-comments-review-category`):** Re-applied cleanly to `skills/no-comments/SKILL.md`, preserving `REVIEW` items and `--no-custom-agents` reference routing.
- **Post-sync Cursor-leak audit:** `~/.cursor/rules/`: 0 matches / 0 files; `agent-transcripts/`: 5 matches / 5 files; `cursor-team-kit`: 8 matches / 6 files; `AskQuestion`: 3 matches / 2 files.

## `0.15.50 @ 7ad8405` (2026-12-01)

- **Plugin version:** `0.15.50-agy.2` (bumped from `0.15.46-agy.1`)
- **Upstream commit:** `7ad8405e0646cc8c3ead42ad60d93b4673567e56` (`https://github.com/cursor/plugins`)
- **Skill counts:**
  - Total skills in `pstack-antigravity/skills/`: **71** (up from 62)
  - Synced from upstream `pstack`: **57** (new skill `reframe`, plus upstream `statechart` Lean verification updates and `poteto-help`/`docs/guide` updates)
  - Preserved Antigravity-adapted overrides: **2** (`setup-pstack`, `make-bot-ui`)
  - Antigravity-only skills: **4** (`automate-goal`, `deslop`, `origin-forge`, `remote-agent-dispatch`)
  - Imported from `cursor/plugins/cursor-team-kit` (MIT): **5** (`fix-ci`, `fix-merge-conflicts`, `get-pr-comments`, `make-pr-easy-to-review`, `what-did-i-get-done`)
  - Imported from `cursor/plugins/thermos` (MIT): **3** (`thermos`, `thermo-nuclear-review`, `thermo-nuclear-code-quality-review`) plus 2 subagent prompt references copied to `skills/thermos/references/` (`thermo-nuclear-review-subagent.md`, `thermo-nuclear-code-quality-review-subagent.md`)
- **Quota-saver reference sync:**
  - Copied `pstack-antigravity/agents/comment-sicko.md` to `pstack-antigravity/skills/no-comments/references/comment-sicko.md` for `--no-custom-agents` runs.
- **Automated leaf-skill Antigravity patching (`patchLeafSkills`):**
  - Replaced `~/.cursor/rules/pstack-models.mdc` with `~/.config/pstack/antigravity-models.json` (with `rules/AGENTS.md` governing Antigravity model mapping) in `poteto-mode/SKILL.md`, `poteto-help/SKILL.md`, `arena/SKILL.md`, `interrogate/SKILL.md`, and `swarm/SKILL.md`.
  - Added Antigravity transcript paths (`<Artifact Directory Path>/.system_generated/logs/transcript.jsonl` and `~/.gemini/antigravity/brain/<id>/`) alongside Cursor transcript paths in `recall/SKILL.md`, `show-me-your-work/SKILL.md`, and `automate-me/SKILL.md`.
  - Added Antigravity subagent rubric reference section to `thermos/SKILL.md`.
  - Preserved `PATH` injection in `poteto-mode/scripts/worktree-audit.sh`.
- **Carried fixes (re-applied idempotently by `scripts/sync-from-upstream.mjs`):**
  - **Fix A (`watch-pr` fork isolation + ANSI escape sanitization, `cursor/plugins#1194`):**
    - Hardened `orderStack` in `skills/poteto-mode/scripts/watch-pr/github.ts` to filter `!pr.isCrossRepository` when constructing child maps as well as head maps, isolate cross-repository start PRs, and guard the downward parent walk against same-repo base/head cycles (`downSeen`).
    - Added `sanitizeText` in `skills/poteto-mode/scripts/watch-pr/render.ts` stripping ANSI CSI, OSC, DCS, 2-byte ESC, C1 CSI/OSC, and unsafe C0/C1 control characters (keeping `\n` and `\t` in multiline mode and flattening newlines in single-line terminal fields) across owner/repo URL segments, review thread IDs, paths, authors, comment bodies, failing check fields, and query failure details. (Upstream `PullRequestFacts` does not fetch a `title` field; `sanitizeText` handles title-like strings and is unit-tested in `cli.test.ts`.)
    - Added regression tests in `github.test.ts` and `cli.test.ts`.
  - **Fix B (`no-comments` `REVIEW` keep category):**
    - Updated `skills/no-comments/SKILL.md` to mark unverifiable external-constraint comments as `REVIEW` and preserve them for human confirmation rather than deleting blindly, avoid aborting the full `/no-comments` run when a rerun still contains rejected items, and document `references/comment-sicko.md` as the `--no-custom-agents` fallback prompt.
- **MIT attribution:** Added `NOTICE.md` (repo root and `pstack-antigravity/NOTICE.md`), `LICENSE-cursor-team-kit`, and `LICENSE-thermos`.
- **Post-sync Cursor-leak audit baseline:** `~/.cursor/rules/`: 0 matches / 0 files; `agent-transcripts/`: 5 matches / 5 files; `cursor-team-kit`: 8 matches / 6 files; `AskQuestion`: 3 matches / 2 files.

## `0.15.46` (2026-11-22)

- **Plugin version:** `0.15.46-agy.1`
- **Upstream source:** `cursor/plugins/pstack` v0.15.46
- **Skill counts:**
  - Total skills in `pstack-antigravity/skills/`: **62** (58 upstream `pstack` skills including initial Antigravity adaptations of `setup-pstack` and `make-bot-ui`, plus 4 Antigravity-only skills: `automate-goal`, `deslop`, `origin-forge`, `remote-agent-dispatch`).
- **Initial Antigravity port:** Created `rules/AGENTS.md`, `hooks/session-start.mjs`, `agents/` (5 custom Antigravity subagents), `scripts/origin-cli.sh`, `scripts/configure-models.mjs`, `scripts/sync-from-upstream.mjs`, `scripts/validate-plugin.mjs`, `scripts/install-plugin.sh`, and `sdk-orchestrator/`.
