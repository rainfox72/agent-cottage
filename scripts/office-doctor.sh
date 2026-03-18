#!/usr/bin/env bash
# Agent Cottage — Hook Doctor
# Checks that all hook wiring is correct and the server is reachable.
# Usage: ./scripts/office-doctor.sh [--fix]
#
# Checks:
#   1. .claude/settings.json exists
#   2. All 6 required hook events are registered
#   3. scripts/office-hook.sh exists and is executable
#   4. Server is reachable on port 3001
#
# With --fix: adds missing hook entries (opt-in only, never overwrites existing)

set -euo pipefail

FIX_MODE=false
if [[ "${1:-}" == "--fix" ]]; then
  FIX_MODE=true
fi

SETTINGS=".claude/settings.json"
HOOK_SCRIPT="scripts/office-hook.sh"
OFFICE_URL="${OFFICE_URL:-http://localhost:3001}"
REQUIRED_EVENTS="SessionStart SubagentStart SubagentStop PostToolUse Notification Stop"

PASS=0
FAIL=0
FIXED=0

check() {
  local label="$1"
  local ok="$2"
  if [ "$ok" = "true" ]; then
    echo "  ✓ $label"
    PASS=$((PASS + 1))
  else
    echo "  ✗ $label"
    FAIL=$((FAIL + 1))
  fi
}

echo "Agent Cottage — Hook Doctor"
echo "=========================="
echo ""

# ── Check 1: settings.json exists ──
echo "1. Settings file"
if [ -f "$SETTINGS" ]; then
  check "$SETTINGS exists" "true"
else
  check "$SETTINGS exists" "false"
  if [ "$FIX_MODE" = "true" ]; then
    mkdir -p "$(dirname "$SETTINGS")"
    echo '{"hooks":{}}' > "$SETTINGS"
    echo "    → Created $SETTINGS"
    FIXED=$((FIXED + 1))
  fi
fi

# ── Check 2: Required hook events ──
echo ""
echo "2. Hook events"
if [ -f "$SETTINGS" ]; then
  for event in $REQUIRED_EVENTS; do
    if python3 -c "
import json,sys
with open('$SETTINGS') as f:
    d = json.load(f)
hooks = d.get('hooks', {})
sys.exit(0 if '$event' in hooks else 1)
" 2>/dev/null; then
      check "$event registered" "true"
    else
      check "$event registered" "false"
      if [ "$FIX_MODE" = "true" ]; then
        # Add missing hook entry using python3 for safe JSON manipulation
        python3 -c "
import json
with open('$SETTINGS') as f:
    d = json.load(f)
if 'hooks' not in d:
    d['hooks'] = {}
if '$event' not in d['hooks']:
    d['hooks']['$event'] = [{
        'matcher': '',
        'hooks': [{
            'type': 'command',
            'command': './$HOOK_SCRIPT',
            'timeout': 2
        }]
    }]
with open('$SETTINGS', 'w') as f:
    json.dump(d, f, indent=2)
    f.write('\n')
" 2>/dev/null
        echo "    → Added $event hook"
        FIXED=$((FIXED + 1))
      fi
    fi
  done
else
  check "Cannot check hooks — settings file missing" "false"
fi

# ── Check 3: Hook script ──
echo ""
echo "3. Hook script"
if [ -f "$HOOK_SCRIPT" ]; then
  check "$HOOK_SCRIPT exists" "true"
else
  check "$HOOK_SCRIPT exists" "false"
fi

if [ -x "$HOOK_SCRIPT" ]; then
  check "$HOOK_SCRIPT is executable" "true"
else
  check "$HOOK_SCRIPT is executable" "false"
  if [ "$FIX_MODE" = "true" ] && [ -f "$HOOK_SCRIPT" ]; then
    chmod +x "$HOOK_SCRIPT"
    echo "    → Made $HOOK_SCRIPT executable"
    FIXED=$((FIXED + 1))
  fi
fi

# ── Check 4: Server reachable ──
echo ""
echo "4. Server"
if curl -s --max-time 2 "$OFFICE_URL/api/health" > /dev/null 2>&1; then
  check "Server reachable at $OFFICE_URL" "true"
else
  check "Server reachable at $OFFICE_URL" "false"
  echo "    (start with: npm run dev)"
fi

# ── Summary ──
echo ""
echo "─────────────────────────"
echo "Results: $PASS passed, $FAIL failed"
if [ "$FIXED" -gt 0 ]; then
  echo "Fixed: $FIXED issues"
fi
if [ "$FAIL" -gt 0 ] && [ "$FIX_MODE" = "false" ]; then
  echo ""
  echo "Run with --fix to auto-repair: ./scripts/office-doctor.sh --fix"
fi
