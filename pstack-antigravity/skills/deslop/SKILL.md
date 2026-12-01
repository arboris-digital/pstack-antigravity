---
name: deslop
description: >-
  Remove AI-generated code slop from a branch diff before committing: defensive bloat,
  redundant wrappers, unnecessary try/catch, dead code, speculative fallbacks, and style drift.
  Antigravity-native equivalent of cursor-team-kit's /deslop used by /poteto-mode and opening-a-pr.
---

# Deslop (Pre-Commit Diff Hygiene)

Audit and tighten the current diff (staged + unstaged changes, or branch diff against base) before committing. Apply `principle-laziness-protocol`, `principle-minimize-reader-load`, and `principle-boundary-discipline`.

## 1. Inspect the Real Diff

Run `git diff` (and `git diff <base>...HEAD` if commits exist on the branch). Read surrounding context in each touched file so your changes match local idioms.

## 2. Strip Common AI Slop Patterns

Remove or collapse any of the following introduced by this change (never touch unrelated pre-existing code outside scope):

- **Redundant defensive checks** on internal types that TypeScript/Python/Rust/the caller already guarantees (keep guards only at real system boundaries: CLI, network, config, external APIs).
- **Swallowed errors / broad `try/catch`** that log-and-continue, return silent fallbacks, or hide root causes.
- **One-caller helper wrappers** and gratuitous indirection that increase reader load without creating a real abstraction boundary.
- **Speculative future-proofing:** unused config flags, dead branches, unused parameters, backwards-compat shims for brand-new internal APIs.
- **Type escape hatches:** `as any`, `@ts-ignore`, `@ts-expect-error`, `# type: ignore` added to silence real type errors instead of fixing the types.
- **Verbose narration comments** and divider banners (follow up with `/no-comments` / `comment-sicko` before PR review).
- **Unrelated formatting churn** or accidental debug logs (`console.log`, `print` debug traces).

## 3. Re-Verify After Stripping

Run the project's typecheck, linter, and relevant tests on the tightened diff. Confirm net lines changed went down (or complexity dropped) with zero behavior regression.

## 4. Output

Report concisely:
- Files tightened and net line delta (`+X / -Y`).
- Specific slop classes removed (1 line each).
- Verification command and result.
