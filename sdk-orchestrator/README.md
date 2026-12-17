# pstack Antigravity SDK Orchestrator (`pstack-agy`)

Persistent coordinator, closed-loop autopilot runner, dual-forge GitHub (`gh`) and Cursor Origin (`origin`) bridge, Remote Project kickoff builder, and Tailscale webhook server powered by the [Antigravity Python SDK](https://github.com/google-antigravity/antigravity-sdk-python) (`google-antigravity >= 0.1.24`).

## Install

Requires Python 3.10 or newer and `google-antigravity >= 0.1.24`. On macOS, system `/usr/bin/python3` may be 3.9, so use `python3.11` or Homebrew Python (`python3 >= 3.10`) to create `.venv`:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -e ./sdk-orchestrator
```

`pip install -e ./sdk-orchestrator` installs `google-antigravity>=0.1.24` from PyPI, including the compiled platform runtime wheel.

## Authentication (`google-antigravity >= 0.1.24`)

The Antigravity Python SDK never uses consumer Google AI Pro or Google AI Ultra OAuth credentials. Configure one of the SDK-supported endpoints before running agent turns:

1. **Gemini Developer API (default):** Export `GEMINI_API_KEY` in the daemon environment.
2. **Vertex AI or Gemini Enterprise:** Pass `--vertex` (or set `GOOGLE_GENAI_USE_VERTEXAI=true` or `GOOGLE_GENAI_USE_ENTERPRISE=true`) with Application Default Credentials (`--gcp-project` / `GOOGLE_CLOUD_PROJECT` and `--gcp-location` / `GOOGLE_CLOUD_LOCATION`) or an Express API key.
3. **Local Python agent configs (`google.antigravity`):** When embedding `google.antigravity` directly in Python scripts, SDK `0.1.24` also exposes `LiteRTAgentConfig` and `LocalOpenAIAgentConfig` alongside `LocalAgentConfig`.

## Models, sandboxing, and workspace confinement

- **Model resolution (`DEFAULT_MODEL = "gemini-4-hydrogen"`):** `pstack-agy` defaults to `gemini-4-hydrogen` (matching `google-antigravity 0.1.24`'s `DEFAULT_MODEL = "gemini-4-hydrogen"`). Override with `--model <gemini-slug>` on the CLI or `"sdkModel"` in `~/.config/pstack/antigravity-models.json`. `LocalAgentConfig` accepts Gemini SDK model slugs only (not CLI tiers such as `inherit` or `pro`, and not `claude-*`, `gpt-*`, or `grok-*`).
- **Workspace-confined sandboxed execution:** By default, `PstackOrchestrator` enables OS command sandboxing (`RunCommandConfig(enable_sandbox=True)`) and enforces three ordered SDK policies:
  1. `policy.workspace_only(workspaces)` to confine file and workspace access to `--workspace`.
  2. `policy.deny(BuiltinTools.RUN_COMMAND.value, when=lambda args: bool(args.get("BypassSandbox")))` to reject unsandboxed command execution.
  3. `policy.allow_all()` for workspace-scoped tool execution.
- **Container fallback (`--no-sandbox`):** Pass `--no-sandbox` only inside restricted containers where nested OS sandboxes cannot initialize; `policy.workspace_only(workspaces)` remains active.
- **Cancellation handling:** `AntigravityCancelledError` subclasses `asyncio.CancelledError` (`BaseException`), so `pstack-agy` records cancelled runs to `decisions.tsv` and treats cancellation and `AntigravityValidationError` as non-retryable.

## Verify your setup

```bash
pstack-agy --workspace /path/to/repo doctor
pstack-agy --workspace /path/to/repo origin-status --list-prs
```

## Usage examples

- **Run a `/poteto-mode` task with a playbook and explicit Gemini model:**
  ```bash
  pstack-agy --workspace /path/to/repo --model gemini-4-carbon-high \
    run --playbook bug-fix "Reproduce and fix the idle scroll drift."
  ```
- **Run via Vertex AI Application Default Credentials:**
  ```bash
  pstack-agy --workspace /path/to/repo --vertex \
    --gcp-project my-gcp-project --gcp-location us-central1 \
    run --playbook investigation "Trace the auth token refresh timeout."
  ```
- **Overnight closed-loop autopilot with `decisions.tsv` checkpointing:**
  ```bash
  pstack-agy --workspace /path/to/repo autopilot \
    --goal "Migrate all callers to the new parser and remove the old API." \
    --verify "npm test" \
    --max-iterations 10
  ```
- **Babysit a GitHub or Cursor Origin PR:**
  ```bash
  pstack-agy --workspace /path/to/repo babysit --pr 42 --mode check
  ```
- **Generate a Remote Project VM kickoff (for GitHub or Cursor Origin):**
  ```bash
  pstack-agy --workspace /path/to/repo remote-kickoff \
    --branch main --goal "Fix auth race" --verify "pytest"
  ```
- **Start the Tailscale webhook receiver (`make-bot-ui` replacement for Grok Bot routines):**
  ```bash
  pstack-agy --workspace /path/to/repo webhook \
    --host 0.0.0.0 --port 8787 \
    --key-file ~/.config/pstack/bot-ui/sender.key
  ```
  - Probe health at `GET http://127.0.0.1:8787/healthz` (`200 {"ok": true}`; `GET /` returns `404`) and send signed JSON events (`ping`, `babysit`, `ketchup`, `verify`, `run_playbook`, max 64 KiB) to `POST http://127.0.0.1:8787/webhook` with `Authorization: Bearer <key>` or `X-Automation-Key: <key>`.
  - Failed dispatches are recorded atomically in `~/.config/pstack/bot-ui/failed-events.jsonl` (override with `--queue-file`) and drained automatically on server startup unless `--no-drain-on-start` is passed.
- **Replay queued webhook events manually:**
  ```bash
  pstack-agy --workspace /path/to/repo drain-failed
  ```
