# Agent Identity & State Model Fix — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Claude/Codex/Gemini persistent primary identities with correct rendering, and real spawned helpers appear as sub-agents.

**Architecture:** Four changes: (1) Skill + emit script treat codex/gemini as primary agents, not sub-agents. (2) Claude normalizer handles `SubagentStart`/`SubagentStop` hooks + hook registration wired end-to-end. (3) Primary agents transition to idle on archive instead of disappearing, with client-side guard against false archive transitions. (4) Time-gated couch behavior using server-side `lastEventAt` as idle timestamp source.

**Tech Stack:** TypeScript, Canvas rendering, Event projection

**Reviewed by:** Codex (2 blockers resolved, 6 warnings addressed, 2 notes incorporated)

---

## Current State → Desired State

| Aspect | Current | Desired |
|--------|---------|---------|
| Codex/Gemini kind | `sub` (parentId: claude) | `primary` (own desk) |
| Codex/Gemini sprite | Small sub-agent at random seat | Full-size primary at own workstation |
| Real sub-agents | Not emitted (no SubagentStart handling) | Spawned with unique IDs, rendered at seats |
| Primary archive | Removed from active, disappears | Transitions to idle, stays in office |
| Couch behavior | Immediate on any `idle` status | Time-gated: only after 60s of continuous idle |

## File Map

| File | Action | Purpose |
|------|--------|---------|
| `~/.claude/skills/agent-office/SKILL.md` | Modify | Spawn codex/gemini as `--kind primary` |
| `scripts/office-emit.sh` | Modify | Auto-detect `--kind primary` for known IDs (claude/codex/gemini) |
| `server/normalizers/claude.ts` | Modify | Handle `SubagentStart`/`SubagentStop` hooks |
| `.claude/settings.json` | Modify | Register `SubagentStart`/`SubagentStop` hook events |
| `server/projections/agent.ts` | Modify | Convert primary archive → idle transition (check `agent.id`, not `identity`) |
| `server/projections/engine.ts` | **Keep as-is** | Preserve existing `prevAgentSources` manual-sub guard (Codex BLOCKER #1) |
| `client/store/state.ts` | Modify | Guard against false archive transitions for primary agents; snapshot hydration for seats |
| `client/canvas/seats.ts` | Modify | Add idle timer using `lastEventAt`; snapshot seat reconciliation |
| `client/canvas/OfficeCanvas.tsx` | Modify | Periodic couch reconciliation in render loop |
| `server/normalizers/__tests__/claude.test.ts` | Modify | Add SubagentStart/SubagentStop tests |
| `server/projections/__tests__/agent.test.ts` | Create | Test primary-persist, manual-sub-preserve, sub-agent archive |

---

## Task 1: Codex/Gemini as Primary Agents

**Files:**
- Modify: `~/.claude/skills/agent-office/SKILL.md:82-89`
- Modify: `scripts/office-emit.sh:106-135`

### Changes

- [ ] **Step 1: Update SKILL.md to spawn codex/gemini as primary**

Change the skill's "During the Session" section. Replace the sub-agent spawn example with primary agent spawn:

```bash
# Spawn Codex/Gemini as primary agents (when dispatching work to them)
"$EMIT" agent-spawned codex --kind primary --name Codex --role "Code reviewer"
"$EMIT" agent-spawned gemini --kind primary --name Gemini --role "Design reviewer"
```

Remove the `--parent claude` flag. Remove the `agent-archived codex` example — primary agents don't get archived, they go idle.

Update the "Good moments" list to clarify:
```
- Delegating to Codex/Gemini (spawn as primary if not already active)
```

- [ ] **Step 2: Auto-detect primary kind in office-emit.sh** *(Codex WARNING #4)*

In `scripts/office-emit.sh`, in the `agent-spawned` case, after parsing flags, add auto-detection for known IDs:

```bash
# Auto-detect kind for known primary identities
if [ "$KIND" = "sub" ] && [ -z "$PARENT" ]; then
  case "$AID" in
    claude|codex|gemini) KIND="primary" ;;
  esac
fi
```

This prevents accidental sub-agent spawning when `--kind` is omitted for known agents.

- [ ] **Step 3: Verify renderer and TopBar already handle multiple primaries**

The renderer at `client/canvas/renderer.ts:199-202` iterates all `kind === 'primary'` agents and uses `getAgentRenderPosition` which falls back to `WORKSTATIONS[agentId]`. `WORKSTATIONS` already has entries for `claude`, `codex`, and `gemini` in `client/canvas/layout.ts:67-71`. No renderer changes needed.

TopBar already renders all active primary chips via `activeAgents.filter(a => a.kind === 'primary')` (TopBar.tsx:46-64). No TopBar changes needed. *(Codex WARNING #3 — stale assumption removed)*

- [ ] **Step 4: Test manually**

```bash
EMIT="$HOME/Documents/Claude_Workplace/Agent_Office/scripts/office-emit.sh"
"$EMIT" agent-spawned claude --kind primary --name Claude
"$EMIT" agent-spawned codex --name Codex --role "Code reviewer"   # auto-detects primary
"$EMIT" agent-spawned gemini --name Gemini --role "Researcher"    # auto-detects primary
```

Expected: All three render as full-size sprites at their respective desks. TopBar shows all three.

- [ ] **Step 5: Commit**

```bash
git add ~/.claude/skills/agent-office/SKILL.md scripts/office-emit.sh
git commit -m "fix: spawn codex/gemini as primary agents, not sub-agents"
```

---

## Task 2: Real Sub-Agent Rendering via SubagentStart Hook

**Files:**
- Modify: `server/normalizers/claude.ts`
- Modify: `.claude/settings.json` *(Codex BLOCKER #2)*
- Modify: `server/normalizers/__tests__/claude.test.ts`
- Modify: `client/store/state.ts` (snapshot hydration)

### Context

When Claude dispatches work via the `Agent` tool, Claude Code fires `SubagentStart` and `SubagentStop` hook events. The current Claude normalizer does NOT handle these — it only handles `SessionStart`, `PostToolUse`, `Notification`, and `SessionEnd`/`Stop`.

### Changes

- [ ] **Step 1: Register SubagentStart/SubagentStop hooks** *(Codex BLOCKER #2)*

Check `.claude/settings.json` for existing hook configuration. Add `SubagentStart` and `SubagentStop` to the hooks array alongside existing events. The hook script (`scripts/office-hook.sh`) already forwards any payload to `/ingest/claude` — it doesn't filter by event type, so only the settings registration is needed.

Match the existing format in `.claude/settings.json` (uses `{ matcher, hooks: [...] }` arrays):

```json
"SubagentStart": [
  {
    "matcher": "",
    "hooks": [
      { "type": "command", "command": "./scripts/office-hook.sh", "timeout": 2 }
    ]
  }
],
"SubagentStop": [
  {
    "matcher": "",
    "hooks": [
      { "type": "command", "command": "./scripts/office-hook.sh", "timeout": 2 }
    ]
  }
]
```

**Note**: The existing settings.json also lacks `SessionStart` — add it too for fresh-checkout completeness.

- [ ] **Step 2: Add SubagentStart handler to Claude normalizer**

In `server/normalizers/claude.ts`, after the existing `PostToolUse` handler, add:

```typescript
if (hookEvent === 'SubagentStart') {
  const subagentId = (payload.subagent_id as string) || `sub-${uuid().slice(0, 8)}`;
  events.push({
    eventId: uuid(),
    type: 'agent.spawned',
    timestamp: now,
    ingestedAt: now,
    source: 'claude',
    channel: 'activity',
    sourceEventId: `claude-subagent-${subagentId}-spawn`,
    sessionId,
    schemaVersion: 1,
    payload: {
      id: subagentId,
      name: `Claude sub-${subagentId.slice(-4)}`,
      kind: 'sub',
      parentId: 'claude',
    },
  });
}
```

- [ ] **Step 3: Add SubagentStop handler**

Note: SubagentStop may use `agent_id` instead of `subagent_id` in its payload — check both fields.

```typescript
if (hookEvent === 'SubagentStop') {
  const subagentId = (payload.subagent_id as string) || (payload.agent_id as string) || '';
  if (subagentId) {
    events.push({
      eventId: uuid(),
      type: 'agent.archived',
      timestamp: now,
      ingestedAt: now,
      source: 'claude',
      channel: 'activity',
      sourceEventId: `claude-subagent-${subagentId}-stop`,
      sessionId,
      schemaVersion: 1,
      payload: {
        id: subagentId,
        reason: 'Sub-agent completed',
      },
    });
  }
}
```

- [ ] **Step 4: Add unit tests for SubagentStart/SubagentStop** *(Codex WARNING #8)*

In `server/normalizers/__tests__/claude.test.ts`, add test cases:

```typescript
it('normalizes SubagentStart into agent.spawned (sub)', () => {
  const events = normalizer.normalize({
    hook_event_name: 'SubagentStart',
    session_id: 'sess-1',
    subagent_id: 'sub-abc123',
  });
  expect(events).toHaveLength(1);
  expect(events[0].type).toBe('agent.spawned');
  expect(events[0].payload).toMatchObject({
    id: 'sub-abc123',
    kind: 'sub',
    parentId: 'claude',
  });
});

it('normalizes SubagentStop into agent.archived', () => {
  const events = normalizer.normalize({
    hook_event_name: 'SubagentStop',
    session_id: 'sess-1',
    subagent_id: 'sub-abc123',
  });
  expect(events).toHaveLength(1);
  expect(events[0].type).toBe('agent.archived');
  expect(events[0].payload).toMatchObject({ id: 'sub-abc123' });
});
```

- [ ] **Step 5: Add snapshot seat hydration** *(Codex WARNING #5)*

In `client/store/state.ts`, in the `setFullState` handler (where snapshots are processed), after resetting seats, reconcile seat assignments for all active sub-agents:

```typescript
// After resetSeats() call in setFullState:
for (const agent of Object.values(snapshot.agents.active)) {
  if (agent.kind === 'sub') {
    assignSubAgentSeat(agent.id);
  }
  if (agent.kind === 'primary' && agent.status === 'idle') {
    reconcileIdlePrimary(agent.id, agent.status);
  }
}
```

- [ ] **Step 6: Test with manual curl AND verify hook delivery end-to-end** *(Codex NOTE #10)*

```bash
# Test normalizer directly
curl -s -X POST http://localhost:3001/ingest/claude \
  -H "Content-Type: application/json" \
  -d '{"hook_event_name":"SubagentStart","session_id":"sess-1","subagent_id":"sub-abc123"}'

# Verify in API
curl -s http://localhost:3001/api/agents | python3 -c "
import sys,json; d=json.load(sys.stdin)
subs = {k:v for k,v in d['active'].items() if v['kind']=='sub'}
print('Sub-agents:', list(subs.keys()))
"
```

Expected: Sub-agent `sub-abc123` appears in active agents and renders at a seat.

- [ ] **Step 7: Commit**

```bash
git add server/normalizers/claude.ts server/normalizers/__tests__/claude.test.ts .claude/settings.json client/store/state.ts
git commit -m "feat: handle SubagentStart/SubagentStop hooks + snapshot seat hydration"
```

---

## Task 3: Primary Agents Persist on Archive (Idle Instead of Disappear)

**Files:**
- Modify: `server/projections/agent.ts:52-69`
- **Keep**: `server/projections/engine.ts` — DO NOT remove `prevAgentSources` guard *(Codex BLOCKER #1)*
- Modify: `client/store/state.ts:121-129` *(Codex WARNING #6)*

### Design

When a primary identity agent (claude/codex/gemini) receives an `agent.archived` event, instead of moving to `archived`, transition to `idle` status. Only actual sub-agents get fully archived.

**Critical**: Keep the existing `prevAgentSources` manual-sub preservation in `engine.ts`. Primary archive-to-idle does NOT replace that need — manual sub-agents are still not recreated by hooks. *(Codex BLOCKER #1)*

Use exact `agent.id` check instead of `agent.identity` for the persistence guard. *(Codex NOTE #9)*

### Changes

- [ ] **Step 1: Modify agent projection to convert primary archive → idle**

In `server/projections/agent.ts`, in the `agent.archived` case, add a guard:

```typescript
case 'agent.archived': {
  const p = payload as unknown as AgentArchivedPayload;
  const agent = this.state.active[p.id];
  if (!agent) return false;

  // Primary identity agents (canonical desk holders) don't get archived — they go idle
  const PERSISTENT_AGENT_IDS = ['claude', 'codex', 'gemini'];
  if (agent.kind === 'primary' && PERSISTENT_AGENT_IDS.includes(agent.id)) {
    agent.status = 'idle';
    agent.displayActivity = undefined;
    agent.currentTaskId = undefined;
    agent.lastEventAt = timestamp;
    return true;
  }

  // Sub-agents and non-canonical primaries get fully archived
  const archived: ArchivedAgentState = {
    ...agent,
    archivedAt: timestamp,
    archiveReason: p.reason,
    lastEventAt: timestamp,
  };
  this.state.archived[p.id] = archived;
  delete this.state.active[p.id];
  if (agent.parentId && this.state.active[agent.parentId]) {
    const parent = this.state.active[agent.parentId];
    parent.childIds = parent.childIds.filter(id => id !== p.id);
  }
  return true;
}
```

- [ ] **Step 2: Guard client against false archive transitions** *(Codex WARNING #6)*

In `client/store/state.ts`, in the `agent.archived` event detection block, check that the agent actually left the active projection before creating an archive transition:

```typescript
// Detect archive events
if (m.event.type === 'agent.archived') {
  const agentId = (m.event.payload as { id: string }).id;
  const postEventAgents = m.projections.agents || agents;
  // Only create archive transition if agent was actually removed from active
  // (primary agents convert archive → idle, staying in active)
  if (!postEventAgents.active[agentId]) {
    const existingAgent = agents.active[agentId];
    if (existingAgent) {
      newTransitions[agentId] = { type: 'archive', startTime: now, agentSnapshot: existingAgent };
    }
    releaseSeat(agentId);
  }
}
```

- [ ] **Step 3: Add unit tests** *(Codex WARNING #8)*

Create `server/projections/__tests__/agent.test.ts` (AgentProjectionHandler has no tests yet):

```typescript
it('converts primary agent archive to idle instead of removing', () => {
  // spawn primary claude
  handler.apply(makeEvent('agent.spawned', { id: 'claude', name: 'Claude', kind: 'primary' }));
  // archive it
  handler.apply(makeEvent('agent.archived', { id: 'claude', reason: 'Session ended' }));
  const state = handler.getState();
  expect(state.active['claude']).toBeDefined();
  expect(state.active['claude'].status).toBe('idle');
  expect(state.archived['claude']).toBeUndefined();
});

it('fully archives sub-agents', () => {
  handler.apply(makeEvent('agent.spawned', { id: 'sub-123', name: 'helper', kind: 'sub', parentId: 'claude' }));
  handler.apply(makeEvent('agent.archived', { id: 'sub-123', reason: 'done' }));
  const state = handler.getState();
  expect(state.active['sub-123']).toBeUndefined();
  expect(state.archived['sub-123']).toBeDefined();
});
```

Also add a regression test for engine-level manual-sub preservation (in a separate `engine.test.ts` or same file with engine import):

```typescript
it('session reset preserves manual sub-agents but archives hook sub-agents', () => {
  // Setup: primary claude + manual sub + hook sub
  // Session reset should: idle-ize claude, keep manual sub, archive hook sub
  // This is a regression test for the prevAgentSources guard
});
```

- [ ] **Step 4: Test manually**

```bash
EMIT="$HOME/Documents/Claude_Workplace/Agent_Office/scripts/office-emit.sh"
"$EMIT" agent-spawned codex --kind primary --name Codex
"$EMIT" agent-archived codex --reason "CLI finished"

curl -s http://localhost:3001/api/agents | python3 -c "
import sys,json; d=json.load(sys.stdin)
print('Active:', list(d['active'].keys()))
print('Archived:', list(d['archived'].keys()))
print('Status:', d['active'].get('codex',{}).get('status','MISSING'))
"
```

Expected: `Active: ['codex']`, `Archived: []`, `Status: idle`. Codex stays at desk.

- [ ] **Step 5: Commit**

```bash
git add server/projections/agent.ts client/store/state.ts server/projections/__tests__/
git commit -m "fix: primary agents persist on archive — transition to idle, keep manual-sub guard"
```

---

## Task 4: Time-Gated Couch Behavior for Idle Primaries

**Files:**
- Modify: `client/canvas/seats.ts:105-115`
- Modify: `client/canvas/OfficeCanvas.tsx`

### Design

Currently `reconcileIdlePrimary` moves a primary agent to the sofa immediately when status becomes `idle`. This should only happen after a sustained idle period (60 seconds).

Use `lastEventAt` from `AgentState` as the idle-start timestamp instead of client-local `Date.now()`, so reconnects/snapshots correctly reflect how long the agent has been idle. *(Codex WARNING #7)*

### Changes

- [ ] **Step 1: Update reconcileIdlePrimary to accept lastEventAt and use threshold**

In `client/canvas/seats.ts`:

```typescript
const IDLE_COUCH_THRESHOLD_MS = 60_000; // 60 seconds before moving to couch

/** Reconcile primary agent idle ↔ working transitions */
export function reconcileIdlePrimary(agentId: string, status: AgentStatus, lastEventAt?: number): void {
  const heldSofa = seats.find(s => s.occupantId === agentId && s.type === 'sofa');

  if (status === 'idle') {
    // Only move to sofa after sustained idle period
    const idleDuration = lastEventAt ? (Date.now() - lastEventAt) : 0;
    if (!heldSofa && idleDuration >= IDLE_COUCH_THRESHOLD_MS) {
      const freeSofa = seats.find(s => s.type === 'sofa' && !s.occupantId);
      if (freeSofa) freeSofa.occupantId = agentId;
    }
  } else {
    if (heldSofa) {
      heldSofa.occupantId = null;
    }
  }
}
```

- [ ] **Step 2: Update callers to pass lastEventAt**

In `client/store/state.ts`, where `reconcileIdlePrimary` is called:

```typescript
if (agent && agent.kind === 'primary') {
  reconcileIdlePrimary(payload.id, payload.status, agent.lastEventAt);
}
```

In snapshot hydration (from Task 2 Step 5):

```typescript
if (agent.kind === 'primary' && agent.status === 'idle') {
  reconcileIdlePrimary(agent.id, agent.status, agent.lastEventAt);
}
```

- [ ] **Step 3: Trigger periodic reconciliation in render loop**

In `client/canvas/OfficeCanvas.tsx`, in the render frame callback, check idle primaries each frame:

```typescript
// Periodic idle reconciliation (check couch threshold each frame)
for (const agent of Object.values(state.agents.active)) {
  if (agent.kind === 'primary' && agent.status === 'idle') {
    reconcileIdlePrimary(agent.id, agent.status, agent.lastEventAt);
  }
}
```

- [ ] **Step 4: Update resetSeats (no separate idleSinceMap needed)**

No additional reset needed — the threshold is computed from server-side `lastEventAt`, not client state.

- [ ] **Step 5: Test manually**

Set agent to idle, wait < 60s → should stay at desk. Wait > 60s → should move to couch. Set to typing → should return to desk immediately.

- [ ] **Step 6: Commit**

```bash
git add client/canvas/seats.ts client/store/state.ts client/canvas/OfficeCanvas.tsx
git commit -m "fix: time-gated couch behavior — use lastEventAt, 60s threshold"
```

---

## Verification Checklist

After all 4 tasks:

- [ ] Spawn claude, codex, gemini as primaries → all render at own desks with full-size sprites
- [ ] Archive codex → stays in office as idle, doesn't disappear
- [ ] Spawn real sub-agent via SubagentStart hook → small sprite appears at random seat with parent link
- [ ] Sub-agent SubagentStop → sub-agent fades out and seat released
- [ ] Session reset → primaries go idle, manual sub-agents preserved, hook sub-agents archived
- [ ] Claude idle for < 60s → stays at desk
- [ ] Claude idle for > 60s → moves to couch
- [ ] Claude status change to typing → returns to desk immediately
- [ ] TopBar shows all active primary agents
- [ ] Page refresh/reconnect → sub-agents re-seated, idle primaries on couch if applicable
- [ ] `npx vitest run` — all tests pass (including new SubagentStart/Stop and primary-persist tests)
- [ ] `npx tsc --noEmit` — no type errors
