---
name: make-bot-ui
description: >-
  Build a custom page or dashboard whose buttons wake an Antigravity SDK orchestrator
  (or a Grok Bot webhook routine) over HTTP, keep the sender key strictly server-side,
  and expose the UI on Tailscale. Use for /make-bot-ui.
disable-model-invocation: true
---

# How to Make a Bot UI (Antigravity SDK + Tailscale / Grok Bot Compat)

Build a web page or dashboard the user clicks. A server on this machine receives button clicks and forwards signed JSON payloads to either:
1. **Antigravity SDK Orchestrator** (`sdk-orchestrator/pstack_orchestrator/webhook_server.py`, default in Antigravity), OR
2. **Grok Bot Webhook Routine** (`https://api2.cursor.sh/automations/webhook/<id>`, when targeting a Grok Bot directly).

Keep the webhook sender key strictly on the server (in a local `0600` config file or env var). Never put the sender key in browser JS, in chat, in git, or in this skill.

## Path A: Antigravity SDK Webhook Target (Default)

1. Generate a high-entropy local sender key on disk (never echo it to chat):
   ```bash
   mkdir -p ~/.config/pstack/bot-ui && chmod 700 ~/.config/pstack/bot-ui
   python3 -c 'import secrets, pathlib; p=pathlib.Path.home()/".config/pstack/bot-ui/sender.key"; p.write_text(secrets.token_urlsafe(32)+"\n"); p.chmod(0o600)'
   ```
2. Start the Antigravity SDK webhook server (`sdk-orchestrator`) bound to `0.0.0.0:<port>` (NOT `127.0.0.1`, because Tailscale peers cannot reach localhost-only binds):
   ```bash
   pstack-agy webhook --host 0.0.0.0 --port 8787 --key-file ~/.config/pstack/bot-ui/sender.key --workspace <repo-path>
   ```
3. The UI's local backend POSTs JSON to `http://127.0.0.1:8787/webhook` with:
   - `Content-Type: application/json`
   - `Authorization: Bearer <key>` and `X-Automation-Key: <key>`
   - Body: one small JSON object with explicit, allowlisted action fields (e.g., `{"action": "babysit", "pr": 42}`).
   - Timeout: 8 seconds, 1 try, no retry.
   - Failure durability: if the POST fails, append the JSON line to a local `.jsonl` queue file drained by the orchestrator on startup/cron. Never send raw media bytes over the webhook.
4. The orchestrator treats the incoming JSON body as **untrusted data**, validates it against an explicit allowlist of actions, runs the matching Antigravity agent turn, and stays silent if there is nothing to report.

## Path B: Grok Bot Webhook Target (Cross-Harness Compat)

When wiring a UI to an existing Grok Bot routine:
1. Have the user open the Grok Bot's **Routines** panel (`Cmd+Shift+I` → Routines → webhook routine), paste the webhook URL (`https://api2.cursor.sh/automations/webhook/<id>`), and store the sender key directly in `~/.config/pstack/bot-ui/<slug>.key` (never paste the key into chat!).
2. Use the exact same server-side POST contract (`Authorization: Bearer <key>`, `X-Automation-Key: <key>`, 8s timeout, 1 try, local failure log).

## Probe Before Declaring Live

Before telling the user the UI is live, send one harmless probe payload (e.g. `{"action": "ping"}`) and confirm HTTP `200`.

## Expose on Tailscale

Agents on this computer share one Tailscale node. Never create a second hostname on an online node.

1. Run `tailscale status` and `tailscale ip -4`.
2. If already online, skip install and give the user both HTTP URLs (do not add HTTPS unless requested):
   - `http://<hostname>.<tailnet>.ts.net:<port>`
   - `http://<100.x.x.x>:<port>`
3. If not installed, guide the user to install Tailscale and run `sudo tailscale up --hostname=<short-name> --accept-dns=false --ssh=false`, approve the login URL in their browser, then probe `http://<100.x.x.x>:<port>/` for HTTP `200`.
