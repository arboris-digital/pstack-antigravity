#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"

find_origin() {
  if command -v origin >/dev/null 2>&1; then
    command -v origin
    return 0
  fi
  for candidate in "$HOME/.local/bin/origin" "/usr/local/bin/origin" "/opt/homebrew/bin/origin"; do
    if [ -x "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}

json_escape() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr '\n' ' '
}

cmd_detect() {
  local repo="${PWD}"
  while [ $# -gt 0 ]; do
    case "$1" in
      --repo) repo="$2"; shift 2 ;;
      *) echo "Unknown arg: $1" >&2; exit 2 ;;
    esac
  done

  local bin=""
  local installed="false"
  if bin="$(find_origin 2>/dev/null)"; then
    installed="true"
  fi

  local remote_url=""
  local is_origin_remote="false"
  local is_github_remote="false"
  if git -C "$repo" rev-parse --git-dir >/dev/null 2>&1; then
    remote_url="$(git -C "$repo" remote get-url origin 2>/dev/null || true)"
    if printf '%s' "$remote_url" | grep -qi 'origin\.cursor\.com'; then
      is_origin_remote="true"
    fi
    if printf '%s' "$remote_url" | grep -qi 'github\.com'; then
      is_github_remote="true"
    fi
  fi

  local gh_available="false"
  local gh_auth_status="not_installed"
  if command -v gh >/dev/null 2>&1; then
    gh_available="true"
    if gh auth status >/dev/null 2>&1; then
      gh_auth_status="authenticated"
    else
      gh_auth_status="unauthenticated_or_sandboxed"
    fi
  fi

  local auth_status="unknown"
  if [ "$installed" = "true" ]; then
    if "$bin" auth status >/dev/null 2>&1; then
      auth_status="authenticated"
    else
      auth_status="unauthenticated_or_sandboxed"
    fi
  else
    auth_status="not_installed"
  fi

  local recommended_forge="none"
  if [ "$is_origin_remote" = "true" ]; then
    recommended_forge="origin"
  elif [ "$is_github_remote" = "true" ]; then
    recommended_forge="gh"
  elif [ "$installed" = "true" ] && [ "$auth_status" = "authenticated" ]; then
    recommended_forge="origin"
  elif [ "$gh_available" = "true" ]; then
    recommended_forge="gh"
  fi

  printf '{\n'
  printf '  "installed": %s,\n' "$installed"
  printf '  "binary": "%s",\n' "$(json_escape "$bin")"
  printf '  "isOriginRemote": %s,\n' "$is_origin_remote"
  printf '  "isGitHubRemote": %s,\n' "$is_github_remote"
  printf '  "remoteUrl": "%s",\n' "$(json_escape "$remote_url")"
  printf '  "authStatus": "%s",\n' "$(json_escape "$auth_status")"
  printf '  "ghAvailable": %s,\n' "$gh_available"
  printf '  "ghAuthStatus": "%s",\n' "$(json_escape "$gh_auth_status")"
  printf '  "recommendedForge": "%s"\n' "$recommended_forge"
  printf '}\n'
}

cmd_ensure() {
  local dry_run="false"
  while [ $# -gt 0 ]; do
    case "$1" in
      --dry-run) dry_run="true"; shift ;;
      *) echo "Unknown arg: $1" >&2; exit 2 ;;
    esac
  done

  local bin=""
  if ! bin="$(find_origin 2>/dev/null)"; then
    if [ "$dry_run" = "true" ]; then
      echo "[dry-run] Would install Cursor Origin CLI via: curl -fsSL https://downloads.cursor.com/origin/install.sh | sh"
      exit 0
    fi
    echo "Installing Cursor Origin CLI into ~/.local/bin..."
    curl -fsSL https://downloads.cursor.com/origin/install.sh | sh
    bin="$(find_origin)"
  fi

  echo "Cursor Origin CLI found at: $bin"
  if "$bin" auth status >/dev/null 2>&1; then
    echo "Cursor Origin auth: OK"
    exit 0
  else
    echo "Cursor Origin CLI is installed, but not authenticated in this environment."
    echo "Action required (user): run 'origin auth login' in this terminal/VM, then resume."
    exit 10
  fi
}

cmd_exec() {
  local bin=""
  if ! bin="$(find_origin 2>/dev/null)"; then
    echo "error: Cursor Origin CLI ('origin') not found on PATH or ~/.local/bin/origin." >&2
    echo "Run: $0 ensure" >&2
    exit 1
  fi
  exec "$bin" "$@"
}

usage() {
  cat <<'EOF'
Usage: origin-cli.sh <subcommand> [options]

Subcommands:
  detect [--repo <path>]   Emit JSON describing Origin CLI, git remote, and recommended forge
  ensure [--dry-run]       Install Origin CLI if missing and check authentication
  exec <args...>           Execute the resolved Origin CLI binary

Exit codes:
  0   Success / ready
  10  Installed, but user must run `origin auth login`
  1   Missing or error
EOF
}

case "${1:-}" in
  detect) shift; cmd_detect "$@" ;;
  ensure) shift; cmd_ensure "$@" ;;
  exec)   shift; cmd_exec "$@" ;;
  -h|--help|"") usage ;;
  *) echo "Unknown subcommand: $1" >&2; usage >&2; exit 2 ;;
esac
