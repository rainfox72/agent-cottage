# Phase 7: Session Resilience & Interactive Companion

**Status:** Planning
**Predecessor:** Phase 6 (Live Workflow Companion) + Identity/State Model Fix (v0.6.1)
**Contributors:** Codex (engineering roadmap), Gemini (UX design), Claude (persistence research)

---

## Vision

Transform Agent Office from a "live monitor" into a **resilient interactive companion** that survives restarts, cleans up ghosts, and becomes a control surface for multi-agent workflows.

## Phased Delivery

### Phase 7a: Reliability (P0)

#### 1. Session Lifecycle Hardening
**What:** Make live/demo mode trustworthy after restarts and stale sessions.
- Append-only JSONL event persistence (~50 lines in EventStore)
- Event replay on startup to reconstruct all projections
- Fix permanent demo lock (`hasLiveEvents()` never clears `lastActivityEventAt`)
- Fix TopBar freshness to use `Math.max(lastActivity, lastWorkflow)` instead of `||`
- Fix `deriveMode()` to accept event timestamp during replay (determinism)

**Effort:** M
**Files:** `server/events/store.ts`, `server/index.ts`, `server/projections/session.ts`, `client/components/TopBar.tsx`
**Risk:** `deriveMode()` uses `Date.now()` — needs parameterization for replay vs. live.

**Persistence approach (from Claude sub-agent research):**
- Layer 1: `data/events.jsonl` — one JSON line per event, append-only
- Layer 2 (optional): `data/snapshot.json` — periodic projection snapshot for fast startup
- On startup: load JSONL → replay through `projections.apply()` → rebuild dedup set
- Zero new dependencies. Three files touched.

#### 2. Auto-Register Hooks + Install Doctor
**What:** Self-healing hook wiring with a doctor check command.
- Verify `.claude/settings.json` has all required events (SessionStart, PostToolUse, Notification, Stop, SubagentStart, SubagentStop)
- Verify `office-hook.sh` is executable and reachable
- `npm run doctor` command that checks and reports status
- Opt-in: never overwrite user settings without explicit consent

**Effort:** S
**Files:** `scripts/office-doctor.sh` (new), `package.json`, docs
**Risk:** Low. Must not overwrite user's personal Claude settings.

#### 3. Status Transition Debouncing
**What:** 500ms delay on noisy transitions to prevent agent sprite flickering.
- When an agent is `typing`/`reading` and a new status arrives within 500ms, batch the transition
- Adapt to our statuses (`typing`/`reading`/`waiting`/`idle`) not PAD's (`Working`/`Thinking`)
- Client-side only — no server changes

**Effort:** S
**Files:** `client/store/state.ts`, `client/canvas/seats.ts`
**Risk:** Must not delay `blocked` status (user needs to see it immediately).

---

### Phase 7b: Interactivity (P1)

#### 4. Terminal Focus
**What:** Click a primary agent to bring its terminal window to the foreground.
- Track PID or terminal identifier per agent session
- On click: call OS-specific focus command (`osascript` on macOS for Terminal/iTerm)
- Visual feedback: pulse wave from desk, agent "look at camera" animation
- Capability check: gracefully degrade if PID unavailable

**Effort:** M
**Files:** `client/canvas/OfficeCanvas.tsx`, `server/routes/api.ts`, `shared/types.ts`
**Risk:** OS-specific. macOS needs `osascript`/iTerm integration. Cross-platform later.

#### 5. Collaborative Huddle Zones *(Gemini P0 recommendation)*
**What:** Agents with matching `workflowId` move to shared table/round table.
- When 2+ agents share a `workflowId`, relocate them to adjacent shared seats
- "Tabletop projection" prop — pulsing pixel icon of shared task
- Connection lines between seated agents in identity colors
- Return to desks when workflow completes

**Effort:** M
**Files:** `client/canvas/seats.ts`, `client/canvas/renderer.ts`, `client/store/state.ts`
**Risk:** Seat assignment conflicts with existing sub-agent seating. Need priority rules.

#### 6. Ghost Management
**What:** Detect and clean up crashed/stale agent sessions.
- Heartbeat check: if no events from an agent for N minutes, mark as stale
- Visual: agent performs "pack up" animation (monitor off, walk to door)
- "Janitor" sub-agent prop for cleanup animation (Gemini design)
- Manual cleanup via `office-emit.sh agent-cleanup` command

**Effort:** S
**Files:** `server/projections/agent.ts`, `client/canvas/renderer.ts`, `scripts/office-emit.sh`
**Risk:** Must distinguish "agent is thinking for a long time" from "agent crashed."

---

### Phase 7c: Enrichment (P2)

#### 7. Ambient Vitality
**What:** Environmental cues that reflect workspace energy.
- Activity particles: steam from coffee mugs scales with `tool_use` frequency
- Server rack LED speed tied to global event frequency
- Dust motes in lamp light beams during high activity
- Subtle clock speed variation during "sprint" periods

**Effort:** M
**Files:** `client/canvas/renderer.ts`, `client/canvas/layout.ts`
**Risk:** Performance — must not add too many per-frame calculations.

#### 8. JSONL Transcript Backfill Scanner
**What:** Reconstruct missed events from Claude's transcript files.
- Incremental byte-offset scanning (read only new bytes on each poll)
- 60-second polling cycle
- Reconcile backfilled events with live hook/manual events (dedup by sourceEventId)
- Enrich session metadata when hooks were sparse

**Effort:** L
**Files:** `server/events/store.ts`, `server/index.ts`, `server/routes/ingest.ts`
**Risk:** Highest parsing/dedup complexity. Needs stable transcript file locations.

---

## Priority Order

```
7a.1 Session Hardening → 7a.2 Hook Doctor → 7a.3 Debouncing → 7b.4 Terminal Focus → 7b.5 Huddle Zones → 7b.6 Ghost Management → 7c.7 Ambient → 7c.8 Backfill
```

Reliability first, then interactivity, then enrichment.

## Mandatory Hygiene
- Keep CHANGELOG.md current with each sub-phase
- Update PHASE_6.md to mark as complete
- Remove dead code (`getSubAgentPosition` in layout.ts)

## What We Intentionally Do NOT Build
- Token usage / cost dashboards (telemetry-first framing — not our differentiator)
- Electron wrapper (web-first is more portable)
- Claude-only features (always multi-agent: Claude + Codex + Gemini)
