#!/usr/bin/env bash
# Agent Office — Dispatch wrapper
# Wraps codex/gemini CLI calls with automatic status updates.
# Usage: office-dispatch <agent> <activity> -- <command...>
#
# Example:
#   office-dispatch codex "Reviewing code" -- codex exec --skip-git-repo-check -
#   office-dispatch gemini "Design review" -- gemini -p ""
#
# What it does:
#   1. Sets agent status to reading + activity description
#   2. Runs the command (stdin is forwarded)
#   3. Sets agent status back to idle when done
#
# Token cost: ~0 LLM tokens (just 2 localhost HTTP calls via office-emit.sh)

set -euo pipefail

EMIT="$(dirname "$0")/office-emit.sh"
AGENT="${1:-}"
ACTIVITY="${2:-Working}"
shift 2 2>/dev/null || true

# Skip the -- separator if present
if [ "${1:-}" = "--" ]; then shift; fi

if [ -z "$AGENT" ] || [ $# -eq 0 ]; then
  echo "Usage: office-dispatch <agent> <activity> -- <command...>" >&2
  echo "Example: office-dispatch codex 'Code review' -- codex exec -" >&2
  exit 1
fi

# Set agent to working
"$EMIT" status "$AGENT" reading --activity "$ACTIVITY" 2>/dev/null

# Run the command, forwarding stdin and capturing exit code
EXIT_CODE=0
"$@" || EXIT_CODE=$?

# Set agent back to idle (regardless of success/failure)
"$EMIT" status "$AGENT" idle 2>/dev/null

exit $EXIT_CODE
