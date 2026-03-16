# Phase 11: Inspector & Identity

**Status:** Planning
**Predecessor:** Phase 10 (Hearth & Hardware, v0.10.0)
**Direction:** Operator depth — trustable inspection, ambient monitoring, session history
**Research:** [PHASE_11_RESEARCH.md](./PHASE_11_RESEARCH.md)

---

## Vision

Phase 10 made Agent Office a place you *want* to watch. Phase 11 makes it a place you *trust*. The room is warm and cozy — now give it a brain. Users should be able to see, search, and understand exactly what their agents did, at a glance or in depth.

**Guiding principles:**
- Inspection deepens trust — show what agents actually did, not just status icons
- Glanceable by default, deep on demand — compact view for ambient monitoring, drawer for investigation
- Server-side data, client-side presentation — transcripts stay local, search runs on Node
- Confidence over precision — event→transcript links are labeled `exact | likely | nearby`, never fake 1:1
- Local-first privacy — all transcript data stays on the local machine; no external search/indexing dependencies

**Non-regression invariant:** Transcript inspector must not reduce live-session responsiveness. Indexing/search runs lazily on explicit request, never blocking the event pipeline or render loop. Compact mode shares the same store/WebSocket — it must never create a second inconsistent state model.

---

## Priority Order

```
Phase 11a — Transcript Inspector + Search               [M]
  1.  Transcript parser + indexer (server module)         [M]
  2.  Event→transcript linker (confidence-based)          [S]
  3.  Inspector API endpoints                             [S]
  4.  TranscriptDrawer UI (slide-out, warm terminal)      [M]
  5.  Search UI (server-side substring, pagination)       [S]
  6.  EventLog → Inspector linking                        [S]

Phase 11b — Compact Companion Mode                       [M]
  7.  Compact route (?view=compact)                       [S]
  8.  CompactCompanion component                          [M]
  9.  TopBar "Open Compact" button                        [S]

Phase 11c — Activity Heatmap (stretch)                   [S]
  10. Server-side history aggregator                      [S]
  11. ActivityHeatmap component (ember gradient)           [S]
```

---

## Phase 11a: Transcript Inspector + Search

### 11a.1 — Transcript Parser + Indexer

**New module:** `server/transcripts/`

Do NOT extend `tokenScanner.ts` (per Codex: wrong abstraction — no stable IDs, no search, no pagination). Build a proper transcript module.

**Dependency direction:** The transcript module (`server/transcripts/`) is the source-of-truth abstraction for all transcript parsing. `tokenScanner.ts` becomes a *consumer* of the transcript parser — it should import and reuse the parsing logic, not duplicate it. The transcript module owns: file reading, JSONL parsing, entry type detection, timestamp extraction. `tokenScanner` only adds: token accumulation, time-windowed aggregation.

**Files:**
- Create: `server/transcripts/types.ts`
- Create: `server/transcripts/indexer.ts`
- Create: `server/transcripts/linker.ts`

**Types:**
```typescript
// server/transcripts/types.ts
export interface TranscriptEntry {
  id: string;              // Durable ID: `${sessionId}:${lineNumber}` — stable across rescans
                           // Do NOT use plain line index alone (fragile if file changes)
  type: 'user' | 'assistant' | 'tool_use' | 'tool_result' | 'progress';
  timestamp: number;
  sessionId?: string;
  lineNumber: number;      // 0-based line offset in the JSONL file
  content: string;         // truncated text preview (first 200 chars)
  toolName?: string;       // for tool_use entries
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
```

**ID stability:** Entry IDs use `${sessionId}:${lineNumber}` format. This survives rescans of the same file (line numbers are append-only in JSONL). If `sessionId` is unavailable, fall back to `${transcriptPathHash}:${lineNumber}`.

**Memory/retention limits:**
- `fullContent` is NOT stored in-memory. Only `content` (200-char preview) is kept in the indexed array.
- Full text is read on-demand from the JSONL file by seeking to `lineNumber` when a search match or detail view is requested.
- **Hard cap:** Index at most 50,000 entries in memory. Beyond that, only the most recent 50K are indexed; older entries require file seek.
- **Retention:** No data is deleted — the JSONL file is the source of truth. The in-memory index is ephemeral and rebuilt on server restart.
- These limits must be acknowledged in the implementation, not silently ignored.

**Indexer approach:**
- Parse Claude JSONL transcript (same file `tokenScanner` reads via `transcript_path`)
- Build in-memory array of `TranscriptEntry` objects (previews only, not full text)
- Incremental: only parse new lines since last scan (like tokenScanner)
- Support: filter by type, search by substring, pagination via cursor
- Full text loaded on-demand from file for search hits and detail views

### 11a.2 — Event→Transcript Linker

**Confidence-based linking (Codex recommendation):**
- **exact:** Claude `PostToolUse` event → transcript `tool_use` entry with matching `tool_name` within ±2s window
- **likely:** `agent.status_changed` event → nearest `assistant` entry within ±5s
- **nearby:** Workflow events (handoff, task) → surrounding transcript window (±30s)

Link by `sessionId + timestamp proximity + type heuristic`. Never pretend to be 1:1 exact when it's a time-window guess.

### 11a.3 — Inspector API

**Endpoints:**
```
GET /api/inspector/transcript?cursor=&limit=20
  → TranscriptSearchResult (paginated, latest first)

GET /api/inspector/search?q=<query>&limit=20&cursor=
  → TranscriptSearchResult (server-side substring search)

GET /api/inspector/event/:eventId/context
  → { entries: TranscriptEntry[], link: TranscriptEventLink }
  (5 entries surrounding the linked transcript position)
```

Search is server-side (Codex: "transcript files grow, app already has Node backend, privacy preserved"). Start with cached substring search + filters + pagination. Add a real index later if slow.

**Search scope v1 (narrow by design):**
- Substring match only — no regex, no fuzzy, no semantic/vector
- Filter by: agent, entry type (user/assistant/tool), time range
- Pagination: cursor-based, 20 results per page
- This is NOT a search product. Do not expand scope in Phase 11. If advanced search is needed, it's a separate future feature.

### 11a.4 — TranscriptDrawer UI

**Design (Gemini):** Full-height slide-out drawer (400px wide) that pushes the main view left. "Warm Terminal" aesthetic.

**Visual style:**
```css
--inspector-bg: #1a1816;
--inspector-border: #3d342f;
--transcript-user: #e8d5c4;      /* cream text for user turns */
--transcript-tool-bg: #25221f;   /* slightly lighter bg for tool blocks */
--search-highlight: rgba(240, 176, 40, 0.3);  /* amber highlight */
```

**Components:**
- `<TranscriptDrawer />` — container with slide animation, 400px width
- `<TranscriptTurn />` — individual turn: agent messages in readable font, tool calls in collapsible mono blocks
- `<CodeBlock />` — collapsible code/JSON viewer for tool outputs

**Turns display:**
- User messages: cream text on dark bg
- Assistant messages: bordered with agent identity color (3px left border)
- Tool use: collapsible mono block with tool name header
- Tool result: collapsible, truncated by default
- Each turn shows timestamp + token count badge

### 11a.5 — Search UI

**Gemini design:** Sticky top header in drawer with search input.
- Pixelated/mono font for search input
- Results highlighted in amber
- "N of M results" counter
- Previous/Next stepping through matches
- Filter by: agent, type (user/assistant/tool), time range

### 11a.6 — EventLog → Inspector Linking

**Gemini design:** Hovering an event in EventLog shows a magnifying glass icon. Clicking it:
1. Opens the TranscriptDrawer (if not already open)
2. Calls `GET /api/inspector/event/:eventId/context`
3. Auto-scrolls to the linked transcript turn
4. Pulses/highlights the matched turn with amber glow for 2s

**AgentDetail enhancement:** Add `Overview | Transcript` tab split. "Transcript" tab shows the drawer inline for the selected agent.

---

## Phase 11b: Compact Companion Mode

**Codex recommendation:** Compact route (`?view=compact`), NOT native browser PiP (Document PiP API is experimental and limited). Progressive-enhance to PiP where available.

**Scope boundary:** Compact mode is explicitly for **ambient monitoring and quick awareness** only. It is NOT a surface for deep inspection, transcript browsing, workflow manipulation, or task management. Users who need depth should switch to the full view. This boundary must stay clean — compact mode shows status, not content.

### 11b.7 — Compact Route

**Implementation:**
- `App.tsx` checks URL param `?view=compact`
- If compact: render `<CompactCompanion />` instead of full layout
- Same WebSocket connection, same store — just different UI

### 11b.8 — CompactCompanion Component

**Gemini design:** 300×160px mini-view.

**Content (v1):**
- **Top bar:** Mode badge + attention count (blinking if > 0) + token window
- **Middle:** Minimalist map — dark grid with agent identity-colored dots (6px, with glow shadow). No sprites, no furniture.
- **Bottom:** Scrolling ticker of latest workflow event

**Interaction:**
- Double-click → open full app (navigate to `/?view=full`)
- Hover dot → mini-label ("Claude: Reading...")

**CSS:**
```css
.pip-container { width: 300px; height: 160px; border-radius: 8px; }
.pip-map-grid { background: #0f0e0d; }
.pip-dot { width: 6px; height: 6px; border-radius: 50%; box-shadow: 0 0 8px var(--agent-glow); }
```

### 11b.9 — TopBar Integration

Add a compact-view button to TopBar: "Open Mini View" → opens `window.open('/?view=compact', ...)` as a small popup window.

---

## Phase 11c: Activity Heatmap (Stretch)

Only if 11a lands cleanly. Requires persisted history, not in-memory timeline.

### 11c.10 — Server-side History Aggregator

**New file:** `server/analytics/activity.ts`

Scan `data/events.jsonl` for daily/hourly event counts. Group by agent, hour, day.

**API:**
```
GET /api/activity/heatmap?days=35
  → { days: Array<{ date: string, hours: number[] }> }
```

### 11c.11 — ActivityHeatmap Component

**Gemini design:** GitHub-style grid with "Ember" warm gradient.

```css
.heat-0 { background: #2a2622; }  /* no activity */
.heat-1 { background: #5e4028; }  /* low */
.heat-2 { background: #a67c52; }  /* medium */
.heat-3 { background: #f0b028; }  /* high */
```

- 24 columns (hours) × N rows (days)
- Hover tooltip: "14:00-15:00: 45 events, 12K tokens, Claude active"
- Location: panel below TopBar, toggled by clock icon

---

## Non-Goals (Phase 11 Exclusions)

| Feature | Why excluded |
|---------|-------------|
| **Theme presets** | Phase 10 just invested heavily in art direction; too soon to reopen |
| **Exact event→transcript 1:1 mapping** | Impossible without IDs in hook payloads; confidence labels instead |
| **Client-side full transcript indexing** | Privacy risk + performance; keep on server |
| **Native PiP-only UX** | Document PiP API experimental; use compact route |
| **Codex/Gemini transcript support** | They don't expose equivalent transcript sources yet |
| **Semantic/vector search** | Overkill for v1; substring search sufficient |
| **Regex or fuzzy search** | Scope creep; substring is enough for Phase 11 |
| **Layout editor** | Infrastructure feature, Phase 12+ |
| **External search/indexing services** | Violates local-first privacy principle |
| **Compact mode deep inspection** | Compact is glanceable-only; use full view for depth |

## Non-Regression & Trust Requirements

1. **Live-session responsiveness** — Transcript indexing/search must not block the event pipeline, WebSocket delivery, or render loop. Indexing runs lazily on API request, never proactively on every hook event.

2. **State consistency** — Compact mode shares the same Zustand store and WebSocket connection as the full view. There must be NO second state model, no shadow store, no divergent projection. If the compact view shows "3 agents active," the full view must agree.

3. **Honest confidence** — When transcript linking confidence is `nearby` (±30s window), the UI must visually distinguish it from `exact` matches. Never present a time-window guess as a precise link. If no link can be found, show "No transcript context available" — not a misleading match.

4. **Search honesty** — If search returns 0 results, show "No matches." If the transcript is unavailable (no `transcript_path`), show "Transcript not available for this session." Never show empty state without explanation.

## Privacy & Locality

- All transcript data stays on the local machine. The JSONL file is read directly by the Node server.
- No transcript content is sent to external APIs, search services, or analytics platforms.
- No new network dependencies are introduced for indexing or search.
- The compact view connects to the same `localhost` WebSocket — no remote telemetry.
- This principle is non-negotiable and must be preserved in all implementation decisions.

---

## Architecture Notes

### New Files
| File | Purpose |
|------|---------|
| `server/transcripts/types.ts` | TranscriptEntry, SearchResult, EventLink types |
| `server/transcripts/indexer.ts` | Parse/index Claude JSONL, incremental scan, search |
| `server/transcripts/linker.ts` | Confidence-based event→transcript mapping |
| `client/components/TranscriptDrawer.tsx` | Slide-out inspector drawer |
| `client/components/TranscriptTurn.tsx` | Individual transcript turn display |
| `client/components/TranscriptSearch.tsx` | Search input + results navigation |
| `client/components/CompactCompanion.tsx` | Mini 300×160 companion view |
| `server/analytics/activity.ts` | Heatmap aggregator (stretch) |
| `client/components/ActivityHeatmap.tsx` | Heatmap grid (stretch) |

### Modified Files
| File | Change |
|------|--------|
| `server/routes/api.ts` | Inspector + heatmap API endpoints |
| `server/projections/tokenScanner.ts` | Reuse transcript indexer for parsing |
| `client/components/AgentDetail.tsx` | Overview/Transcript tab split |
| `client/components/EventLog.tsx` | Inspector link icon on hover |
| `client/store/state.ts` | Inspector drawer state, selected event |
| `client/App.tsx` | Compact route conditional rendering |
| `client/components/TopBar.tsx` | Compact view button |
| `shared/types.ts` | Transcript API types |

### Risk Assessment
| Risk | Mitigation |
|------|------------|
| Transcript file too large for in-memory index | Incremental scanning + pagination + line-count cap |
| Event→transcript linking unreliable | Confidence labels (exact/likely/nearby), never fake precision |
| Compact view stale after disconnect | Same WebSocket; reconnect logic already handles this |
| Search too slow on large transcripts | Start with substring; add proper index if >10K entries |
| Drawer layout breaks on narrow screens | Min-width guard, collapse to tab on mobile |

---

## Testing Plan

### Transcript Inspector Tests
- Indexer parses Claude JSONL correctly
- Search returns matching entries with highlights
- Event→transcript linker finds nearby entries within time window
- Pagination cursor works for large transcripts
- Empty transcript handled gracefully

### Compact Companion Tests
- Compact route renders without full layout
- WebSocket connection shared with main view
- Agent dots reflect current store state
- Attention count updates in real-time

### Activity Heatmap Tests (stretch)
- Aggregator counts events per hour correctly
- Empty days show zero-heat cells
- Multi-day range produces correct grid dimensions
