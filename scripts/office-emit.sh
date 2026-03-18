#!/usr/bin/env bash
# Agent Cottage — Workflow event emitter
# Usage: office-emit <command> [args] [--flags]
# Emits structured workflow events to Agent Cottage. Compound commands emit 2+ events atomically.
# Minimal tokens: one short Bash call per milestone.
#
# Commands:
#   session-start <name>                         → workflow.started (prints eval-able env vars)
#   session-end                                  → workflow.completed
#   task-created <title> [--assignee <agent>]    → task.created [+ task.assigned]
#   task-completed <taskId> [<agentId>]            → task.completed (default agent: claude)
#   agent-spawned <id> --kind <sub|primary> [--parent <id>] [--role <role>]
#                                                → agent.spawned [+ role.assigned]
#   agent-archived <id> [--reason <reason>]      → agent.archived
#   handoff --from <id> --to <id> --task <id> --reason <reason>
#                                                → handoff.initiated + handoff.accepted + task.reassigned
#   status <id> <status> [--activity <text>]     → agent.status_changed

set -euo pipefail

OFFICE_URL="${OFFICE_URL:-http://localhost:3001}"
ENDPOINT="${OFFICE_URL}/ingest/manual"

# Escape string for safe JSON interpolation
json_escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\t/\\t/g' -e "s/$(printf '\n')/\\\\n/g"
}

# ID generation: type-timestamp-random
gen_id() {
  local prefix="$1"
  echo "${prefix}-$(date +%s%N | cut -c1-13)-${RANDOM}"
}

# Post a single event, fail silently
post_event() {
  curl --max-time 1 \
    -s -o /dev/null \
    -X POST \
    -H "Content-Type: application/json" \
    -d "$1" \
    "$ENDPOINT" 2>/dev/null || true
}

CMD="${1:-}"
shift 2>/dev/null || true

case "$CMD" in
  session-start)
    NAME=$(json_escape "${1:-Unnamed Workflow}")
    SID=$(gen_id "session")
    WID=$(gen_id "workflow")
    post_event "$(cat <<EOF
{"type":"workflow.started","sessionId":"$SID","workflowId":"$WID","payload":{"id":"$WID","name":"$NAME"}}
EOF
)"
    # Print eval-able env vars for the calling shell
    echo "export OFFICE_SESSION_ID='$SID';"
    echo "export OFFICE_WORKFLOW_ID='$WID';"
    ;;

  session-end)
    WID="${OFFICE_WORKFLOW_ID:-}"
    SID="${OFFICE_SESSION_ID:-}"
    if [ -n "$WID" ]; then
      post_event "{\"type\":\"workflow.completed\",\"sessionId\":\"$SID\",\"workflowId\":\"$WID\",\"payload\":{\"id\":\"$WID\"}}"
    fi
    ;;

  task-created)
    TITLE=$(json_escape "${1:-Unnamed Task}")
    shift 2>/dev/null || true
    TID=$(gen_id "task")
    SID="${OFFICE_SESSION_ID:-}"
    WID="${OFFICE_WORKFLOW_ID:-}"
    CID=$(gen_id "corr")
    ASSIGNEE=""

    while [[ $# -gt 0 ]]; do
      case "$1" in
        --assignee) ASSIGNEE="$2"; shift 2 ;;
        *) shift ;;
      esac
    done

    # Emit task.created
    post_event "{\"type\":\"task.created\",\"sessionId\":\"$SID\",\"workflowId\":\"$WID\",\"correlationId\":\"$CID\",\"taskId\":\"$TID\",\"payload\":{\"id\":\"$TID\",\"title\":\"$TITLE\",\"workflowId\":\"$WID\"}}"

    # Compound: also emit task.assigned if --assignee
    if [ -n "$ASSIGNEE" ]; then
      post_event "{\"type\":\"task.assigned\",\"sessionId\":\"$SID\",\"workflowId\":\"$WID\",\"correlationId\":\"$CID\",\"taskId\":\"$TID\",\"payload\":{\"taskId\":\"$TID\",\"agentId\":\"$ASSIGNEE\"}}"
    fi

    # Print task ID for reference
    echo "$TID"
    ;;

  task-completed)
    TID="${1:-}"
    SID="${OFFICE_SESSION_ID:-}"
    WID="${OFFICE_WORKFLOW_ID:-}"
    AGENT="${2:-claude}"
    post_event "{\"type\":\"task.completed\",\"sessionId\":\"$SID\",\"workflowId\":\"$WID\",\"taskId\":\"$TID\",\"payload\":{\"taskId\":\"$TID\",\"agentId\":\"$AGENT\"}}"
    ;;

  agent-spawned)
    AID="${1:-}"
    shift 2>/dev/null || true
    SID="${OFFICE_SESSION_ID:-}"
    WID="${OFFICE_WORKFLOW_ID:-}"
    CID=$(gen_id "corr")
    KIND="sub"
    PARENT=""
    ROLE=""
    NAME="$AID"

    while [[ $# -gt 0 ]]; do
      case "$1" in
        --kind) KIND="$2"; shift 2 ;;
        --parent) PARENT="$2"; shift 2 ;;
        --role) ROLE="$2"; shift 2 ;;
        --name) NAME="$2"; shift 2 ;;
        *) shift ;;
      esac
    done

    # Auto-detect kind for known primary identities
    if [ "$KIND" = "sub" ] && [ -z "$PARENT" ]; then
      case "$AID" in
        claude|codex|gemini) KIND="primary" ;;
      esac
    fi

    NAME=$(json_escape "$NAME")
    ROLE=$(json_escape "$ROLE")

    PARENT_JSON=""
    if [ -n "$PARENT" ]; then
      PARENT_JSON=",\"parentId\":\"$PARENT\""
    fi

    post_event "{\"type\":\"agent.spawned\",\"sessionId\":\"$SID\",\"workflowId\":\"$WID\",\"correlationId\":\"$CID\",\"payload\":{\"id\":\"$AID\",\"name\":\"$NAME\",\"kind\":\"$KIND\"$PARENT_JSON}}"

    # Compound: also emit role.assigned if --role
    if [ -n "$ROLE" ]; then
      post_event "{\"type\":\"role.assigned\",\"sessionId\":\"$SID\",\"workflowId\":\"$WID\",\"correlationId\":\"$CID\",\"payload\":{\"agentId\":\"$AID\",\"role\":\"$ROLE\",\"workflowId\":\"$WID\"}}"
    fi
    ;;

  agent-archived)
    AID="${1:-}"
    shift 2>/dev/null || true
    SID="${OFFICE_SESSION_ID:-}"
    REASON="Task complete"

    while [[ $# -gt 0 ]]; do
      case "$1" in
        --reason) REASON="$2"; shift 2 ;;
        *) shift ;;
      esac
    done

    REASON=$(json_escape "$REASON")
    post_event "{\"type\":\"agent.archived\",\"sessionId\":\"$SID\",\"payload\":{\"id\":\"$AID\",\"reason\":\"$REASON\"}}"
    ;;

  handoff)
    SID="${OFFICE_SESSION_ID:-}"
    WID="${OFFICE_WORKFLOW_ID:-}"
    CID=$(gen_id "corr")
    FROM=""
    TO=""
    TASK=""
    REASON="handoff"

    while [[ $# -gt 0 ]]; do
      case "$1" in
        --from) FROM="$2"; shift 2 ;;
        --to) TO="$2"; shift 2 ;;
        --task) TASK="$2"; shift 2 ;;
        --reason) REASON="$2"; shift 2 ;;
        *) shift ;;
      esac
    done

    REASON=$(json_escape "$REASON")

    # Emit handoff.initiated
    post_event "{\"type\":\"handoff.initiated\",\"sessionId\":\"$SID\",\"workflowId\":\"$WID\",\"correlationId\":\"$CID\",\"taskId\":\"$TASK\",\"payload\":{\"fromAgentId\":\"$FROM\",\"toAgentId\":\"$TO\",\"taskId\":\"$TASK\",\"reason\":\"$REASON\"}}"

    # Emit handoff.accepted
    post_event "{\"type\":\"handoff.accepted\",\"sessionId\":\"$SID\",\"workflowId\":\"$WID\",\"correlationId\":\"$CID\",\"taskId\":\"$TASK\",\"payload\":{\"fromAgentId\":\"$FROM\",\"toAgentId\":\"$TO\",\"taskId\":\"$TASK\"}}"

    # Emit task.reassigned
    post_event "{\"type\":\"task.reassigned\",\"sessionId\":\"$SID\",\"workflowId\":\"$WID\",\"correlationId\":\"$CID\",\"taskId\":\"$TASK\",\"payload\":{\"taskId\":\"$TASK\",\"fromAgentId\":\"$FROM\",\"toAgentId\":\"$TO\",\"reason\":\"$REASON\"}}"
    ;;

  status)
    AID="${1:-claude}"
    STATUS="${2:-idle}"
    shift 2 2>/dev/null || true
    SID="${OFFICE_SESSION_ID:-}"
    ACTIVITY=""

    while [[ $# -gt 0 ]]; do
      case "$1" in
        --activity) ACTIVITY="$2"; shift 2 ;;
        *) shift ;;
      esac
    done

    ACTIVITY_JSON=""
    if [ -n "$ACTIVITY" ]; then
      ACTIVITY=$(json_escape "$ACTIVITY")
      ACTIVITY_JSON=",\"displayActivity\":\"$ACTIVITY\""
    fi

    post_event "{\"type\":\"agent.status_changed\",\"sessionId\":\"$SID\",\"payload\":{\"id\":\"$AID\",\"status\":\"$STATUS\"$ACTIVITY_JSON}}"
    ;;

  agent-cleanup)
    # Archive all stale sub-agents (no events for 10+ minutes)
    OFFICE_URL="${OFFICE_URL:-http://localhost:3001}"
    STALE_MINUTES="${1:-10}"
    STALE_MS=$((STALE_MINUTES * 60 * 1000))
    NOW=$(date +%s%N | cut -c1-13)
    SID="${OFFICE_SESSION_ID:-}"

    # Fetch active agents, find stale sub-agents, archive them
    AGENTS=$(curl -s --max-time 2 "$OFFICE_URL/api/agents" 2>/dev/null)
    if [ -z "$AGENTS" ]; then
      echo "Cannot reach server at $OFFICE_URL" >&2
      exit 1
    fi

    ARCHIVED=$(echo "$AGENTS" | python3 -c "
import sys, json
d = json.load(sys.stdin)
now = $NOW
stale_ms = $STALE_MS
stale = []
for aid, a in d.get('active', {}).items():
    if a.get('kind') != 'sub':
        continue
    age = now - a.get('lastEventAt', now)
    if age > stale_ms:
        stale.append(aid)
for aid in stale:
    print(aid)
" 2>/dev/null)

    if [ -z "$ARCHIVED" ]; then
      echo "No stale sub-agents found (threshold: ${STALE_MINUTES}m)"
      exit 0
    fi

    COUNT=0
    for AID in $ARCHIVED; do
      post_event "{\"type\":\"agent.archived\",\"sessionId\":\"$SID\",\"payload\":{\"id\":\"$AID\",\"reason\":\"Stale agent cleanup (${STALE_MINUTES}m)\"}}"
      echo "Archived: $AID"
      COUNT=$((COUNT + 1))
    done
    echo "Cleaned up $COUNT stale sub-agent(s)"
    ;;

  *)
    echo "Usage: office-emit <command> [args]" >&2
    echo "Commands: session-start, session-end, task-created, task-completed," >&2
    echo "          agent-spawned, agent-archived, handoff, status, agent-cleanup" >&2
    exit 1
    ;;
esac
