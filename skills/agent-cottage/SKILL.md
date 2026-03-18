---
name: agent-cottage
description: Connect to Agent Cottage for live session monitoring. Use when user types "/agent-cottage" or asks to connect to, start, or monitor with Agent Cottage. Spawns Claude as an agent in the cottage room and sets up workflow tracking for the current session.
---

# Agent Cottage — Live Session Connection

> This skill is installed by running `scripts/install-skills.sh` from the Agent Cottage repo.

Connect Claude to Agent Cottage so the current working session is visible in the cottage room at `http://localhost:5173`.

## What This Does

1. Checks if the Agent Cottage server is running (port 3001)
2. Runs hook doctor to verify wiring
3. Spawns Claude as a primary agent in the cottage
4. Starts a named workflow session for tracking
5. Sets environment variables for workflow event emission throughout the session

## Steps

> `AGENT_COTTAGE_DIR` — auto-detected. The install script sets this in the skill, or it can be overridden via the `AGENT_COTTAGE_DIR` environment variable. Default: the directory where Agent Cottage was cloned.

### 1. Start Server (if needed)

Check if the server is already running:

```bash
curl -s --max-time 1 http://localhost:3001/api/health > /dev/null 2>&1 && echo "RUNNING" || echo "NOT_RUNNING"
```

If `NOT_RUNNING`:
- Start the server in the background. Use `run_in_background: true` on the Bash tool so it doesn't block:

```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
cd "$AGENT_COTTAGE_DIR" && npm run dev
```

- Then wait a few seconds and verify it's up:

```bash
sleep 3 && curl -s --max-time 2 http://localhost:3001/api/health > /dev/null 2>&1 && echo "SERVER_UP" || echo "SERVER_FAILED"
```

- If `SERVER_FAILED`, tell the user: "Agent Cottage server failed to start. Check your Agent Cottage directory for errors."
- **Stop here** if the server is not up. Do not proceed without a running server.

### 2. Hook Doctor Check

Run the hook doctor to verify all hooks are wired correctly:

```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
cd "$AGENT_COTTAGE_DIR" && npm run doctor
```

If any checks fail, run with `--fix`:

```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
cd "$AGENT_COTTAGE_DIR" && npm run doctor -- --fix
```

### 3. Spawn Claude + Start Session

Run this as a single Bash command. The `office-emit.sh` script lives in the Agent Cottage project:

```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
EMIT="$AGENT_COTTAGE_DIR/scripts/office-emit.sh"

# Spawn Claude as primary agent
"$EMIT" agent-spawned claude --kind primary --name Claude --role "Implementation lead"

# Start a named workflow session (captures session/workflow IDs)
eval $("$EMIT" session-start "$(basename "$PWD") session")
echo "OFFICE_SESSION_ID=$OFFICE_SESSION_ID"
echo "OFFICE_WORKFLOW_ID=$OFFICE_WORKFLOW_ID"
```

**Important:** The `eval` line sets `OFFICE_SESSION_ID` and `OFFICE_WORKFLOW_ID` as environment variables. These are needed for subsequent `office-emit.sh` calls. Store both values — you'll need to pass them as env vars in future Bash calls.

### 4. Confirm Connection

After the commands succeed, tell the user:

> Connected to Agent Cottage. Claude is now visible in the cottage room.
> Open **http://localhost:5173** to watch the session live.

### 5. During the Session

Throughout the session, you can emit workflow events to keep the cottage updated. Always prefix with the env vars from step 3:

```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
EMIT="$AGENT_COTTAGE_DIR/scripts/office-emit.sh"

# Create a task
export OFFICE_SESSION_ID="<id-from-step-3>"; export OFFICE_WORKFLOW_ID="<id-from-step-3>"
TASK_ID=$("$EMIT" task-created "Fix authentication bug" --assignee claude)

# Complete a task
"$EMIT" task-completed "$TASK_ID"

# Spawn Codex/Gemini as primary agents (when dispatching work to them)
"$EMIT" agent-spawned codex --kind primary --name Codex --role "Code reviewer"
"$EMIT" agent-spawned gemini --kind primary --name Gemini --role "Design reviewer"

# Dispatch work to Codex/Gemini with automatic status tracking
# Use office-dispatch instead of raw codex/gemini commands:
DISPATCH="$AGENT_COTTAGE_DIR/scripts/office-dispatch.sh"
cat << 'EOF' | "$DISPATCH" codex "Reviewing code" -- codex exec --skip-git-repo-check -
Your prompt here
EOF

cat << 'EOF' | "$DISPATCH" gemini "Design review" -- gemini -p ""
Your prompt here
EOF

# Handoff a task
"$EMIT" handoff --from claude --to codex --task "$TASK_ID" --reason "Code review"

# Clean up stale sub-agents (10min+ no events)
"$EMIT" agent-cleanup

# End the session
"$EMIT" session-end
```

**Emit events at natural milestones** — don't emit on every small action. Good moments:
- Starting a major task
- Delegating to Codex/Gemini (spawn as primary if not already active)
- Completing a task
- Handoffs between agents

**Token cost:** Zero for hook-driven activity (automatic). ~50-100 tokens per `office-emit.sh` call. Keep workflow emissions to 5-15 per session.

### 6. Session End

When the session ends naturally or the user says goodbye, emit session-end:

```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
EMIT="$AGENT_COTTAGE_DIR/scripts/office-emit.sh"
export OFFICE_SESSION_ID="<id>"; export OFFICE_WORKFLOW_ID="<id>"
"$EMIT" session-end
```

Note: Primary agents (Claude/Codex/Gemini) persist after session end — they go idle at their desks rather than disappearing. They'll reactivate when a new session starts.

### 7. Validation (run when user asks to validate)

If the user asks to validate Agent Cottage or test that everything works, run these checks:

```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
EMIT="$AGENT_COTTAGE_DIR/scripts/office-emit.sh"

echo "=== 1. Hook Doctor ==="
cd "$AGENT_COTTAGE_DIR" && npm run doctor

echo ""
echo "=== 2. Server Health ==="
curl -s http://localhost:3001/api/health | python3 -c "import sys,json; print(json.load(sys.stdin))"

echo ""
echo "=== 3. Active Agents ==="
curl -s http://localhost:3001/api/agents | python3 -c "
import sys,json; d=json.load(sys.stdin)
for k,v in d['active'].items():
    print(f'  {k}: kind={v[\"kind\"]}, status={v[\"status\"]}, identity={v[\"identity\"]}')
print(f'Active: {len(d[\"active\"])}, Archived: {len(d[\"archived\"])}')
"

echo ""
echo "=== 4. Persistence ==="
JSONL="$AGENT_COTTAGE_DIR/data/events.jsonl"
if [ -f "$JSONL" ]; then
  LINES=$(wc -l < "$JSONL")
  SIMULATE=$(grep -c '"simulate"' "$JSONL" 2>/dev/null || echo 0)
  echo "  Events persisted: $LINES"
  echo "  Simulate events (should be 0): $SIMULATE"
else
  echo "  No events.jsonl yet (clean start)"
fi

echo ""
echo "=== 5. Session State ==="
curl -s http://localhost:3001/api/state | python3 -c "
import sys,json; d=json.load(sys.stdin)
s=d.get('session',{})
print(f'  Mode: {s.get(\"mode\",\"?\")}')
print(f'  Session ID: {s.get(\"sessionId\",\"none\")}')
"
```

Expected results:
- Hook doctor: 10/10 checks pass
- All primary agents at their own desks (not on couch unless idle 60s+)
- Zero simulate events in JSONL
- Mode matches current session state (live/idle)

**Persistence test** (if user wants to verify restart recovery):
```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
# Kill server
lsof -ti :3001 | xargs kill -9 2>/dev/null; sleep 2
# Restart
cd "$AGENT_COTTAGE_DIR" && npm run dev &
sleep 5
# Check state was restored
curl -s http://localhost:3001/api/agents | python3 -c "
import sys,json; d=json.load(sys.stdin)
print(f'Agents restored: {list(d[\"active\"].keys())}')
"
```

### Features Reference

| Feature | How to use |
|---------|-----------|
| **Persistence** | Automatic — events saved to `data/events.jsonl`, restored on restart |
| **Ghost cleanup** | Automatic (server-side 60s sweep) + manual `office-emit.sh agent-cleanup` |
| **Dispatch wrapper** | `office-dispatch.sh codex "Review" -- codex exec -` — auto status tracking |
| **Terminal focus** | Double-click a primary agent sprite in the browser (macOS, iTerm2/Terminal.app) |
| **Hook doctor** | `npm run doctor` to check, `npm run doctor -- --fix` to repair |
| **Attention queue** | Sidebar panel showing blocked agents, stale subs, stalled workflows |
| **Workflow health** | Per-workflow indicators: active (green), slowing (yellow), stalled (red) |
| **Quick actions** | "Focus Terminal" for blocked agents, "Archive" for stale sub-agents |
| **Huddle zones** | On handoff — agents cluster at shared table with dashed outline |
| **Blocked → Sofa** | Blocked agents move to sofa with amber "!" bubble |
| **Handoff arcs** | 2px paper arc animation on task handoff between agents |
| **Ambient effects** | Server rack LEDs + coffee steam scale with agent activity |
| **Status debouncing** | Rapid typing/reading transitions suppressed (500ms) |
