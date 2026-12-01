#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cmd_doctor() {
  local agy_bin=""
  if command -v agy >/dev/null 2>&1; then
    agy_bin="$(command -v agy)"
  fi

  local agy_version="not_installed"
  if [ -n "$agy_bin" ]; then
    agy_version="$("$agy_bin" --version 2>/dev/null | head -n 1 || echo "unknown")"
  fi

  printf '{\n'
  printf '  "agyInstalled": %s,\n' "$([ -n "$agy_bin" ] && echo true || echo false)"
  printf '  "agyBinary": "%s",\n' "$agy_bin"
  printf '  "agyVersion": "%s",\n' "$agy_version"
  printf '  "minimumVersionForRemoteAgent": "1.4.12",\n'
  printf '  "pluginRoot": "%s"\n' "$PLUGIN_ROOT"
  printf '}\n'
}

cmd_kickoff() {
  local branch="main"
  local goal=""
  local verify_cmd=""
  local worker_path=".agents/plugins/pstack/skills/poteto-mode/worker.md"

  while [ $# -gt 0 ]; do
    case "$1" in
      --branch) branch="$2"; shift 2 ;;
      --goal) goal="$2"; shift 2 ;;
      --verify) verify_cmd="$2"; shift 2 ;;
      --worker-path) worker_path="$2"; shift 2 ;;
      *) echo "Unknown arg: $1" >&2; exit 2 ;;
    esac
  done

  if [ -z "$goal" ]; then
    echo "error: --goal is required" >&2
    exit 2
  fi

  cat <<EOF
Read ${worker_path} before anything else.

## Goal
${goal}

## Environment & Base Branch
1. Check out base branch \`${branch}\` and verify \`git rev-parse HEAD\`.
2. Route PR operations automatically from \`git remote get-url origin\`:
   - **GitHub (\`github.com\`):** Antigravity Remote Projects connect via GitHub OAuth out of the box. Use \`gh pr\` and \`scripts/watch-pr/watch-pr\` with no extra forge CLI install required.
   - **Cursor Origin (\`origin.cursor.com\`):** Check \`command -v origin\` or \`~/.local/bin/origin\`. If missing inside this Remote Project VM, install via \`curl -fsSL https://downloads.cursor.com/origin/install.sh | sh\`, stop cleanly if \`origin auth login\` is required from the user, and use \`origin pr\` / \`origin stack\`.
3. Keep an append-only decision log in \`decisions.tsv\` (format: ts, phase, decision, why, evidence, result) and push your branch after each verified unit so any Cursor, Grok Bot, or Antigravity session can pick up seamlessly.
EOF

  if [ -n "$verify_cmd" ]; then
    printf '\n## Required Verification\nRun and report exact output of: `%s`\n' "$verify_cmd"
  fi
}

cmd_launch() {
  if ! command -v agy >/dev/null 2>&1; then
    echo "error: 'agy' CLI not found on PATH. Install the Antigravity CLI (>= 1.4.12) or create a Remote Project from the Antigravity App sidebar (+ -> New Remote Project)." >&2
    exit 1
  fi
  exec agy --remote-agent "$@"
}

usage() {
  cat <<'EOF'
Usage: remote-dispatch.sh <subcommand> [options]

Subcommands:
  doctor                                                                        Check agy CLI & Remote Agent readiness (JSON)
  kickoff --branch <ref> --goal <text> [--verify <cmd>] [--worker-path <path>]  Generate a Remote Agent kickoff prompt
  launch [--new-project] [agy flags...]                                         Launch `agy --remote-agent`
EOF
}

case "${1:-}" in
  doctor)  shift; cmd_doctor "$@" ;;
  kickoff) shift; cmd_kickoff "$@" ;;
  launch)  shift; cmd_launch "$@" ;;
  -h|--help|"") usage ;;
  *) echo "Unknown subcommand: $1" >&2; usage >&2; exit 2 ;;
esac
