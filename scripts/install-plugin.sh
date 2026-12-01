#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SOURCE_DIR="$REPO_ROOT/pstack-antigravity"

MODE=""
TARGET_REPO=""
USE_SYMLINK="false"

while [ $# -gt 0 ]; do
  case "$1" in
    --global) MODE="global"; shift ;;
    --repo) MODE="repo"; TARGET_REPO="$2"; shift 2 ;;
    --symlink) USE_SYMLINK="true"; shift ;;
    -h|--help)
      echo "Usage: $0 (--global | --repo <path>) [--symlink]"
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [ -z "$MODE" ]; then
  echo "error: specify --global or --repo <path>" >&2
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
  echo "Installed $SOURCE_DIR -> $DEST"
fi

chmod +x "$DEST"/scripts/*.sh "$DEST"/scripts/*.mjs "$DEST"/hooks/*.mjs 2>/dev/null || true

echo "Done. Antigravity discovers the plugin automatically on your next turn."
echo "Next steps:"
echo "  1. Run /setup-pstack in Antigravity to choose your budget & check GitHub (gh) or Cursor Origin (origin)."
echo "  2. Optionally install the Python SDK orchestrator: pip install -e $REPO_ROOT/sdk-orchestrator"
