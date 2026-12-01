---
name: origin-forge
description: >-
  Dual-forge git routing for Google Antigravity: automatically selects GitHub CLI (`gh`) for
  `github.com` remotes and Cursor Origin CLI (`origin`) for `origin.cursor.com` remotes, both
  locally and inside Antigravity Remote Project VMs. Handles binary discovery, Origin VM bootstrap
  and auth handoff, stacked PRs (`origin stack`), PR lifecycle (`gh pr` / `origin pr`), CI checks,
  and review threads without requiring GitHub-only users to install `origin`.
---

# Dual-Forge Routing: GitHub (`gh`) & Cursor Origin (`origin`)

GitHub (`gh`) and Cursor Origin (`origin`) are equal first-class git forges for `pstack` workflows in Antigravity, selected automatically from the repository's git remote. Never require Graphite (`gt`), and never require GitHub-only users to install `origin`.

## 1. Discover & Verify Environment

Always run the bundled helper first (it inspects `git remote get-url origin`, checks `gh`, and searches `PATH`, `~/.local/bin/origin`, `/usr/local/bin/origin`, and `/opt/homebrew/bin/origin` because non-login shells frequently omit `~/.local/bin`):

```bash
<plugin_root>/scripts/origin-cli.sh detect
```

Read the JSON output and route deterministically:
- `isOriginRemote: true` (`recommendedForge: "origin"`):
  - `installed: true`, `authStatus: "authenticated"` → Ready. Use `<plugin_root>/scripts/origin-cli.sh exec ...` (or export `PATH="$HOME/.local/bin:$PATH"` and call `origin ...`).
  - `installed: false` (typical inside a brand-new **Antigravity Remote Project VM**):
    1. Run `<plugin_root>/scripts/origin-cli.sh ensure` to install via `curl -fsSL https://downloads.cursor.com/origin/install.sh | sh`.
    2. Exit code `10` means `origin` is installed but not yet authenticated. **Stop cleanly and tell the user** to run `origin auth login` in this environment/VM (never ask for, print, log, or store Cursor credentials).
- `isGitHubRemote: true` (`recommendedForge: "gh"`):
  - Always route to `gh` and `scripts/watch-pr/watch-pr`, even if `origin` CLI happens to be installed locally.
  - Check `ghAvailable` and `ghAuthStatus`; if unauthenticated, tell the user to run `gh auth login`. Never prompt to install `origin`.
- Neither remote detected (`isOriginRemote: false`, `isGitHubRemote: false`):
  - Uses `origin` if installed and authenticated, else `gh` if available, else `none`.

## 2. Standard Command Mapping (GitHub vs. Cursor Origin)

| Operation | GitHub (`gh`) | Cursor Origin (`origin`) |
| --- | --- | --- |
| Open ready PR (never draft) | `gh pr create` | `origin pr create --status open` |
| List my PRs (JSON) | `gh pr list --author "@me" --state all --limit 1000 --json number,state,headRefName` | `origin pr list --author "@me" --state all --limit 1000 --json number,status,headRef` |
| View PR + checks | `gh pr view <pr> --json state,mergedAt,baseRefName,statusCheckRollup` | `origin pr view <pr> --checks` |
| Watch CI checks | `scripts/watch-pr/watch-pr` | `origin pr checks <pr> --watch` |
| Retarget PR base | `gh pr edit <pr> --base <trunk>` | `origin pr edit <pr> --base <trunk>` |
| Reply to review thread | `gh api --method POST repos/<o>/<r>/pulls/<pr>/comments/<id>/replies --input <json>` | `origin pr thread reply <thread-id> <pr> --body-file <file>` |
| Merge PR (bottom-up) | `gh pr merge <pr> --squash` | `origin pr merge <pr>` (or `--auto` only when verdict covers current head) |
| Restack stacked PRs | Manual rebase + `--force-with-lease` | `origin stack restack` |

## 3. Safety & Interop Rules

- **Verify merges by reading back:** `origin pr merge <pr>` can queue a PR or also merge PRs below it in a stack. Always follow `playbooks/shipping.md`: land strictly bottom-up from the lowest unmerged verified PR, then confirm with `gh pr view <pr>` or `origin pr view <pr>`.
- **Force-push only your own branch** with `git push --force-with-lease` pinned to the SHA you last pushed or took over.
- **Keep branches & PRs compatible with Cursor and Grok Bot:** Use conventional titles (`type(scope): subject`), <=40-line briefing bodies (`Why`, `What changed`, `Scope`, `Tradeoffs`, `Blast Radius`, `Verification`), and push `decisions.tsv` / `.pstack/resume.md` pointers cleanly so any Cursor, Grok Bot, or Antigravity session can pick up the exact same PR on GitHub or Origin.
