#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SOURCE_DIR="$REPO_ROOT/pstack-antigravity"

MODE=""
TARGET_REPO=""
USE_SYMLINK="false"
NO_CUSTOM_AGENTS="false"

usage() {
  cat <<EOF
Usage: $0 (--global | --repo <path>) [--symlink] [--no-custom-agents]

Options:
  --global            Install into ~/.gemini/config/plugins/pstack
  --repo <path>       Install into <path>/.agents/plugins/pstack
  --symlink           Symlink instead of copying (live edits to source repo)
  --no-custom-agents  Quota-saver install (1x standard Gemini quota per
                      google-antigravity/antigravity-cli#1890): omits agents/
                      while keeping skills/no-comments/references/comment-sicko.md
                      and skills/thermos/references/. Requires a copied install
                      (incompatible with --symlink).
  -h, --help          Show this help message
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --global) MODE="global"; shift ;;
    --repo)
      if [ $# -lt 2 ]; then
        echo "error: --repo requires a path" >&2
        exit 2
      fi
      MODE="repo"
      TARGET_REPO="$2"
      shift 2
      ;;
    --symlink) USE_SYMLINK="true"; shift ;;
    --no-custom-agents) NO_CUSTOM_AGENTS="true"; shift ;;
    -h|--help)
      usage
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [ -z "$MODE" ]; then
  echo "error: specify --global or --repo <path>" >&2
  exit 2
fi

if [ "$USE_SYMLINK" = "true" ] && [ "$NO_CUSTOM_AGENTS" = "true" ]; then
  echo "error: --no-custom-agents cannot be combined with --symlink; omitting agents/ requires a copied install so the source repo is not mutated." >&2
  exit 2
fi

if [ "$MODE" = "global" ]; then
  DEST="$HOME/.gemini/config/plugins/pstack"
else
  DEST="$(cd "$TARGET_REPO" && pwd)/.agents/plugins/pstack"
fi

mkdir -p "$(dirname "$DEST")"

if [ "$USE_SYMLINK" = "true" ]; then
  rm -rf "$DEST"
  ln -s "$SOURCE_DIR" "$DEST"
  echo "Symlinked $DEST -> $SOURCE_DIR"
else
  rm -rf "$DEST"
  cp -R "$SOURCE_DIR" "$DEST"
  if [ "$NO_CUSTOM_AGENTS" = "true" ]; then
    rm -rf "$DEST/agents"
    echo "Installed $SOURCE_DIR -> $DEST (quota-saver mode: omitted agents/; preserved skills/no-comments/references/ and skills/thermos/references/)"
  else
    echo "Installed $SOURCE_DIR -> $DEST"
  fi
fi

chmod +x "$DEST"/scripts/*.sh "$DEST"/scripts/*.mjs "$DEST"/hooks/*.mjs 2>/dev/null || true

echo "Done. Antigravity discovers the plugin automatically on your next turn."
if [ "$NO_CUSTOM_AGENTS" = "true" ]; then
  echo "Quota-saver mode: custom agents/ omitted for 1x standard Gemini quota (built-in 'self' and 'research' subagents handle delegation; reviewer prompts remain under skills/no-comments/references/ and skills/thermos/references/)."
fi
echo "Next steps:"
echo "  1. Run /setup-pstack in Antigravity to choose your budget & check GitHub (gh) or Cursor Origin (origin)."
echo "  2. Optionally install the Python SDK orchestrator: pip install -e $REPO_ROOT/sdk-orchestrator"
