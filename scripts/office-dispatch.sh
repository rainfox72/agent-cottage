#!/usr/bin/env bash
# Agent Cottage — Dispatch wrapper
# Wraps codex/gemini CLI calls with automatic status updates.
# Usage: office-dispatch <agent> <activity> -- <command...>
#
# Example:
#   office-dispatch codex "Reviewing code" -- codex exec --skip-git-repo-check -
#   office-dispatch gemini "Design review" -- gemini -p ""
#
# What it does:
#   1. Emits agent.spawned (first invocation bootstraps agent)
#   2. Sets agent status to reading + activity description
#   3. Runs the command (stdin is forwarded)
#   4. On failure: emits blocked status with exit code
#   5. Sets agent status back to idle when done
#
# Token cost: ~0 LLM tokens (just localhost HTTP calls via office-emit.sh)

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

# Emit agent.spawned (idempotent — server handles duplicate spawns gracefully)
"$EMIT" agent-spawned "$AGENT" --kind primary 2>/dev/null || true

# Set agent to working
"$EMIT" status "$AGENT" reading --activity "$ACTIVITY" 2>/dev/null

# Run the command, forwarding stdin and capturing exit code
EXIT_CODE=0
"$@" || EXIT_CODE=$?

if [ "$EXIT_CODE" -ne 0 ]; then
  # Failure: emit blocked status with exit code as reason
  # office-emit.sh status only supports --activity; blockedReason lives in displayActivity
  "$EMIT" status "$AGENT" blocked --activity "Exit code $EXIT_CODE" 2>/dev/null || true
  sleep 2
fi

# Set agent back to idle (regardless of success/failure)
"$EMIT" status "$AGENT" idle 2>/dev/null

# Archive the agent — wrapper session is done
"$EMIT" agent-archived "$AGENT" --reason "Dispatch wrapper finished (exit $EXIT_CODE)" 2>/dev/null || true

exit $EXIT_CODE
