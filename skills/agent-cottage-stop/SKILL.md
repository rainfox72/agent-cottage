---
name: agent-cottage-stop
description: Stop Agent Cottage and end the current monitoring session. Use when user types "/agent-cottage-stop" or asks to stop, close, kill, or shut down Agent Cottage.
---

# Agent Cottage — Stop Session

> This skill is installed by running `scripts/install-skills.sh` from the Agent Cottage repo.

Cleanly shut down Agent Cottage and end the monitoring session.

## Steps

> `AGENT_COTTAGE_DIR` — auto-detected. The install script sets this in the skill, or it can be overridden via the `AGENT_COTTAGE_DIR` environment variable. Default: the directory where Agent Cottage was cloned.

Run this as a single Bash command:

```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
EMIT="$AGENT_COTTAGE_DIR/scripts/office-emit.sh"
export OFFICE_SESSION_ID="${OFFICE_SESSION_ID:-}"; export OFFICE_WORKFLOW_ID="${OFFICE_WORKFLOW_ID:-}"
"$EMIT" session-end 2>/dev/null
lsof -ti :3001 | xargs kill -9 2>/dev/null
lsof -ti :5173 | xargs kill -9 2>/dev/null
echo "Agent Cottage stopped. Session data persisted to data/events.jsonl."
```

After running, confirm to the user:

> Agent Cottage stopped. All events are persisted and will be restored on next start.
