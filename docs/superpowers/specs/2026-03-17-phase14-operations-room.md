# Phase 14: The Operations Room

**Status:** Design approved
**Predecessor:** Phase 13 (The Expressive Workspace, v0.13.1)
**Direction:** Operational utility — make Agent Office the first pixel-office that's operable, not just watchable
**Tagline:** "If it's in the room, it's in the logs. If it's in the logs, it's in the room."

---

## Vision

Phase 14 pivots from visual expressiveness to operational utility. The pixel-art charm is mature (13 phases of it); the biggest gap is making Agent Office genuinely useful as a daily-driver monitoring tool.

The market validates this: every competitor in the pixel-office space (Pixel Agents, Claude Office, Claw Empire) is criticized as "cute but useless." Agent Office already has the strongest backend — event-sourced architecture, projection engine, transcript inspector, token analytics, attention queue. Phase 14 surfaces that value and makes it actionable.

**Guiding principles:**
- Operationally strong, server-trustworthy, visually responsive to real signals
- Every visual cue must encode a named signal — "if you can't name the signal, it doesn't ship"
- Inferred data is never presented as exact data
- The office should feel calm during healthy busy work — tension only when there's a real issue

**Constraint:** No decoration for its own sake. No standalone atmosphere systems unconnected to operational signals.

---

## Competitive Context

| Competitor | Stars | Strength | Gap we exploit |
|-----------|-------|----------|---------------|
| Pixel Agents | 4,800 | VS Code install, polish | "Does nothing" — purely decorative |
| Claude Office | 220 | 11 whiteboard modes | Python backend, setup friction |
| Claw Empire | 781 | Kanban, meetings, XP | Overengineered for individuals |
| Claude Code Tamagotchi | 307 | Behavioral enforcement | Single-agent, no workflow view |
| AgentRoom | 12 | Semantic session search | Tiny community, desktop-only |

**Agent Office unique advantages (no competitor matches all):**
- Event-sourced architecture with projection engine
- Attention Queue + Workflow Health Board
- Transcript Inspector with confidence-based event linking
- Multi-agent-type support (Claude + Codex + Gemini as first-class primaries)
- Token & cost analytics
- 114 tests, 0 type errors

**Phase 14 goal:** Be the first pixel-office tool that answers "what needs my attention right now?" — not just "what are my agents doing?"

---

## Priority Order

```
Phase 14a — Signal Integrity                              [M-H]
  1.  Enriched Codex normalizer                             [M]
  2.  Enriched Gemini normalizer                            [M]
  3.  Source capability matrix                               [S]
  4.  Session parity for non-Claude sources                  [M]
  5.  Fixture-based normalizer tests                         [S]
  6.  Cross-source canonical parity tests                    [M]

Phase 14b — Attention Ops Layer                            [H]
  7.  Server-side IssueEvaluator                             [H]
  8.  Attention Queue 2.0 (server-driven client)             [H]
  9.  Ops Digest panel                                       [M]
  10. Transcript-linked debugging                            [S-M]
  11. Configurable thresholds (config/attention.json)         [S]

Phase 14c — Ambient Utility                                [M]
  12. Attention-severity ambient overlay                      [M]
  13. Agent desk operational indicators                       [S-M]
  14. "All clear" ambient state                              [S]
  15. Activity × attention matrix refinement                  [S]
```

---

## Phase 14a: Signal Integrity

### Goal

Make Codex and Gemini real citizens in the event pipeline without overstating confidence. Every signal must declare its provenance.

### 14a.1 — Enriched Codex Normalizer

Replace the stub (`console.warn('[stub]')` + passthrough map) with lifecycle event mapping that honestly reflects what Codex provides.

**Primary source of orchestration truth:** `office-dispatch.sh` remains the authoritative source for Codex status transitions. However, the current wrapper is limited — it only emits `status reading` before the command and `status idle` after it. It does NOT currently emit session start/end, completion/failure, or workflow/task milestones.

**14a scope for dispatch wrapper:** Extend `office-dispatch.sh` to emit richer events:
- `agent.spawned` on first invocation per CLI session (or explicit session-start call)
- `agent.archived` on wrapper exit / session end
- `agent.status_changed` with `displayActivity` from the wrapper's label argument
- Pass-through `tokenUsage` from CLI stdout where parseable
- Failure detection: non-zero exit → emit `status: 'blocked'` with exit code as `blockedReason`

CLI output parsing may *enrich* these events (e.g., tool hints from stdout), but enrichment is:
- Additive only — never silently overrides orchestration semantics
- Tagged via `SourceCapabilities` as `'inferred'` when parsed from CLI output
- Tagged as `'exact'` when from explicit dispatch wrapper calls

**Confidence placement decision:** `sourceConfidence` lives on `AttentionItem` (where it gates UI presentation) and on `SourceCapabilities` (where it declares per-source fidelity). It is NOT added to `CanonicalEvent` itself — events carry `source: EventSource` and consumers look up confidence via the capability matrix. This keeps the event schema stable.

**Semantic boundary (enforced, not advisory):**
- **Event truth** lives in `CanonicalEvent` — what happened, from which source, at what time
- **Fidelity/confidence** lives in `SourceCapabilities` + `AttentionItem.sourceConfidence` — how much to trust what happened
- These two concerns must never be conflated. No future work should duplicate confidence semantics onto events or embed event truth into the capability layer.

**Events to emit:**
- `agent.spawned` — on dispatch wrapper session start
- `agent.status_changed` — on dispatch wrapper status calls + CLI output enrichment
- `agent.archived` — on dispatch wrapper completion
- Task/workflow events — where available from `office-emit.sh` payloads

**What NOT to do:** Do not infer Claude-level precision. If Codex CLI output doesn't clearly indicate a tool name, emit `toolHint: undefined`, not a guess.

### 14a.2 — Enriched Gemini Normalizer

Same treatment as Codex. `office-dispatch.sh` is the orchestration source. CLI parsing enriches where signals are clear.

### 14a.3 — Source Capability Matrix

New interface declaring per-source fidelity:

```typescript
interface SourceCapabilities {
  source: EventSource;
  toolCalls: 'exact' | 'inferred' | 'none';
  tokens: 'exact' | 'estimated' | 'none';
  sessionLifecycle: 'exact' | 'partial';
}

const SOURCE_CAPABILITIES: Record<EventSource, SourceCapabilities> = {
  claude: { source: 'claude', toolCalls: 'exact', tokens: 'exact', sessionLifecycle: 'exact' },
  codex:  { source: 'codex',  toolCalls: 'inferred', tokens: 'estimated', sessionLifecycle: 'partial' },
  gemini: { source: 'gemini', toolCalls: 'inferred', tokens: 'estimated', sessionLifecycle: 'partial' },
  simulate: { source: 'simulate', toolCalls: 'exact', tokens: 'none', sessionLifecycle: 'exact' },
  manual: { source: 'manual', toolCalls: 'none', tokens: 'none', sessionLifecycle: 'partial' },
};
```

Exposed via `/api/capabilities` and imported by client. UI uses this to:
- Show "~" prefix on estimated token values
- Dim unavailable fields instead of showing "—" ambiguously
- Show "(estimated)" labels on inferred data

### 14a.4 — Session Participation Parity

Extend `SessionProjectionHandler` so non-Claude sources can participate in session transitions. Currently only Claude's `sessionId` change triggers rollover.

**This is session participation parity, not telemetry fidelity parity.** Codex/Gemini gain the ability to start/end sessions and contribute to mode derivation — they do not gain Claude-level event richness.

Add:
- Codex/Gemini dispatch wrapper session start/end events trigger source-local session tracking
- Session mode considers all active sources, not just Claude
- Non-Claude session boundaries are coarser (dispatch wrapper granularity, not per-tool-use)

### 14a.5 — Fixture-Based Normalizer Tests

Per-source test suites with real payload samples:
- Claude: SessionStart, PostToolUse (Read, Write, Bash, Grep), Notification, SubagentStart, SubagentStop, Stop
- Codex: dispatch wrapper payloads for session start, status changes, completion
- Gemini: same dispatch wrapper coverage

Contract tests verify each normalizer emits valid `CanonicalEvent[]` with all required fields populated.

### 14a.6 — Cross-Source Canonical Parity Tests

Verify that comparable workflows normalize into comparable canonical event sequences regardless of source:
- "Agent spawns, works on task, completes task" → all three sources produce equivalent `agent.spawned` → `agent.status_changed` → `task.completed` → `agent.archived` sequences
- Field presence and confidence levels differ per source (expected), but the event type sequence and projection behavior match

### Trust Non-Regression Rules

- Improving Codex/Gemini coverage must not reduce trust or clarity in any existing surface
- Inferred data is never presented as exact — enforced in UI via `SourceCapabilities` checks
- Capability degradation is explicit in both API responses and UI rendering
- If a source can't provide a field, it's absent — not guessed
- If CLI parsing proves unreliable for a source, prefer honest `'none'` capability over fragile inference

### Scope Caution

Effort estimate: M-H. If Codex/Gemini CLI output turns out messier than expected, keep scope tight: ship honest `'partial'`/`'inferred'` capabilities rather than over-engineering brittle parsers.

---

## Phase 14b: Attention Ops Layer

### Goal

Turn Agent Office from passive observation into actionable triage. Answer: "what needs my attention right now, why, and what should I do?" — powered by server-evaluated signals, not client guesswork.

### 14b.7 — Server-Side IssueEvaluator

New `IssueEvaluator` service in `server/projections/`, the **sole source of truth** for attention items. The client renders and acts on server-evaluated items only — no parallel client-side issue logic. Current client heuristics in `AttentionQueue.tsx` are removed and replaced by WebSocket-pushed + `/api/attention` hydration.

**Integration model:** `IssueEvaluator` is a **projection-like service** with `apply(event) / getState() / reset()` methods, wired into `ProjectionEngine` after existing handlers. It reads current projection state (agents, tasks, workflows, tokens, timeline) to derive attention items — it does not maintain independent event history.

- `apply(event, projections)` — re-evaluates relevant rules after each event batch, using current projection snapshots
- `getState(): AttentionItem[]` — returns current attention items for API/broadcast
- `reset()` — clears all attention state on session reset (wired to existing session reset path)

**Schema changes required:**
- `ProjectionResult` gains `attention?: AttentionItem[]`
- `WsBroadcastMessage` gains `attention?: AttentionItem[]` (additive, backward-compatible — old clients ignore unknown fields)
- `FullStateSnapshot` gains `attention?: AttentionItem[]` (for reconnect hydration)
- `client/store/state.ts` Zustand store gains `attention: AttentionItem[]` field
- `client/store/connection.ts` handles new field in both snapshot and broadcast paths

These are additive protocol changes. Existing clients receiving extra fields will continue to function.

```typescript
interface AttentionItem {
  id: string;
  kind: AttentionKind;
  severity: 'critical' | 'warning' | 'info';
  agentId?: string;
  taskId?: string;
  workflowId?: string;
  summary: string;               // "Codex idle 12min while task t3 blocked"
  evidence: string;              // "Last event: 12m ago. Task status: blocked"
  firstSeenAt: number;
  sourceConfidence: 'exact' | 'inferred';  // from SourceCapabilities
  actions: AttentionAction[];
}

interface AttentionAction {
  label: string;
  actionType: 'focus_terminal' | 'archive_agent' | 'open_transcript'
            | 'select_task' | 'select_workflow';
  targetId: string;
}

type AttentionKind =
  | 'blocked_agent' | 'waiting_on_user' | 'orphaned_task'
  | 'stalled_handoff' | 'silent_cost_burn' | 'stuck_swarm'
  | 'session_drift' | 'stalled_workflow';
```

**Source confidence propagation:** If an issue depends on inferred Codex/Gemini data, `sourceConfidence: 'inferred'` is set. The UI reflects this — "(estimated)" suffix, dimmed severity icon.

**Issue classes and default thresholds:**

| Issue | Trigger | Severity | Default |
|-------|---------|----------|---------|
| `blocked_agent` | `status === 'blocked'` sustained | critical | 30s |
| `waiting_on_user` | `status === 'waiting'` + Notification event | warning | 60s |
| `orphaned_task` | `in_progress`, no active assignee | warning | 2min |
| `stalled_handoff` | `initiated` without `accepted` | warning | 3min |
| `silent_cost_burn` | High token rate, no completions (see note) | warning | 5min, >500 tok/min |
| `stuck_swarm` | >3 active subs, 0 completions | warning | 5min |
| `session_drift` | Active agents, no workflow events | info | 10min |
| `stalled_workflow` | Workflow active, no events | info | 15min |

**`silent_cost_burn` rate computation:** Current `TokenProjectionHandler` stores only cumulative totals — no rate or windowed tracking. The `IssueEvaluator` computes token rate by scanning recent `TimelineProjection` events that carry `tokenUsage`, summing tokens within the configured window (default 5min). This is a read-only scan of existing timeline data, not a new projection. If timeline events lack `tokenUsage` (common for non-Claude sources), the rule does not fire — no false alerts from missing data.

**Defaults are conservative** — tuned to avoid alert spam. A noisy queue kills trust faster than a quiet one misses a signal.

### 14b.8 — Attention Queue 2.0 (Client)

Server-driven rendering only. No client-side parallel issue logic.

- Receives attention items via existing WebSocket broadcast (`WsBroadcastMessage`) — no separate polling loop. Server includes `attention?: AttentionItem[]` in broadcast after issue evaluation. Fallback: `/api/attention` endpoint for initial page load and reconnect hydration
- Each item: severity icon, summary, time-since-first-seen, source badge
- Inferred-source items show "(estimated)" styling
- Expandable detail row with evidence text
- Action buttons per item
- Badge count in TopBar (replaces current `useAttentionCount`)
- 0 items → collapses to minimal "All clear" indicator, not an empty panel

**Action safety:**
- **Always available (read-only):** `focus_terminal`, `open_transcript`, `select_task`, `select_workflow`
- **Gated (state-changing):** `archive_agent` only for sub-agents that are stale (>10min idle, no active task, no blocked status). Never for primary agents. Never during active work.
- Actions are suggestions — user clicks, system executes.

### 14b.9 — Ops Digest Panel

Compact, operational, summary-level. A collapsible section in the sidebar.

**File:** `client/components/OpsDigest.tsx`

- "Last 5 min" / "Last 15 min" / "This session" toggle
- Bullet-point format:
  - Completed tasks (count + names)
  - New blockers since last check
  - Cost delta by agent
  - Handoffs initiated/accepted count
- Data from existing projections — no new persistence
- No narrative, no meeting minutes, no report generation
- **Compactness rule:** The digest must stay short enough to scan in <5 seconds. Max ~8 bullet points per time window. If it starts feeling like "another dense panel to decode," it's too big — trim ruthlessly. This is a glanceable summary, not a log viewer.

### 14b.10 — Transcript-Linked Debugging

Every attention item with a transcript link at `exact` or `likely` confidence (from existing `linkEventToTranscript`) shows an "Inspect" button that opens TranscriptDrawer scrolled to the linked context. `nearby` confidence or lower: no button shown. The link is tight but honest — no jumps to weak matches.

### 14b.11 — Configurable Thresholds

`config/attention.json` (or inline defaults in `IssueEvaluator`) defines all thresholds:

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

Shipped defaults are conservative. File is optional — missing file uses hardcoded defaults.

### Non-Regression Rules

- Attention Ops must improve triage without making the app feel heavier or more confusing
- The queue clarifies what needs attention — it does not become a second dashboard to decode
- The existing live view (canvas + panels) remains the primary experience; attention is a focused overlay, not a replacement
- Inferred-source issues are visually distinguished from exact-source issues
- No destructive actions offered broadly — gating rules enforced server-side
- **Explainability:** Every attention item must be traceable to concrete projection state + threshold. No opaque scoring, no mystery rankings. A developer reading the `IssueEvaluator` source should understand exactly why any item appears, what triggered it, and what threshold it crossed. No "mystery scoring" behavior in v1.
- **`archive_agent` safety (prominent rule):** The `archive_agent` action is NEVER offered for primary agents, NEVER during active work, NEVER for blocked agents. It is only offered for sub-agents that are stale (>10min idle, no active task, no blocked status). This constraint is enforced server-side in the `IssueEvaluator`, not just in the client.

### Exclusions

No kanban drag-drop. No behavioral enforcement. No meeting minutes. No client-side parallel heuristics. Stay focused on triage.

---

## Phase 14c: Ambient Utility

### Goal

Make the pixel-art canvas a preattentive readout of operational state. Every visual change encodes a real signal.

**Guiding principle:** "If you can't name the signal it encodes, it doesn't ship."

### 14c.12 — Attention-Severity Ambient Overlay

An ops overlay that subtly shifts the room's ambient tone based on the highest-severity active attention item. This is a tint adjustment on the existing circadian system — not a parallel lighting engine.

| Queue state | Visual effect |
|-------------|--------------|
| Empty (all clear) | Normal circadian lighting, no overlay |
| Info items only | No change — info doesn't warrant ambient shift |
| Warning present | Warm amber tint on room edges (vignette shift). Localized to affected agent desks first; room-wide secondary |
| Critical present | Cooler desaturated tint on room periphery. Affected agent's desk lamp flickers (restrained, localized). Server rack LEDs blink faster |

**Primary signal is local, not global.** Warning/critical cues appear near the affected agent's desk first. Room-wide ambient shift is secondary context — the room does not "punish" globally for a single agent's issue.

**Technical approach for localization:** The current circadian system uses a full-screen `fillRect` for tinting. Localized ops cues use a different mechanism — per-desk `fillRect` overlays drawn in the dynamic rendering pass (`renderAgents.ts` or `renderOverlays.ts`), NOT in the circadian overlay. Specifically:
- **Desk-local tint:** A small `fillRect` (matching the desk footprint, ~48x20px) drawn at alpha ≤ 0.08 in the agent's attention-severity color, centered on `WORKSTATIONS[agentId]` position. Drawn after the agent sprite, before foreground overlays.
- **Room-wide secondary tint:** Only when ≥2 agents have warning/critical items. Uses the existing circadian vignette path with an adjusted color/alpha — a subtle shift to the existing vignette `fillRect`, not a new rendering system. Vignette inset: use existing `VIGNETTE` constants (currently ~32px), not a new value.

**Restraint rules:**
- Max opacity of any ops overlay: `0.08` — enforced as an implementation constant, not just design intent
- The circadian cycle remains dominant at all times
- Critical desk lamp flicker: max 2 flickers per second, localized to the affected desk only, alpha ≤ 0.08
- If the user doesn't notice the shift consciously but feels "something's off," that's the correct caliber
- **Healthy busy work must never feel stressful.** High activity with no attention issues = normal energetic room. Tension only appears when a real attention item exists.

### 14c.13 — Agent Desk Operational Indicators

Desk visuals tied to the agent's attention status and task state:

| Agent state | Desk visual |
|-------------|-------------|
| Active, no issues | Normal desk (current) |
| Has warning attention item | Small amber indicator pixel on desk edge (like a desk lamp LED color shift, 1-2px) |
| Has critical attention item | Desk lamp LED blinks amber, localized and restrained |
| Idle >5min, tasks pending | 1-2 small paper rectangles (3x1px) appear on desk surface. Subtle — reads as operational persistence, not decorative clutter |
| Completed tasks this session | Small paper stack on desk corner (max 4px tall). Resets on session reset |

**Rendering layer:** Desk surfaces and lamps are currently baked into `bgCache` in `renderBackground.ts`. Desk operational indicators (paper stacks, LED color shifts, blinking) are **dynamic** — they must be drawn in `renderAgents.ts` or `renderOverlays.ts` per frame, NOT in bgCache. This avoids expensive `invalidateBgCache()` calls and keeps the static background stable.

**Visual detail:** Paper rectangles (3x1px) use `PALETTE.surfaceLight` (#e0e0d8) with a 1px `PALETTE.shadow` bottom edge for readability against varying desk colors. Desk lamp LED indicator uses the agent's identity color at alpha 0.6 for warning, blinking at max 2Hz for critical.

**Semantic tightness:** Papers appear and disappear based on real task projection state. "Idle with pending tasks" papers are subtle — a quiet hint, not a visual alarm. Completed-task stacks stay small and capped.

### 14c.14 — "All Clear" Ambient State

When the attention queue is empty and all agents are working normally:
- Room runs pure circadian lighting (no overlay, no tint)
- A subtle 1px green indicator appears on the server rack (status LED)
- That's it — the **absence of warning cues IS the primary "all clear" signal**
- The room should feel normal and calm first; the green LED is a very quiet explicit marker, not ornament

### 14c.15 — Activity × Attention Matrix Refinement

The existing ambient vitality system (server rack LED speed, coffee steam) already scales with global activity. 14c refines the mapping to also consider attention queue state:

| | No issues | Issues present |
|---|-----------|---------------|
| **High activity** | Energetic (fast LEDs, steam) — normal busy room | Tense (fast LEDs, no steam, localized desk cues) |
| **Low activity** | Calm (slow LEDs, gentle steam) | Still (slow LEDs, no steam, localized desk cues) |

**Simplicity rule:** Attention state is the stronger signal. High activity alone never looks bad — it looks energetic and healthy. Only the presence of attention items adds tension. Users should be able to form intuition about this matrix within minutes of watching.

### Non-Regression Rules

- All ambient effects are additive overlays on existing circadian/vitality systems — no replacements
- `MAX_OPS_OVERLAY_ALPHA = 0.08` is an implementation constant, checked in code review
- Agent sprites remain the dominant visual foreground at all times
- No ambient VFX interferes with click hit-testing
- Every visual cue traces back to a specific attention item kind or projection state
- Ambient utility must not make the office feel stressful during healthy busy work
- Room-wide shifts are secondary to localized agent/desk cues
- If the ops overlay feels noticeable during normal "all clear" operation, it's too strong — dial it back

### Exclusions

No weather particle system (rain/snow). No parallax exterior. No sound notifications. No standalone atmosphere features unconnected to operational signals.

---

## Architecture Notes

### New Files

| File | Purpose |
|------|---------|
| `server/projections/issueEvaluator.ts` | Server-side attention item evaluation |
| `server/projections/__tests__/issueEvaluator.test.ts` | Issue evaluator tests |
| `config/attention.json` | Configurable attention thresholds (optional) |
| `shared/capabilities.ts` | Source capability matrix |

### Modified Files

| File | Change |
|------|--------|
| `server/normalizers/codex.ts` | Replace stub with enriched normalizer |
| `server/normalizers/gemini.ts` | Replace stub with enriched normalizer |
| `server/normalizers/__tests__/` | Fixture + parity tests per source |
| `server/projections/session.ts` | Non-Claude session transitions |
| `server/projections/engine.ts` | Wire IssueEvaluator after event processing |
| `server/routes/api.ts` | `/api/attention`, `/api/capabilities` endpoints |
| `shared/types.ts` | Add `attention?: AttentionItem[]` to `WsBroadcastMessage` and `FullStateSnapshot` |
| `client/components/AttentionQueue.tsx` | Server-driven, remove client heuristics |
| `client/components/TopBar.tsx` | Attention badge from server data |
| `client/store/state.ts` | Add `attention: AttentionItem[]` to Zustand store |
| `client/store/connection.ts` | Handle attention field in snapshot and broadcast paths |
| `client/canvas/renderAgents.ts` | Agent desk operational indicators (dynamic, not bgCache) |
| `client/canvas/renderOverlays.ts` | Desk-local ops tint overlays |
| `client/canvas/circadian.ts` | Accept ops overlay alpha parameter |
| `client/components/OpsDigest.tsx` | Ops Digest panel |

### Non-Regression Requirements

- Demo mode continues working; attention items computed from simulated events
- Live/demo coexist cleanly; session reset clears attention state
- All existing 114 tests continue passing
- No visual regression in "all clear" state — room looks identical to v0.13.1
- Source capability degradation is enforced at API and UI layers
- `MAX_OPS_OVERLAY_ALPHA = 0.08` is a code constant, not a magic number

---

## Testing Plan

### Signal Integrity Tests (14a)
- Fixture tests per source: Claude (8+ payload types), Codex (dispatch wrapper payloads), Gemini (dispatch wrapper payloads)
- Cross-source parity: comparable workflows → comparable canonical event sequences
- Source capability matrix: correct values per source, exposed via API
- Session parity: non-Claude sources trigger session transitions

### Issue Evaluator Tests (14b)
- Each issue class: event stream → expected attention item with correct kind, severity, summary
- Threshold configurability: custom config overrides defaults
- Source confidence propagation: inferred-source issues tagged correctly
- Action safety: `archive_agent` only on qualifying stale sub-agents
- Edge cases: empty state (no items), rapid transitions, session reset clears items

### Ambient Utility Tests (14c)
- Visual verification (manual):
  - "All clear" state: no overlay, green server rack LED only
  - Warning state: amber tint localized to affected desk, subtle room vignette
  - Critical state: cooler periphery, desk lamp flicker (restrained)
  - Paper indicators appear/disappear with task state changes
  - Activity × attention matrix produces correct combinations

### Integration Tests
- Full flow: event ingestion → projection → issue evaluation → WebSocket broadcast → client rendering
- Multi-source session: Claude + Codex + Gemini overlapping activity with per-source confidence labels
- Attention queue empty → "All clear" in client UI and ambient state
- WebSocket reconnect hydration: snapshot attention matches post-event attention
- Session reset behavior: attention clears, stale items do not survive rollover
- Dispatch wrapper failure path: non-zero exit yields correct final state, no false completion
- `silent_cost_burn` time-window logic under sparse events and missing `tokenUsage`
- Additive protocol compatibility: clients ignoring extra `attention` fields continue to function

---

## What Phase 14 Is NOT

| Feature | Why excluded |
|---------|-------------|
| Session replay scrubber | Complexity L, deferred to later phase |
| Sound notifications | Deferred, consider later as optional/off-by-default |
| Kanban drag-drop | Claw Empire territory, not our lane |
| Behavioral enforcement | Tamagotchi territory, not our lane |
| Meeting minutes / reports | Not our lane — stay focused on triage |
| Weather particles (rain/snow) | No decoration unconnected to signals |
| Parallax exterior | Same — no atmosphere for its own sake |
| Ingestion SDK/spec | Premature — improve what dispatch wrapper sends first |
| Layout editor | Deferred |

---

## Design Provenance

This spec was developed through a 2-round multi-agent brainstorming process:

**Round 1 — Independent proposals:**
- Gemini (art direction): Glass Horizon, Tangible Backlog, Synaptic Resonance, Micro-Break
- Codex (engineering): Ops Digest, Integration Maturity, Workflow Provenance, Always-On Companion
- Claude (synthesis): identified utility gap as biggest opportunity

**Round 2 — Convergence with competitive research:**
- Competitive analysis: 6 direct competitors, all criticized as "decorative but useless"
- Code analysis: normalizer stubs confirmed as critical gap
- All three agents converged on: Signal Integrity → Attention Ops → Ambient Utility
- Gemini shifted from pure aesthetics to "visuals that serve utility"
- Codex acknowledged visual charm serves retention when it encodes real signals
- User decisions: replay scrubber out, sound out, weather system out — Phase 14 uses localized ops-linked ambient cues (desk indicators, severity-driven tint) instead of any weather/load coupling
