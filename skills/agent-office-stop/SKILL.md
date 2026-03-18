---
name: agent-office-stop
description: Stop Agent Office and end the current monitoring session. Use when user types "/agent-office-stop" or asks to stop, close, kill, or shut down Agent Office.
---

# Agent Office — Stop Session

> This skill is installed by running `scripts/install-skills.sh` from the Agent Office repo.

Cleanly shut down Agent Office and end the monitoring session.

## Steps

> `AGENT_OFFICE_DIR` — auto-detected. The install script sets this in the skill, or it can be overridden via the `AGENT_OFFICE_DIR` environment variable. Default: the directory where Agent Office was cloned.

Run this as a single Bash command:

```bash
AGENT_OFFICE_DIR="${AGENT_OFFICE_DIR:-__AGENT_OFFICE_DIR__}"
EMIT="$AGENT_OFFICE_DIR/scripts/office-emit.sh"
export OFFICE_SESSION_ID="${OFFICE_SESSION_ID:-}"; export OFFICE_WORKFLOW_ID="${OFFICE_WORKFLOW_ID:-}"
"$EMIT" session-end 2>/dev/null
lsof -ti :3001 | xargs kill -9 2>/dev/null
lsof -ti :5173 | xargs kill -9 2>/dev/null
echo "Agent Office stopped. Session data persisted to data/events.jsonl."
```

After running, confirm to the user:

> Agent Office stopped. All events are persisted and will be restored on next start.
