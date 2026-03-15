# Phase 6 — Live Workflow Companion Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Push Agent Office from "good simulated agent workspace" to "live workflow companion for real Claude / Codex / Gemini collaboration" — usable while agents are actually working.

**Architecture:** Two-channel event emission (automatic activity via Claude Code hooks + intentional workflow via `office-emit.sh` helper). New SessionProjection tracks live/demo/idle mode. `channel` field on CanonicalEvent separates activity noise from semantic workflow events.

**Tech Stack:** TypeScript (server + client), Express, WebSocket (ws), Zustand, React, Vite, Bash (hook scripts)

---

## File Structure

### New Files

| File | Responsibility |
|------|---------------|
| `server/projections/session.ts` | SessionProjectionHandler — tracks session mode, freshness, active sources |
| `scripts/office-hook.sh` | Claude Code hook script — POSTs to `/ingest/claude` on hook events |
| `scripts/office-emit.sh` | Workflow helper — compound event emitter for semantic milestones |
| `.claude/hooks.json` | Hook registration wiring for this project |
| `client/utils/events.ts` | Shared event utilities — agent resolution, identity mapping, channel helpers |
| `client/utils/time.ts` | Time formatting — relative time, freshness, time-in-status |
| `server/projections/__tests__/session.test.ts` | Unit tests for SessionProjectionHandler |
| `server/normalizers/__tests__/claude.test.ts` | Normalizer tests against hook payload fixtures |
| `server/normalizers/__tests__/fixtures/` | Real Claude Code hook payload JSON fixtures |
| `vitest.config.ts` | Vitest test runner configuration |

### Modified Files

| File | Changes |
|------|---------|
| `shared/types.ts` | Add `channel` to CanonicalEvent, add `SessionState`, update `FullStateSnapshot` + `WsBroadcastMessage` |
| `server/events/types.ts` | Re-export new types |
| `server/projections/engine.ts` | Add SessionProjectionHandler, include in `getFullState()`, `apply()`, `reset()` |
| `server/broadcast/websocket.ts` | Add 30s ping heartbeat, include session state in snapshots |
| `server/normalizers/claude.ts` | Set `channel: 'activity'` on all emitted events |
| `server/routes/ingest.ts` | Set `channel: 'workflow'` on manual events, `channel: 'workflow'` on simulate events |
| `server/simulation/engine.ts` | Guard `reset()` when live events exist (demo/live mutex) |
| `server/index.ts` | Wire SessionProjection into broadcaster's `getFullState` |
| `client/store/state.ts` | Add `session` to store, event coalescing (100ms batch), tighter cap (200) |
| `client/store/connection.ts` | Handle ping/pong messages, derive freshness |
| `client/components/TopBar.tsx` | Live mode indicator, session context, demo/live mutex |
| `client/components/EventLog.tsx` | Selection-aware gray-out, Workflow/Activity toggle, filter indicator |
| `client/components/AgentDetail.tsx` | Active task hero, time-in-status, handoff summary, freshness |
| `client/components/TaskBoard.tsx` | Assignee avatar, handoff chain badge, time-in-status, active accent |
| `client/App.tsx` | Adjust panel flex ratios (TaskBoard > EventLog) |
| `client/styles.css` | New styles for live indicator, gray-out, avatars, accents |
| `package.json` | Add `vitest` for testing |

---

## Chunk 1: Pre-M1 — Schema & Projection Foundation

### Task 1: Add test infrastructure

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`

- [ ] **Step 1: Install vitest**

```bash
cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npm install -D vitest
```

- [ ] **Step 2: Create vitest config**

Create `vitest.config.ts`:

```typescript
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'url';
import { resolve, dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
  },
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'shared'),
    },
  },
});
```

> Note: `__dirname` is not available in ESM (`"type": "module"`). The `fileURLToPath` polyfill is required.

- [ ] **Step 3: Add test script to package.json**

In `package.json`, add to `"scripts"`:

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 4: Verify vitest works**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx vitest run`
Expected: no tests found, exits cleanly (exit 0)

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json vitest.config.ts
git commit -m "chore: add vitest test infrastructure for Phase 6"
```

---

### Task 2: Add `channel` field and `SessionState` to shared types

**Files:**
- Modify: `shared/types.ts`
- Modify: `server/events/types.ts`

- [ ] **Step 1: Add `channel` to CanonicalEvent**

In `shared/types.ts`, after line 16 (`export type WorkflowStatus = ...`), add:

```typescript
export type EventChannel = 'activity' | 'workflow';
```

In the `CanonicalEvent` interface (line 18-32), add after `payload`:

```typescript
  channel?: EventChannel;
```

- [ ] **Step 2: Add SessionState interface**

In `shared/types.ts`, after `TimelineProjection` (line 183-185), add:

```typescript
export interface SessionState {
  sessionId: string | null;
  mode: 'live' | 'demo' | 'idle';
  lastActivityEventAt: number | null;
  lastWorkflowEventAt: number | null;
  activeAgentSources: Record<string, EventSource>;
  startedAt: number | null;
}
```

- [ ] **Step 3: Update FullStateSnapshot to include session**

In `shared/types.ts`, modify `FullStateSnapshot` (line 199-205) to add:

```typescript
export interface FullStateSnapshot {
  snapshotVersion: number;
  agents: AgentProjection;
  tasks: TaskProjection;
  workflows: WorkflowProjection;
  timeline: CanonicalEvent[];
  session: SessionState;
}
```

- [ ] **Step 4: Update WsBroadcastMessage to include session**

In `shared/types.ts`, modify `WsBroadcastMessage` (line 189-197) to add:

```typescript
export interface WsBroadcastMessage {
  snapshotVersion: number;
  event: CanonicalEvent;
  projections: {
    agents?: AgentProjection;
    tasks?: TaskProjection;
    workflows?: WorkflowProjection;
  };
  session?: SessionState;
}
```

- [ ] **Step 5: Re-export new types from server events/types.ts**

In `server/events/types.ts`, add `EventChannel` and `SessionState` to the existing re-export list. Do NOT re-add `EventSource` (it is already exported). Add only these two new types:

```typescript
export type {
  // ... all existing exports stay unchanged ...
  EventChannel,
  SessionState,
} from '../../shared/types.js';
```

- [ ] **Step 6: Typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: Errors in files that reference `FullStateSnapshot` without `session` — this is expected and will be fixed in subsequent tasks.

- [ ] **Step 7: Commit**

```bash
git add shared/types.ts server/events/types.ts
git commit -m "feat: add channel field and SessionState to shared types"
```

---

### Task 3: Create SessionProjectionHandler

**Files:**
- Create: `server/projections/session.ts`
- Create: `server/projections/__tests__/session.test.ts`

- [ ] **Step 1: Write the failing test**

Create `server/projections/__tests__/session.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { SessionProjectionHandler } from '../session.js';
import type { CanonicalEvent } from '../../../shared/types.js';

function makeEvent(overrides: Partial<CanonicalEvent>): CanonicalEvent {
  return {
    eventId: `test-${Date.now()}-${Math.random()}`,
    type: 'agent.spawned',
    timestamp: Date.now(),
    ingestedAt: Date.now(),
    source: 'claude',
    schemaVersion: 1,
    payload: { id: 'claude', name: 'Claude', kind: 'primary' },
    ...overrides,
  };
}

describe('SessionProjectionHandler', () => {
  let handler: SessionProjectionHandler;

  beforeEach(() => {
    handler = new SessionProjectionHandler();
  });

  it('starts in idle mode', () => {
    const state = handler.getState();
    expect(state.mode).toBe('idle');
    expect(state.sessionId).toBeNull();
  });

  it('transitions to live mode on claude source event with sessionId', () => {
    handler.apply(makeEvent({
      source: 'claude',
      sessionId: 'session-1',
      channel: 'activity',
    }));
    const state = handler.getState();
    expect(state.mode).toBe('live');
    expect(state.sessionId).toBe('session-1');
    expect(state.lastActivityEventAt).not.toBeNull();
  });

  it('transitions to demo mode on simulate source event', () => {
    handler.apply(makeEvent({
      source: 'simulate',
      channel: 'workflow',
    }));
    const state = handler.getState();
    expect(state.mode).toBe('demo');
  });

  it('tracks workflow channel timestamps separately', () => {
    handler.apply(makeEvent({
      source: 'manual',
      channel: 'workflow',
      sessionId: 'session-1',
    }));
    const state = handler.getState();
    expect(state.mode).toBe('live');
    expect(state.lastWorkflowEventAt).not.toBeNull();
  });

  it('detects session change and resets', () => {
    handler.apply(makeEvent({ source: 'claude', sessionId: 'session-1', channel: 'activity' }));
    expect(handler.getState().sessionId).toBe('session-1');

    const needsReset = handler.apply(makeEvent({
      source: 'claude',
      sessionId: 'session-2',
      type: 'agent.spawned',
      channel: 'activity',
    }));
    expect(needsReset).toBe(true);
    expect(handler.getState().sessionId).toBe('session-2');
  });

  it('tracks active agent sources', () => {
    handler.apply(makeEvent({
      source: 'claude',
      sessionId: 'session-1',
      type: 'agent.spawned',
      channel: 'activity',
      payload: { id: 'claude', name: 'Claude', kind: 'primary' },
    }));
    const state = handler.getState();
    expect(state.activeAgentSources['claude']).toBe('claude');
  });

  it('returns idle after reset', () => {
    handler.apply(makeEvent({ source: 'claude', sessionId: 'session-1', channel: 'activity' }));
    handler.reset();
    expect(handler.getState().mode).toBe('idle');
  });

  it('hasLiveEvents returns true when live events exist', () => {
    handler.apply(makeEvent({ source: 'claude', sessionId: 'session-1', channel: 'activity' }));
    expect(handler.hasLiveEvents()).toBe(true);
  });

  it('hasLiveEvents returns false for demo-only', () => {
    handler.apply(makeEvent({ source: 'simulate', channel: 'workflow' }));
    expect(handler.hasLiveEvents()).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx vitest run server/projections/__tests__/session.test.ts`
Expected: FAIL — cannot find module `../session.js`

- [ ] **Step 3: Implement SessionProjectionHandler**

Create `server/projections/session.ts`:

```typescript
import type { CanonicalEvent, SessionState, EventSource } from '../../shared/types.js';

const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

export class SessionProjectionHandler {
  private state: SessionState = {
    sessionId: null,
    mode: 'idle',
    lastActivityEventAt: null,
    lastWorkflowEventAt: null,
    activeAgentSources: {},
    startedAt: null,
  };

  /**
   * Apply an event. Returns true if a session reset was triggered
   * (caller should archive old session state in other projections).
   */
  apply(event: CanonicalEvent): boolean {
    let sessionReset = false;

    // Detect session change: new sessionId from claude source
    if (event.source === 'claude' && event.sessionId && event.sessionId !== this.state.sessionId) {
      if (this.state.sessionId !== null) {
        // Session changed — signal reset needed
        sessionReset = true;
      }
      this.state.sessionId = event.sessionId;
      this.state.startedAt = event.timestamp;
      this.state.activeAgentSources = {};
    }

    // Track session from manual source too
    if (event.source === 'manual' && event.sessionId && this.state.sessionId === null) {
      this.state.sessionId = event.sessionId;
      this.state.startedAt = event.timestamp;
    }

    // Update channel timestamps
    if (event.channel === 'activity') {
      this.state.lastActivityEventAt = event.timestamp;
    } else if (event.channel === 'workflow') {
      this.state.lastWorkflowEventAt = event.timestamp;
    }

    // Track agent sources on spawn
    if (event.type === 'agent.spawned') {
      const agentId = (event.payload as { id: string }).id;
      this.state.activeAgentSources[agentId] = event.source;
    }

    // Remove agent source on archive
    if (event.type === 'agent.archived') {
      const agentId = (event.payload as { id: string }).id;
      delete this.state.activeAgentSources[agentId];
    }

    // Derive mode
    this.state.mode = this.deriveMode(event);

    return sessionReset;
  }

  private deriveMode(latestEvent: CanonicalEvent): 'live' | 'demo' | 'idle' {
    const now = Date.now();

    // Check idle timeout: if both channel timestamps are older than IDLE_TIMEOUT_MS, go idle
    const lastActivity = this.state.lastActivityEventAt || 0;
    const lastWorkflow = this.state.lastWorkflowEventAt || 0;
    const mostRecent = Math.max(lastActivity, lastWorkflow);
    if (mostRecent > 0 && (now - mostRecent) > IDLE_TIMEOUT_MS) {
      return 'idle';
    }

    const hasLive = this.state.lastActivityEventAt !== null || (
      this.state.lastWorkflowEventAt !== null &&
      latestEvent.source !== 'simulate'
    );

    if (hasLive && this.state.sessionId !== null) {
      return 'live';
    }

    const hasDemoOnly = latestEvent.source === 'simulate' || (
      this.state.lastActivityEventAt === null &&
      this.state.lastWorkflowEventAt === null &&
      Object.values(this.state.activeAgentSources).some(s => s === 'simulate')
    );

    if (hasDemoOnly) {
      return 'demo';
    }

    return this.state.mode === 'idle' ? 'idle' : this.state.mode;
  }

  hasLiveEvents(): boolean {
    // Live events = events from non-simulate sources
    const sources = Object.values(this.state.activeAgentSources);
    const hasNonSimulateAgent = sources.some(s => s !== 'simulate');
    return hasNonSimulateAgent || this.state.lastActivityEventAt !== null;
  }

  getState(): SessionState {
    return { ...this.state, activeAgentSources: { ...this.state.activeAgentSources } };
  }

  reset(): void {
    this.state = {
      sessionId: null,
      mode: 'idle',
      lastActivityEventAt: null,
      lastWorkflowEventAt: null,
      activeAgentSources: {},
      startedAt: null,
    };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx vitest run server/projections/__tests__/session.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add server/projections/session.ts server/projections/__tests__/session.test.ts
git commit -m "feat: add SessionProjectionHandler with tests"
```

---

### Task 4: Register SessionProjection in engine and wire to broadcaster

**Files:**
- Modify: `server/projections/engine.ts`
- Modify: `server/broadcast/websocket.ts`
- Modify: `server/index.ts`

- [ ] **Step 1: Add SessionProjectionHandler to ProjectionEngine**

In `server/projections/engine.ts`, add import and handler:

```typescript
import type { CanonicalEvent, AgentProjection, TaskProjection, WorkflowProjection, TimelineProjection, SessionState } from '../../shared/types.js';
import { AgentProjectionHandler } from './agent.js';
import { TaskProjectionHandler } from './task.js';
import { WorkflowProjectionHandler } from './workflow.js';
import { TimelineProjectionHandler } from './timeline.js';
import { SessionProjectionHandler } from './session.js';

export interface ProjectionResult {
  affected: {
    agents: boolean;
    tasks: boolean;
    workflows: boolean;
  };
  projections: {
    agents?: AgentProjection;
    tasks?: TaskProjection;
    workflows?: WorkflowProjection;
  };
  session?: SessionState;
  sessionReset?: boolean;
}

export class ProjectionEngine {
  readonly agents = new AgentProjectionHandler();
  readonly tasks = new TaskProjectionHandler();
  readonly workflows = new WorkflowProjectionHandler();
  readonly timeline = new TimelineProjectionHandler();
  readonly session = new SessionProjectionHandler();

  apply(event: CanonicalEvent): ProjectionResult {
    const sessionReset = this.session.apply(event);

    // If session reset was triggered, archive old state then re-apply
    // the triggering event so the new sessionId is preserved
    if (sessionReset) {
      this.archiveCurrentSession(event);
    }

    const agentsAffected = this.agents.apply(event);
    const tasksAffected = this.tasks.apply(event);
    const workflowsAffected = this.workflows.apply(event);
    this.timeline.apply(event);

    const result: ProjectionResult = {
      affected: { agents: agentsAffected, tasks: tasksAffected, workflows: workflowsAffected },
      projections: {},
      session: this.session.getState(),
      sessionReset,
    };

    if (agentsAffected) result.projections.agents = this.agents.getState();
    if (tasksAffected) result.projections.tasks = this.tasks.getState();
    if (workflowsAffected) result.projections.workflows = this.workflows.getState();

    return result;
  }

  getFullState() {
    return {
      agents: this.agents.getState(),
      tasks: this.tasks.getState(),
      workflows: this.workflows.getState(),
      timeline: this.timeline.getState().events,
      session: this.session.getState(),
    };
  }

  reset(): void {
    this.agents.reset();
    this.tasks.reset();
    this.workflows.reset();
    this.timeline.reset();
    this.session.reset();
  }

  hasLiveEvents(): boolean {
    return this.session.hasLiveEvents();
  }

  private archiveCurrentSession(triggeringEvent: CanonicalEvent): void {
    // Archive all active agents from old session
    const activeAgents = this.agents.getState().active;
    for (const agentId of Object.keys(activeAgents)) {
      this.agents.apply({
        eventId: `session-reset-archive-${agentId}`,
        type: 'agent.archived',
        timestamp: Date.now(),
        ingestedAt: Date.now(),
        source: 'claude',
        schemaVersion: 1,
        payload: { id: agentId, reason: 'Session reset' },
      });
    }

    // Mark active workflows as completed
    const workflows = this.workflows.getState().workflows;
    for (const [wfId, wf] of Object.entries(workflows)) {
      if (wf.status === 'active') {
        this.workflows.apply({
          eventId: `session-reset-wf-${wfId}`,
          type: 'workflow.completed',
          timestamp: Date.now(),
          ingestedAt: Date.now(),
          source: 'claude',
          schemaVersion: 1,
          payload: { id: wfId },
        });
      }
    }

    // Clear timeline
    this.timeline.reset();

    // Reset session then re-apply the triggering event
    // so the new sessionId/mode are immediately correct
    this.session.reset();
    this.session.apply(triggeringEvent);
  }
}
```

- [ ] **Step 2: Add heartbeat to WsBroadcaster**

In `server/broadcast/websocket.ts`, add ping interval and include session in snapshots/broadcasts:

```typescript
import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import type { CanonicalEvent, WsBroadcastMessage, FullStateSnapshot, SessionState } from '../../shared/types.js';
import type { ProjectionResult } from '../projections/engine.js';

const PING_INTERVAL_MS = 30_000;

export class WsBroadcaster {
  private wss: WebSocketServer;
  private snapshotVersion = 0;
  private getFullState: () => Omit<FullStateSnapshot, 'snapshotVersion'>;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  constructor(server: Server, getFullState: () => Omit<FullStateSnapshot, 'snapshotVersion'>) {
    this.getFullState = getFullState;
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws) => {
      console.log('WebSocket client connected');
      const snapshot: FullStateSnapshot = {
        snapshotVersion: this.snapshotVersion,
        ...this.getFullState(),
      };
      ws.send(JSON.stringify({ type: 'snapshot', data: snapshot }));

      ws.on('close', () => {
        console.log('WebSocket client disconnected');
      });

      // Respond to client pongs (ws library handles ping/pong at protocol level)
      ws.on('pong', () => {
        // Connection is alive
      });
    });

    // Server-side ping every 30s
    this.pingTimer = setInterval(() => {
      this.wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.ping();
        }
      });
    }, PING_INTERVAL_MS);
  }

  broadcast(event: CanonicalEvent, projectionResult: ProjectionResult): void {
    // If session reset, send full snapshot instead of incremental
    // (broadcastSnapshot handles its own version increment)
    if (projectionResult.sessionReset) {
      this.broadcastSnapshot();
      return;
    }

    this.snapshotVersion++;
    const message: WsBroadcastMessage = {
      snapshotVersion: this.snapshotVersion,
      event,
      projections: projectionResult.projections,
      session: projectionResult.session,
    };

    const data = JSON.stringify({ type: 'event', data: message });
    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  }

  getSnapshotVersion(): number {
    return this.snapshotVersion;
  }

  broadcastSnapshot(): void {
    this.snapshotVersion++;
    const snapshot: FullStateSnapshot = {
      snapshotVersion: this.snapshotVersion,
      ...this.getFullState(),
    };
    const data = JSON.stringify({ type: 'snapshot', data: snapshot });
    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  }

  resetVersion(): void {
    this.snapshotVersion = 0;
  }

  destroy(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}
```

- [ ] **Step 3: Wire broadcaster cleanup in server/index.ts**

In `server/index.ts`, add a process shutdown hook to clean up the ping interval:

```typescript
const shutdown = () => { broadcaster.destroy(); server.close(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
```

- [ ] **Step 4: Typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: PASS (or only client-side errors from FullStateSnapshot changes — those are addressed in Task 7)

- [ ] **Step 5: Commit**

```bash
git add server/projections/engine.ts server/broadcast/websocket.ts server/index.ts
git commit -m "feat: wire SessionProjection into engine and broadcaster with heartbeat"
```

---

### Task 5: Set channel field on all event sources

**Files:**
- Modify: `server/normalizers/claude.ts`
- Modify: `server/routes/ingest.ts`
- Modify: `server/simulation/engine.ts`

- [ ] **Step 1: Set `channel: 'activity'` in Claude normalizer**

In `server/normalizers/claude.ts`, add `channel: 'activity' as const` to every event object in the `normalize` method. For each of the 4 event push blocks (SessionStart, PostToolUse, Notification, SessionEnd), add the field. Example for the SessionStart block (after `source: 'claude'`):

```typescript
        channel: 'activity',
```

Add this field to all 4 event objects in the file.

- [ ] **Step 2: Set `channel: 'workflow'` on manual and simulate ingest routes**

In `server/routes/ingest.ts`, in the `/ingest/manual` handler, add after `source: 'manual'` (line 45):

```typescript
      channel: 'workflow',
```

In the `/ingest/simulate` handler, add after `source: 'simulate'` (line 70):

```typescript
      channel: 'workflow',
```

- [ ] **Step 3: Set `channel: 'workflow'` in SimulationEngine**

In `server/simulation/engine.ts`, in the `injectCurrent` method, add to the event object (line 138-148), after `source: 'simulate'`:

```typescript
      channel: 'workflow',
```

- [ ] **Step 4: Guard demo reset when live events exist**

In `server/simulation/engine.ts`, modify the `reset()` method to check for live events. The engine needs access to projections' `hasLiveEvents()`. Since `this.projections` is already a field, add the guard:

```typescript
  reset(): { success: boolean; reason?: string } {
    if (this.projections.hasLiveEvents()) {
      return { success: false, reason: 'Demo unavailable during live session' };
    }
    this.stop();
    this.currentIndex = 0;
    this.pausedAt = 0;
    this.pausedDuration = 0;
    this.projections.reset();
    this.store.clear();
    this.validator.clearDedupeSet();
    this.broadcaster.resetVersion();
    this.broadcaster.broadcastSnapshot();
    return { success: true };
  }
```

Also update the `start()` method to check similarly:

```typescript
  start(scenarioName?: string): { name: string; totalEvents: number } | { error: string } {
    if (this.projections.hasLiveEvents()) {
      return { error: 'Demo unavailable during live session' };
    }
    if (this.running) this.stop();
    this.reset();
    // ... rest unchanged
  }
```

- [ ] **Step 5: Update api route to handle reset response**

In the API route file that calls `simulation.reset()`, check the return value and return appropriate HTTP response. Find `server/routes/api.ts` and update the reset handler.

- [ ] **Step 6: Typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: Type errors in `server/routes/api.ts` (because `reset()` now returns `{ success: boolean }` instead of `void`, and `start()` returns a union type). These are expected and fixed in Task 12. Client-side `FullStateSnapshot` errors may also appear (fixed in Task 7).

- [ ] **Step 7: Commit**

```bash
git add server/normalizers/claude.ts server/routes/ingest.ts server/simulation/engine.ts
git commit -m "feat: set channel field on all event sources, guard demo reset during live"
```

---

### Task 6: Claude normalizer fixture tests

**Files:**
- Create: `server/normalizers/__tests__/fixtures/session-start.json`
- Create: `server/normalizers/__tests__/fixtures/post-tool-use.json`
- Create: `server/normalizers/__tests__/fixtures/notification.json`
- Create: `server/normalizers/__tests__/fixtures/session-end.json`
- Create: `server/normalizers/__tests__/claude.test.ts`

- [ ] **Step 1: Create fixture files**

Create `server/normalizers/__tests__/fixtures/session-start.json`:

```json
{
  "event": "SessionStart",
  "session_id": "abc-123-session",
  "type": "SessionStart"
}
```

Create `server/normalizers/__tests__/fixtures/post-tool-use.json`:

```json
{
  "event": "PostToolUse",
  "session_id": "abc-123-session",
  "tool_name": "Read",
  "type": "PostToolUse"
}
```

Create `server/normalizers/__tests__/fixtures/notification.json`:

```json
{
  "event": "Notification",
  "session_id": "abc-123-session",
  "message": "Waiting for user input",
  "type": "Notification"
}
```

Create `server/normalizers/__tests__/fixtures/session-end.json`:

```json
{
  "event": "SessionEnd",
  "session_id": "abc-123-session",
  "type": "SessionEnd"
}
```

- [ ] **Step 2: Write normalizer tests**

Create `server/normalizers/__tests__/claude.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { ClaudeNormalizer } from '../claude.js';
import sessionStart from './fixtures/session-start.json';
import postToolUse from './fixtures/post-tool-use.json';
import notification from './fixtures/notification.json';
import sessionEnd from './fixtures/session-end.json';

describe('ClaudeNormalizer', () => {
  const normalizer = new ClaudeNormalizer();

  it('normalizes SessionStart to agent.spawned with activity channel', () => {
    const events = normalizer.normalize(sessionStart);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.spawned');
    expect(events[0].source).toBe('claude');
    expect(events[0].channel).toBe('activity');
    expect(events[0].sessionId).toBe('abc-123-session');
    expect(events[0].payload).toEqual({ id: 'claude', name: 'Claude', kind: 'primary' });
  });

  it('normalizes PostToolUse to agent.status_changed with correct status', () => {
    const events = normalizer.normalize(postToolUse);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.status_changed');
    expect(events[0].channel).toBe('activity');
    expect(events[0].payload).toMatchObject({ id: 'claude', status: 'reading' });
  });

  it('normalizes Notification to agent.status_changed waiting', () => {
    const events = normalizer.normalize(notification);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.status_changed');
    expect(events[0].channel).toBe('activity');
    expect(events[0].payload).toMatchObject({ id: 'claude', status: 'waiting' });
  });

  it('normalizes SessionEnd to agent.archived with activity channel', () => {
    const events = normalizer.normalize(sessionEnd);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.archived');
    expect(events[0].channel).toBe('activity');
    expect(events[0].payload).toMatchObject({ id: 'claude', reason: 'Session ended' });
  });

  it('returns empty array for unknown payloads', () => {
    const events = normalizer.normalize({ unknown: true });
    expect(events).toHaveLength(0);
  });

  it('maps Write tool to typing status', () => {
    const events = normalizer.normalize({ ...postToolUse, tool_name: 'Write' });
    expect(events[0].payload).toMatchObject({ status: 'typing' });
  });

  it('maps Grep tool to reading status', () => {
    const events = normalizer.normalize({ ...postToolUse, tool_name: 'Grep' });
    expect(events[0].payload).toMatchObject({ status: 'reading' });
  });
});
```

- [ ] **Step 3: Run tests**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx vitest run server/normalizers/__tests__/claude.test.ts`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add server/normalizers/__tests__/
git commit -m "test: add Claude normalizer tests with hook payload fixtures"
```

---

### Task 7: Update client store for session state

**Files:**
- Modify: `client/store/state.ts`

- [ ] **Step 1: Add session to store interface and initial state**

In `client/store/state.ts`, add `SessionState` to imports:

```typescript
import type {
  AgentProjection,
  AgentState,
  AgentStatus,
  TaskProjection,
  WorkflowProjection,
  CanonicalEvent,
  WsBroadcastMessage,
  FullStateSnapshot,
  SessionState,
} from '@shared/types';
```

Add to `OfficeStore` interface:

```typescript
  session: SessionState;
```

Add initial state in the `create` call:

```typescript
  session: {
    sessionId: null,
    mode: 'idle',
    lastActivityEventAt: null,
    lastWorkflowEventAt: null,
    activeAgentSources: {},
    startedAt: null,
  },
```

- [ ] **Step 2: Update applyEvent to include session state**

In the `applyEvent` method, update the `set()` call to include session:

After the existing set properties, add:

```typescript
      ...(msg.session && { session: msg.session }),
```

- [ ] **Step 3: Update setFullState to include session**

In the `setFullState` method, add:

```typescript
      session: snapshot.session,
```

- [ ] **Step 4: Typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add client/store/state.ts
git commit -m "feat: add session state to client Zustand store"
```

---

## Chunk 2: M1 — Event Emission Infrastructure + TopBar Live Mode

### Task 8: Create hook shell script

**Files:**
- Create: `scripts/office-hook.sh`

- [ ] **Step 1: Create the hook script**

Create `scripts/office-hook.sh`:

```bash
#!/usr/bin/env bash
# Agent Office — Claude Code hook script
# Posts hook events to the Agent Office ingest endpoint.
# Designed to be called from .claude/hooks.json for SessionStart, PostToolUse, Notification, SessionEnd.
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
```

- [ ] **Step 2: Make executable**

```bash
chmod +x /Users/yuhu/Documents/Claude_Workplace/Agent_Office/scripts/office-hook.sh
```

- [ ] **Step 3: Commit**

```bash
git add scripts/office-hook.sh
git commit -m "feat: add Claude Code hook script for activity emission"
```

---

### Task 9: Create office-emit.sh workflow helper

**Files:**
- Create: `scripts/office-emit.sh`

- [ ] **Step 1: Create the workflow event helper**

Create `scripts/office-emit.sh`:

```bash
#!/usr/bin/env bash
# Agent Office — Workflow event emitter
# Usage: office-emit <command> [args] [--flags]
# Emits structured workflow events to Agent Office. Compound commands emit 2+ events atomically.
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
    NAME="${1:-Unnamed Workflow}"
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
    TITLE="${1:-Unnamed Task}"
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
      ACTIVITY_JSON=",\"displayActivity\":\"$ACTIVITY\""
    fi

    post_event "{\"type\":\"agent.status_changed\",\"sessionId\":\"$SID\",\"payload\":{\"id\":\"$AID\",\"status\":\"$STATUS\"$ACTIVITY_JSON}}"
    ;;

  *)
    echo "Usage: office-emit <command> [args]" >&2
    echo "Commands: session-start, session-end, task-created, task-completed," >&2
    echo "          agent-spawned, agent-archived, handoff, status" >&2
    exit 1
    ;;
esac
```

- [ ] **Step 2: Make executable**

```bash
chmod +x /Users/yuhu/Documents/Claude_Workplace/Agent_Office/scripts/office-emit.sh
```

- [ ] **Step 3: Test the helper outputs correct format**

```bash
cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && OFFICE_URL=http://localhost:99999 ./scripts/office-emit.sh session-start "Test Workflow"
```

Expected: Prints `export OFFICE_SESSION_ID='session-...'` and `export OFFICE_WORKFLOW_ID='workflow-...'` lines (curl failure is silently ignored).

- [ ] **Step 4: Commit**

```bash
git add scripts/office-emit.sh
git commit -m "feat: add office-emit.sh workflow event helper with compound events"
```

---

### Task 10: Create hooks.json for this project

**Files:**
- Create: `.claude/hooks.json`

- [ ] **Step 1: Create hooks configuration**

Create `.claude/hooks.json`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "type": "command",
        "command": "./scripts/office-hook.sh"
      }
    ],
    "PostToolUse": [
      {
        "type": "command",
        "command": "./scripts/office-hook.sh"
      }
    ],
    "Notification": [
      {
        "type": "command",
        "command": "./scripts/office-hook.sh"
      }
    ],
    "SessionEnd": [
      {
        "type": "command",
        "command": "./scripts/office-hook.sh"
      }
    ]
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add .claude/hooks.json
git commit -m "feat: register Claude Code hooks for Agent Office activity emission"
```

---

### Task 11: TopBar live mode indicator

**Files:**
- Modify: `client/components/TopBar.tsx`
- Modify: `client/styles.css`

- [ ] **Step 1: Rewrite TopBar with mode awareness**

Replace `client/components/TopBar.tsx` with:

```typescript
import { useOfficeStore } from '../store/state';

function getModeBadge(mode: 'live' | 'demo' | 'idle') {
  switch (mode) {
    case 'live': return { symbol: '●', label: 'Live', className: 'mode-live' };
    case 'demo': return { symbol: '▶', label: 'Demo', className: 'mode-demo' };
    case 'idle': return { symbol: '○', label: 'Idle', className: 'mode-idle' };
  }
}

function formatDuration(startMs: number | null): string {
  if (!startMs) return '';
  const elapsed = Math.floor((Date.now() - startMs) / 1000);
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatLastEvent(timestamp: number | null): string {
  if (!timestamp) return '';
  const ago = Math.floor((Date.now() - timestamp) / 1000);
  if (ago < 5) return 'just now';
  if (ago < 60) return `${ago}s ago`;
  const m = Math.floor(ago / 60);
  return `${m}m ago`;
}

export function TopBar() {
  const agents = useOfficeStore(s => s.agents);
  const workflows = useOfficeStore(s => s.workflows);
  const session = useOfficeStore(s => s.session);
  const connected = useOfficeStore(s => s.connected);

  const activeAgents = Object.values(agents.active);
  const primaryCount = activeAgents.filter(a => a.kind === 'primary').length;
  const subCount = activeAgents.filter(a => a.kind === 'sub').length;

  const activeWorkflow = Object.values(workflows.workflows).find(w => w.status === 'active');
  const workflowName = activeWorkflow?.name
    || Object.values(workflows.workflows).find(w => w.status === 'completed')?.name
    || 'No workflow';

  const mode = session.mode;
  const badge = getModeBadge(mode);
  const isLive = mode === 'live';
  const isDemoDisabled = isLive;

  const simFetch = (path: string, opts?: RequestInit) => {
    fetch(path, { method: 'POST', ...opts }).catch(() => {});
  };

  const handleStart = () => simFetch('/api/simulate/start', { headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const handlePause = () => simFetch('/api/simulate/pause');
  const handleResume = () => simFetch('/api/simulate/resume');
  const handleReset = () => simFetch('/api/simulate/reset');
  const handleStep = () => simFetch('/api/simulate/step');

  // Session context info
  const lastEvent = session.lastActivityEventAt || session.lastWorkflowEventAt;
  const sessionDuration = session.startedAt ? formatDuration(session.startedAt) : null;
  const lastEventStr = lastEvent ? formatLastEvent(lastEvent) : null;

  // Agent identity chips
  const agentChips = activeAgents
    .filter(a => a.kind === 'primary')
    .map(a => ({ id: a.id, identity: a.identity }));

  return (
    <div className="top-bar">
      <div className="top-bar-left">
        <span className="top-bar-title">AGENT OFFICE</span>
        <div className={`mode-badge ${badge.className}`}>
          <span className="mode-symbol">{badge.symbol}</span>
          <span className="mode-label">{badge.label}</span>
        </div>
        <div className="top-bar-stats">
          {agentChips.map(a => (
            <span key={a.id} className={`agent-chip ${a.identity}`}>
              {a.identity.charAt(0).toUpperCase()}
            </span>
          ))}
          {subCount > 0 && (
            <span className="stat-text">+{subCount} sub</span>
          )}
          <span className="stat-separator" />
          <span className="stat-text">{workflowName}</span>
          {sessionDuration && mode === 'live' && (
            <>
              <span className="stat-separator" />
              <span className="stat-text stat-dim">{sessionDuration}</span>
            </>
          )}
          {lastEventStr && mode !== 'idle' && (
            <>
              <span className="stat-separator" />
              <span className="stat-text stat-dim">last: {lastEventStr}</span>
            </>
          )}
        </div>
      </div>
      <div className="top-bar-right">
        {isDemoDisabled ? (
          <span className="demo-unavailable">Demo unavailable during live session</span>
        ) : (
          <>
            <button className="sim-btn primary" onClick={handleStart}>Start Demo</button>
            <button className="sim-btn" onClick={handlePause}>Pause</button>
            <button className="sim-btn" onClick={handleResume}>Resume</button>
            <button className="sim-btn" onClick={handleStep}>Step</button>
            <button className="sim-btn danger" onClick={handleReset}>Reset</button>
          </>
        )}
        <div className={`connection-dot ${connected ? 'connected' : 'disconnected'}`}
          title={connected ? 'Connected' : 'Disconnected'} />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Add mode badge and session context CSS**

In `client/styles.css`, after the `.connection-dot.disconnected` block (around line 287), add:

```css
/* ── Mode badge ── */
.mode-badge {
  display: flex;
  align-items: center;
  gap: var(--gap-xs);
  padding: 3px 10px;
  border-radius: 2px;
  font-family: var(--font-pixel);
  font-size: 8px;
  letter-spacing: 1px;
  text-transform: uppercase;
}

.mode-live {
  background: rgba(52, 211, 153, 0.12);
  border: 1px solid rgba(52, 211, 153, 0.3);
  color: var(--codex-primary);
}

.mode-live .mode-symbol {
  animation: pulse-live 2s ease-in-out infinite;
}

@keyframes pulse-live {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

.mode-demo {
  background: rgba(104, 136, 204, 0.12);
  border: 1px solid rgba(104, 136, 204, 0.3);
  color: var(--status-typing);
}

.mode-idle {
  background: rgba(96, 88, 72, 0.12);
  border: 1px solid rgba(96, 88, 72, 0.3);
  color: var(--text-muted);
}

.mode-symbol {
  font-size: 10px;
}

.agent-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 2px;
  font-family: var(--font-pixel);
  font-size: 7px;
  color: #fff;
}

.agent-chip.claude { background: var(--claude-dim); }
.agent-chip.codex { background: var(--codex-dim); }
.agent-chip.gemini { background: var(--gemini-dim); }

.stat-separator {
  width: 1px;
  height: 14px;
  background: var(--border-dim);
  margin: 0 var(--gap-sm);
}

.stat-text {
  font-size: 11px;
  color: var(--text-secondary);
}

.stat-dim {
  color: var(--text-muted);
}

.demo-unavailable {
  font-size: 10px;
  color: var(--text-muted);
  font-style: italic;
  padding: 0 var(--gap-sm);
}
```

- [ ] **Step 3: Typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add client/components/TopBar.tsx client/styles.css
git commit -m "feat: TopBar live mode indicator with session context and demo/live mutex"
```

---

### Task 12: Update api routes for demo/live mutex

**Files:**
- Modify: `server/routes/api.ts`

- [ ] **Step 1: Read current api.ts**

Read `server/routes/api.ts` to understand the current simulation route handlers.

- [ ] **Step 2: Update reset and start handlers to check return values**

Update the handlers to check the return from `simulation.reset()` and `simulation.start()` for the new error/success responses. If `reset()` returns `{ success: false }`, respond with 409 status. If `start()` returns `{ error: string }`, respond with 409.

- [ ] **Step 3: Typecheck and commit**

```bash
git add server/routes/api.ts
git commit -m "feat: handle demo/live mutex in API routes"
```

---

### Task 13: WebSocket connection freshness on client

**Files:**
- Modify: `client/store/connection.ts`

- [ ] **Step 1: Handle ping messages from server**

The WebSocket library's ping/pong is handled at protocol level for binary WebSocket — the browser's WebSocket API doesn't expose ping/pong frames. The server-side ping we added keeps the TCP connection alive. No client code change needed for the ping itself.

However, we should update the `onmessage` handler to also handle a potential `'ping'` message type (in case the server sends application-level pings):

```typescript
// In the onmessage handler, add:
if (msg.type === 'ping') {
  // Server-side ping received — connection is alive
  return;
}
```

This is a minor defensive addition. The key freshness signal is the `lastActivityEventAt` / `lastWorkflowEventAt` timestamps in `SessionState`, which the TopBar already reads.

- [ ] **Step 2: Commit**

```bash
git add client/store/connection.ts
git commit -m "feat: handle ping messages in WebSocket client"
```

---

## Chunk 3: M1.5 — End-to-End Real Session Gate

> **HARD GATE: M2 panel work does NOT begin until M1.5 passes.**

### Task 14: Extract shared utility modules

**Files:**
- Create: `client/utils/events.ts`
- Create: `client/utils/time.ts`

- [ ] **Step 1: Create event utility module**

Create `client/utils/events.ts`:

```typescript
import type { CanonicalEvent, EventChannel } from '@shared/types';

export const EVENT_CATEGORIES: Record<string, string[]> = {
  agent: ['agent.spawned', 'agent.status_changed', 'agent.archived'],
  task: ['task.created', 'task.assigned', 'task.status_changed', 'task.reassigned', 'task.completed'],
  workflow: ['workflow.started', 'workflow.status_changed', 'workflow.completed'],
  handoff: ['handoff.initiated', 'handoff.accepted'],
  role: ['role.assigned', 'role.unassigned'],
};

export function getEventCategory(type: string): string {
  for (const [cat, types] of Object.entries(EVENT_CATEGORIES)) {
    if (types.includes(type)) return cat;
  }
  return 'other';
}

export function getEventAgentId(event: CanonicalEvent): string | null {
  const p = event.payload as Record<string, unknown>;
  return (p.id as string) || (p.agentId as string) || (p.fromAgentId as string) || null;
}

export function getEventIdentity(agentId: string | null): string {
  if (!agentId) return 'system';
  if (agentId.startsWith('claude') || agentId === 'claude') return 'claude';
  if (agentId.startsWith('codex') || agentId === 'codex') return 'codex';
  if (agentId.startsWith('gemini') || agentId === 'gemini') return 'gemini';
  return 'claude';
}

export function getEventSummary(event: CanonicalEvent): string {
  const p = event.payload as Record<string, unknown>;
  switch (event.type) {
    case 'agent.spawned': return `${p.name} spawned${p.parentId ? ` (sub of ${p.parentId})` : ''}`;
    case 'agent.status_changed': return `${p.id} → ${p.status}${p.displayActivity ? `: ${p.displayActivity}` : ''}`;
    case 'agent.archived': return `${p.id} archived: ${p.reason}`;
    case 'role.assigned': return `${p.agentId} assigned role: ${p.role}`;
    case 'role.unassigned': return `${p.agentId} unassigned from ${p.previousRole}`;
    case 'task.created': return `Task "${p.title}" created`;
    case 'task.assigned': return `Task ${p.taskId} → ${p.agentId}`;
    case 'task.status_changed': return `Task ${p.taskId} → ${p.status}`;
    case 'task.reassigned': return `Task ${p.taskId}: ${p.fromAgentId} → ${p.toAgentId}`;
    case 'task.completed': return `Task ${p.taskId} completed by ${p.agentId}`;
    case 'workflow.started': return `Workflow "${p.name}" started`;
    case 'workflow.completed': return `Workflow ${p.id} completed`;
    case 'workflow.status_changed': return `Workflow ${p.id} → ${p.status}`;
    case 'handoff.initiated': return `Handoff: ${p.fromAgentId} → ${p.toAgentId} (${p.reason})`;
    case 'handoff.accepted': return `Handoff accepted: ${p.fromAgentId} → ${p.toAgentId}`;
    default: return event.type;
  }
}

export function isActivityEvent(event: CanonicalEvent): boolean {
  return event.channel === 'activity';
}

export function isWorkflowEvent(event: CanonicalEvent): boolean {
  return event.channel === 'workflow';
}

/** Check if an event involves a specific agent */
export function eventInvolvesAgent(event: CanonicalEvent, agentId: string): boolean {
  const p = event.payload as Record<string, unknown>;
  return (
    p.id === agentId ||
    p.agentId === agentId ||
    p.fromAgentId === agentId ||
    p.toAgentId === agentId
  );
}

/** Check if an event involves a specific task */
export function eventInvolvesTask(event: CanonicalEvent, taskId: string): boolean {
  return event.taskId === taskId || (event.payload as Record<string, unknown>).taskId === taskId;
}
```

- [ ] **Step 2: Create time utility module**

Create `client/utils/time.ts`:

```typescript
/** Format timestamp as HH:MM:SS */
export function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** Format relative time like "2m ago", "just now" */
export function formatRelativeTime(ts: number): string {
  const ago = Math.floor((Date.now() - ts) / 1000);
  if (ago < 5) return 'just now';
  if (ago < 60) return `${ago}s ago`;
  const m = Math.floor(ago / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m ago`;
}

/** Format elapsed duration as "Xm Ys" or "Xh Ym" */
export function formatDuration(startMs: number, endMs?: number): string {
  const elapsed = Math.floor(((endMs || Date.now()) - startMs) / 1000);
  if (elapsed < 0) return '0s';
  if (elapsed < 60) return `${elapsed}s`;
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/** Calculate time in current status from lastEventAt */
export function timeInStatus(lastEventAt: number): string {
  return formatDuration(lastEventAt);
}
```

- [ ] **Step 3: Commit**

```bash
git add client/utils/events.ts client/utils/time.ts
git commit -m "feat: extract shared event and time utility modules (M1.5 prerequisite)"
```

---

### Task 15: M1.5 end-to-end validation

This is a manual validation task. No new code — just run through the validation checklist.

- [ ] **Step 1: Start the dev server**

```bash
cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npm run dev
```

- [ ] **Step 2: Open Agent Office in browser**

Open `http://localhost:5173` — verify TopBar shows `○ Idle`.

- [ ] **Step 3: Test demo mode still works**

Click "Start Demo" — verify `▶ Demo` badge appears. Click "Reset" — verify it resets cleanly.

- [ ] **Step 4: Test hook-driven spawn via curl**

Simulate a Claude SessionStart hook:

```bash
curl -X POST http://localhost:3001/ingest/claude \
  -H 'Content-Type: application/json' \
  -d '{"event":"SessionStart","session_id":"test-session-1","type":"SessionStart"}'
```

Verify: TopBar switches to `● Live`, Claude agent appears in room.

- [ ] **Step 5: Test workflow emission via office-emit.sh**

```bash
cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office
eval $(./scripts/office-emit.sh session-start "Phase 6 Test")
./scripts/office-emit.sh task-created "Auth middleware" --assignee claude
./scripts/office-emit.sh agent-spawned codex --kind sub --parent claude --role "code reviewer"
./scripts/office-emit.sh handoff --from claude --to codex --task auth-middleware --reason "review"
```

Verify: Workflow name appears in TopBar. Task created and assigned. Codex appears as sub-agent. Handoff chain updates in TaskBoard.

- [ ] **Step 6: Test demo disabled during live**

Verify: Demo buttons are replaced by "Demo unavailable during live session" text.

- [ ] **Step 7: Test session reset**

Send a new SessionStart with a different session_id:

```bash
curl -X POST http://localhost:3001/ingest/claude \
  -H 'Content-Type: application/json' \
  -d '{"event":"SessionStart","session_id":"test-session-2","type":"SessionStart"}'
```

Verify: Old agents archived, old workflow completed, new session starts clean.

- [ ] **Step 8: Run all tests**

```bash
cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx vitest run
```

Expected: All tests PASS.

- [ ] **Step 9: Run typecheck**

```bash
npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 10: Commit milestone marker**

```bash
git commit --allow-empty -m "milestone: M1.5 end-to-end real session gate passed"
```

---

## Chunk 4: M2 — Panel Enrichment (Parallel Tracks)

### Task 16: EventLog improvements (Tier 2)

**Files:**
- Modify: `client/components/EventLog.tsx`
- Modify: `client/styles.css`

- [ ] **Step 1: Refactor EventLog to use shared utils and add features**

Replace `client/components/EventLog.tsx` with:

```typescript
import { useEffect, useRef, useCallback, useState } from 'react';
import { useOfficeStore } from '../store/state';
import type { CanonicalEvent } from '@shared/types';
import {
  EVENT_CATEGORIES,
  getEventAgentId,
  getEventIdentity,
  getEventSummary,
  eventInvolvesAgent,
  eventInvolvesTask,
} from '../utils/events';
import { formatTime } from '../utils/time';

type ChannelFilter = 'all' | 'activity' | 'workflow';
const FILTER_BUTTONS = ['agent', 'task', 'workflow', 'handoff', 'role'] as const;

export function EventLog() {
  const timeline = useOfficeStore(s => s.timeline);
  const eventTypeFilter = useOfficeStore(s => s.eventTypeFilter);
  const setEventTypeFilter = useOfficeStore(s => s.setEventTypeFilter);
  const selectedAgentId = useOfficeStore(s => s.selectedAgentId);
  const selectedTaskId = useOfficeStore(s => s.selectedTaskId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScroll = useRef(true);
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');

  useEffect(() => {
    if (shouldAutoScroll.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [timeline.length]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    shouldAutoScroll.current = scrollHeight - scrollTop - clientHeight < 40;
  };

  const toggleFilter = useCallback((category: string) => {
    const types = EVENT_CATEGORIES[category] || [];
    if (!eventTypeFilter) {
      setEventTypeFilter(new Set(types));
    } else {
      const hasAll = types.every(t => eventTypeFilter.has(t));
      const next = new Set(eventTypeFilter);
      if (hasAll) {
        types.forEach(t => next.delete(t));
        setEventTypeFilter(next.size > 0 ? next : null);
      } else {
        types.forEach(t => next.add(t));
        setEventTypeFilter(next);
      }
    }
  }, [eventTypeFilter, setEventTypeFilter]);

  // Apply filters: channel → category → selection (gray-out, don't hide)
  const filteredTimeline = timeline.filter(e => {
    // Channel filter
    if (channelFilter !== 'all' && e.channel !== channelFilter) return false;
    // Category filter
    if (eventTypeFilter && !eventTypeFilter.has(e.type)) return false;
    return true;
  });

  // Selection-aware relevance check (for gray-out)
  const isRelevant = (event: CanonicalEvent): boolean => {
    if (!selectedAgentId && !selectedTaskId) return true;
    if (selectedAgentId && eventInvolvesAgent(event, selectedAgentId)) return true;
    if (selectedTaskId && eventInvolvesTask(event, selectedTaskId)) return true;
    return false;
  };

  // Selection context label
  const selectionLabel = selectedAgentId
    ? selectedAgentId
    : selectedTaskId
      ? `task ${selectedTaskId}`
      : null;
  const selectionIdentity = selectedAgentId ? getEventIdentity(selectedAgentId) : null;

  return (
    <div className="panel" style={{ flex: '1 1 0', minHeight: 0 }}>
      <div className="panel-header">
        <div className="dot" style={{ background: 'var(--text-secondary)' }} />
        Event Log
        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>{filteredTimeline.length}</span>
      </div>
      <div className="event-filters">
        {FILTER_BUTTONS.map(cat => {
          const types = EVENT_CATEGORIES[cat] || [];
          const isActive = !eventTypeFilter || types.every(t => eventTypeFilter.has(t));
          return (
            <button
              key={cat}
              className={`filter-btn ${isActive ? 'active' : ''}`}
              onClick={() => toggleFilter(cat)}
            >
              {cat}
            </button>
          );
        })}
        <span className="filter-separator" />
        {(['all', 'workflow', 'activity'] as const).map(ch => (
          <button
            key={ch}
            className={`filter-btn channel-btn ${channelFilter === ch ? 'active' : ''}`}
            onClick={() => setChannelFilter(ch)}
          >
            {ch === 'all' ? 'all' : ch === 'workflow' ? 'wf' : 'act'}
          </button>
        ))}
      </div>
      {selectionLabel && (
        <div className={`filter-indicator ${selectionIdentity || ''}`}>
          Showing: {selectionLabel} events
          <button className="filter-clear" onClick={() => {
            useOfficeStore.getState().selectAgent(null);
            useOfficeStore.getState().selectTask(null);
          }}>✕</button>
        </div>
      )}
      <div className="panel-body" ref={scrollRef} onScroll={handleScroll}>
        {filteredTimeline.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">~</div>
            Waiting for events...
          </div>
        ) : (
          <div className="event-list">
            {filteredTimeline.map((event, i) => {
              const agentId = getEventAgentId(event);
              const identity = getEventIdentity(agentId);
              const relevant = isRelevant(event);
              return (
                <div
                  key={event.eventId || i}
                  className={`event-item ${relevant ? '' : 'dimmed'}`}
                >
                  <span className="event-time">{formatTime(event.timestamp)}</span>
                  <div className={`event-dot ${identity}`} />
                  <div className="event-body">
                    <span className="event-type">{event.type}</span>
                    <div className="event-detail">{getEventSummary(event)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Add new EventLog styles**

In `client/styles.css`, after the `.filter-btn.active` block, add:

```css
.filter-separator {
  width: 1px;
  height: 14px;
  background: var(--border-dim);
  margin: 0 2px;
}

.channel-btn {
  font-size: 8px;
}

.filter-indicator {
  display: flex;
  align-items: center;
  gap: var(--gap-sm);
  padding: 3px var(--gap-sm);
  font-size: 10px;
  color: var(--text-secondary);
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-dim);
  flex-shrink: 0;
}

.filter-indicator.claude { color: var(--claude-primary); border-left: 3px solid var(--claude-primary); }
.filter-indicator.codex { color: var(--codex-primary); border-left: 3px solid var(--codex-primary); }
.filter-indicator.gemini { color: var(--gemini-primary); border-left: 3px solid var(--gemini-primary); }

.filter-clear {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 11px;
  padding: 0 4px;
  margin-left: auto;
}

.filter-clear:hover {
  color: var(--text-primary);
}

.event-item.dimmed {
  opacity: 0.3;
}
```

- [ ] **Step 3: Typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add client/components/EventLog.tsx client/styles.css
git commit -m "feat: EventLog selection-aware gray-out and Workflow/Activity toggle"
```

---

### Task 17: AgentDetail enrichment (Tier 3)

**Files:**
- Modify: `client/components/AgentDetail.tsx`
- Modify: `client/styles.css`

- [ ] **Step 1: Enrich AgentDetail with hero task, time-in-status, handoff summary**

Replace `client/components/AgentDetail.tsx` with:

```typescript
import { useEffect, useState } from 'react';
import { useOfficeStore } from '../store/state';
import { eventInvolvesAgent, getEventSummary } from '../utils/events';
import { formatDuration, formatRelativeTime } from '../utils/time';

function getIdentityClass(identity: string): string {
  if (identity === 'claude') return 'claude';
  if (identity === 'codex') return 'codex';
  if (identity === 'gemini') return 'gemini';
  return 'claude';
}

function getInitial(identity: string): string {
  return identity.charAt(0).toUpperCase();
}

export function AgentDetail() {
  const selectedId = useOfficeStore(s => s.selectedAgentId);
  const agents = useOfficeStore(s => s.agents);
  const tasks = useOfficeStore(s => s.tasks);
  const timeline = useOfficeStore(s => s.timeline);
  const session = useOfficeStore(s => s.session);
  const [, setTick] = useState(0);

  // Tick every second for time-in-status
  useEffect(() => {
    if (!selectedId) return;
    const interval = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, [selectedId]);

  if (!selectedId) {
    return (
      <div className="panel" style={{ flex: '0 0 auto' }}>
        <div className="panel-header">
          <div className="dot" style={{ background: 'var(--claude-primary)' }} />
          Agent Detail
        </div>
        <div className="panel-body">
          <div className="agent-detail-empty">Click an agent to inspect</div>
        </div>
      </div>
    );
  }

  const agent = agents.active[selectedId] || agents.archived[selectedId];
  if (!agent) {
    return (
      <div className="panel" style={{ flex: '0 0 auto' }}>
        <div className="panel-header">
          <div className="dot" style={{ background: 'var(--claude-primary)' }} />
          Agent Detail
        </div>
        <div className="panel-body">
          <div className="agent-detail-empty">Agent not found</div>
        </div>
      </div>
    );
  }

  const isArchived = selectedId in agents.archived;
  const currentTask = agent.currentTaskId ? tasks.tasks[agent.currentTaskId] : null;
  const identityClass = getIdentityClass(agent.identity);

  // Find last completed task
  const agentTasks = Object.values(tasks.tasks).filter(t => t.assigneeId === selectedId);
  const lastCompleted = agentTasks.find(t => t.status === 'done');

  // Handoff chain for current task
  const handoffChain = currentTask?.handoffHistory || [];

  // Recent events (last 3)
  const recentEvents = timeline
    .filter(e => eventInvolvesAgent(e, selectedId))
    .slice(-3);

  // Freshness: last workflow event involving this agent
  const lastWorkflowEvent = [...timeline]
    .reverse()
    .find(e => e.channel === 'workflow' && eventInvolvesAgent(e, selectedId));

  return (
    <div className="panel" style={{ flex: '0 0 auto' }}>
      <div className="panel-header">
        <div className="dot" style={{ background: `var(--${identityClass}-primary)` }} />
        Agent Detail
        {isArchived && <span style={{ color: 'var(--status-blocked)', marginLeft: 'auto' }}>ARCHIVED</span>}
      </div>
      <div className="panel-body">
        <div className="agent-card">
          <div className="agent-identity">
            <div className={`agent-avatar ${identityClass}`}>
              {getInitial(agent.identity)}
            </div>
            <div>
              <div className="agent-name">{agent.name}</div>
              <div className="agent-kind">{agent.kind} · {agent.identity}</div>
            </div>
          </div>

          {/* Status with time-in-status */}
          <div className="agent-status-row">
            <span className={`status-badge ${agent.status}`}>{agent.status}</span>
            <span className="time-in-status">{formatDuration(agent.lastEventAt)}</span>
          </div>

          {/* Hero: Active task */}
          {currentTask && (
            <div className="agent-hero-task">
              <div className="hero-task-label">ACTIVE TASK</div>
              <div className="hero-task-title">{currentTask.title}</div>
              {currentTask.status && (
                <span className="hero-task-status">{currentTask.status}</span>
              )}
            </div>
          )}

          {/* Handoff chain */}
          {handoffChain.length > 0 && (
            <div className="handoff-chain">
              <div className="handoff-chain-label">HANDOFF CHAIN</div>
              <div className="handoff-chain-avatars">
                {handoffChain.map((h, i) => (
                  <span key={i} className="handoff-step">
                    <span className={`mini-avatar ${getIdentityClass(h.from.includes('claude') ? 'claude' : h.from.includes('codex') ? 'codex' : 'gemini')}`}>
                      {h.from.charAt(0).toUpperCase()}
                    </span>
                    <span className="handoff-arrow">→</span>
                    <span className={`mini-avatar ${getIdentityClass(h.to.includes('claude') ? 'claude' : h.to.includes('codex') ? 'codex' : 'gemini')}`}>
                      {h.to.charAt(0).toUpperCase()}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="agent-fields">
            {agent.currentRole && (
              <>
                <span className="agent-field-label">Role</span>
                <span className="agent-field-value">{agent.currentRole}</span>
              </>
            )}

            {agent.displayActivity && (
              <>
                <span className="agent-field-label">Activity</span>
                <span className="agent-field-value" style={{ color: `var(--${identityClass}-glow)` }}>
                  {agent.displayActivity}
                </span>
              </>
            )}

            {agent.parentId && (
              <>
                <span className="agent-field-label">Parent</span>
                <span className="agent-field-value">{agent.parentId}</span>
              </>
            )}
          </div>

          {/* Last completed task */}
          {lastCompleted && !currentTask && (
            <div className="agent-last-task">
              <span className="agent-field-label">Last task</span>
              <span className="agent-field-value" style={{ color: 'var(--task-done)' }}>{lastCompleted.title}</span>
            </div>
          )}

          {/* Recent events */}
          {recentEvents.length > 0 && (
            <div className="agent-recent-events">
              <div className="agent-recent-title">RECENT</div>
              {recentEvents.map((e, i) => (
                <div key={i} className="agent-recent-item">
                  <span className="agent-recent-time">{formatRelativeTime(e.timestamp)}</span>
                  <span className="agent-recent-text">{getEventSummary(e)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Freshness indicator */}
          {lastWorkflowEvent && (
            <div className="agent-freshness">
              last workflow event {formatRelativeTime(lastWorkflowEvent.timestamp)}
            </div>
          )}

          {agent.childIds.length > 0 && (
            <div className="agent-children">
              <div className="agent-children-title">Sub-agents ({agent.childIds.length})</div>
              {agent.childIds.map(childId => {
                const child = agents.active[childId] || agents.archived[childId];
                return (
                  <div key={childId} className="child-agent">
                    {child ? `${child.name} (${child.status})` : `${childId} (unknown)`}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Add AgentDetail enrichment styles**

In `client/styles.css`, after the `.child-agent::before` block, add:

```css
.agent-status-row {
  display: flex;
  align-items: center;
  gap: var(--gap-sm);
  margin-bottom: var(--gap-md);
}

.time-in-status {
  font-size: 10px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.agent-hero-task {
  background: var(--bg-elevated);
  border: 1px solid var(--border-glow);
  border-radius: 2px;
  padding: var(--gap-sm) var(--gap-md);
  margin-bottom: var(--gap-md);
}

.hero-task-label {
  font-size: 8px;
  font-family: var(--font-pixel);
  color: var(--text-muted);
  letter-spacing: 1px;
  margin-bottom: 2px;
}

.hero-task-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.hero-task-status {
  font-size: 10px;
  color: var(--task-in-progress);
  text-transform: uppercase;
}

.handoff-chain {
  margin-bottom: var(--gap-md);
}

.handoff-chain-label {
  font-size: 8px;
  font-family: var(--font-pixel);
  color: var(--text-muted);
  letter-spacing: 1px;
  margin-bottom: var(--gap-xs);
}

.handoff-chain-avatars {
  display: flex;
  align-items: center;
  gap: var(--gap-xs);
  flex-wrap: wrap;
}

.handoff-step {
  display: flex;
  align-items: center;
  gap: 2px;
}

.handoff-arrow {
  color: var(--text-muted);
  font-size: 10px;
}

.mini-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 2px;
  font-family: var(--font-pixel);
  font-size: 7px;
  color: #fff;
}

.mini-avatar.claude { background: var(--claude-dim); }
.mini-avatar.codex { background: var(--codex-dim); }
.mini-avatar.gemini { background: var(--gemini-dim); }

.agent-last-task {
  display: flex;
  gap: var(--gap-sm);
  font-size: 12px;
  margin-top: var(--gap-sm);
}

.agent-recent-events {
  margin-top: var(--gap-sm);
  padding-top: var(--gap-sm);
  border-top: 1px solid var(--border-dim);
}

.agent-recent-title {
  font-size: 8px;
  font-family: var(--font-pixel);
  color: var(--text-muted);
  letter-spacing: 1px;
  margin-bottom: var(--gap-xs);
}

.agent-recent-item {
  display: flex;
  gap: var(--gap-sm);
  font-size: 10px;
  padding: 1px 0;
}

.agent-recent-time {
  color: var(--text-muted);
  flex-shrink: 0;
  width: 50px;
  font-variant-numeric: tabular-nums;
}

.agent-recent-text {
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.agent-freshness {
  font-size: 9px;
  color: var(--text-muted);
  font-style: italic;
  margin-top: var(--gap-sm);
  padding-top: var(--gap-xs);
}
```

- [ ] **Step 3: Typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add client/components/AgentDetail.tsx client/styles.css
git commit -m "feat: AgentDetail enrichment — hero task, time-in-status, handoff chain, recent events"
```

---

### Task 18: TaskBoard enrichment (Tier 4)

**Files:**
- Modify: `client/components/TaskBoard.tsx`
- Modify: `client/styles.css`

- [ ] **Step 1: Enrich TaskBoard with avatar, handoff chain badge, time-in-status, accent**

Replace `client/components/TaskBoard.tsx` with:

```typescript
import { useEffect, useState } from 'react';
import { useOfficeStore } from '../store/state';
import { formatDuration } from '../utils/time';

function getAgentColor(agentId: string | undefined): string {
  if (!agentId) return 'var(--text-muted)';
  if (agentId.startsWith('claude') || agentId === 'claude') return 'var(--claude-primary)';
  if (agentId.startsWith('codex') || agentId === 'codex') return 'var(--codex-primary)';
  if (agentId.startsWith('gemini') || agentId === 'gemini') return 'var(--gemini-primary)';
  return 'var(--text-secondary)';
}

function getIdentityClass(agentId: string | undefined): string {
  if (!agentId) return '';
  if (agentId.startsWith('claude') || agentId === 'claude') return 'claude';
  if (agentId.startsWith('codex') || agentId === 'codex') return 'codex';
  if (agentId.startsWith('gemini') || agentId === 'gemini') return 'gemini';
  return 'claude';
}

function getInitial(agentId: string | undefined): string {
  if (!agentId) return '?';
  return agentId.charAt(0).toUpperCase();
}

function getHandoffChainLabel(history: Array<{ from: string; to: string }>): string {
  if (history.length === 0) return '';
  const agents = [history[0].from];
  for (const h of history) {
    agents.push(h.to);
  }
  return agents.map(a => a.charAt(0).toUpperCase()).join(' → ');
}

export function TaskBoard() {
  const tasks = useOfficeStore(s => s.tasks);
  const selectedAgentId = useOfficeStore(s => s.selectedAgentId);
  const selectedTaskId = useOfficeStore(s => s.selectedTaskId);
  const selectTask = useOfficeStore(s => s.selectTask);
  const selectAgent = useOfficeStore(s => s.selectAgent);
  const taskList = Object.values(tasks.tasks).sort((a, b) => a.createdAt - b.createdAt);
  const [, setTick] = useState(0);

  // Tick every second for time-in-status
  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const handleTaskClick = (taskId: string, assigneeId?: string) => {
    if (selectedTaskId === taskId) {
      selectTask(null);
      selectAgent(null);
    } else {
      selectTask(taskId);
      if (assigneeId) {
        selectAgent(assigneeId);
      }
    }
  };

  return (
    <div className="panel" style={{ flex: '1.5 1 0', minHeight: 0 }}>
      <div className="panel-header">
        <div className="dot" style={{ background: 'var(--task-in-progress)' }} />
        Tasks
        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>{taskList.length}</span>
      </div>
      <div className="panel-body">
        {taskList.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">□</div>
            No tasks yet
          </div>
        ) : (
          <div className="task-list">
            {taskList.map(task => {
              const isHighlighted = selectedTaskId === task.id
                || (selectedAgentId != null && task.assigneeId === selectedAgentId);
              const isDone = task.status === 'done';
              const identityClass = getIdentityClass(task.assigneeId);
              const accentColor = isDone ? 'var(--text-muted)' : getAgentColor(task.assigneeId);
              const chainLabel = getHandoffChainLabel(task.handoffHistory);

              return (
                <div
                  key={task.id}
                  className={`task-item ${isHighlighted ? 'highlighted' : ''} ${isDone ? 'task-done' : ''}`}
                  onClick={() => handleTaskClick(task.id, task.assigneeId)}
                  style={{ cursor: 'pointer', borderLeftColor: accentColor, borderLeftWidth: '4px' }}
                >
                  <div className={`task-status-dot ${task.status}`} title={task.status} />
                  <div className="task-info">
                    <div className="task-title">{task.title}</div>
                    <div className="task-meta">
                      <span>{task.status}</span>
                      <span className="task-time-status">{formatDuration(task.updatedAt)}</span>
                      {chainLabel && (
                        <span className="handoff-chain-pill">{chainLabel}</span>
                      )}
                    </div>
                  </div>
                  {task.assigneeId && (
                    <div className={`task-assignee-avatar ${identityClass}`}>
                      {getInitial(task.assigneeId)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Add TaskBoard enrichment styles**

In `client/styles.css`, after `.handoff-badge`, add:

```css
.task-done {
  opacity: 0.5;
}

.task-time-status {
  font-variant-numeric: tabular-nums;
}

.handoff-chain-pill {
  font-size: 9px;
  padding: 1px 6px;
  background: rgba(251, 191, 36, 0.12);
  color: var(--gemini-primary);
  border-radius: 8px;
  letter-spacing: 0.5px;
  white-space: nowrap;
}

.task-assignee-avatar {
  width: 24px;
  height: 24px;
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-pixel);
  font-size: 8px;
  color: #fff;
  flex-shrink: 0;
}

.task-assignee-avatar.claude { background: var(--claude-dim); }
.task-assignee-avatar.codex { background: var(--codex-dim); }
.task-assignee-avatar.gemini { background: var(--gemini-dim); }
```

- [ ] **Step 3: Adjust panel flex ratios in App.tsx (TaskBoard > EventLog)**

In `client/App.tsx`, the TaskBoard already gets `flex: '1.5 1 0'` from the component itself. The EventLog has `flex: '1 1 0'`. This gives TaskBoard 1.5:1 ratio — more vertical space. No App.tsx change needed.

- [ ] **Step 4: Typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add client/components/TaskBoard.tsx client/styles.css
git commit -m "feat: TaskBoard enrichment — assignee avatar, handoff chain pill, time-in-status, accent border"
```

---

### Task 19: Event coalescing in Zustand store

**Files:**
- Modify: `client/store/state.ts`

- [ ] **Step 1: Add event coalescing with 100ms batch window and tighter cap**

In `client/store/state.ts`, add a coalescing mechanism. Replace the `applyEvent` implementation with a batched version:

Change the timeline cap from 500 to 200:

```typescript
      timeline: [...state.timeline, msg.event].slice(-200),
```

Add a coalescing wrapper. Before the `create<OfficeStore>` call, add:

```typescript
let batchTimer: ReturnType<typeof setTimeout> | null = null;
let pendingMessages: WsBroadcastMessage[] = [];
const BATCH_WINDOW_MS = 100;
```

Then modify `applyEvent` to batch updates:

```typescript
  applyEvent: (msg) => {
    const state = get();
    if (msg.snapshotVersion <= state.snapshotVersion) return;

    pendingMessages.push(msg);

    if (!batchTimer) {
      batchTimer = setTimeout(() => {
        const store = get();
        const batch = pendingMessages;
        pendingMessages = [];
        batchTimer = null;

        if (batch.length === 0) return;

        // If a full snapshot arrived since enqueue, discard stale batch
        if (batch[batch.length - 1].snapshotVersion <= store.snapshotVersion) return;

        let agents = store.agents;
        let tasks = store.tasks;
        let workflows = store.workflows;
        let session = store.session;
        let timeline = [...store.timeline];
        let snapshotVersion = store.snapshotVersion;
        const newTransitions = { ...store.transitionAgents };
        const now = Date.now();

        for (const m of batch) {
          if (m.snapshotVersion <= snapshotVersion) continue;
          snapshotVersion = m.snapshotVersion;
          timeline.push(m.event);

          // Detect spawn events
          if (m.event.type === 'agent.spawned') {
            const agentId = (m.event.payload as { id: string }).id;
            if (m.projections.agents) {
              const agent = m.projections.agents.active[agentId];
              if (agent) {
                newTransitions[agentId] = { type: 'spawn', startTime: now, agentSnapshot: agent };
                if (agent.kind === 'sub') {
                  assignSubAgentSeat(agentId);
                }
              }
            }
          }

          // Detect archive events
          if (m.event.type === 'agent.archived') {
            const agentId = (m.event.payload as { id: string }).id;
            const existingAgent = agents.active[agentId];
            if (existingAgent) {
              newTransitions[agentId] = { type: 'archive', startTime: now, agentSnapshot: existingAgent };
            }
            releaseSeat(agentId);
          }

          // Reconcile idle primaries on status change
          if (m.event.type === 'agent.status_changed') {
            const payload = m.event.payload as { id: string; status: AgentStatus };
            const updatedAgents = m.projections.agents || agents;
            const agent = updatedAgents.active[payload.id];
            if (agent && agent.kind === 'primary') {
              reconcileIdlePrimary(payload.id, payload.status);
            }
          }

          if (m.projections.agents) agents = m.projections.agents;
          if (m.projections.tasks) tasks = m.projections.tasks;
          if (m.projections.workflows) workflows = m.projections.workflows;
          if (m.session) session = m.session;
        }

        set({
          snapshotVersion,
          timeline: timeline.slice(-200),
          transitionAgents: newTransitions,
          agents,
          tasks,
          workflows,
          session,
        });
      }, BATCH_WINDOW_MS);
    }
  },
```

- [ ] **Step 2: Typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add client/store/state.ts
git commit -m "feat: event coalescing (100ms batch window) and tighter timeline cap (200)"
```

---

### Task 20: Final typecheck and integration test

- [ ] **Step 1: Full typecheck**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 2: Run all tests**

Run: `cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npx vitest run`
Expected: All tests PASS

- [ ] **Step 3: Start dev server and verify visually**

```bash
cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office && npm run dev
```

Open `http://localhost:5173`. Verify:
- TopBar shows mode badge (Idle initially)
- Demo mode works: Start Demo → ▶ Demo badge → events flow → panels update
- Reset works in demo mode
- EventLog has Workflow/Activity toggle buttons
- TaskBoard has larger flex ratio than EventLog
- AgentDetail shows enriched info when agent selected

- [ ] **Step 4: Test live mode end-to-end**

```bash
# Simulate a full live session
curl -X POST http://localhost:3001/ingest/claude \
  -H 'Content-Type: application/json' \
  -d '{"event":"SessionStart","session_id":"live-test-1","type":"SessionStart"}'

cd /Users/yuhu/Documents/Claude_Workplace/Agent_Office
eval $(./scripts/office-emit.sh session-start "Phase 6 Implementation")
./scripts/office-emit.sh task-created "Schema changes" --assignee claude
./scripts/office-emit.sh agent-spawned codex --kind sub --parent claude --role "reviewer" --name "Codex"
./scripts/office-emit.sh handoff --from claude --to codex --task schema-task --reason "code review"
./scripts/office-emit.sh task-completed schema-task codex
```

Verify:
- ● Live badge appears
- Demo buttons replaced by "Demo unavailable during live session"
- Claude + Codex agents visible
- Task created with assignee avatar in TaskBoard
- Handoff chain pill visible
- AgentDetail shows hero task, time-in-status, handoff chain
- EventLog selection gray-out works (click agent → non-matching dimmed)
- Workflow/Activity toggle filters correctly

- [ ] **Step 5: Commit milestone marker**

```bash
git commit --allow-empty -m "milestone: Phase 6 — Live Workflow Companion complete"
```

---

## Summary of Milestones

| Milestone | Tasks | Gate Condition |
|-----------|-------|----------------|
| Pre-M1 | 1-7 | Schema types, SessionProjection, normalizer tests, client store updated |
| M1 | 8-13 | Hook scripts, office-emit.sh, hooks.json, TopBar live mode, demo/live mutex |
| M1.5 | 14-15 | Shared utils extracted, end-to-end real session validated — **HARD GATE** |
| M2 | 16-20 | EventLog gray-out + toggle, AgentDetail enrichment, TaskBoard enrichment, event coalescing |

**M1.5 is a hard gate — Tasks 16-20 must not begin until Task 15 passes.**
