---
name: origin-forge
description: >-
  Dual-forge git routing for Google Antigravity: automatically selects GitHub CLI (`gh`) for
  `github.com` remotes and Cursor Origin CLI (`origin`) for `origin.cursor.com` remotes, both
  locally and inside Antigravity Remote Project VMs. Handles binary discovery, Origin VM bootstrap
  and auth handoff, stacked PRs (`origin stack`), PR lifecycle (`gh pr` / `origin pr`), CI checks,
  and review threads without requiring GitHub-only users to install `origin`.
---

# Dual-Forge Routing: GitHub (`gh`) and Cursor Origin (`origin`)

GitHub (`gh`) and Cursor Origin (`origin`) are equal first-class git forges for `pstack` workflows in Antigravity, selected automatically from the repository's git remote. Never require Graphite (`gt`), and never require GitHub-only users to install `origin`.

## 1. Discover and verify environment

Run the bundled helper first. It inspects `git remote get-url origin`, checks `gh`, and searches `PATH`, `~/.local/bin/origin`, `/usr/local/bin/origin`, and `/opt/homebrew/bin/origin` inside the script because non-login shells often omit `~/.local/bin`:

```bash
<plugin_root>/scripts/origin-cli.sh detect
```

**CLI 1.5.30+ command-prefix rule:** Never prepend inline `PATH=`, `HOME=`, or `PYTHONPATH=` environment assignments (or shell `PATH` exports) when invoking `origin` or `gh`. In Antigravity CLI `1.5.30+`, POSIX prefix allow rules match bare command prefixes, whereas inline `PATH=`, `HOME=`, or `PYTHONPATH=` assignments bypass prefix matching and trigger exact-match confirmation prompts on every command. Always invoke Cursor Origin through `<plugin_root>/scripts/origin-cli.sh exec <args...>` or the direct binary path returned in `"binary"` (for example `~/.local/bin/origin pr list ...`).

Read the JSON output and route deterministically:
- `isOriginRemote: true` (`recommendedForge: "origin"`):
  - `installed: true`, `authStatus: "authenticated"` -> Ready. Call `<plugin_root>/scripts/origin-cli.sh exec <subcommand...>` or the resolved `"binary"` path directly.
  - `installed: false` (common inside a fresh Antigravity Remote Project VM):
    1. Run `<plugin_root>/scripts/origin-cli.sh ensure` to install via `curl -fsSL https://downloads.cursor.com/origin/install.sh | sh` (or preconfigure the install once in `.agents/environment.json` or the persistent `/projects` `setup.sh` at `/home/antigravity/env-setup.sh` on `agy 1.5.25+`).
    2. Exit code `10` means `origin` is installed and waiting for authentication. Stop cleanly and tell the user to complete `origin auth login` in that environment or configure masked secrets via `/credentials` (`/creds`, `agy 1.5.26+`, Network secrets and Environment variables). Never ask for, print, log, or store Cursor credentials in chat.
- `isGitHubRemote: true` (`recommendedForge: "gh"`):
  - Always route to `gh` and `scripts/watch-pr/watch-pr`, even if `origin` CLI is installed locally.
  - Check `ghAvailable` and `ghAuthStatus`. If unauthenticated, tell the user to run `gh auth login`. Never prompt to install `origin`.
- Neither remote detected (`isOriginRemote: false`, `isGitHubRemote: false`):
  - Uses `origin` if installed and authenticated, else `gh` if available, else `none`.

## 2. Standard command mapping (GitHub vs. Cursor Origin)

On Cursor Origin repos, run the right-hand commands via `<plugin_root>/scripts/origin-cli.sh exec pr ...` (or the direct `~/.local/bin/origin` binary path):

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

## 3. Remote Project VM notes and safety rules

- **Remote Agents eligibility:** Hosted Remote Agents require Google AI Pro, Google AI Ultra, Gemini Team, or Google Workspace pay-as-you-go with Hosted remote agents enabled (not Free, Google AI Plus, or Gemini Enterprise on Google Cloud).
- **Verify merges by reading back.** `origin pr merge <pr>` can queue a PR or merge PRs below it in a stack. Follow `playbooks/shipping.md`, land bottom-up from the lowest unmerged verified PR, and confirm with `gh pr view <pr>` or `origin pr view <pr>`.
- **Force-push only your own branch** with `git push --force-with-lease` pinned to the SHA you last pushed or took over.
- **Keep branches and PRs compatible across Antigravity, Cursor, and Grok Bot.** Use conventional titles (`type(scope): subject`), <=40-line briefing bodies (`Why`, `What changed`, `Scope`, `Tradeoffs`, `Blast Radius`, `Verification`), and push `decisions.tsv` or `.pstack/resume.md` pointers cleanly so any session can pick up the same PR on GitHub or Origin.
