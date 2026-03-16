# Phase 11: Inspector & Identity — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add transcript inspection with search, compact companion mode, and activity heatmap — making Agent Office a trustable operator surface, not just a charming visualization.

**Architecture:** Server-side transcript module (`server/transcripts/`) parses Claude JSONL, provides paginated browsing + substring search + confidence-based event linking. Compact companion is a route-based mini-view sharing the same WebSocket/store. Activity heatmap aggregates persisted events.jsonl history.

**Tech Stack:** TypeScript, Express, React, Zustand, Vitest

**Spec:** `docs/PHASE_11.md`

**Dependency graph:**
```
Task 1 (shared types)
  ├→ Task 2 (transcript parser) → Task 3 (indexer + search) → Task 4 (linker) → Task 5 (API endpoints)
  │                                                                              └→ Task 6 (drawer UI) → Task 7 (search UI) → Task 8 (EventLog linking)
  ├→ Task 9 (compact route) → Task 10 (companion component) → Task 11 (TopBar button)
  └→ Task 12 (heatmap aggregator) → Task 13 (heatmap component)  [stretch]
```

Tasks 9-11 (compact) are independent of Tasks 2-8 (transcript). Task 12-13 (heatmap) are stretch.

---

## Chunk 1: Shared Types + Transcript Parser

### Task 1: Shared Transcript Types

**Files:**
- Create: `server/transcripts/types.ts`
- Modify: `shared/types.ts`

- [ ] **Step 1: Create transcript types**

```typescript
// server/transcripts/types.ts
export interface TranscriptEntry {
  id: string;              // `${sessionId}:${lineNumber}` — durable across rescans
  type: 'user' | 'assistant' | 'tool_use' | 'tool_result' | 'progress';
  timestamp: number;
  sessionId?: string;
  lineNumber: number;
  content: string;         // 200-char preview (full text loaded on-demand)
  toolName?: string;
  tokenUsage?: { input: number; output: number };
  model?: string;
}

export interface TranscriptSearchResult {
  entries: TranscriptEntry[];
  total: number;
  cursor?: string;
}

export type LinkConfidence = 'exact' | 'likely' | 'nearby';

export interface TranscriptEventLink {
  eventId: string;
  entryId: string;
  confidence: LinkConfidence;
}

export interface TranscriptSearchQuery {
  q?: string;
  type?: TranscriptEntry['type'];
  cursor?: string;
  limit?: number;
}
```

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add server/transcripts/types.ts
git commit -m "feat(11a): transcript types — entry, search result, event link"
```

---

### Task 2: Transcript Parser

**Files:**
- Create: `server/transcripts/parser.ts`
- Create: `server/transcripts/__tests__/parser.test.ts`

The parser reads a Claude JSONL file and extracts `TranscriptEntry` objects. It is the source-of-truth for all transcript reading — `tokenScanner` will later be refactored to consume it.

- [ ] **Step 1: Write failing parser tests**

```typescript
// server/transcripts/__tests__/parser.test.ts
import { describe, it, expect } from 'vitest';
import { parseTranscriptLine, extractContent } from '../parser';

describe('parseTranscriptLine', () => {
  it('parses an assistant message', () => {
    const line = JSON.stringify({
      type: 'assistant',
      timestamp: '2026-03-16T01:00:00Z',
      sessionId: 'sess-123',
      message: {
        role: 'assistant',
        content: [{ type: 'text', text: 'Hello, I will help you.' }],
        usage: { input_tokens: 100, output_tokens: 50 },
        model: 'claude-opus-4-6',
      },
    });

    const entry = parseTranscriptLine(line, 0, 'sess-123');
    expect(entry).not.toBeNull();
    expect(entry!.type).toBe('assistant');
    expect(entry!.content).toContain('Hello');
    expect(entry!.tokenUsage).toEqual({ input: 100, output: 50 });
    expect(entry!.id).toBe('sess-123:0');
  });

  it('parses a user message', () => {
    const line = JSON.stringify({
      type: 'user',
      timestamp: '2026-03-16T01:01:00Z',
      sessionId: 'sess-123',
      message: { role: 'user', content: 'Fix the bug in auth.ts' },
    });

    const entry = parseTranscriptLine(line, 1, 'sess-123');
    expect(entry!.type).toBe('user');
    expect(entry!.content).toContain('Fix the bug');
  });

  it('parses a tool_use message', () => {
    const line = JSON.stringify({
      type: 'assistant',
      timestamp: '2026-03-16T01:02:00Z',
      sessionId: 'sess-123',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/tmp/test.ts' } }],
      },
    });

    const entry = parseTranscriptLine(line, 2, 'sess-123');
    expect(entry!.type).toBe('tool_use');
    expect(entry!.toolName).toBe('Read');
  });

  it('returns null for malformed lines', () => {
    expect(parseTranscriptLine('not json', 0, 'x')).toBeNull();
    expect(parseTranscriptLine('{}', 1, 'x')).toBeNull();
  });

  it('truncates content to 200 chars', () => {
    const longText = 'A'.repeat(500);
    const line = JSON.stringify({
      type: 'user',
      timestamp: '2026-03-16T01:00:00Z',
      message: { role: 'user', content: longText },
    });

    const entry = parseTranscriptLine(line, 0, 'sess');
    expect(entry!.content.length).toBeLessThanOrEqual(203); // 200 + '...'
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run server/transcripts/__tests__/parser.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement parser**

```typescript
// server/transcripts/parser.ts
import type { TranscriptEntry } from './types.js';

const MAX_PREVIEW = 200;

export function parseTranscriptLine(
  line: string, lineNumber: number, fallbackSessionId: string,
): TranscriptEntry | null {
  try {
    const raw = JSON.parse(line);
    if (!raw.type) return null;

    const sessionId = raw.sessionId ?? raw.session_id ?? fallbackSessionId;
    const timestamp = raw.timestamp ? new Date(raw.timestamp).getTime() : Date.now();
    const id = `${sessionId}:${lineNumber}`;

    const msg = raw.message;
    if (!msg) return null;

    // Determine entry type
    let type: TranscriptEntry['type'];
    let content = '';
    let toolName: string | undefined;
    let tokenUsage: { input: number; output: number } | undefined;
    let model: string | undefined;

    if (raw.type === 'user') {
      type = 'user';
      content = extractContent(msg.content);
    } else if (raw.type === 'assistant') {
      const contentArr = Array.isArray(msg.content) ? msg.content : [];
      const toolUse = contentArr.find((c: any) => c.type === 'tool_use');
      const textBlock = contentArr.find((c: any) => c.type === 'text');

      if (toolUse) {
        type = 'tool_use';
        toolName = toolUse.name;
        content = `${toolUse.name}: ${JSON.stringify(toolUse.input ?? {}).slice(0, 150)}`;
      } else {
        type = 'assistant';
        content = textBlock?.text ?? extractContent(msg.content);
      }

      if (msg.usage) {
        const u = msg.usage;
        tokenUsage = {
          input: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
          output: u.output_tokens ?? 0,
        };
      }
      model = msg.model ?? undefined;
    } else if (raw.type === 'progress') {
      type = 'progress';
      content = raw.data?.type ?? 'progress';
    } else {
      return null; // skip unknown types
    }

    // Truncate preview
    if (content.length > MAX_PREVIEW) {
      content = content.slice(0, MAX_PREVIEW) + '...';
    }

    return { id, type, timestamp, sessionId, lineNumber, content, toolName, tokenUsage, model };
  } catch {
    return null;
  }
}

export function extractContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((c: any) => c.text ?? c.name ?? '')
      .filter(Boolean)
      .join(' ');
  }
  return '';
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run server/transcripts/__tests__/parser.test.ts`
Expected: All PASS

- [ ] **Step 5: Commit**

```bash
git add server/transcripts/parser.ts server/transcripts/__tests__/parser.test.ts
git commit -m "feat(11a): transcript parser — JSONL line parsing with preview truncation"
```

---

### Task 3: Transcript Indexer + Search

**Files:**
- Create: `server/transcripts/indexer.ts`
- Create: `server/transcripts/__tests__/indexer.test.ts`

- [ ] **Step 1: Write failing indexer tests**

```typescript
// server/transcripts/__tests__/indexer.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { TranscriptIndexer } from '../indexer';
import { writeFileSync, unlinkSync, mkdirSync } from 'fs';
import { join } from 'path';

const TEST_DIR = '/tmp/agent-office-test-transcripts';
const TEST_FILE = join(TEST_DIR, 'test.jsonl');

function writeLine(obj: object): string {
  return JSON.stringify(obj);
}

const SAMPLE_LINES = [
  writeLine({ type: 'user', timestamp: '2026-03-16T01:00:00Z', sessionId: 's1', message: { role: 'user', content: 'Fix the auth bug' } }),
  writeLine({ type: 'assistant', timestamp: '2026-03-16T01:00:05Z', sessionId: 's1', message: { role: 'assistant', content: [{ type: 'text', text: 'I will fix the authentication issue in auth.ts' }], usage: { input_tokens: 100, output_tokens: 50 } } }),
  writeLine({ type: 'assistant', timestamp: '2026-03-16T01:00:10Z', sessionId: 's1', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'auth.ts' } }] } }),
].join('\n') + '\n';

describe('TranscriptIndexer', () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
    writeFileSync(TEST_FILE, SAMPLE_LINES);
  });

  it('indexes a transcript file', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const result = indexer.browse({ limit: 10 });
    expect(result.entries.length).toBe(3);
    expect(result.total).toBe(3);
  });

  it('searches by substring', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const result = indexer.search({ q: 'auth', limit: 10 });
    expect(result.entries.length).toBeGreaterThanOrEqual(2); // user + assistant mention auth
  });

  it('paginates with cursor', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const page1 = indexer.browse({ limit: 2 });
    expect(page1.entries.length).toBe(2);
    expect(page1.cursor).toBeDefined();

    const page2 = indexer.browse({ limit: 2, cursor: page1.cursor });
    expect(page2.entries.length).toBe(1);
  });

  it('returns full content for a specific entry', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const full = indexer.getFullContent(0);
    expect(full).toContain('Fix the auth bug');
  });

  it('handles empty file gracefully', () => {
    writeFileSync(TEST_FILE, '');
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const result = indexer.browse({ limit: 10 });
    expect(result.entries.length).toBe(0);
    expect(result.total).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run server/transcripts/__tests__/indexer.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement indexer**

```typescript
// server/transcripts/indexer.ts
import { readFileSync } from 'fs';
import { parseTranscriptLine } from './parser.js';
import type { TranscriptEntry, TranscriptSearchResult, TranscriptSearchQuery } from './types.js';

const MAX_INDEXED_ENTRIES = 50_000;

export class TranscriptIndexer {
  private path: string | null = null;
  private entries: TranscriptEntry[] = [];
  private lastLineCount = 0;
  private lines: string[] = [];  // raw lines for on-demand full content

  setPath(path: string): void {
    if (path !== this.path) {
      this.path = path;
      this.entries = [];
      this.lastLineCount = 0;
      this.lines = [];
    }
  }

  getPath(): string | null {
    return this.path;
  }

  scan(): void {
    if (!this.path) return;

    try {
      const content = readFileSync(this.path, 'utf-8');
      this.lines = content.split('\n').filter(l => l.trim());

      if (this.lines.length <= this.lastLineCount) return;

      // Parse new lines
      const sessionId = this.extractSessionId();
      for (let i = this.lastLineCount; i < this.lines.length; i++) {
        const entry = parseTranscriptLine(this.lines[i], i, sessionId);
        if (entry) this.entries.push(entry);
      }

      this.lastLineCount = this.lines.length;

      // Enforce memory cap
      if (this.entries.length > MAX_INDEXED_ENTRIES) {
        this.entries = this.entries.slice(-MAX_INDEXED_ENTRIES);
      }
    } catch {
      // File not found or read error — keep existing state
    }
  }

  browse(query: { limit?: number; cursor?: string }): TranscriptSearchResult {
    this.scan(); // Lazy refresh
    const limit = Math.min(query.limit ?? 20, 100);
    const startIdx = query.cursor ? parseInt(query.cursor, 10) : 0;

    const entries = this.entries.slice(startIdx, startIdx + limit);
    const hasMore = startIdx + limit < this.entries.length;

    return {
      entries,
      total: this.entries.length,
      cursor: hasMore ? String(startIdx + limit) : undefined,
    };
  }

  search(query: TranscriptSearchQuery): TranscriptSearchResult {
    this.scan();
    if (!query.q) return this.browse({ limit: query.limit, cursor: query.cursor });

    const q = query.q.toLowerCase();
    const limit = Math.min(query.limit ?? 20, 100);
    const startIdx = query.cursor ? parseInt(query.cursor, 10) : 0;

    // Substring search through previews + on-demand full content
    const matches: TranscriptEntry[] = [];
    let skipped = 0;

    for (const entry of this.entries) {
      if (query.type && entry.type !== query.type) continue;

      // Check preview first (fast)
      let matched = entry.content.toLowerCase().includes(q);

      // If not in preview, check full content (slower, on-demand)
      if (!matched) {
        const full = this.getFullContent(entry.lineNumber);
        if (full && full.toLowerCase().includes(q)) matched = true;
      }

      if (matched) {
        if (skipped < startIdx) { skipped++; continue; }
        matches.push(entry);
        if (matches.length >= limit) break;
      }
    }

    return {
      entries: matches,
      total: matches.length + (matches.length >= limit ? 1 : 0), // approximate
      cursor: matches.length >= limit ? String(startIdx + limit) : undefined,
    };
  }

  getFullContent(lineNumber: number): string | null {
    if (lineNumber < 0 || lineNumber >= this.lines.length) return null;
    try {
      const raw = JSON.parse(this.lines[lineNumber]);
      const msg = raw.message;
      if (!msg) return JSON.stringify(raw).slice(0, 2000);

      if (typeof msg.content === 'string') return msg.content;
      if (Array.isArray(msg.content)) {
        return msg.content.map((c: any) => {
          if (c.type === 'text') return c.text;
          if (c.type === 'tool_use') return `[Tool: ${c.name}]\n${JSON.stringify(c.input, null, 2)}`;
          if (c.type === 'tool_result') return `[Result]\n${typeof c.content === 'string' ? c.content : JSON.stringify(c.content)}`;
          return JSON.stringify(c);
        }).join('\n\n');
      }
      return JSON.stringify(msg.content).slice(0, 2000);
    } catch {
      return null;
    }
  }

  getEntryById(id: string): TranscriptEntry | null {
    return this.entries.find(e => e.id === id) ?? null;
  }

  getEntryCount(): number {
    return this.entries.length;
  }

  private extractSessionId(): string {
    // Try to get session ID from the first user/assistant entry
    for (const line of this.lines.slice(0, 5)) {
      try {
        const raw = JSON.parse(line);
        if (raw.sessionId) return raw.sessionId;
        if (raw.session_id) return raw.session_id;
      } catch { /* skip */ }
    }
    // Fallback to path hash
    return this.path ? `path:${simpleHash(this.path)}` : 'unknown';
  }
}

function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run server/transcripts/__tests__/indexer.test.ts`
Expected: All PASS

- [ ] **Step 5: Run full test suite + type check**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All pass

- [ ] **Step 6: Commit**

```bash
git add server/transcripts/indexer.ts server/transcripts/__tests__/indexer.test.ts
git commit -m "feat(11a): transcript indexer — incremental scan, search, pagination, 50K cap"
```

---

## Chunk 2: Linker + API Endpoints

### Task 4: Event→Transcript Linker

**Files:**
- Create: `server/transcripts/linker.ts`

- [ ] **Step 1: Implement linker**

```typescript
// server/transcripts/linker.ts
import type { TranscriptEntry, TranscriptEventLink, LinkConfidence } from './types.js';
import type { CanonicalEvent } from '../../shared/types.js';
import { TranscriptIndexer } from './indexer.js';

const EXACT_WINDOW_MS = 2_000;
const LIKELY_WINDOW_MS = 5_000;
const NEARBY_WINDOW_MS = 30_000;

export function linkEventToTranscript(
  event: CanonicalEvent,
  indexer: TranscriptIndexer,
): { entries: TranscriptEntry[]; link: TranscriptEventLink | null } {
  indexer.scan();
  const result = indexer.browse({ limit: indexer.getEntryCount() });
  const allEntries = result.entries;

  if (allEntries.length === 0) {
    return { entries: [], link: null };
  }

  const eventTs = event.timestamp;
  let bestEntry: TranscriptEntry | null = null;
  let bestConfidence: LinkConfidence = 'nearby';
  let bestDelta = Infinity;

  for (const entry of allEntries) {
    const delta = Math.abs(entry.timestamp - eventTs);

    // Exact: tool_use with matching tool name within ±2s
    if (event.type === 'agent.status_changed' && entry.type === 'tool_use') {
      const toolName = (event.payload as any)?.displayActivity?.replace('Using ', '').replace('...', '');
      if (toolName && entry.toolName === toolName && delta <= EXACT_WINDOW_MS) {
        if (delta < bestDelta) {
          bestEntry = entry;
          bestConfidence = 'exact';
          bestDelta = delta;
        }
        continue;
      }
    }

    // Likely: status_changed → nearest assistant within ±5s
    if (entry.type === 'assistant' && delta <= LIKELY_WINDOW_MS) {
      if (delta < bestDelta || bestConfidence === 'nearby') {
        bestEntry = entry;
        bestConfidence = bestConfidence === 'exact' ? 'exact' : 'likely';
        bestDelta = delta;
      }
      continue;
    }

    // Nearby: any entry within ±30s
    if (delta <= NEARBY_WINDOW_MS && delta < bestDelta && !bestEntry) {
      bestEntry = entry;
      bestConfidence = 'nearby';
      bestDelta = delta;
    }
  }

  if (!bestEntry) {
    return { entries: [], link: null };
  }

  // Get surrounding context (5 entries)
  const entryIdx = allEntries.findIndex(e => e.id === bestEntry!.id);
  const contextStart = Math.max(0, entryIdx - 2);
  const contextEnd = Math.min(allEntries.length, entryIdx + 3);
  const contextEntries = allEntries.slice(contextStart, contextEnd);

  return {
    entries: contextEntries,
    link: {
      eventId: event.eventId,
      entryId: bestEntry.id,
      confidence: bestConfidence,
    },
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add server/transcripts/linker.ts
git commit -m "feat(11a): event→transcript linker with confidence labels"
```

---

### Task 5: Inspector API Endpoints

**Files:**
- Modify: `server/routes/api.ts`
- Modify: `server/index.ts` (add indexer to deps)

- [ ] **Step 1: Add indexer singleton to server**

In `server/index.ts`, create a `TranscriptIndexer` instance and pass it to API deps. The indexer's `setPath` is already called by the Claude normalizer via `setTranscriptPath`.

- [ ] **Step 2: Add inspector routes**

```typescript
// Add to server/routes/api.ts
import { TranscriptIndexer } from '../transcripts/indexer.js';
import { linkEventToTranscript } from '../transcripts/linker.js';

// In ApiDeps interface:
//   indexer: TranscriptIndexer;

// Routes:
router.get('/api/inspector/transcript', (req, res) => {
  const cursor = req.query.cursor as string | undefined;
  const limit = parseInt(req.query.limit as string) || 20;
  const result = deps.indexer.browse({ limit, cursor });
  res.json(result);
});

router.get('/api/inspector/search', (req, res) => {
  const q = req.query.q as string | undefined;
  const type = req.query.type as string | undefined;
  const cursor = req.query.cursor as string | undefined;
  const limit = parseInt(req.query.limit as string) || 20;
  if (!q) { res.json({ entries: [], total: 0 }); return; }
  const result = deps.indexer.search({ q, type: type as any, limit, cursor });
  res.json(result);
});

router.get('/api/inspector/entry/:lineNumber', (req, res) => {
  const lineNumber = parseInt(req.params.lineNumber);
  const full = deps.indexer.getFullContent(lineNumber);
  if (full === null) { res.status(404).json({ error: 'Entry not found' }); return; }
  res.json({ lineNumber, fullContent: full });
});

router.get('/api/inspector/event/:eventId/context', (req, res) => {
  const eventId = req.params.eventId;
  const event = deps.store.getRecent(500).find(e => e.eventId === eventId);
  if (!event) { res.status(404).json({ error: 'Event not found' }); return; }
  const result = linkEventToTranscript(event, deps.indexer);
  res.json(result);
});
```

- [ ] **Step 3: Wire indexer into server startup**

In `server/index.ts`, share the transcript path between normalizer and indexer. The normalizer already calls `setTranscriptPath` — the indexer should use the same path.

- [ ] **Step 4: Run type check + tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All pass

- [ ] **Step 5: Commit**

```bash
git add server/routes/api.ts server/index.ts
git commit -m "feat(11a): inspector API — browse, search, event context endpoints"
```

---

## Chunk 3: TranscriptDrawer UI

### Task 6: TranscriptDrawer Component

**Files:**
- Create: `client/components/TranscriptDrawer.tsx`
- Create: `client/components/TranscriptTurn.tsx`
- Modify: `client/store/state.ts` (add drawer state)
- Modify: `client/App.tsx` (add drawer to layout)
- Modify: `client/styles.css` (inspector CSS variables + drawer styles)

- [ ] **Step 1: Add inspector state to store**

In `client/store/state.ts`, add:
```typescript
inspectorOpen: boolean;
inspectorEventId: string | null;  // event to highlight when drawer opens
openInspector: (eventId?: string) => void;
closeInspector: () => void;
```

- [ ] **Step 2: Create TranscriptTurn component**

```typescript
// client/components/TranscriptTurn.tsx
// Renders a single transcript entry with identity-colored border,
// collapsible tool blocks, timestamp, and token badge
```

- User turns: cream text (`#e8d5c4`) on dark bg
- Assistant turns: 3px left border in agent identity color
- Tool use: collapsible mono block with tool name header
- Timestamp + token count badge on each turn

- [ ] **Step 3: Create TranscriptDrawer component**

```typescript
// client/components/TranscriptDrawer.tsx
// 400px slide-out drawer with warm terminal aesthetic
// Fetches from /api/inspector/transcript with pagination
// Supports scroll-to-entry when opened via event link
```

- Fetches entries from `/api/inspector/transcript?cursor=&limit=20`
- "Load more" button at top for older entries
- If opened with `inspectorEventId`, calls `/api/inspector/event/:id/context` and scrolls to linked entry
- Linked entry pulses with amber glow for 2s

- [ ] **Step 4: Add drawer to App layout**

In `client/App.tsx`, conditionally render `<TranscriptDrawer />` when `inspectorOpen` is true. The drawer pushes `app-main` left via CSS flex.

- [ ] **Step 5: Add CSS variables and drawer styles**

```css
/* Inspector drawer */
--inspector-bg: #1a1816;
--inspector-border: #3d342f;
--transcript-user: #e8d5c4;
--transcript-tool-bg: #25221f;
--search-highlight: rgba(240, 176, 40, 0.3);

.inspector-drawer {
  width: 400px;
  background: var(--inspector-bg);
  border-left: 2px solid var(--inspector-border);
  overflow-y: auto;
  transition: width 0.2s;
}

.turn-agent { border-left: 3px solid var(--agent-primary); padding-left: 12px; }
.turn-user { color: var(--transcript-user); }
.turn-tool { background: var(--transcript-tool-bg); font-family: monospace; }
```

- [ ] **Step 6: Commit**

```bash
git add client/components/TranscriptDrawer.tsx client/components/TranscriptTurn.tsx \
  client/store/state.ts client/App.tsx client/styles.css
git commit -m "feat(11a): transcript drawer UI — warm terminal slide-out panel"
```

---

### Task 7: Search UI

**Files:**
- Create: `client/components/TranscriptSearch.tsx`
- Modify: `client/components/TranscriptDrawer.tsx` (integrate search)

- [ ] **Step 1: Create TranscriptSearch component**

Sticky header in the drawer:
- Search input (mono font)
- "N of M" result counter
- Previous/Next navigation buttons
- Results highlighted in amber

- [ ] **Step 2: Integrate into TranscriptDrawer**

When search is active, replace the browse view with search results from `/api/inspector/search?q=...`

- [ ] **Step 3: Commit**

```bash
git add client/components/TranscriptSearch.tsx client/components/TranscriptDrawer.tsx
git commit -m "feat(11a): transcript search UI — substring search with amber highlights"
```

---

### Task 8: EventLog → Inspector Linking

**Files:**
- Modify: `client/components/EventLog.tsx`
- Modify: `client/components/AgentDetail.tsx`

- [ ] **Step 1: Add magnifying glass icon to EventLog**

On hover over an event row in EventLog, show a small magnifying glass icon. Clicking it calls `openInspector(event.eventId)`.

- [ ] **Step 2: Add Overview/Transcript tab to AgentDetail**

Add a tab bar: `Overview | Transcript`. "Transcript" tab opens the drawer filtered to the selected agent.

- [ ] **Step 3: Commit**

```bash
git add client/components/EventLog.tsx client/components/AgentDetail.tsx
git commit -m "feat(11a): event→inspector linking — click event to see transcript context"
```

---

## Chunk 4: Compact Companion Mode

### Task 9: Compact Route

**Files:**
- Modify: `client/App.tsx`

- [ ] **Step 1: Add compact route detection**

```typescript
// In App.tsx
const isCompact = new URLSearchParams(window.location.search).get('view') === 'compact';

if (isCompact) {
  return <CompactCompanion />;
}
// ... existing full layout
```

- [ ] **Step 2: Commit**

```bash
git add client/App.tsx
git commit -m "feat(11b): compact route — ?view=compact renders mini companion"
```

---

### Task 10: CompactCompanion Component

**Files:**
- Create: `client/components/CompactCompanion.tsx`
- Modify: `client/styles.css` (compact styles)

- [ ] **Step 1: Create CompactCompanion**

300×160px mini-view:
- Top: mode badge + attention count + token window
- Middle: dark grid with agent identity-colored dots (6px, glow shadow)
- Bottom: scrolling ticker of latest workflow event

Uses the same Zustand store and WebSocket — just different rendering.

- [ ] **Step 2: Add compact CSS**

```css
.compact-container { width: 300px; height: 160px; background: #0f0e0d; border-radius: 8px; }
.compact-dot { width: 6px; height: 6px; border-radius: 50%; position: absolute; }
.compact-ticker { font-size: 9px; color: #888; white-space: nowrap; overflow: hidden; }
```

- [ ] **Step 3: Commit**

```bash
git add client/components/CompactCompanion.tsx client/styles.css
git commit -m "feat(11b): compact companion — 300×160 mini-view with agent dots and ticker"
```

---

### Task 11: TopBar Compact Button

**Files:**
- Modify: `client/components/TopBar.tsx`

- [ ] **Step 1: Add "Mini" button to TopBar**

```typescript
<button className="sim-btn" onClick={() => {
  window.open('/?view=compact', 'agent-office-compact',
    'width=320,height=180,toolbar=no,menubar=no,resizable=yes');
}}>Mini</button>
```

- [ ] **Step 2: Commit**

```bash
git add client/components/TopBar.tsx
git commit -m "feat(11b): TopBar mini button — opens compact companion popup"
```

---

## Chunk 5: Activity Heatmap (Stretch)

### Task 12: Server-side History Aggregator

**Files:**
- Create: `server/analytics/activity.ts`
- Modify: `server/routes/api.ts`

- [ ] **Step 1: Implement aggregator**

Scan `data/events.jsonl` for daily/hourly event counts.

```typescript
// server/analytics/activity.ts
// GET /api/activity/heatmap?days=35
// Returns: { days: Array<{ date: string, hours: number[] }> }
```

- [ ] **Step 2: Add API endpoint**

- [ ] **Step 3: Commit**

```bash
git add server/analytics/activity.ts server/routes/api.ts
git commit -m "feat(11c): activity history aggregator — daily/hourly event counts"
```

---

### Task 13: ActivityHeatmap Component

**Files:**
- Create: `client/components/ActivityHeatmap.tsx`
- Modify: `client/components/TopBar.tsx` (toggle button)
- Modify: `client/styles.css` (heatmap styles)

- [ ] **Step 1: Create heatmap grid**

GitHub-style grid with "Ember" warm gradient:
- `.heat-0 { background: #2a2622; }`
- `.heat-1 { background: #5e4028; }`
- `.heat-2 { background: #a67c52; }`
- `.heat-3 { background: #f0b028; }`

24 columns (hours) × N rows (days). Hover tooltip with details.

- [ ] **Step 2: Add toggle to TopBar**

Clock icon that toggles the heatmap panel.

- [ ] **Step 3: Commit**

```bash
git add client/components/ActivityHeatmap.tsx client/components/TopBar.tsx client/styles.css
git commit -m "feat(11c): activity heatmap — ember gradient, hover tooltips"
```

---

## Final: Verification

### Task 14: Full Verification

- [ ] **Step 1: Run full test suite**

Run: `npx vitest run`
Expected: All tests pass (73 existing + ~10 new)

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Visual verification**

- [ ] Transcript drawer opens from EventLog click
- [ ] Drawer shows transcript entries with identity-colored borders
- [ ] Search finds matching entries with amber highlights
- [ ] Event→transcript link scrolls to correct entry
- [ ] Confidence label (exact/likely/nearby) visible on linked entries
- [ ] Compact view shows agent dots and attention count
- [ ] Compact view shares store state with full view
- [ ] Heatmap renders with ember gradient (stretch)
- [ ] "Transcript not available" shown when no transcript path

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "milestone: Phase 11 — Inspector & Identity complete"
```
