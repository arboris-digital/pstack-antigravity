---
name: make-bot-ui
description: >-
  Build a custom page or dashboard whose buttons wake an Antigravity SDK orchestrator
  (or a Grok Bot webhook routine) over HTTP, keep the sender key strictly server-side,
  and expose the UI on Tailscale. Use for /make-bot-ui.
disable-model-invocation: true
---

# How to make a bot UI (Antigravity SDK + Tailscale / Grok Bot compat)

Build a web page or dashboard the user clicks. A server on this machine receives button clicks and forwards signed JSON payloads to one of two targets:
1. **Antigravity SDK Orchestrator** (`sdk-orchestrator/pstack_orchestrator/webhook_server.py`, default in Antigravity).
2. **Grok Bot Webhook Routine** (`https://api2.cursor.sh/automations/webhook/<id>`, when targeting a Grok Bot directly).

Keep the webhook sender key strictly on the server in a local `0600` config file or environment variable. Never put the sender key in browser JS, in chat, in git, or in this skill.

## Path A: Antigravity SDK webhook target (default)

1. Generate a high-entropy local sender key on disk and never echo it to chat:
   ```bash
   mkdir -p ~/.config/pstack/bot-ui && chmod 700 ~/.config/pstack/bot-ui
   python3 -c 'import secrets, pathlib; p=pathlib.Path.home()/".config/pstack/bot-ui/sender.key"; p.write_text(secrets.token_urlsafe(32)+"\n"); p.chmod(0o600)'
   ```
2. Start the Antigravity SDK webhook daemon (`sdk-orchestrator`) bound to `0.0.0.0:8787` (pass `--workspace <repo-path>` before the `webhook` subcommand, and do not bind `127.0.0.1` when Tailscale peers call the daemon directly):
   ```bash
   pstack-agy --workspace <repo-path> webhook --host 0.0.0.0 --port 8787 --key-file ~/.config/pstack/bot-ui/sender.key
   ```
3. Have the bot UI's local backend (running on its own `<ui-port>`, such as `3000` or `8080`) POST JSON to `http://127.0.0.1:8787/webhook` with:
   - `Content-Type: application/json`
   - `Authorization: Bearer <key>` and `X-Automation-Key: <key>`
   - Body: one small JSON object with explicit, allowlisted action fields (for example `{"action": "babysit", "pr": 42}`).
   - Timeout: 8 seconds, 1 try, no retry.
   - Failure durability: if the POST fails, append the JSON line to a local `.jsonl` queue file drained by the orchestrator on startup or cron. Never send raw media bytes over the webhook.
4. The orchestrator treats the incoming JSON body as untrusted data, validates it against an explicit allowlist of actions, runs the matching Antigravity agent turn, and stays silent when there is nothing to report.

## Path B: Grok Bot webhook target (cross-harness compat)

When wiring a UI to an existing Grok Bot routine:
1. Have the user open the Grok Bot's **Routines** panel (`Cmd+Shift+I` -> **Routines** -> webhook routine), copy the webhook URL (`https://api2.cursor.sh/automations/webhook/<id>`), and store the sender key directly in `~/.config/pstack/bot-ui/<slug>.key` without pasting the key into chat.
2. Use the same server-side POST contract (`Authorization: Bearer <key>`, `X-Automation-Key: <key>`, 8-second timeout, 1 try, local failure log).

## Probe both ports before declaring live

Keep the webhook daemon probe (`:8787`) separate from the bot UI server probe (`:<ui-port>`):
1. **Webhook daemon health probe (`:8787/healthz` and `:8787/webhook`):** `GET http://127.0.0.1:8787/healthz` returns HTTP `200` (`{"ok": true}`; `GET /` on `:8787` intentionally returns `404`), and a signed `POST http://127.0.0.1:8787/webhook` with `{"action": "ping"}` returns HTTP `200`.
2. **Bot UI server probe (`:<ui-port>/`):** `GET http://127.0.0.1:<ui-port>/` returns HTTP `200` for the web dashboard itself.

## Expose on Tailscale

Agents on this computer share one Tailscale node. Never create a second hostname on an online node.

1. Run `tailscale status` and `tailscale ip -4`.
2. If already online, skip install and give the user both HTTP URLs for the bot UI's `<ui-port>` (do not add HTTPS unless requested):
   - `http://<hostname>.<tailnet>.ts.net:<ui-port>`
   - `http://<100.x.x.x>:<ui-port>`
3. If not installed, guide the user to install Tailscale and run `sudo tailscale up --hostname=<short-name> --accept-dns=false --ssh=false`, approve the login URL in their browser, then probe `http://<100.x.x.x>:<ui-port>/` (and `http://<100.x.x.x>:8787/healthz` if peers hit the webhook daemon directly) for HTTP `200`.
