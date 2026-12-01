---
name: remote-agent-dispatch
description: >-
  Dispatch isolated cloud coding and verification work on Google Antigravity Remote Projects /
  Remote Agents (Antigravity counterpart to Cursor Cloud Agents). Use when a playbook calls for
  `environment: "cloud"`, overnight runs, heavy builds, parallel PR owners, or laptop-closed execution.
---

# Remote Agent Dispatch (Antigravity Remote Projects)

Upstream `pstack` uses **Cursor Cloud Agents** (`environment: "cloud"`, `cloud_base_branch`) so each worker gets an isolated computer without local worktree collisions or keeping your laptop awake. In Google Antigravity (Google AI Pro / Ultra personal accounts), map cloud execution to **Antigravity Remote Projects / Remote Agents** or isolated native `swarm` workspaces depending on the workload.

## 1. Choose the Right Execution Tier

| Need | Best Antigravity Surface | Why |
| --- | --- | --- |
| Fast local parallel slices, reviews, or small/medium edits | Native `swarm` (`workspace: "share"` or `"branch"`) or `invoke_subagent` (`Workspace: "share"`) | Instant startup, zero VM boot overhead, isolated working copy, shared message board. |
| Staged multi-agent pipeline (fan-out → aggregate → verify) | `run_workflow` (`parallel`, `pipeline`, `phase`) | Deterministic Python orchestration with structured aggregation. |
| Heavy builds, full app UI/browser verification, overnight queues, or laptop-closed runs | **Antigravity Remote Project / Remote Agent** (`agy --remote-agent --new-project` or Antigravity App → **+ → New Remote Project**) | Runs in an isolated Google-managed cloud VM; keeps running when laptop sleeps. |
| Persistent cross-session supervisor / webhook-driven fleet | `sdk-orchestrator` (`google-antigravity` Python SDK) | Long-running control plane with lifecycle hooks, Tailscale webhooks, and `decisions.tsv` logging. |

## 2. Preflight Check

Run the bundled doctor script:

```bash
<plugin_root>/scripts/remote-dispatch.sh doctor
```

Verify:
- `agy` CLI version is `>= 1.4.12` (required for `--remote-agent`).
- The user is signed into their Google AI Pro/Ultra personal account.

## 3. Generate a Standardized Remote Agent Kickoff

Always generate kickoffs with `worker.md` on line 1, the exact base branch, Cursor Origin bootstrap instructions, and the verification predicate:

```bash
<plugin_root>/scripts/remote-dispatch.sh kickoff \
  --branch <base-branch> \
  --goal "<clear goal and smallest change>" \
  --verify "<exact verification command>"
```

## 4. Cursor Origin Inside a Remote Project VM

Antigravity Remote Projects connect GitHub repos via OAuth out of the box, while **Cursor Origin** (`origin.cursor.com`) requires the Origin CLI inside the cloud VM:

1. In the Remote Project VM, run `<plugin_root>/scripts/origin-cli.sh ensure` (or `curl -fsSL https://downloads.cursor.com/origin/install.sh | sh`).
2. Pause and ask the user to complete `origin auth login` once in that VM (this configures Origin's git credential helper so `git push`, `git pull`, `origin pr`, and `origin stack` work automatically).
3. Clone or add the Origin remote (`git remote add origin https://origin.cursor.com/<owner>/<repo>.git` or SSH via `origin ssh-key add`).
4. Treat the VM as ephemeral ("Assume the VM dies"): push your branch early, log each checkpoint to `decisions.tsv`, and push after every verified unit.

## 5. Launching

- **From CLI:** `<plugin_root>/scripts/remote-dispatch.sh launch --new-project` (or `agy --remote-agent`).
- **From Antigravity App / Web:** Click **+** next to **Projects** → **New Remote Project** (or manage at `antigravity.google.com`).
- **Remote oversight of a local workstation/server:** Run `agy remote-control start` on the host machine and monitor from web/mobile.
