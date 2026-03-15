# Phase 7a.1a — Persistence + Replay Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist live events to an append-only JSONL file so Agent Office survives server restarts with full state reconstruction.

**Architecture:** Add file-backed persistence to `EventStore`. On append, write one JSON line to `data/events.jsonl` (sync for v1). On startup, replay persisted events through `ProjectionEngine.apply()` and rebuild the validator dedup set. Demo/simulate events are never persisted — they exist only in memory.

**Tech Stack:** Node.js `fs` (appendFileSync, readFileSync), JSONL format, existing event-sourcing pipeline

**Spec:** `docs/PHASE_7.md` section 7a.1a

---

## File Map

| File | Action | Purpose |
|------|--------|---------|
| `server/events/store.ts` | Modify | Add JSONL persistence: `loadFromDisk()`, `appendToDisk()`, `compact()` |
| `server/index.ts` | Modify | Add startup replay loop before `server.listen()` |
| `server/routes/ingest.ts` | Modify | Pass `{ persist: true }` to `store.append()` |
| `server/simulation/engine.ts` | Modify | Pass `{ persist: false }` to `store.append()` |
| `server/events/__tests__/store.test.ts` | Create | Test persistence, replay, corruption tolerance, compaction |
| `.gitignore` | Modify | Add `data/` to prevent committing event logs |

---

## Task 1: EventStore File Persistence

**Files:**
- Modify: `server/events/store.ts`
- Create: `server/events/__tests__/store.test.ts`

- [ ] **Step 1: Write failing tests for persistence**

Create `server/events/__tests__/store.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { EventStore } from '../store.js';
import type { CanonicalEvent } from '../../../shared/types.js';

function makeEvent(id: string, source: string = 'claude'): CanonicalEvent {
  return {
    eventId: id,
    type: 'agent.status_changed',
    timestamp: Date.now(),
    ingestedAt: Date.now(),
    source: source as CanonicalEvent['source'],
    schemaVersion: 1,
    payload: { id: 'claude', status: 'typing' },
  };
}

describe('EventStore persistence', () => {
  let dataDir: string;

  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), 'agent-office-test-'));
  });

  afterEach(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('creates data directory if it does not exist', () => {
    const nested = join(dataDir, 'sub', 'dir');
    const store = new EventStore({ dataDir: nested });
    store.append(makeEvent('e1'), { persist: true });
    expect(existsSync(join(nested, 'events.jsonl'))).toBe(true);
  });

  it('appends events to JSONL file when persist is true', () => {
    const store = new EventStore({ dataDir });
    store.append(makeEvent('e1'), { persist: true });
    store.append(makeEvent('e2'), { persist: true });
    const lines = readFileSync(join(dataDir, 'events.jsonl'), 'utf-8').trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]).eventId).toBe('e1');
    expect(JSON.parse(lines[1]).eventId).toBe('e2');
  });

  it('does NOT write to disk when persist is false', () => {
    const store = new EventStore({ dataDir });
    store.append(makeEvent('e1'), { persist: false });
    const filePath = join(dataDir, 'events.jsonl');
    expect(existsSync(filePath)).toBe(false);
  });

  it('does NOT write to disk when no options passed (default)', () => {
    const store = new EventStore({ dataDir });
    store.append(makeEvent('e1'));
    const filePath = join(dataDir, 'events.jsonl');
    expect(existsSync(filePath)).toBe(false);
  });

  it('loads persisted events from JSONL on construction', () => {
    // Write events manually
    const events = [makeEvent('e1'), makeEvent('e2'), makeEvent('e3')];
    writeFileSync(
      join(dataDir, 'events.jsonl'),
      events.map(e => JSON.stringify(e)).join('\n') + '\n',
    );
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(3);
    expect(store.getPersistedEvents()[0].eventId).toBe('e1');
  });

  it('skips malformed trailing line without crashing', () => {
    writeFileSync(
      join(dataDir, 'events.jsonl'),
      JSON.stringify(makeEvent('e1')) + '\n' + '{"truncated',
    );
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(1);
    expect(store.getPersistedEvents()[0].eventId).toBe('e1');
  });

  it('skips malformed middle line and continues', () => {
    const lines = [
      JSON.stringify(makeEvent('e1')),
      'not-valid-json',
      JSON.stringify(makeEvent('e3')),
    ];
    writeFileSync(join(dataDir, 'events.jsonl'), lines.join('\n') + '\n');
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(2);
    expect(store.getPersistedEvents()[0].eventId).toBe('e1');
    expect(store.getPersistedEvents()[1].eventId).toBe('e3');
  });

  it('handles empty JSONL file', () => {
    writeFileSync(join(dataDir, 'events.jsonl'), '');
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(0);
  });

  it('handles missing JSONL file', () => {
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(0);
  });

  it('compacts when persisted count exceeds cap', () => {
    const store = new EventStore({ dataDir, maxPersistedEvents: 5 });
    for (let i = 0; i < 8; i++) {
      store.append(makeEvent(`e${i}`), { persist: true });
    }
    // After compaction, file should have last 5 events
    const lines = readFileSync(join(dataDir, 'events.jsonl'), 'utf-8').trim().split('\n');
    expect(lines.length).toBeLessThanOrEqual(5);
    expect(JSON.parse(lines[0]).eventId).toBe('e3');
  });

  it('works without dataDir (in-memory only, backward compatible)', () => {
    const store = new EventStore();
    store.append(makeEvent('e1'));
    store.append(makeEvent('e2'));
    expect(store.count()).toBe(2);
    expect(store.getPersistedEvents()).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run server/events/__tests__/store.test.ts`
Expected: FAIL — `EventStore` constructor does not accept options yet.

- [ ] **Step 3: Implement EventStore persistence**

Replace `server/events/store.ts` with:

```typescript
import { appendFileSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import type { CanonicalEvent } from './types.js';

const MAX_EVENTS = 10_000;
const DEFAULT_MAX_PERSISTED = 10_000;
const JSONL_FILENAME = 'events.jsonl';

export interface EventStoreOptions {
  dataDir?: string;
  maxPersistedEvents?: number;
}

export class EventStore {
  private events: CanonicalEvent[] = [];
  private readonly dataDir: string | null;
  private readonly jsonlPath: string | null;
  private readonly maxPersisted: number;
  private persistedCount = 0;

  constructor(options?: EventStoreOptions) {
    this.dataDir = options?.dataDir ?? null;
    this.maxPersisted = options?.maxPersistedEvents ?? DEFAULT_MAX_PERSISTED;

    if (this.dataDir) {
      if (!existsSync(this.dataDir)) {
        mkdirSync(this.dataDir, { recursive: true });
      }
      this.jsonlPath = join(this.dataDir, JSONL_FILENAME);
      this.persistedCount = this.countPersistedLines();
    } else {
      this.jsonlPath = null;
    }
  }

  append(event: CanonicalEvent, options?: { persist?: boolean }): void {
    this.events.push(event);
    if (this.events.length > MAX_EVENTS) {
      this.events = this.events.slice(this.events.length - MAX_EVENTS);
    }

    if (options?.persist && this.jsonlPath) {
      this.appendToDisk(event);
      this.persistedCount++;

      if (this.persistedCount > this.maxPersisted) {
        this.compact();
      }
    }
  }

  getAll(): CanonicalEvent[] {
    return this.events;
  }

  /** Load persisted events from disk. Called once at startup for replay. */
  getPersistedEvents(): CanonicalEvent[] {
    return this.loadFromDisk();
  }

  getRecent(limit: number): CanonicalEvent[] {
    return this.events.slice(-limit);
  }

  count(): number {
    return this.events.length;
  }

  clear(): void {
    this.events = [];
    // Note: clear() does NOT truncate persisted events on disk.
    // This is intentional — demo reset (which calls clear()) must not
    // affect live persistence. Only compact() rewrites the file.
  }

  private loadFromDisk(): CanonicalEvent[] {
    if (!this.jsonlPath || !existsSync(this.jsonlPath)) {
      return [];
    }

    const content = readFileSync(this.jsonlPath, 'utf-8');
    if (!content.trim()) return [];

    const lines = content.split('\n');
    const events: CanonicalEvent[] = [];
    let skipped = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      try {
        events.push(JSON.parse(line) as CanonicalEvent);
      } catch {
        skipped++;
        console.warn(`[persistence] Skipping malformed line ${i + 1} in ${this.jsonlPath}`);
      }
    }

    if (skipped > 0 || events.length > 0) {
      console.log(`[persistence] Loaded ${events.length} events (${skipped} skipped) from ${this.jsonlPath}`);
    }

    return events;
  }

  private appendToDisk(event: CanonicalEvent): void {
    if (!this.jsonlPath) return;
    appendFileSync(this.jsonlPath, JSON.stringify(event) + '\n', 'utf-8');
  }

  private countPersistedLines(): number {
    if (!this.jsonlPath || !existsSync(this.jsonlPath)) return 0;
    const content = readFileSync(this.jsonlPath, 'utf-8');
    if (!content.trim()) return 0;
    return content.trim().split('\n').length;
  }

  private compact(): void {
    if (!this.jsonlPath) return;

    // Re-read and keep last maxPersisted events
    // Note: not crash-safe (in-place rewrite). Acceptable for v1.
    // Future improvement: write to tmp file then rename (atomic swap).
    const events = this.loadFromDisk();
    const kept = events.slice(-this.maxPersisted);
    writeFileSync(
      this.jsonlPath,
      kept.map(e => JSON.stringify(e)).join('\n') + (kept.length > 0 ? '\n' : ''),
      'utf-8',
    );
    this.persistedCount = kept.length;
    console.log(`[persistence] Compacted to ${kept.length} events`);
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run server/events/__tests__/store.test.ts`
Expected: All 10 tests PASS.

- [ ] **Step 5: Run full test suite to verify no regressions**

Run: `npx vitest run`
Expected: All tests pass. Existing code that calls `store.append(event)` without options continues to work (no persist by default = backward compatible).

- [ ] **Step 6: Type check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 7: Commit**

```bash
git add server/events/store.ts server/events/__tests__/store.test.ts
git commit -m "feat(7a.1a): EventStore JSONL persistence with corruption-tolerant loading"
```

---

## Task 2: Wire Persistence Flags in Ingest and Simulation

**Files:**
- Modify: `server/routes/ingest.ts:31`
- Modify: `server/simulation/engine.ts:165`

- [ ] **Step 1: Update ingest.ts to persist non-simulate events**

In `server/routes/ingest.ts`, change the `processEvent` function at line 31:

```typescript
// Before:
deps.store.append(event);

// After:
deps.store.append(event, { persist: event.source !== 'simulate' });
```

This ensures all live events (claude, codex, gemini, manual) are persisted, while simulation/demo events are memory-only.

- [ ] **Step 2: Update simulation engine to explicitly not persist**

In `server/simulation/engine.ts`, change line 165:

```typescript
// Before:
this.store.append(event);

// After:
this.store.append(event, { persist: false });
```

This is explicitly `false` rather than relying on the default — makes the intent clear and protects against future default changes.

- [ ] **Step 3: Verify simulation reset doesn't touch disk**

The existing `reset()` at line 94-108 calls `this.store.clear()`. Since `clear()` intentionally does NOT truncate the JSONL file (as documented in the implementation), demo reset is safe. No changes needed.

- [ ] **Step 4: Type check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add server/routes/ingest.ts server/simulation/engine.ts
git commit -m "feat(7a.1a): wire persist flags — live events to disk, demo events memory-only"
```

---

## Task 3: Startup Replay Loop

**Files:**
- Modify: `server/index.ts`
- Modify: `.gitignore`

- [ ] **Step 1: Add data/ to .gitignore**

Append to `.gitignore`:

```
# Event persistence
data/
```

- [ ] **Step 2: Update server/index.ts with replay on startup**

Replace the EventStore construction and add a replay block before `server.listen()`:

```typescript
// Replace line 18:
// const store = new EventStore();
// With:
import { resolve } from 'path';
const dataDir = process.env.AGENT_OFFICE_DATA_DIR || resolve(process.cwd(), 'data');
const store = new EventStore({ dataDir });

// Add before server.listen() (before line 44):
// ── Replay persisted events ──
const persisted = store.getPersistedEvents();
if (persisted.length > 0) {
  const replayStart = Date.now();
  let replayed = 0;
  for (const event of persisted) {
    validator.markSeen(event);
    store.append(event);  // Rebuild in-memory buffer (Codex BLOCKER #1: /api/events needs this)
    projections.apply(event);
    replayed++;
  }
  console.log(`[persistence] Replayed ${replayed} events in ${Date.now() - replayStart}ms`);
}

// Note on replay nondeterminism (Codex BLOCKER #2):
// archiveCurrentSession() uses Date.now() for synthetic events during session resets.
// During replay this produces different timestamps than the original run.
// This is acceptable for 7a.1a — the state is functionally correct (agents archived,
// workflows completed) even if synthetic timestamps differ. The full deterministic
// replay fix (parameterized clock) is scoped to 7a.1b.
```

- [ ] **Step 3: Test manually — full lifecycle**

```bash
# Kill server, restart fresh
lsof -ti :3001 | xargs kill -9 2>/dev/null; sleep 2
npm run dev &
sleep 5

# Emit some events
EMIT="$HOME/Documents/Claude_Workplace/Agent_Office/scripts/office-emit.sh"
"$EMIT" agent-spawned claude --kind primary --name Claude
eval $("$EMIT" session-start "Persistence test")
export OFFICE_SESSION_ID OFFICE_WORKFLOW_ID
TASK_ID=$("$EMIT" task-created "Test task" --assignee claude)

# Verify events were persisted
cat data/events.jsonl | wc -l
# Expected: 4+ lines (workflow.started, agent.spawned, task.created, task.assigned)

# Kill server (simulate crash)
lsof -ti :3001 | xargs kill -9 2>/dev/null; sleep 2

# Restart
npm run dev &
sleep 5

# Verify state was reconstructed
curl -s http://localhost:3001/api/agents | python3 -c "
import sys,json; d=json.load(sys.stdin)
print('Active:', list(d['active'].keys()))
"
# Expected: Active: ['claude']
```

- [ ] **Step 4: Test — demo events not persisted**

```bash
# With server running, run a demo
curl -s -X POST http://localhost:3001/api/simulate/start
sleep 3
curl -s -X POST http://localhost:3001/api/simulate/reset

# Check JSONL — should have NO simulate events
grep '"simulate"' data/events.jsonl | wc -l
# Expected: 0
```

- [ ] **Step 5: Test — corruption tolerance**

```bash
# Append a corrupted line
echo '{"truncated' >> data/events.jsonl

# Restart server
lsof -ti :3001 | xargs kill -9 2>/dev/null; sleep 2
npm run dev &
sleep 5

# Server should start with warning, state reconstructed from valid events
curl -s http://localhost:3001/api/agents | python3 -c "
import sys,json; d=json.load(sys.stdin)
print('Active:', list(d['active'].keys()))
"
# Expected: Active: ['claude'] (or previous state, NOT empty)
```

- [ ] **Step 6: Test — /api/events returns events after restart** *(Codex BLOCKER #1)*

```bash
# After restart from Step 3, verify /api/events has content
curl -s http://localhost:3001/api/events | python3 -c "
import sys,json; events=json.load(sys.stdin)
print(f'Events returned: {len(events)}')
assert len(events) > 0, '/api/events is empty after replay!'
"
# Expected: Events returned: N (matches persisted count)
```

- [ ] **Step 7: Type check and full test suite**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All pass.

- [ ] **Step 8: Commit**

```bash
git add server/index.ts .gitignore
git commit -m "feat(7a.1a): startup replay loop — reconstruct state from persisted events"
```

---

## Verification Checklist

After all 3 tasks:

- [ ] Start server, emit events, SIGKILL, restart → all agents/tasks/workflows restored
- [ ] Corrupt last JSONL line → server starts with warning, N-1 events replayed
- [ ] Empty JSONL → server starts fresh (no errors)
- [ ] Missing JSONL file → server starts fresh (no errors)
- [ ] Run demo simulation → zero simulate events in `events.jsonl`
- [ ] Demo reset → `events.jsonl` untouched, only memory cleared
- [ ] `/api/events` returns persisted events after restart (in-memory buffer rebuilt)
- [ ] `store.append(event)` with no options → no disk write (backward compatible)
- [ ] `npx vitest run` → all tests pass
- [ ] `npx tsc --noEmit` → no type errors
