#!/usr/bin/env bash
# Agent Cottage — Claude Code hook script
# Posts hook events to the Agent Cottage ingest endpoint.
# Designed to be called from .claude/settings.json for:
# SessionStart, PostToolUse, Notification, Stop, SubagentStart, SubagentStop
# Fail-fast: 1s timeout, no retries, no output. If server is down, exit 0 silently.

set -euo pipefail

OFFICE_URL="${OFFICE_URL:-http://localhost:3001}"
ENDPOINT="${OFFICE_URL}/ingest/claude"

# Read hook payload from stdin (Claude Code pipes it)
PAYLOAD=$(cat)

# Fire and forget — 1s timeout, suppress all output
curl --max-time 1 \
  -s -o /dev/null \
  -X POST \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" \
  "$ENDPOINT" 2>/dev/null || exit 0
