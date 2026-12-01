---
name: origin-forge
description: >-
  Use Cursor Origin CLI (`origin`) as the preferred git forge in Google Antigravity
  both locally (~/.local/bin/origin) and inside Antigravity Remote Project VMs.
  Handles binary discovery, VM bootstrap, auth handoff, stacked PRs (`origin stack`),
  PR lifecycle (`origin pr`), CI checks, review threads, and clean GitHub (`gh`) fallback.
---

# Cursor Origin Forge (`origin` CLI)

Cursor Origin is the preferred git forge for `pstack` workflows in Antigravity whenever a repository uses an Origin remote (`origin.cursor.com`) or `origin` resolves the repository. Never require Graphite (`gt`).

## 1. Discover & Verify Environment

Always run the bundled helper first (it searches `PATH`, `~/.local/bin/origin`, `/usr/local/bin/origin`, and `/opt/homebrew/bin/origin`, because non-login shells frequently omit `~/.local/bin`):

```bash
<plugin_root>/scripts/origin-cli.sh detect
```

Read the JSON output:
- `installed: true`, `authStatus: "authenticated"` → Ready. Use `<plugin_root>/scripts/origin-cli.sh exec ...` (or export `PATH="$HOME/.local/bin:$PATH"` and call `origin ...`).
- `installed: false` (typical inside a brand-new **Antigravity Remote Project VM**):
  1. Run `<plugin_root>/scripts/origin-cli.sh ensure` to install via `curl -fsSL https://downloads.cursor.com/origin/install.sh | sh`.
  2. Exit code `10` means `origin` is installed but not yet authenticated. **Stop cleanly and tell the user** to run `origin auth login` in this environment/VM (never ask for, print, log, or store Cursor credentials).
- `isOriginRemote: false` and `recommendedForge: "gh"` → Repository is GitHub-hosted. Fall back to `gh` and note the fallback in one line.

## 2. Standard Command Mapping (Origin vs. GitHub)

| Operation | Cursor Origin (`origin`) | GitHub (`gh`) fallback |
| --- | --- | --- |
| Open ready PR (never draft) | `origin pr create --status open` | `gh pr create` |
| List my PRs (JSON) | `origin pr list --author "@me" --state all --limit 1000 --json number,status,headRef` | `gh pr list --author "@me" --state all --limit 1000 --json number,state,headRefName` |
| View PR + checks | `origin pr view <pr> --checks` | `gh pr view <pr> --json state,mergedAt,baseRefName,statusCheckRollup` |
| Watch CI checks | `origin pr checks <pr> --watch` | `scripts/watch-pr/watch-pr` |
| Retarget PR base | `origin pr edit <pr> --base <trunk>` | `gh pr edit <pr> --base <trunk>` |
| Reply to review thread | `origin pr thread reply <thread-id> <pr> --body-file <file>` | `gh api --method POST repos/<o>/<r>/pulls/<pr>/comments/<id>/replies --input <json>` |
| Merge PR (bottom-up) | `origin pr merge <pr>` (or `--auto` only when verdict covers current head) | `gh pr merge <pr> --squash` |
| Restack stacked PRs | `origin stack restack` | Manual rebase + `--force-with-lease` |

## 3. Safety & Interop Rules

- **Verify merges by reading back:** `origin pr merge <pr>` can queue a PR or also merge PRs below it in a stack. Always follow `playbooks/shipping.md`: land strictly bottom-up from the lowest unmerged verified PR, then confirm with `origin pr view <pr>`.
- **Force-push only your own branch** with `git push --force-with-lease` pinned to the SHA you last pushed or took over.
- **Keep branches & PRs compatible with Cursor and Grok Bot:** Use conventional titles (`type(scope): subject`), <=40-line briefing bodies (`Why`, `What changed`, `Scope`, `Tradeoffs`, `Blast Radius`, `Verification`), and push `decisions.tsv` / `.pstack/resume.md` pointers cleanly so any Cursor or Grok Bot session can pick up the exact same PR on Origin.
