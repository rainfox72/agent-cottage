# Phase 7: Session Resilience & Interactive Companion

**Status:** Complete (v0.7.0)
**Predecessor:** Phase 6 (Live Workflow Companion) + Identity/State Model Fix (v0.6.1)
**Contributors:** Codex (engineering roadmap + feasibility review), Gemini (UX design), Claude (persistence research)

---

## Vision

Make Agent Office **trustworthy** — sessions survive restarts, stale agents get cleaned up, state is believable after recovery. Then layer interactive companion behaviors on top of that trust.

**Center of gravity:** Phase 7a (reliability). Everything else is optional polish built on a solid foundation.

---

## Priority Order

```
1. 7a.1a  Persistence + Replay                          [M/L]
2. 7a.1b  Session / Mode / Seat Correctness              [M]
3. 7a.2   Hook Doctor                                     [S]
4. 7a.3   Status Debouncing                               [S]
5. 7b.1   Ghost Management                                [M]
6. 7b.2   Terminal Focus                                 [M/L]
7. 7b.3   Huddle Zones (lightweight v1)                   [S]
8. 7c.1   Ambient Vitality                                [M]
9. 7c.2   Transcript Backfill (optional / experimental) [L/XL]
```

---

## Non-Regression Requirements

Every milestone must preserve these invariants. If a change breaks any of these, it is a blocker.

1. **Demo mode must continue working.** Simulation start/stop/pause/reset must function identically to pre-Phase-7 behavior. Persisted live events must not permanently lock out demo mode.
2. **Live and demo must coexist cleanly.** Switching between live session and demo playback must not corrupt either mode's state.
3. **Restart recovery must not duplicate.** Replaying persisted events must not create duplicate agents, duplicate tasks, or double-count session ownership. The dedup set must be rebuilt from the event log.
4. **Persistence/replay must not create ghosts.** If an agent was archived before shutdown, it must not reappear as active after replay. If a primary agent was idle, it must remain idle — not re-spawned as a second instance.
5. **Manual sub-agent preservation must not regress.** The `prevAgentSources` guard in `engine.ts` must remain functional through all Phase 7 changes.
6. **No live/demo contamination in persistence.** Simulate/demo events must never be written to the persistence layer. Demo reset must not leave stale data on disk.
7. **Primary agents must return from couch when reactivated.** When a persistent primary agent transitions from idle to any working status, its couch seat must be released and it must render at its workstation desk.

---

## Phase 7a: Reliability (P0)

Phase 7a is the core of Phase 7. The roadmap succeeds or fails here.

### 7a.1a — Persistence + Replay

**What:** Persist the event log to disk and replay it on startup to reconstruct all projections.

**Scope:**
- Append-only JSONL file: `data/events.jsonl` — one JSON line per event
- On `EventStore.append()`: also write one line to the JSONL file (sync `appendFileSync` for v1)
- On startup: read JSONL line-by-line, feed each event through `projections.apply()`
- Rebuild the dedup set via `validator.markSeen(event)` during replay
- Compaction: when persisted count exceeds 10,000, rewrite file with last 10,000 events (matches `MAX_EVENTS` and `MAX_DEDUPE_IDS`)
- Data directory: `process.env.AGENT_OFFICE_DATA_DIR ?? path.resolve(cwd, "data")`

**Explicit requirement — Demo event exclusion:**
- Simulate/demo events (`source === 'simulate'`) must **never** be written to `events.jsonl`
- Use `store.append(event, { persist: event.source !== 'simulate' })` in both `ingest.ts` and `simulation/engine.ts`
- `SimulationEngine.reset()` must not need to touch the persistence layer
- This prevents demo state from contaminating live persistence and ensures demo reset remains a true reset

*(Codex BLOCKER #1 — demo events persisted would break SimulationEngine.reset())*

**Corruption-tolerant replay:**
- If the last JSONL line is truncated or invalid JSON, **skip it and log a warning**. Do not crash startup.
- If any middle line is malformed, skip it, log the line number, and continue replay.
- After replay, log a summary: `Replayed N events (M skipped) in Xms`.

**Effort:** M/L *(revised per Codex feasibility review)*
**Files:** `server/events/store.ts`, `server/index.ts`, `server/routes/ingest.ts`, `server/simulation/engine.ts`, `server/events/validator.ts`
**Risk:** File I/O on the hot path (append). Sync `appendFileSync` is acceptable for expected event rate (<10/sec). Replay-time nondeterminism in `archiveCurrentSession()` synthetic events (use event timestamps, not `Date.now()`).

**Validation:**
- Start server, emit events, kill server (SIGKILL), restart → all agents/tasks/workflows restored
- Corrupt last line of JSONL → server starts with warning, N-1 events replayed
- Empty JSONL → server starts fresh (no errors)
- Run demo simulation → no events written to `events.jsonl`
- Demo reset after live session → `events.jsonl` contains only live events, demo state fully cleared

### 7a.1b — Session / Mode / Seat Correctness

**What:** Fix session state bugs so live/demo/idle modes are trustworthy after restart, and fix primary agent seat transitions so the office accurately reflects active vs resting state.

**Scope:**

**Mode correctness:**
- Fix permanent demo lock: change `hasLiveEvents()` to `return this.deriveMode(Date.now()) === 'live'` instead of sticky field logic *(Codex BLOCKER #2)*
- Fix TopBar freshness: use `Math.max(lastActivityEventAt ?? 0, lastWorkflowEventAt ?? 0) || null` instead of `||`
- Fix `deriveMode()` determinism: add `now: number` parameter. Call with `event.timestamp` during replay, `Date.now()` during live. Add `refreshMode(now)` for periodic re-evaluation without requiring an event. *(Codex BLOCKER #2 — mode never ages from live→idle without an event)*
- After replay, call `refreshMode(Date.now())` to re-derive mode using current wall-clock time

**Primary agent couch-to-desk transition fix:** *(NEW — from live validation bug)*
- **Bug:** When a persistent primary agent (Codex/Gemini) transitions from idle/couch back to a working status (typing/reading/waiting), `reconcileIdlePrimary` is not always called or the sofa seat is not released. The agent stays visually on the couch even when active.
- **Root cause:** `reconcileIdlePrimary` is only triggered by `agent.status_changed` events flowing through the batch processor. When a primary agent is re-spawned (a new `agent.spawned` event for an already-active idle primary), the spawn path does not call seat reconciliation. Additionally, the couch idle threshold may prevent release if the logic only checks idle duration rather than non-idle transitions.
- **Fix:** Ensure that ANY transition away from idle for a primary agent releases its couch seat immediately. This includes:
  - `agent.status_changed` to a working status → release sofa seat (already partially handled)
  - `agent.spawned` for an already-active primary → reconcile seat (treat as reactivation)
  - Status change via manual `office-emit.sh status` command → must also trigger seat release
- **Files:** `client/store/state.ts`, `client/canvas/seats.ts`

**Effort:** M *(revised per Codex — includes mode fixes, seat fix, and test coverage)*
**Files:** `server/projections/session.ts`, `server/projections/engine.ts`, `client/components/TopBar.tsx`, `client/store/state.ts`, `client/canvas/seats.ts`
**Risk:** `deriveMode()` changes are subtle. Seat reconciliation must work for all transition paths (status_changed, re-spawn, manual emit).

**Recovery visibility (deferred):**
Recovery banner UX is deferred to a follow-up polish item after the core logic fixes in 7a.1b are validated. Logic and trust first, then recovery UX.

**Validation:**
- Restart during live session → mode returns to `live` (not stuck on `idle`)
- Restart during idle → mode correctly shows `idle`
- Start demo after a previous live session → demo works (no permanent lock)
- TopBar freshness shows the most recent timestamp, not stale activity time
- Quiet live session (no events for 5+ minutes) → mode ages to `idle` without requiring a new event
- **Primary agent couch→desk:** Codex/Gemini idle on couch → emit `status codex typing` → agent returns to workstation desk immediately
- **Primary agent re-spawn:** Codex idle on couch → emit `agent-spawned codex --kind primary` → agent returns to desk
- Replay after restart → idle primaries on couch, active primaries at desks (correct seat state)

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
- Ship report-only doctor first, `--fix` second *(Codex recommendation)*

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
- Debounce render-state only, not canonical state *(Codex recommendation)*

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
- Visual feedback: stale sub-agents get a dimmed/grayed appearance (`globalAlpha = 0.4` + "broken signal" 5x5 icon) before cleanup *(Gemini UX design)*
- On cleanup: signal flicker animation (alpha 0.4→0.1 for 300ms) then archive transition *(Gemini UX design)*
- Ship stale visual first, manual cleanup command second *(Codex recommendation)*

**Effort:** M *(revised per Codex — needs cleanup ingress path and stale flag state)*
**Files:** `server/projections/agent.ts`, `client/canvas/renderer.ts`, `scripts/office-emit.sh`
**Risk:** Must distinguish "agent is thinking for a long time" from "agent crashed." Use `lastEventAt` age, not PID checks (PIDs are unreliable across restarts).

**Validation:**
- Sub-agent with no events for 10+ minutes → appears dimmed with broken-signal icon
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
- Best-effort app-level focus before PID-level focus *(Codex recommendation)*

**Effort:** M/L *(revised per Codex — depends on hook payload PID support)*
**Files:** `client/canvas/OfficeCanvas.tsx`, `server/routes/api.ts`, `shared/types.ts`
**Risk:** OS-specific. PID may not be available in hook payloads. Start with best-effort.

**Validation:**
- Click Claude sprite on macOS with Terminal.app → terminal comes to foreground
- Click on unsupported OS → tooltip shown, no crash
- Agent without PID → fallback message

### 7b.3 — Collaborative Huddle Zones (Lightweight v1)

**What:** Visual indication that agents are working on the same workflow.

**Scope (narrowed — NOT a full seat-reassignment rewrite):**
- When 2+ agents share the same `workflowId`, draw a subtle "workflow zone" floor ellipse at `globalAlpha = 0.05` with marching-ants border *(Gemini UX design)*
- Agents stay at their current seats/desks — no relocation in v1
- Halos only, skip connectors initially *(Codex recommendation)*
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
- Two primaries with same `workflowId` → visual zone connecting them
- Different `workflowId` → no zone
- Sub-agent with parent's `workflowId` → included in visual grouping

---

## Phase 7c: Enrichment (P2)

### 7c.1 — Ambient Vitality

**What:** Environmental cues that reflect workspace energy.
- One global activity scalar driving all ambient effects *(Codex recommendation — simplest approach)*
- Activity particles: steam from coffee mugs scales with activity scalar
- Server rack LED speed tied to activity scalar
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

**Effort:** L/XL *(revised per Codex — transcript discovery, parser, privacy guardrails, dedup semantics)*
**Files:** `server/events/store.ts`, `server/index.ts`, `server/routes/ingest.ts`
**Risk:** Highest parsing/dedup complexity. Needs stable transcript file locations. Risk of creating duplicate events if dedup logic has gaps. Privacy guardrails needed for transcript content.

**Go/no-go decision:** After 7a.2 ships, assess whether hook coverage is sufficient. If hooks reliably capture >95% of events, this feature may not be needed.

---

## Deferred Polish

These items are intentionally deferred from their parent milestones to keep scope tight:

- **Recovery banner UX** *(from 7a.1b)*: Transient "Session recovered (N events)" ticker bar in `#d89040` (lamp glow orange). Event log divider: `--- Session Recovered ---`. Implement after 7a.1b logic is validated.
- **Cleanup notification** *(from 7b.1)*: Speech bubble from server rack saying "Cleanup: Agent X archived" when auto-cleanup runs. Implement after ghost management core is working.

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
