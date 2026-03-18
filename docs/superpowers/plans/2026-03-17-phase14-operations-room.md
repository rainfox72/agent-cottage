# Phase 14: The Operations Room — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Agent Office the first pixel-office that's operable as a live multi-agent console — trustworthy signals, actionable triage, ambient visual readout of operational state.

**Architecture:** Three sequential sub-phases: 14a builds signal integrity (normalizers + capabilities), 14b adds the attention ops layer (server-side issue evaluator + client UI), 14c adds ambient visual cues tied to attention state. Each sub-phase produces working, testable software independently.

**Tech Stack:** TypeScript, Express, Zustand, Canvas 2D, Vitest, Bash (dispatch wrapper)

**Spec:** `docs/superpowers/specs/2026-03-17-phase14-operations-room.md`

---

## File Structure

### New Files
| File | Responsibility |
|------|---------------|
| `shared/capabilities.ts` | `SourceCapabilities` interface + `SOURCE_CAPABILITIES` constant |
| `shared/attention.ts` | `AttentionItem`, `AttentionAction`, `AttentionKind` types |
| `server/projections/issueEvaluator.ts` | Server-side attention evaluation (apply/getState/reset) |
| `server/projections/__tests__/issueEvaluator.test.ts` | Issue evaluator unit tests |
| `server/normalizers/__tests__/codex.test.ts` | Codex normalizer fixture tests |
| `server/normalizers/__tests__/gemini.test.ts` | Gemini normalizer fixture tests |
| `server/normalizers/__tests__/parity.test.ts` | Cross-source canonical parity tests |
| `config/attention.json` | Configurable attention thresholds |
| `client/components/OpsDigest.tsx` | Compact operational digest panel |

### Modified Files
| File | What Changes |
|------|-------------|
| `scripts/office-dispatch.sh` | Add session start/end, failure detection |
| `server/normalizers/codex.ts` | Replace stub with enriched normalizer |
| `server/normalizers/gemini.ts` | Replace stub with enriched normalizer |
| `server/projections/engine.ts` | Wire IssueEvaluator, add attention to ProjectionResult/getFullState |
| `server/projections/session.ts` | Non-Claude session transitions |
| `server/broadcast/websocket.ts` | Include attention in broadcast |
| `server/routes/api.ts` | `/api/attention`, `/api/capabilities` endpoints |
| `shared/types.ts` | Add `attention?` to WsBroadcastMessage + FullStateSnapshot |
| `client/store/state.ts` | Add `attention` to Zustand store |
| `client/store/connection.ts` | Handle attention in snapshot + broadcast |
| `client/components/AttentionQueue.tsx` | Rewrite: server-driven, remove client heuristics |
| `client/components/TopBar.tsx` | Attention badge from store.attention |
| `client/App.tsx` | Add OpsDigest to sidebar |
| `client/canvas/renderer.ts` | Wire desk indicators into render pipeline |
| `client/canvas/renderOverlays.ts` | Desk-local ops tint + indicators |
| `client/canvas/renderBackground.ts` | All-clear server rack LED |

---

## Phase 14a: Signal Integrity

### Task 1: Source Capability Matrix

**Files:**
- Create: `shared/capabilities.ts`
- Test: `server/normalizers/__tests__/capabilities.test.ts` (inline in parity tests later)

- [ ] **Step 1: Create `shared/capabilities.ts`**

```typescript
// shared/capabilities.ts
import type { EventSource } from './types.js';

export interface SourceCapabilities {
  source: EventSource;
  toolCalls: 'exact' | 'inferred' | 'none';
  tokens: 'exact' | 'estimated' | 'none';
  sessionLifecycle: 'exact' | 'partial';
}

export const SOURCE_CAPABILITIES: Record<EventSource, SourceCapabilities> = {
  claude:   { source: 'claude',   toolCalls: 'exact',    tokens: 'exact',     sessionLifecycle: 'exact' },
  codex:    { source: 'codex',    toolCalls: 'inferred', tokens: 'estimated', sessionLifecycle: 'partial' },
  gemini:   { source: 'gemini',   toolCalls: 'inferred', tokens: 'estimated', sessionLifecycle: 'partial' },
  simulate: { source: 'simulate', toolCalls: 'exact',    tokens: 'none',      sessionLifecycle: 'exact' },
  manual:   { source: 'manual',   toolCalls: 'none',     tokens: 'none',      sessionLifecycle: 'partial' },
};

export function getCapabilities(source: EventSource): SourceCapabilities {
  return SOURCE_CAPABILITIES[source];
}
```

- [ ] **Step 2: Add `/api/capabilities` endpoint**

In `server/routes/api.ts`, add after the existing routes:

```typescript
router.get('/capabilities', (_req, res) => {
  res.json(SOURCE_CAPABILITIES);
});
```

Add import: `import { SOURCE_CAPABILITIES } from '../../shared/capabilities.js';`

- [ ] **Step 3: Verify typecheck passes**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: Commit**

```bash
git add shared/capabilities.ts server/routes/api.ts
git commit -m "feat(14a): add source capability matrix and /api/capabilities endpoint"
```

---

### Task 2: Attention Types

**Files:**
- Create: `shared/attention.ts`
- Modify: `shared/types.ts`

- [ ] **Step 1: Create `shared/attention.ts`**

```typescript
// shared/attention.ts
export type AttentionKind =
  | 'blocked_agent' | 'waiting_on_user' | 'orphaned_task'
  | 'stalled_handoff' | 'silent_cost_burn' | 'stuck_swarm'
  | 'session_drift' | 'stalled_workflow';

export interface AttentionAction {
  label: string;
  actionType: 'focus_terminal' | 'archive_agent' | 'open_transcript'
            | 'select_task' | 'select_workflow';
  targetId: string;
}

export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  severity: 'critical' | 'warning' | 'info';
  agentId?: string;
  taskId?: string;
  workflowId?: string;
  summary: string;
  evidence: string;
  firstSeenAt: number;
  sourceConfidence: 'exact' | 'inferred';
  actions: AttentionAction[];
}
```

- [ ] **Step 2: Add attention to WsBroadcastMessage and FullStateSnapshot**

In `shared/types.ts`, add import and fields:

```typescript
// At top, add import
import type { AttentionItem } from './attention.js';
```

Add `attention?: AttentionItem[];` to both `WsBroadcastMessage` and `FullStateSnapshot` interfaces.

- [ ] **Step 3: Verify typecheck passes**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: Commit**

```bash
git add shared/attention.ts shared/types.ts
git commit -m "feat(14a): add AttentionItem types and wire into WS message contracts"
```

---

### Task 3: Enrich `office-dispatch.sh`

**Files:**
- Modify: `scripts/office-dispatch.sh`

- [ ] **Step 1: Add session start/end and failure detection**

Replace current `office-dispatch.sh` with:

```bash
#!/usr/bin/env bash
# Agent Office — Dispatch wrapper
# Wraps codex/gemini CLI calls with automatic status updates.
# Usage: office-dispatch <agent> <activity> -- <command...>
set -euo pipefail

EMIT="$(dirname "$0")/office-emit.sh"
AGENT="${1:-}"
ACTIVITY="${2:-Working}"
shift 2 2>/dev/null || true

if [ "${1:-}" = "--" ]; then shift; fi

if [ -z "$AGENT" ] || [ $# -eq 0 ]; then
  echo "Usage: office-dispatch <agent> <activity> -- <command...>" >&2
  exit 1
fi

# Emit session-start (spawned) on first invocation
"$EMIT" agent-spawned "$AGENT" --kind primary 2>/dev/null || true

# Set agent to working
"$EMIT" status "$AGENT" reading --activity "$ACTIVITY" 2>/dev/null

# Run the command, forwarding stdin and capturing exit code
EXIT_CODE=0
"$@" || EXIT_CODE=$?

if [ "$EXIT_CODE" -ne 0 ]; then
  # Failure: emit blocked status with exit code
  "$EMIT" status "$AGENT" blocked --activity "Exit code $EXIT_CODE" 2>/dev/null || true
  sleep 2
fi

# Set agent back to idle
"$EMIT" status "$AGENT" idle 2>/dev/null

exit $EXIT_CODE
```

- [ ] **Step 2: Verify script runs**

```bash
bash scripts/office-dispatch.sh codex "Test" -- echo "hello"
```

Expected: no errors, agent status updates sent

- [ ] **Step 3: Commit**

```bash
git add scripts/office-dispatch.sh
git commit -m "feat(14a): enrich dispatch wrapper with session start and failure detection"
```

---

### Task 4: Enriched Codex Normalizer

**Files:**
- Modify: `server/normalizers/codex.ts`
- Create: `server/normalizers/__tests__/codex.test.ts`

- [ ] **Step 1: Write fixture tests for Codex normalizer**

```typescript
// server/normalizers/__tests__/codex.test.ts
import { describe, it, expect } from 'vitest';
import { CodexNormalizer } from '../codex.js';

const normalizer = new CodexNormalizer();

describe('CodexNormalizer', () => {
  it('maps agent-spawned event', () => {
    const events = normalizer.normalize({
      eventType: 'spawned',
      agentId: 'codex',
      data: { id: 'codex', name: 'Codex', kind: 'primary' },
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.spawned');
    expect(events[0].source).toBe('codex');
    expect(events[0].channel).toBe('activity');
    expect(events[0].payload).toMatchObject({ id: 'codex', name: 'Codex', kind: 'primary' });
  });

  it('maps status_changed with displayActivity', () => {
    const events = normalizer.normalize({
      eventType: 'status_changed',
      agentId: 'codex',
      data: { id: 'codex', status: 'reading', displayActivity: 'Reviewing code' },
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.status_changed');
    expect(events[0].payload).toMatchObject({ id: 'codex', status: 'reading', displayActivity: 'Reviewing code' });
  });

  it('maps blocked status with reason', () => {
    const events = normalizer.normalize({
      eventType: 'status_changed',
      agentId: 'codex',
      data: { id: 'codex', status: 'blocked', blockedReason: 'Exit code 1' },
    });
    expect(events[0].payload).toMatchObject({ status: 'blocked', blockedReason: 'Exit code 1' });
  });

  it('maps archived event', () => {
    const events = normalizer.normalize({
      eventType: 'archived',
      agentId: 'codex',
      data: { id: 'codex', reason: 'Session ended' },
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.archived');
  });

  it('returns empty for unknown eventType', () => {
    const events = normalizer.normalize({ eventType: 'unknown_thing' });
    expect(events).toHaveLength(0);
  });

  it('returns empty for missing eventType', () => {
    const events = normalizer.normalize({ someField: 'value' });
    expect(events).toHaveLength(0);
  });

  it('sets channel to activity for agent events', () => {
    const events = normalizer.normalize({
      eventType: 'spawned',
      agentId: 'codex',
      data: { id: 'codex', name: 'Codex', kind: 'primary' },
    });
    expect(events[0].channel).toBe('activity');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run server/normalizers/__tests__/codex.test.ts`
Expected: FAIL (current stub doesn't set channel, doesn't properly map data fields)

- [ ] **Step 3: Implement enriched Codex normalizer**

Replace `server/normalizers/codex.ts`:

```typescript
import { v4 as uuid } from 'uuid';
import type { CanonicalEvent, EventType } from '../../shared/types.js';
import type { Normalizer } from './types.js';

const EVENT_TYPE_MAP: Record<string, EventType> = {
  spawned: 'agent.spawned',
  status_changed: 'agent.status_changed',
  archived: 'agent.archived',
  role_assigned: 'role.assigned',
  role_unassigned: 'role.unassigned',
  task_created: 'task.created',
  task_assigned: 'task.assigned',
  task_status_changed: 'task.status_changed',
  task_reassigned: 'task.reassigned',
  task_completed: 'task.completed',
  workflow_started: 'workflow.started',
  workflow_status_changed: 'workflow.status_changed',
  workflow_completed: 'workflow.completed',
  handoff_initiated: 'handoff.initiated',
  handoff_accepted: 'handoff.accepted',
};

const AGENT_EVENT_TYPES = new Set<EventType>([
  'agent.spawned', 'agent.status_changed', 'agent.archived',
]);

export class CodexNormalizer implements Normalizer {
  normalize(rawPayload: unknown): CanonicalEvent[] {
    const payload = rawPayload as Record<string, unknown>;
    const agentId = (payload.agentId as string) || 'codex';
    const eventType = payload.eventType as string;

    if (!eventType) return [];

    const canonicalType = EVENT_TYPE_MAP[eventType];
    if (!canonicalType) return [];

    const now = Date.now();
    const data = (payload.data as Record<string, unknown>) || {};
    const channel = AGENT_EVENT_TYPES.has(canonicalType) ? 'activity' as const : 'workflow' as const;

    return [{
      eventId: uuid(),
      type: canonicalType,
      timestamp: now,
      ingestedAt: now,
      source: 'codex',
      channel,
      sessionId: (payload.sessionId as string) || undefined,
      workflowId: (payload.workflowId as string) || (data.workflowId as string) || undefined,
      taskId: (payload.taskId as string) || (data.taskId as string) || undefined,
      schemaVersion: 1,
      payload: { ...data, id: data.id || agentId },
    }];
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run server/normalizers/__tests__/codex.test.ts`
Expected: PASS (all 7 tests)

- [ ] **Step 5: Commit**

```bash
git add server/normalizers/codex.ts server/normalizers/__tests__/codex.test.ts
git commit -m "feat(14a): replace Codex normalizer stub with enriched event mapping"
```

---

### Task 5: Enriched Gemini Normalizer

**Files:**
- Modify: `server/normalizers/gemini.ts`
- Create: `server/normalizers/__tests__/gemini.test.ts`

- [ ] **Step 1: Write fixture tests** (mirror Codex tests with `source: 'gemini'`)

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run server/normalizers/__tests__/gemini.test.ts`

- [ ] **Step 3: Implement enriched Gemini normalizer** (same structure as Codex, `source: 'gemini'`, default agentId `'gemini'`)

- [ ] **Step 4: Run tests to verify they pass**

- [ ] **Step 5: Commit**

```bash
git add server/normalizers/gemini.ts server/normalizers/__tests__/gemini.test.ts
git commit -m "feat(14a): replace Gemini normalizer stub with enriched event mapping"
```

---

### Task 6: Session Participation Parity

**Files:**
- Modify: `server/projections/session.ts`
- Modify: `server/projections/__tests__/session.test.ts`

- [ ] **Step 1: Write test for non-Claude session activation**

Add to `server/projections/__tests__/session.test.ts`:

```typescript
it('activates session on codex agent.spawned event', () => {
  handler.apply(makeEvent({
    type: 'agent.spawned',
    source: 'codex',
    payload: { id: 'codex', name: 'Codex', kind: 'primary' },
  }));
  const state = handler.getState();
  expect(state.mode).toBe('live');
  expect(state.activeAgentSources['codex']).toBe('codex');
});
```

Note: `makeEvent` in this test file uses a single-object signature `makeEvent(overrides: Partial<CanonicalEvent>)`. Match that pattern.

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Update `SessionProjectionHandler.apply`**

In `server/projections/session.ts`, extend the session activation logic to handle non-Claude sources. When a non-Claude `agent.spawned` event arrives, update `activeAgentSources` and derive mode as live if any source is active. Do NOT trigger session reset for non-Claude sessionId changes — only Claude triggers full rollover.

- [ ] **Step 4: Run all session tests**

Run: `npx vitest run server/projections/__tests__/session.test.ts`
Expected: ALL PASS

- [ ] **Step 5: Commit**

```bash
git add server/projections/session.ts server/projections/__tests__/session.test.ts
git commit -m "feat(14a): session participation parity for non-Claude sources"
```

---

### Task 7: Cross-Source Parity Tests

**Files:**
- Create: `server/normalizers/__tests__/parity.test.ts`

- [ ] **Step 1: Write parity tests**

```typescript
// server/normalizers/__tests__/parity.test.ts
import { describe, it, expect } from 'vitest';
import { ClaudeNormalizer } from '../claude.js';
import { CodexNormalizer } from '../codex.js';
import { GeminiNormalizer } from '../gemini.js';

describe('Cross-source canonical parity', () => {
  it('agent spawn produces comparable events across sources', () => {
    const claude = new ClaudeNormalizer().normalize({
      hook_event_name: 'SessionStart', session_id: 's1',
    });
    const codex = new CodexNormalizer().normalize({
      eventType: 'spawned', agentId: 'codex',
      data: { id: 'codex', name: 'Codex', kind: 'primary' },
    });
    const gemini = new GeminiNormalizer().normalize({
      eventType: 'spawned', agentId: 'gemini',
      data: { id: 'gemini', name: 'Gemini', kind: 'primary' },
    });

    // All produce exactly 1 agent.spawned event
    expect(claude).toHaveLength(1);
    expect(codex).toHaveLength(1);
    expect(gemini).toHaveLength(1);

    for (const events of [claude, codex, gemini]) {
      expect(events[0].type).toBe('agent.spawned');
      expect(events[0].schemaVersion).toBe(1);
      expect(events[0].payload).toHaveProperty('id');
      expect(events[0].payload).toHaveProperty('kind', 'primary');
    }
  });

  it('status change produces comparable events across sources', () => {
    const claude = new ClaudeNormalizer().normalize({
      hook_event_name: 'PostToolUse', tool_name: 'Read', session_id: 's1',
    });
    const codex = new CodexNormalizer().normalize({
      eventType: 'status_changed', agentId: 'codex',
      data: { id: 'codex', status: 'reading', displayActivity: 'Reading file' },
    });

    for (const events of [claude, codex]) {
      expect(events).toHaveLength(1);
      expect(events[0].type).toBe('agent.status_changed');
    }
  });
});
```

- [ ] **Step 2: Run tests**

Run: `npx vitest run server/normalizers/__tests__/parity.test.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add server/normalizers/__tests__/parity.test.ts
git commit -m "test(14a): add cross-source canonical parity tests"
```

- [ ] **Step 4: Run full test suite**

Run: `npx vitest run`
Expected: All tests pass (114 existing + new tests)

- [ ] **Step 5: Run typecheck**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 6: Milestone commit — Phase 14a complete**

```bash
git commit --allow-empty -m "chore: Phase 14a Signal Integrity complete"
```

---

## Phase 14b: Attention Ops Layer

### Task 8: Configurable Thresholds

**Files:**
- Create: `config/attention.json`
- Create: `server/projections/attentionConfig.ts`

- [ ] **Step 1: Create `config/attention.json`**

```json
{
  "blocked_agent_timeout_ms": 30000,
  "waiting_on_user_timeout_ms": 60000,
  "orphaned_task_timeout_ms": 120000,
  "stalled_handoff_timeout_ms": 180000,
  "silent_cost_burn_window_ms": 300000,
  "silent_cost_burn_min_rate": 500,
  "stuck_swarm_min_subs": 3,
  "stuck_swarm_timeout_ms": 300000,
  "session_drift_timeout_ms": 600000,
  "stalled_workflow_timeout_ms": 900000
}
```

- [ ] **Step 2: Create config loader**

```typescript
// server/projections/attentionConfig.ts
import { readFileSync } from 'fs';
import { resolve } from 'path';

export interface AttentionConfig {
  blocked_agent_timeout_ms: number;
  waiting_on_user_timeout_ms: number;
  orphaned_task_timeout_ms: number;
  stalled_handoff_timeout_ms: number;
  silent_cost_burn_window_ms: number;
  silent_cost_burn_min_rate: number;
  stuck_swarm_min_subs: number;
  stuck_swarm_timeout_ms: number;
  session_drift_timeout_ms: number;
  stalled_workflow_timeout_ms: number;
}

const DEFAULTS: AttentionConfig = {
  blocked_agent_timeout_ms: 30000,
  waiting_on_user_timeout_ms: 60000,
  orphaned_task_timeout_ms: 120000,
  stalled_handoff_timeout_ms: 180000,
  silent_cost_burn_window_ms: 300000,
  silent_cost_burn_min_rate: 500,
  stuck_swarm_min_subs: 3,
  stuck_swarm_timeout_ms: 300000,
  session_drift_timeout_ms: 600000,
  stalled_workflow_timeout_ms: 900000,
};

export function loadAttentionConfig(): AttentionConfig {
  try {
    const raw = readFileSync(resolve('config/attention.json'), 'utf-8');
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add config/attention.json server/projections/attentionConfig.ts
git commit -m "feat(14b): add configurable attention thresholds with conservative defaults"
```

---

### Task 9: IssueEvaluator — Core + Tests

**Files:**
- Create: `server/projections/issueEvaluator.ts`
- Create: `server/projections/__tests__/issueEvaluator.test.ts`

This is the largest task. Split into test-first cycles per issue class.

- [ ] **Step 1: Write test for `blocked_agent`**

```typescript
// server/projections/__tests__/issueEvaluator.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { IssueEvaluator } from '../issueEvaluator.js';
import { loadAttentionConfig } from '../attentionConfig.js';
import type { AgentProjection, TaskProjection, WorkflowProjection } from '../../../shared/types.js';

function makeProjections(overrides: {
  agents?: Partial<AgentProjection>;
  tasks?: Partial<TaskProjection>;
  workflows?: Partial<WorkflowProjection>;
  timeline?: Array<{ timestamp: number; tokenUsage?: { totalTokens: number } }>;
} = {}) {
  return {
    agents: { active: {}, archived: {}, ...overrides.agents },
    tasks: { tasks: {}, ...overrides.tasks },
    workflows: { workflows: {}, ...overrides.workflows },
    timeline: overrides.timeline || [],
  };
}

describe('IssueEvaluator', () => {
  let evaluator: IssueEvaluator;

  beforeEach(() => {
    evaluator = new IssueEvaluator(loadAttentionConfig());
  });

  it('detects blocked_agent after threshold', () => {
    const now = Date.now();
    const projections = makeProjections({
      agents: {
        active: {
          claude: {
            id: 'claude', name: 'Claude', kind: 'primary', identity: 'claude',
            status: 'blocked', blockedReason: 'Permission denied',
            childIds: [], spawnedAt: now - 60000, lastEventAt: now - 31000,
          } as any,
        },
      },
    });
    evaluator.evaluate(projections, now);
    const items = evaluator.getState();
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('blocked_agent');
    expect(items[0].severity).toBe('critical');
    expect(items[0].sourceConfidence).toBe('exact');
  });

  it('does not flag blocked_agent before threshold', () => {
    const now = Date.now();
    const projections = makeProjections({
      agents: {
        active: {
          claude: {
            id: 'claude', name: 'Claude', kind: 'primary', identity: 'claude',
            status: 'blocked', childIds: [], spawnedAt: now, lastEventAt: now,
          } as any,
        },
      },
    });
    evaluator.evaluate(projections, now);
    expect(evaluator.getState()).toHaveLength(0);
  });

  it('reset clears all items', () => {
    const now = Date.now();
    const projections = makeProjections({
      agents: {
        active: {
          claude: {
            id: 'claude', name: 'Claude', kind: 'primary', identity: 'claude',
            status: 'blocked', childIds: [], spawnedAt: now - 60000, lastEventAt: now - 31000,
          } as any,
        },
      },
    });
    evaluator.evaluate(projections, now);
    expect(evaluator.getState().length).toBeGreaterThan(0);
    evaluator.reset();
    expect(evaluator.getState()).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run server/projections/__tests__/issueEvaluator.test.ts`
Expected: FAIL (file doesn't exist)

- [ ] **Step 3: Implement IssueEvaluator skeleton + blocked_agent rule**

```typescript
// server/projections/issueEvaluator.ts
import { v4 as uuid } from 'uuid';
import type { AgentProjection, TaskProjection, WorkflowProjection, CanonicalEvent } from '../../shared/types.js';
import type { AttentionItem } from '../../shared/attention.js';
import type { AttentionConfig } from './attentionConfig.js';
import { SOURCE_CAPABILITIES } from '../../shared/capabilities.js';

interface EvaluationContext {
  agents: AgentProjection;
  tasks: TaskProjection;
  workflows: WorkflowProjection;
  timeline: CanonicalEvent[];
}

export class IssueEvaluator {
  private items: AttentionItem[] = [];
  private config: AttentionConfig;

  constructor(config: AttentionConfig) {
    this.config = config;
  }

  evaluate(ctx: EvaluationContext, now: number = Date.now()): void {
    const items: AttentionItem[] = [];
    this.evaluateBlockedAgents(ctx, now, items);
    this.evaluateWaitingOnUser(ctx, now, items);
    this.evaluateOrphanedTasks(ctx, now, items);
    this.evaluateStalledHandoffs(ctx, now, items);
    this.evaluateSilentCostBurn(ctx, now, items);
    this.evaluateStuckSwarm(ctx, now, items);
    this.evaluateSessionDrift(ctx, now, items);
    this.evaluateStalledWorkflows(ctx, now, items);
    this.items = items;
  }

  getState(): AttentionItem[] {
    return this.items;
  }

  reset(): void {
    this.items = [];
  }

  private confidence(source: string): 'exact' | 'inferred' {
    const cap = SOURCE_CAPABILITIES[source as keyof typeof SOURCE_CAPABILITIES];
    return cap?.sessionLifecycle === 'exact' ? 'exact' : 'inferred';
  }

  private evaluateBlockedAgents(ctx: EvaluationContext, now: number, items: AttentionItem[]): void {
    for (const agent of Object.values(ctx.agents.active)) {
      if (agent.status !== 'blocked') continue;
      const elapsed = now - agent.lastEventAt;
      if (elapsed < this.config.blocked_agent_timeout_ms) continue;
      items.push({
        id: `blocked-${agent.id}`,
        kind: 'blocked_agent',
        severity: 'critical',
        agentId: agent.id,
        summary: `${agent.name} blocked: ${agent.blockedReason || 'unknown reason'}`,
        evidence: `Status: blocked for ${Math.round(elapsed / 1000)}s`,
        firstSeenAt: agent.lastEventAt,
        sourceConfidence: this.confidence(agent.identity),
        actions: [
          { label: 'Focus Terminal', actionType: 'focus_terminal', targetId: agent.id },
          { label: 'Open Transcript', actionType: 'open_transcript', targetId: agent.id },
        ],
      });
    }
  }

  // Stub methods — each will be implemented and tested individually
  private evaluateWaitingOnUser(_ctx: EvaluationContext, _now: number, _items: AttentionItem[]): void {}
  private evaluateOrphanedTasks(_ctx: EvaluationContext, _now: number, _items: AttentionItem[]): void {}
  private evaluateStalledHandoffs(_ctx: EvaluationContext, _now: number, _items: AttentionItem[]): void {}
  private evaluateSilentCostBurn(_ctx: EvaluationContext, _now: number, _items: AttentionItem[]): void {}
  private evaluateStuckSwarm(_ctx: EvaluationContext, _now: number, _items: AttentionItem[]): void {}
  private evaluateSessionDrift(_ctx: EvaluationContext, _now: number, _items: AttentionItem[]): void {}
  private evaluateStalledWorkflows(_ctx: EvaluationContext, _now: number, _items: AttentionItem[]): void {}
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run server/projections/__tests__/issueEvaluator.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add server/projections/issueEvaluator.ts server/projections/__tests__/issueEvaluator.test.ts
git commit -m "feat(14b): IssueEvaluator skeleton with blocked_agent rule + tests"
```

- [ ] **Step 6: Implement remaining 7 issue classes (TDD per class)**

For each of the remaining classes (`waiting_on_user`, `orphaned_task`, `stalled_handoff`, `silent_cost_burn`, `stuck_swarm`, `session_drift`, `stalled_workflow`):
1. Write failing test with appropriate projection state
2. Implement the evaluation method
3. Run tests to verify pass
4. Commit

Pay special attention to:
- `silent_cost_burn`: scan `ctx.timeline` for events with `tokenUsage` within the window, sum `totalTokens`, compute rate. If no `tokenUsage` events exist, skip (no false alerts).
- `stuck_swarm`: count active sub-agents (`kind === 'sub'`), check if any task completed recently.
- `archive_agent` action: ONLY on stale sub-agents (>10min idle, no active task, not blocked). NEVER on primaries.

- [ ] **Step 7: Run full test suite**

Run: `npx vitest run`
Expected: All pass

---

### Task 10: Wire IssueEvaluator into ProjectionEngine

**Files:**
- Modify: `server/projections/engine.ts`
- Modify: `server/broadcast/websocket.ts`
- Modify: `server/routes/api.ts`

- [ ] **Step 1: Add IssueEvaluator to ProjectionEngine**

In `server/projections/engine.ts`:
- Import `IssueEvaluator` and `loadAttentionConfig`
- Import `AttentionItem` from `../../shared/attention.js`
- Add `readonly attention = new IssueEvaluator(loadAttentionConfig());` to class fields
- Add `attention?: AttentionItem[];` to `ProjectionResult` interface
- In `apply()`, after all handlers run, call:
  ```typescript
  this.attention.evaluate({
    agents: this.agents.getState(),
    tasks: this.tasks.getState(),
    workflows: this.workflows.getState(),
    timeline: this.timeline.getState().events,
  });
  const attentionItems = this.attention.getState();
  if (attentionItems.length > 0) result.attention = attentionItems;
  ```
  Note: The spec says `apply(event, projections)` but the plan implements `evaluate(context)` — a full-state re-scan after each event. This is a deliberate simplification for v1; per-event incremental evaluation can optimize later.
- Always include `attention` in broadcast when items > 0; omit when empty (saves bandwidth)
- In `getFullState()`, add `attention: this.attention.getState()`
- In `reset()` and `archiveCurrentSession()`, call `this.attention.reset()`

- [ ] **Step 2: Update WsBroadcaster to include attention**

In `server/broadcast/websocket.ts`:
- The `broadcast()` method builds `WsBroadcastMessage` — add `attention` from `projectionResult.attention`
- The `broadcastSnapshot()` method gets full state — attention is already in `getFullState()`

- [ ] **Step 3: Add `/api/attention` endpoint**

In `server/routes/api.ts`:

```typescript
router.get('/attention', (_req, res) => {
  res.json(deps.projections.attention.getState());
});
```

- [ ] **Step 4: Typecheck + run tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors, all tests pass

- [ ] **Step 5: Commit**

```bash
git add server/projections/engine.ts server/broadcast/websocket.ts server/routes/api.ts
git commit -m "feat(14b): wire IssueEvaluator into projection engine, broadcast, and API"
```

---

### Task 11: Client-Side Attention State + AttentionQueue 2.0

**Files:**
- Modify: `client/store/state.ts`
- Modify: `client/store/connection.ts`
- Modify: `client/components/AttentionQueue.tsx`
- Modify: `client/components/TopBar.tsx`

- [ ] **Step 1: Add attention to Zustand store**

In `client/store/state.ts`:
- Import `AttentionItem` from `@shared/attention`
- Add `attention: AttentionItem[]` to `OfficeStore` interface (default: `[]`)
- In `applyEvent` batch loop initialization (where `agents`, `tasks`, etc. are declared), add:
  ```typescript
  let attention = store.attention;
  ```
  Then inside the for loop: `if (m.attention) attention = m.attention;`
  Include `attention` in the final `set({...})` call alongside `agents`, `tasks`, etc.
- In `setFullState`, include `attention: snapshot.attention || []` in the `set({...})` call

- [ ] **Step 2: Handle attention in connection**

No changes needed — `connection.ts` passes raw messages to store methods which now handle attention.

- [ ] **Step 3: Rewrite AttentionQueue.tsx**

Remove all client-side `computeAttentionItems()` logic. Replace with server-driven rendering:

- Read `attention` from `useOfficeStore`
- Render each `AttentionItem` with severity icon, summary, time-since, source badge
- Show "(estimated)" for `sourceConfidence === 'inferred'`
- Expandable detail row with evidence
- Action buttons (safe actions always, `archive_agent` only when present)
- 0 items → "All clear" indicator
- Export `useAttentionCount` hook reading from `store.attention.length`

- [ ] **Step 4: Update TopBar attention badge**

Update `TopBar.tsx` to use new `useAttentionCount` that reads from server-driven store state.

- [ ] **Step 5: Typecheck + verify**

Run: `npx tsc --noEmit`

- [ ] **Step 6: Commit**

```bash
git add client/store/state.ts client/components/AttentionQueue.tsx client/components/TopBar.tsx
git commit -m "feat(14b): server-driven AttentionQueue 2.0, remove client-side heuristics"
```

---

### Task 12: Ops Digest Panel

**Files:**
- Create: `client/components/OpsDigest.tsx`
- Modify: `client/App.tsx`

- [ ] **Step 1: Create OpsDigest component**

Compact, collapsible panel reading from existing Zustand store data (timeline, tasks, agents). Computes deltas for selected time window (5m/15m/session). Max ~8 bullet points.

- [ ] **Step 2: Add to App.tsx sidebar**

Insert `<OpsDigest />` in the sidebar layout, after AttentionQueue.

- [ ] **Step 3: Verify in browser**

Open `http://localhost:5173`, check OpsDigest renders with time window toggle.

- [ ] **Step 4: Commit**

```bash
git add client/components/OpsDigest.tsx client/App.tsx
git commit -m "feat(14b): add compact Ops Digest panel"
```

---

### Task 13: Transcript-Linked Debugging

**Files:**
- Modify: `client/components/AttentionQueue.tsx`

- [ ] **Step 1: Add "Inspect" button to attention items**

For items with `actionType === 'open_transcript'`, the button opens the TranscriptDrawer via `store.openInspector()`. Only show when transcript linking confidence is `exact` or `likely` (check via fetch to `/api/inspector/event/:eventId/context`).

- [ ] **Step 2: Commit**

```bash
git add client/components/AttentionQueue.tsx
git commit -m "feat(14b): transcript-linked debugging in attention items"
```

- [ ] **Step 3: Milestone — Phase 14b complete**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors, all tests pass

```bash
git commit --allow-empty -m "chore: Phase 14b Attention Ops Layer complete"
```

---

## Phase 14c: Ambient Utility

### Task 14: Desk Operational Indicators

**Files:**
- Modify: `client/canvas/renderOverlays.ts`

- [ ] **Step 1: Add `drawDeskIndicators` function**

In `renderOverlays.ts`, add a function that reads `store.attention` and per-agent task state to draw:
- Amber 1-2px LED on desk edge for warning items
- Blinking LED (max 2Hz) for critical items
- Paper rectangles (3x1px, `#e0e0d8` with shadow bottom edge) for idle agents with pending tasks
- Small paper stack (max 4px) for completed tasks this session

All drawn in the dynamic rendering pass. Use `WORKSTATIONS[agentId]` for positioning. Use `MAX_OPS_OVERLAY_ALPHA = 0.08` constant.

- [ ] **Step 2: Call from renderer orchestrator**

Wire `drawDeskIndicators` into `renderer.ts` after agent rendering, before foreground overlays.

- [ ] **Step 3: Verify in browser** — check indicators appear with demo/simulated attention items

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderOverlays.ts client/canvas/renderer.ts
git commit -m "feat(14c): desk operational indicators — LED, paper stacks, dynamic rendering"
```

---

### Task 15: Attention-Severity Ambient Overlay

**Files:**
- Modify: `client/canvas/renderOverlays.ts`
- Modify: `client/canvas/circadian.ts` (optional — may not need changes if overlay is separate)

- [ ] **Step 1: Add desk-local tint**

Per-desk `fillRect` (~48x20px) at alpha ≤ 0.08 in attention-severity color, centered on `WORKSTATIONS[agentId]`. Drawn after agent sprite, before foreground.

- [ ] **Step 2: Add room-wide secondary tint**

Only when ≥2 agents have warning/critical items. Subtle vignette color shift using existing vignette constants. Max alpha 0.08.

- [ ] **Step 3: Verify in browser** — healthy work = no tint. Simulated blocked agent = localized amber desk tint.

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderOverlays.ts
git commit -m "feat(14c): attention-severity ambient overlay — localized then room-wide"
```

---

### Task 16: "All Clear" State + Activity × Attention Matrix

**Files:**
- Modify: `client/canvas/renderBackground.ts`
- Modify: `client/canvas/renderOverlays.ts`

- [ ] **Step 1: Add 1px green LED on server rack when attention queue is empty**

In `renderBackground.ts` dynamic pass, draw a 1px `#40c040` rect at the server rack LED grid position when `store.attention.length === 0`.

- [ ] **Step 2: Refine activity × attention matrix**

In the ambient vitality system, adjust the activity scalar to also consider attention state:
- High activity + no issues = energetic (existing behavior)
- High activity + issues = suppress steam, keep fast LEDs
- Low activity + issues = suppress steam

- [ ] **Step 3: Verify in browser** — "all clear" shows green LED, no tints. Issues present suppresses steam.

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderBackground.ts client/canvas/renderOverlays.ts
git commit -m "feat(14c): all-clear server rack LED + activity×attention matrix"
```

---

### Task 17: Final Validation

- [ ] **Step 1: Full typecheck**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 2: Full test suite**

Run: `npx vitest run`
Expected: All tests pass (114 existing + ~30+ new)

- [ ] **Step 3: Visual verification in browser**

Check at `http://localhost:5173`:
- Demo mode: attention items appear from simulated events
- "All clear" state: room looks identical to v0.13.1 + green server rack LED
- Attention items show in rewritten queue with severity icons
- OpsDigest shows session summary
- Desk indicators visible for agents with attention items
- Source badges show "(estimated)" for non-Claude

- [ ] **Step 4: Update CHANGELOG.md**

Add Phase 14 entry with features, design rationale, tests.

- [ ] **Step 5: Bump version**

Update `package.json` version to `0.14.0`.

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "chore: bump to v0.14.0 — Phase 14 The Operations Room complete"
```
