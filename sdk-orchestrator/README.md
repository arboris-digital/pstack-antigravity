# pstack Antigravity SDK Orchestrator (`pstack-agy`)

Persistent coordinator, closed-loop autopilot runner, dual-forge GitHub (`gh`) and Cursor Origin (`origin`) bridge, Remote Project kickoff builder, and Tailscale webhook server powered by the [Antigravity Python SDK](https://github.com/google-antigravity/antigravity-sdk-python) (`google-antigravity`).

## Connect & Install

Requires Python 3.10 or newer. On macOS, system `/usr/bin/python3` may be 3.9, so use `python3.11` or Homebrew Python (`python3 >= 3.10`) to create `.venv`.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -e ./sdk-orchestrator
```

`pip install -e ./sdk-orchestrator` pulls `google-antigravity` from PyPI (including the compiled Antigravity runtime wheel).

## Verify Your Setup

```bash
pstack-agy doctor
pstack-agy origin-status
```

## Usage Examples

- **Run a `/poteto-mode` task with a playbook:**
  ```bash
  pstack-agy --workspace /path/to/repo run --playbook bug-fix "Repro and fix the idle scroll drift."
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
  pstack-agy remote-kickoff --branch main --goal "Fix auth race" --verify "pytest"
  ```
- **Start the Tailscale webhook receiver (`make-bot-ui` replacement for Grok Bot routines):**
  ```bash
  pstack-agy --workspace /path/to/repo webhook \
    --host 0.0.0.0 --port 8787 \
    --key-file ~/.config/pstack/bot-ui/sender.key
  ```
