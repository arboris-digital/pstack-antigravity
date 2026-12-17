---
name: remote-agent-dispatch
description: >-
  Dispatch isolated cloud coding and verification work on Google Antigravity Remote Projects /
  Remote Agents (Antigravity counterpart to Cursor Cloud Agents). Use when a playbook calls for
  `environment: "cloud"`, overnight runs, heavy builds, parallel PR owners, or laptop-closed execution.
---

# Remote Agent Dispatch (Antigravity Remote Projects)

Upstream `pstack` uses Cursor Cloud Agents (`environment: "cloud"`, `cloud_base_branch`) so each worker gets an isolated machine without local worktree collisions or keeping a laptop awake. In Google Antigravity, map cloud execution to Antigravity Remote Projects and Remote Agents or isolated native `swarm` workspaces depending on the workload.

## 1. Choose the right execution tier

| Need | Best Antigravity Option | Why |
| --- | --- | --- |
| Fast local parallel slices, reviews, or small/medium edits | Native `swarm` (`workspace: "share"` or `"branch"`) or `invoke_subagent` (`Workspace: "share"`) | Instant startup, zero VM boot overhead, isolated working copy, shared message board. |
| Staged multi-agent pipeline (fan-out, aggregate, verify) | `run_workflow` (`parallel`, `pipeline`, `phase`) | Deterministic Python orchestration with `handle.conversation_id` (`1.5.26+`) and structured aggregation. |
| Heavy builds, full app UI/browser verification, overnight queues, or laptop-closed runs | Antigravity Remote Project / Remote Agent (`agy --remote-agent --new-project` or Antigravity App -> **+ -> New Remote Project**), including remote `/swarm` and `/swarm board` (`1.5.28+`) | Runs in an isolated Google-managed cloud VM and keeps running when your laptop sleeps. |
| Persistent cross-session supervisor or webhook-driven fleet | `sdk-orchestrator` (`google-antigravity` Python SDK) | Long-running control plane with lifecycle hooks, Tailscale webhooks, and `decisions.tsv` logging. |

## 2. Eligibility and preflight check

**Account eligibility:** Hosted Remote Agents are available on Google AI Pro, Google AI Ultra, Gemini Team, and Google Workspace pay-as-you-go with Hosted remote agents enabled. They are not available on Free, Google AI Plus, or Gemini Enterprise on Google Cloud.

Run the bundled doctor script before launching:

```bash
<plugin_root>/scripts/remote-dispatch.sh doctor
```

Verify from the JSON output:
- `agyInstalled: true` and `agyVersion` is `>= 1.4.12` (`>= 1.5.28` recommended for `agy login --status` and remote `/swarm` + `/swarm board`; `>= 1.5.29` for 8 MiB file uploads; check available slugs with `agy models`).
- `authenticated: true` (checked via `agy login --status` on `1.5.28+`).

## 3. Configure the Remote Project VM environment (`1.5.25+` to `1.5.29+`)

- **Environment bootstrap:** Commit `.agents/environment.json` in the repo or configure a persistent `/projects` `setup.sh` script (`1.5.25+`, persisted at `/home/antigravity/env-setup.sh` inside the cloud VM) so toolchains and CLIs install automatically on VM boot.
- **Plugin availability inside the VM:** Vendor the plugin into `.agents/plugins/pstack` via `scripts/install-plugin.sh --repo <repo>` (validate with `agy plugin validate <repo>/.agents/plugins/pstack --strict`), install inside the VM via `agy plugin install`, or pass `--worker-path` when uploading individual skills.
- **Secrets and credentials (`/credentials` / `/creds`, `1.5.26+`):** Store API tokens and auth secrets as masked Network secrets or Environment variables via `/credentials` (`/creds`) instead of pasting secrets into prompts or shell history.
- **Remote approval presets (`1.5.26+`):** Select `proceed-in-sandbox` for sandboxed autonomous execution or `always-proceed (turbo)` for trusted isolated VMs.
- **File upload limits (`1.5.29+`):** Remote Project uploads accept up to 8 MiB per file, with a cap of 50 files and 100 MiB total per project. Keep larger build fixtures in git, object storage, or `setup.sh` downloads.

## 4. Generate a standardized Remote Agent kickoff

Generate kickoffs with `worker.md` on line 1, the exact base branch, dual-forge setup instructions (GitHub `gh` or Cursor Origin `origin`), and the verification predicate:

```bash
<plugin_root>/scripts/remote-dispatch.sh kickoff \
  --branch <base-branch> \
  --goal "<clear goal and smallest change>" \
  --verify "<exact verification command>"
```

If `.agents/plugins/pstack/skills/poteto-mode/worker.md` is not vendored in the current repository and `--worker-path` was omitted, `remote-dispatch.sh kickoff` prints a reminder on `stderr` while keeping `stdout` clean for piping into `agy`.

## 5. Git forges inside a Remote Project VM (GitHub and Cursor Origin)

- **GitHub repositories (`github.com`):** Antigravity Remote Projects connect GitHub repos via OAuth out of the box. Use `gh pr` and `scripts/watch-pr/watch-pr` directly with no extra CLI install needed.
- **Cursor Origin repositories (`origin.cursor.com`):**
  1. Pre-install Origin in `/home/antigravity/env-setup.sh` (`/projects` `setup.sh`) or run `<plugin_root>/scripts/origin-cli.sh ensure`.
  2. Configure credentials via `/credentials` (`/creds`) or pause cleanly for the user to complete `origin auth login` once in that VM. Invoke Origin via `<plugin_root>/scripts/origin-cli.sh exec ...` or `~/.local/bin/origin` directly (avoid inline `PATH=...` prefixes so `1.5.30+` prefix allow rules continue matching).
  3. Add or clone the Origin remote (`https://origin.cursor.com/<owner>/<repo>.git` or SSH via `origin ssh-key add`).
- **Assume the VM can recycle:** Push your branch early to the active forge (GitHub or Origin), log each checkpoint to `decisions.tsv`, and push after every verified unit.

## 6. Launching and monitoring

- **From CLI:** `<plugin_root>/scripts/remote-dispatch.sh launch --new-project` (or `agy --remote-agent`). Inside a remote session on `1.5.28+`, use `/swarm` and `/swarm board` to fan out and inspect parallel remote workers.
- **From Antigravity Desktop App or Web:** Click **+** next to **Projects** -> **New Remote Project** (or manage at `antigravity.google.com`).
- **Remote oversight of a local workstation or server:** Run `agy remote-control start` on the host machine and monitor from web or mobile.
