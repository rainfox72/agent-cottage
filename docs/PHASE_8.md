# Phase 8: Workflow Truth & Companion Usefulness

**Status:** Complete (v0.8.0)
**Predecessor:** Phase 7 (Session Resilience & Interactive Companion, v0.7.0)
**Contributors:** Codex (engineering roadmap), Gemini (UX design), Claude (pixel-agents research, codebase audit)
**References:** [pixel-agent-desk](https://github.com/Mgpixelart/pixel-agent-desk), [pixel-agents](https://github.com/pablodelucca/pixel-agents)

---

## Vision

**Merge pixel-agents' spatial life with our orchestration strength — but only after workflow truth, inspection quality, and intervention usefulness are stronger.**

Phase 8 makes Agent Office genuinely useful as a daily work companion:
- **8a** fixes structural health and makes the data trustworthy
- **8b** turns the app into an interactive coordination surface
- **8c** adds spatial life carefully, without becoming a game engine
- **8d** is optional polish that ships only if time allows

**Guiding principle:** trust + structure first, then companion usefulness, then spatial life, then optional polish.

---

## Priority Order

```
Phase 8a — Structural Health + Truth
  1.  layout.ts decomposition                              [S]
  2.  Task + workflow projection tests                     [S]
  3.  Unsafe payload cast cleanup / stronger typing        [S]
  4.  Basic render safety (error boundaries, alpha leaks)  [S]
  5.  Ghost sub-agent auto-cleanup sweep                   [S]
  6.  Codex/Gemini stale-status strategy                   [M]
  7.  Attention Queue / intervention inbox                  [M]

Phase 8b — Companion Usefulness
  8.  Workflow Health Board                                 [M]
  9.  Deep Agent Inspection panel                           [M]
  10. Quick Actions / guided workflow commands              [S/M]

Phase 8c — Spatial Life (carefully scoped)
  11. Dynamic Huddle Relocation (seat reassignment only)    [M]
  12. Blocked Agent → Sofa / Waiting Room                   [S]
  13. Tool-aware sprite variants (read vs write)            [S]
  14. Task Handoff Animation (lightweight)                  [S]
  15. Huddle-zone visual refinement (less heavy)            [S]

Phase 8d — Optional Polish (stretch goals)
  16. Daily Digest / Session Journal                        [M/L]
  17. Interactive Prop Overlays                             [M]
  18. Circadian Lighting                                    [M]
  19. Always-On Companion Mode                              [M]

Later (not Phase 8):
  -  Layout Editor
```

---

## Non-Regression Requirements

Carry forward from Phase 7, plus new Phase 8 invariants:

1. **All Phase 7 invariants preserved** — persistence, demo coexistence, no duplicates, couch return, manual-sub guard.
2. **Persistent primary identity stability.** Huddle relocation, blocked-sofa, and tool-aware animations must NOT break the identity/state model. Claude/Codex/Gemini must always return to their canonical desks when workflows end or they go idle.
3. **State transitions are explicit.** Every agent state transition (active→idle→resting→delegated→stale→blocked) must have a clear trigger and a clear visual. No ambiguous middle states.
4. **Render safety.** No drawable crash can kill the render loop. `globalAlpha` must use `save()/restore()` everywhere. Error boundaries for all drawable execution.
5. **Auto-cleanup must not archive active agents.** The periodic sweep must only target sub-agents with `lastEventAt` older than threshold. Primary agents are never auto-archived. Cleaned ghosts must not reappear after replay/recovery — the archive event is persisted to JSONL like any other event.
6. **Spatial life must not reduce workflow truth.** Huddle relocation, blocked-sofa, and handoff animations must not degrade task/workflow accuracy or inspection clarity. If a spatial feature conflicts with data correctness, the data wins.

---

## Phase 8a: Structural Health + Truth

Phase 8a is the foundation. Nothing in 8b/8c ships until 8a is solid.

### 8a.1 — layout.ts Decomposition

**What:** Split the 1,060-line god file into 4 focused modules.

**Split plan:**
- `client/canvas/layout/constants.ts` — SCENE_WIDTH, ROOM, PALETTE, LAYER, WORKSTATIONS, AUX_DESKS, SHARED_TABLE, ROUND_TABLE, SOFA, PROP_POSITIONS, LAMP_CONFIG, MONITOR_FLICKER, rug/lamp configs (~220 lines, pure data)
- `client/canvas/layout/furniture.ts` — drawDesk*, drawChair, drawAuxDesk, drawSharedTable, drawRoundTable, drawSofa*, drawPerpendicularShelf (~280 lines)
- `client/canvas/layout/props.ts` — drawServerRack*, drawPlant, drawWaterCooler, drawCorkboard, drawWallArt*, drawLargePottedPlant, drawFloorBook, drawDeskPersonality, drawPngProps (~230 lines)
- `client/canvas/layout/room.ts` — drawFloor, drawWalls, drawCableRuns, drawRug, drawFloorLamp*, drawDeskLamp*, drawGroundShadow, drawMonitorAmbientGlow, drawMonitorScreenContent (~330 lines)
- `client/canvas/layout/index.ts` — re-export barrel file (existing imports unchanged)

**Effort:** S
**Risk:** Pure refactor — no behavior changes. All existing imports continue to work via barrel re-export.

**Validation:**
- All existing tests pass
- Visual rendering identical (screenshot comparison)
- No import path changes needed in renderer.ts, seats.ts, OfficeCanvas.tsx

### 8a.2 — Task + Workflow Projection Tests

**What:** Add unit tests for the two untested money-path projection handlers.

**Coverage targets:**
- `server/projections/task.ts` — task.created, task.assigned, task.status_changed, task.reassigned, task.completed (7 handlers)
- `server/projections/workflow.ts` — workflow.started, workflow.status_changed, workflow.completed (5 handlers)
- Edge cases: reassignment updates both agents, handoff.accepted links task to new owner, completion clears currentTaskId

**Effort:** S
**Files:** `server/projections/__tests__/task.test.ts` (new), `server/projections/__tests__/workflow.test.ts` (new)

### 8a.3 — Unsafe Payload Cast Cleanup

**What:** Replace `payload as unknown as XPayload` with runtime guards in projection handlers.

**Approach:** Add a thin `assertPayload<T>(payload, requiredFields)` helper that throws a descriptive error if required fields are missing, rather than silently destructuring undefined values. Keep it simple — no JSON Schema, no AJV, just field existence checks.

**Effort:** S
**Files:** `server/projections/agent.ts`, `server/projections/task.ts`, `server/projections/workflow.ts`
**Risk:** Low. Fail-fast on bad payloads instead of silent corruption.

### 8a.4 — Basic Render Safety

**What:** Prevent one bad drawable from killing the entire render loop, and eliminate `globalAlpha` leak risks.

**Scope:**
- Wrap each drawable's `draw()` call in try/catch in the render loop (`renderer.ts`)
- Audit all `globalAlpha` usage in layout modules — standardize on `ctx.save()/ctx.restore()` pattern everywhere
- Remove manual `ctx.globalAlpha = 1` resets

**Effort:** S
**Files:** `client/canvas/renderer.ts`, `client/canvas/layout.ts` (or split modules from 8a.1)

### 8a.5 — Ghost Sub-Agent Auto-Cleanup Sweep

**What:** Automatic server-side periodic sweep that archives stale sub-agents without manual intervention.

**Scope:**
- Server-side timer (every 60 seconds) checks all active sub-agents
- If `Date.now() - lastEventAt > STALE_THRESHOLD_MS` (10 minutes), emit `agent.archived` event
- Primary agents are NEVER auto-archived (persistent identity invariant)
- Log cleanup actions: `[cleanup] Archived stale sub-agent: sub-abc123 (12.3min idle)`
- Configurable via `AGENT_OFFICE_STALE_THRESHOLD_MS` env var (default 10 minutes)

**Effort:** S
**Files:** `server/index.ts` (add setInterval), `server/projections/agent.ts` (no changes — existing archive logic handles it)
**Risk:** Must not archive sub-agents that are genuinely "thinking for a long time." The 10-minute threshold is conservative enough. If a sub-agent is truly active, it will have recent hook events.

**Validation:**
- Spawn sub-agent, wait 10+ minutes → auto-archived (no manual cleanup needed)
- Primary agents with no events for 30+ minutes → still active (never auto-archived)
- Active sub-agent with recent events → not affected
- Auto-cleanup archive event persisted to JSONL → ghost does NOT reappear after server restart/replay
- Replay after cleanup → cleaned sub-agent stays in archived, not re-created as active

### 8a.6 — Codex/Gemini Stale-Status Strategy

**What:** Prevent Codex and Gemini from showing stale/incorrect status in the office.

**Problem:** Codex and Gemini CLIs don't have hooks wired to our server. Their status only updates via manual `office-emit.sh` calls. When work completes but no status update is emitted, they stay visually stale.

**Phase 8 approach — Status inference from Claude orchestration events:**
This is the Phase 8 solution. Direct Codex/Gemini hooks remain a later enhancement if their CLIs add hook support.

- When Claude emits events that reference Codex/Gemini (e.g., task.completed with `agentId: 'codex'`, handoff.accepted), auto-derive status for the target agent
- When Claude's session ends or resets, auto-idle all manually-spawned primary agents that haven't had independent activity
- Add a `lastManualStatusAt` field to track when status was last explicitly set vs inferred
- Direct Codex/Gemini CLI hook integration is deferred — document the integration path in the spec but do not block Phase 8 on it

**Effort:** M
**Files:** `server/projections/agent.ts`, `server/projections/engine.ts`
**Risk:** Inference can be wrong — Codex might still be working when Claude thinks it's done. Keep inference conservative: only auto-idle, never auto-activate.

**Validation:**
- Claude completes task assigned to Codex → Codex auto-transitions to idle
- Claude session ends → Codex and Gemini go idle (not stale forever)
- Manual `office-emit.sh status codex typing` → overrides inferred status

### 8a.7 — Attention Queue / Intervention Inbox

**What:** Compute a single "needs attention now" queue from live state.

**Signals (in priority order):**
1. Agents with `status: 'blocked'` — user must act
2. Tasks with no assignee (`assigneeId: null`) — unowned work
3. Sub-agents stale for > 5 minutes (pre-cleanup warning)
4. Handoffs with no `handoff.accepted` event (pending handoffs)
5. Workflows with no activity for > 10 minutes (stalled)

**UX:** Show attention count badge in TopBar. Clicking opens a focused list in the sidebar (replaces or augments current Agent Detail panel). Each item has a suggested action.

**Effort:** M
**Files:** `server/projections/engine.ts` (or new `server/projections/attention.ts`), `client/components/TopBar.tsx`, `client/components/AttentionQueue.tsx` (new)

**Validation:**
- Agent blocked → appears in attention queue immediately
- All agents active, no issues → queue empty, no badge
- Stale sub-agent at 5 min → warning in queue; at 10 min → auto-archived

---

## Phase 8b: Companion Usefulness

### 8b.1 — Workflow Health Board

**What:** Workflow-centric view answering: who owns this workflow, how long since last milestone, how many agents involved, is it progressing or stuck.

**Scope:**
- Replace or augment current Tasks panel with a workflow-first view
- Per-workflow: name, status, agent count, task count, last milestone timestamp, time since last activity
- Visual indicators: green (progressing), yellow (slowing), red (stalled > 10min)
- Click workflow → filters event log and agent detail to that workflow

**Effort:** M
**Files:** `client/components/TaskBoard.tsx`, `server/projections/workflow.ts`

### 8b.2 — Deep Agent Inspection

**What:** Expand Agent Detail into a full operator panel.

**Scope:**
- Current task, workflow, current role
- Last milestone and time since
- Parent/child chain (for sub-agents)
- Last 10 events for this agent (filtered from timeline)
- Status history sparkline (optional)
- Terminal focus button (connects to existing 7b.2 endpoint)
- For primary agents: show all sub-agents they've spawned

**Effort:** M
**Files:** `client/components/AgentDetail.tsx`, `client/store/state.ts`

### 8b.3 — Quick Actions / Guided Workflow Commands

**What:** Surface suggested actions in the UI when intervention is needed.

**Scope:**
- When agent is blocked → show "Focus Terminal" button
- When sub-agent is stale → show "Archive" button
- When task is unowned → show "Assign to..." dropdown
- When workflow is stalled → show "Check status" action
- Actions call `office-emit.sh` commands via the API

**Effort:** S/M
**Files:** `client/components/AttentionQueue.tsx`, `client/components/AgentDetail.tsx`, `server/routes/api.ts`

---

## Phase 8c: Spatial Life (Carefully Scoped)

**Guiding constraint:** Add spatial richness, but do NOT build a game engine. No BFS pathfinding in Phase 8. Seat reassignment + fade transitions are enough.

### 8c.1 — Dynamic Huddle Relocation (Scoped)

**What:** Agents sharing a `workflowId` cluster at the shared table.

**Scope (v1 — seat reassignment only, NO pathfinding):**
- When 2+ agents share a `workflowId`, reassign them to adjacent shared-table or round-table seats
- Use existing seat assignment infrastructure (no new seat types)
- Agents "teleport" to new seats (fade out at desk, fade in at table) — no walking animation
- When workflow ends, return to home desks
- Respect primary agent desk preference: only move if the workflow has 2+ active agents

**What Phase 8 does NOT build:**
- No BFS pathfinding
- No walking animations
- No new seat types or zones
- No layout editor

**Effort:** M
**Files:** `client/canvas/seats.ts`, `client/store/state.ts`, `client/canvas/renderer.ts`
**Risk:** Seat assignment conflicts between huddle and sub-agent seating. Need clear priority: huddle > sub-agent > idle.

### 8c.2 — Blocked Agent → Sofa / Waiting Room

**What:** When a primary agent is `blocked`, move them to the sofa nook with a distinctive "!" bubble.

**Scope:**
- `blocked` status → relocate to sofa (immediate, no threshold unlike idle)
- Show amber "!" speech bubble (pixel art, per Gemini design)
- Click agent → triggers terminal focus (existing 7b.2 endpoint)
- When status changes from `blocked` → return to desk immediately

**Effort:** S
**Files:** `client/canvas/seats.ts`, `client/canvas/renderer.ts`

### 8c.3 — Tool-Aware Sprite Variants

**What:** Different working animations for `typing` (Write/Edit/Bash) vs `reading` (Read/Grep/Glob).

**Scope:**
- `displayActivity` already contains tool name (e.g., "Using Read...")
- Parse tool name from displayActivity → set a `toolCategory` render hint
- `typing` tools → existing typing animation (hands moving)
- `reading` tools → slight head-tilt or page-holding variant (2-frame cycle)
- Sub-agents get the same treatment

**Effort:** S
**Files:** `client/canvas/sprites.ts`, `client/canvas/renderer.ts`

### 8c.4 — Task Handoff Animation (Lightweight)

**What:** Simple visual signal when a task moves from one agent to another.

**Scope:**
- On `handoff.accepted` event, draw a small 2x2 pixel "paper" arc from source to target
- 500ms animation, GLOW layer
- No physics, no easing — just a simple arc path
- Fades on completion

**Effort:** S
**Files:** `client/canvas/renderer.ts`, `client/store/state.ts` (add handoff transition tracking)

### 8c.5 — Huddle Zone Visual Refinement

**What:** Tone down the current huddle zone ellipse (currently too visually prominent).

**Scope:**
- Reduce `globalAlpha` from `0.05-0.08` to `0.02-0.03`
- Switch from filled ellipse to subtle dashed outline or thin border
- Use `PALETTE.shadow` color instead of agent `bodyLight` for less visual weight
- Keep readable but much less heavy

**Effort:** S
**Files:** `client/canvas/renderer.ts`

### Post-8c — Bug Fixes & Dispatch Wrapper

**Couch-to-desk bug fix:**
- Root cause: huddle relocation ran on every batch for all agents sharing a workflowId, pulling agents off their canonical desks to the shared table even when doing independent work.
- Fix: huddle only triggers on fresh `handoff.accepted` events, not carried-over transitions.
- Also fixed TDZ bug: `now` variable used before initialization in handoff filter.

**office-dispatch wrapper** (`scripts/office-dispatch.sh`):
- Wraps `codex exec` and `gemini -p` commands with automatic status tracking
- Usage: `office-dispatch <agent> <activity> -- <command...>`
- Sets agent to `reading` + activity description before command runs
- Sets agent back to `idle` after command completes (success or failure)
- Forwards stdin for heredoc prompts
- Zero LLM token cost — just 2 localhost HTTP calls via `office-emit.sh`
- Solves the hookless-primary stale-status problem at the orchestration layer

---

## Phase 8d: Optional Polish (Stretch Goals)

These ship only if time allows. Not required for Phase 8 success.

### 8d.1 — Daily Digest / Session Journal
Per-session summary: tasks started/completed, handoffs, blocked episodes, "where to resume." Start with deterministic metrics, not LLM summarization.

### 8d.2 — Interactive Prop Overlays
Clickable server rack (event rate), clock (session timer), bulletin board (active workflows). Pixel-art popup panels.

### 8d.3 — Circadian Lighting
Room lighting shifts based on local time. Floor/wall lightness adjusts warm (morning) → cool (night). Deep-work mode: edges darken during high activity.

### 8d.4 — Always-On Companion Mode
Compact wallboard/mini-window for glanceability. Narrow view with status strip, attention badge, and mini canvas.

---

## Later Phases (Not Phase 8)

- **Layout Editor** — Full tile-based office designer. High effort, low urgency relative to workflow truth features.
- **Matrix spawn/despawn effect** — From pixel-agents. Visually striking but cosmetic.
- **BFS pathfinding + walking** — Full character movement system. Defer until seat reassignment v1 proves valuable.
- **Desk-as-directory mapping** — Desks represent repos/worktrees. Needs stable metadata model first.
- **Diverse character palettes** — 6+ unique skins per pixel-agents. Deferred until layout/theme system exists.

---

## Mandatory Hygiene
- Keep CHANGELOG.md current with each sub-phase
- Remove any remaining dead code discovered during decomposition
- Update docs/PHASE_7.md to mark as complete
- Maintain 100% backward compatibility for `office-emit.sh` commands

## What We Intentionally Do NOT Build in Phase 8
- Token usage / cost dashboards
- BFS pathfinding or walking animations
- Layout editor or office customization
- LLM-based summarization
- Electron wrapper
- Claude-only features
