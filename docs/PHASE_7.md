# Phase 7: Session Resilience & Interactive Companion

**Status:** Planning
**Predecessor:** Phase 6 (Live Workflow Companion) + Identity/State Model Fix (v0.6.1)
**Contributors:** Codex (engineering roadmap), Gemini (UX design), Claude (persistence research)

---

## Vision

Make Agent Office **trustworthy** — sessions survive restarts, stale agents get cleaned up, state is believable after recovery. Then layer interactive companion behaviors on top of that trust.

**Center of gravity:** Phase 7a (reliability). Everything else is optional polish built on a solid foundation.

---

## Priority Order

```
1. 7a.1a  Persistence + Replay
2. 7a.1b  Session / Mode Correctness
3. 7a.2   Hook Doctor
4. 7a.3   Status Debouncing
5. 7b.1   Ghost Management
6. 7b.2   Terminal Focus
7. 7b.3   Huddle Zones (lightweight v1)
8. 7c.1   Ambient Vitality
9. 7c.2   Transcript Backfill (optional / experimental)
```

---

## Non-Regression Requirements

Every milestone must preserve these invariants. If a change breaks any of these, it is a blocker.

1. **Demo mode must continue working.** Simulation start/stop/pause/reset must function identically to pre-Phase-7 behavior. Persisted live events must not permanently lock out demo mode.
2. **Live and demo must coexist cleanly.** Switching between live session and demo playback must not corrupt either mode's state.
3. **Restart recovery must not duplicate.** Replaying persisted events must not create duplicate agents, duplicate tasks, or double-count session ownership. The dedup set must be rebuilt from the event log.
4. **Persistence/replay must not create ghosts.** If an agent was archived before shutdown, it must not reappear as active after replay. If a primary agent was idle, it must remain idle — not re-spawned as a second instance.
5. **Manual sub-agent preservation must not regress.** The `prevAgentSources` guard in `engine.ts` must remain functional through all Phase 7 changes.

---

## Phase 7a: Reliability (P0)

Phase 7a is the core of Phase 7. The roadmap succeeds or fails here.

### 7a.1a — Persistence + Replay

**What:** Persist the event log to disk and replay it on startup to reconstruct all projections.

**Scope:**
- Append-only JSONL file: `data/events.jsonl` — one JSON line per event
- On `EventStore.append()`: also write one line to the JSONL file
- On startup: read JSONL line-by-line, feed each event through `projections.apply()`
- Rebuild the dedup set via `validator.markSeen(event)` during replay
- Optional Layer 2: periodic `data/snapshot.json` for faster startup on large logs

**Corruption-tolerant replay:**
- If the last JSONL line is truncated or invalid JSON, **skip it and log a warning**. Do not crash startup.
- If any middle line is malformed, skip it, log the line number, and continue replay.
- After replay, log a summary: `Replayed N events (M skipped) in Xms`.

**Effort:** M
**Files:** `server/events/store.ts`, `server/index.ts`
**Risk:** File I/O on the hot path (append). Use buffered writes or `appendFileSync` with batching if throughput is a concern. For the expected event rate (<10 events/sec), synchronous append is fine.

**Validation:**
- Start server, emit events, kill server (SIGKILL), restart → all agents/tasks/workflows restored
- Corrupt last line of JSONL → server starts with warning, N-1 events replayed
- Empty JSONL → server starts fresh (no errors)

### 7a.1b — Session / Mode Correctness

**What:** Fix session state bugs so live/demo/idle modes are trustworthy after restart.

**Scope:**
- Fix permanent demo lock: `hasLiveEvents()` returns true forever because `lastActivityEventAt` is never cleared. Add clearing on session reset or idle timeout.
- Fix TopBar freshness: use `Math.max(lastActivityEventAt, lastWorkflowEventAt)` instead of `lastActivityEventAt || lastWorkflowEventAt`.
- Fix `deriveMode()` determinism: during replay, pass the event's own timestamp instead of `Date.now()`. During live operation, continue using `Date.now()`.
- After replay, re-derive mode using current wall-clock time (not the last event's timestamp).

**Effort:** S
**Files:** `server/projections/session.ts`, `client/components/TopBar.tsx`
**Risk:** `deriveMode()` changes are subtle. Test all mode transitions: live→idle (timeout), live→demo (impossible), idle→demo (simulation start), demo→live (hook event arrives).

**Recovery visibility (lightweight UX):**
- After startup replay, if events were recovered, show a transient banner in TopBar: "Session recovered (N events)" for 10 seconds.
- Show "last live event: Xm ago" in the TopBar freshness indicator when session was recovered.
- This is a small UX touch, not a major feature.

**Validation:**
- Restart during live session → mode returns to `live` (not stuck on `idle`)
- Restart during idle → mode correctly shows `idle`
- Start demo after a previous live session → demo works (no permanent lock)
- TopBar freshness shows the most recent timestamp, not stale activity time

### 7a.2 — Auto-Register Hooks + Install Doctor

**What:** Self-healing hook wiring with a diagnostic check command.

**Scope:**
- `npm run doctor` (or `scripts/office-doctor.sh`) that checks:
  - `.claude/settings.json` has all 6 required hook events
  - `scripts/office-hook.sh` exists and is executable
  - Server is reachable on port 3001
  - Reports status with pass/fail per check
- Opt-in repair: `npm run doctor -- --fix` to add missing hook entries
- Never overwrite existing user hooks without explicit consent

**Effort:** S
**Files:** `scripts/office-doctor.sh` (new), `package.json`, docs
**Risk:** Low. Must respect user's personal Claude settings.

**Validation:**
- Remove one hook from settings.json → doctor reports it missing
- Run `--fix` → hook is added back
- Server down → doctor reports server unreachable

### 7a.3 — Status Transition Debouncing

**What:** Suppress rapid status oscillations to prevent sprite flickering.

**Scope (narrow):**
- Debounce transitions between adjacent working states: `typing` ↔ `reading`, `reading` ↔ `waiting`, `typing` → `idle` (when immediately followed by another `typing`)
- 500ms window: if a new status arrives within 500ms of the last, delay the visual update
- Client-side only — server projections remain immediate

**Explicitly NOT debounced:**
- `blocked` — must show immediately (user needs to act)
- `agent.archived` — must process immediately
- Task/handoff milestones — must reflect instantly
- Any transition TO `blocked` — zero delay

**Effort:** S
**Files:** `client/store/state.ts`
**Risk:** Low if scope is kept narrow. Test that blocked status is never delayed.

**Validation:**
- Rapid `typing` → `reading` → `typing` within 500ms → sprite stays in first state, doesn't flicker
- `typing` → `blocked` → shows `blocked` immediately (no delay)

---

## Phase 7b: Interactivity (P1)

### 7b.1 — Ghost Management

**What:** Detect and clean up stale/crashed agent sessions.

**Why moved earlier:** Stale ghost agents directly hurt product trust. Once persistence exists (7a.1a), ghosts become more visible because they survive restarts. This must be addressed before adding interactive features.

**Scope:**
- Staleness threshold: if no events from a sub-agent for 10 minutes, mark as stale
- Primary agents: never auto-archive (they're persistent), but show visual "sleeping" indicator after extended inactivity
- Manual cleanup: `office-emit.sh agent-cleanup` archives all stale sub-agents
- Visual feedback: stale sub-agents get a dimmed/grayed appearance before cleanup
- On cleanup: agent fades out with archive transition (existing animation)

**Effort:** S
**Files:** `server/projections/agent.ts`, `client/canvas/renderer.ts`, `scripts/office-emit.sh`
**Risk:** Must distinguish "agent is thinking for a long time" from "agent crashed." Use `lastEventAt` age, not PID checks (PIDs are unreliable across restarts).

**Validation:**
- Sub-agent with no events for 10+ minutes → appears dimmed
- Run `agent-cleanup` → stale sub-agents archived, primaries unaffected
- Active sub-agent (recent events) → not affected by cleanup

### 7b.2 — Terminal Focus

**What:** Click a primary agent to bring its terminal window to the foreground.

**Scope (realistic first version):**
- macOS only (first version)
- Support Terminal.app and iTerm2 (two terminals)
- Track terminal PID per agent via hook payload (if available) or session metadata
- On click: `osascript` to activate the terminal window by PID
- Graceful fallback: if PID unavailable or OS unsupported, show a tooltip "Terminal focus not available" instead of failing silently
- Visual feedback: pulse wave from desk on click

**Effort:** M
**Files:** `client/canvas/OfficeCanvas.tsx`, `server/routes/api.ts`, `shared/types.ts`
**Risk:** OS-specific. PID may not be available in hook payloads. Start with best-effort.

**Validation:**
- Click Claude sprite on macOS with Terminal.app → terminal comes to foreground
- Click on unsupported OS → tooltip shown, no crash
- Agent without PID → fallback message

### 7b.3 — Collaborative Huddle Zones (Lightweight v1)

**What:** Visual indication that agents are working on the same workflow.

**Scope (narrowed — NOT a full seat-reassignment rewrite):**
- When 2+ agents share the same `workflowId`, draw a subtle colored "collaboration aura" or dashed outline connecting their positions
- Agents stay at their current seats/desks — no relocation in v1
- Small shared-task indicator near the collaboration area (e.g., a pulsing dot between connected agents)
- Visual only — no seat assignment changes, no priority rules, no conflict resolution

**What v1 explicitly does NOT do:**
- Does not relocate agents to shared tables
- Does not change seat assignment logic
- Does not add new seat types or zones
- Does not introduce workflow-based seat priority

**Effort:** S (visual overlay only)
**Files:** `client/canvas/renderer.ts`
**Risk:** Low because no state changes — pure rendering. Future v2 can add relocation if v1 proves valuable.

**Validation:**
- Two primaries with same `workflowId` → visual connection between them
- Different `workflowId` → no connection
- Sub-agent with parent's `workflowId` → included in visual grouping

---

## Phase 7c: Enrichment (P2)

### 7c.1 — Ambient Vitality

**What:** Environmental cues that reflect workspace energy.
- Activity particles: steam from coffee mugs scales with `tool_use` frequency
- Server rack LED speed tied to global event frequency
- Dust motes in lamp light beams during high activity

**Effort:** M
**Files:** `client/canvas/renderer.ts`, `client/canvas/layout.ts`
**Risk:** Performance — particle count must be capped. Budget: <2ms per frame for all ambient effects.

### 7c.2 — JSONL Transcript Backfill Scanner

**Status: Optional / Experimental / Late**

**What:** Reconstruct missed events by scanning Claude's local transcript files.

**This feature is explicitly:**
- Not required for Phase 7 success
- Not a dependency for any other roadmap item
- Only worth building if sparse hooks remain a real practical problem after 7a.2 (Hook Doctor)
- The highest complexity item on the roadmap

**Scope (if built):**
- Incremental byte-offset scanning (read only new bytes on each poll)
- 60-second polling cycle
- Reconcile backfilled events with live events via `sourceEventId` dedup
- Enrich session metadata when hooks were sparse

**Effort:** L
**Files:** `server/events/store.ts`, `server/index.ts`, `server/routes/ingest.ts`
**Risk:** Highest parsing/dedup complexity. Needs stable transcript file locations. Risk of creating duplicate events if dedup logic has gaps.

**Go/no-go decision:** After 7a.2 ships, assess whether hook coverage is sufficient. If hooks reliably capture >95% of events, this feature may not be needed.

---

## Mandatory Hygiene
- Keep CHANGELOG.md current with each milestone
- Update PHASE_6.md to mark as complete
- Remove dead code (`getSubAgentPosition` in layout.ts)
- Update `scripts/office-hook.sh` header comment to list all registered events

## What We Intentionally Do NOT Build
- Token usage / cost dashboards (telemetry-first framing — not our differentiator)
- Electron wrapper (web-first is more portable)
- Claude-only features (always multi-agent: Claude + Codex + Gemini)
- Full seat-reassignment rewrite in Phase 7 (defer to Phase 8 if huddle v1 proves valuable)
