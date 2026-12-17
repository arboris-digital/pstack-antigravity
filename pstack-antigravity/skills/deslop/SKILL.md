---
name: deslop
description: >-
  Remove AI-generated code slop from a branch diff before committing: defensive bloat,
  redundant wrappers, unnecessary try/catch, dead code, speculative fallbacks, and style drift.
  Antigravity-native equivalent of cursor-team-kit's /deslop used by /poteto-mode and opening-a-pr.
---

# Deslop (pre-commit diff hygiene)

Audit and tighten the current diff (staged and unstaged changes, or branch diff against base) before committing. Apply `../principle-laziness-protocol/SKILL.md`, `../principle-minimize-reader-load/SKILL.md`, and `../principle-boundary-discipline/SKILL.md`.

## 1. Inspect the real diff

Run `git diff` (and `git diff <base>...HEAD` if commits exist on the branch). Read surrounding context in each touched file so your changes match local idioms.

## 2. Strip common AI slop patterns

Remove or collapse any of the following introduced by this change without touching unrelated pre-existing code outside scope:

- **Redundant defensive checks** on internal types that TypeScript, Python, Rust, or the caller already guarantees. Keep guards only at real system boundaries: CLI args, network, config files, and external APIs.
- **Swallowed errors and broad `try/catch`** blocks that log and continue, return silent fallbacks, or hide root causes.
- **One-caller helper wrappers** and gratuitous indirection that increase reader load without creating a real abstraction boundary.
- **Speculative future-proofing** such as unused config flags, dead branches, unused parameters, and backwards-compatibility shims for brand-new internal APIs.
- **Type escape hatches** (`as any`, `@ts-ignore`, `@ts-expect-error`, `# type: ignore`) added to silence real type errors instead of fixing the types.
- **Verbose narration comments** and divider banners (follow up with `/no-comments` and `comment-sicko` before PR review).
- **Unrelated formatting churn** or leftover debug logs (`console.log`, `print` debug traces).

## 3. Re-verify after stripping

Run the project's typecheck, linter, and relevant tests on the tightened diff. Confirm net lines changed went down or complexity dropped with zero behavior regression.

## 4. Output

Report concisely:
- Files tightened and net line delta (`+X / -Y`).
- Specific slop classes removed (1 line each).
- Verification command and result.
