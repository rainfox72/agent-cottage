# Phase 9: The Living Office

**Status:** Planning
**Predecessor:** Phase 8 (Workflow Truth & Companion Usefulness, v0.8.0)
**Direction:** Option C (Hybrid) — visual parity + operator value
**Research:** [PHASE_9_RESEARCH.md](./PHASE_9_RESEARCH.md) — 15 competing projects analyzed by Claude, Gemini, Codex

---

## Vision

**Close the two biggest gaps: movement (visual) and cost visibility (operator) — without becoming a game engine.**

Phase 9 transforms Agent Office from a state-driven dashboard with sprites into a living workspace where agents physically move between locations. Walking is now table stakes — every competitor has it. Token/cost analytics is the #1 operator pain point. We do both.

**Guiding principles:**
- Movement serves workflow readability, not game immersion
- Primary agents get rich idle life; sub-agents stay constrained
- Hard blockers only — no dynamic crowd simulation
- Workflow truth remains more important than motion sophistication
- Movement must never reduce workflow truth or inspection clarity

**Non-regression invariant:** Seat ownership, task ownership, selected-agent/task linkage, and workflow state must remain trustworthy at all times — including while agents are mid-walk. An agent in transit is still the same agent with the same task assignments. Walking is a visual layer on top of the existing state model, not a replacement for it.

---

## Priority Order

```
Phase 9a — Walking & Pathfinding                    [M]
  1.  Collision grid from static furniture            [S]
  2.  BFS pathfinding on collision grid               [S]
  3.  Walking animation (2-frame bob per direction)   [S]
  4.  Movement integration (desk↔sofa↔table↔props)   [M/L]  ← Codex: understated at [M]
  5.  Y-sort depth ordering during movement           [S]

Phase 9b — Autonomous Idle Life                     [M]
  6.  Primary agent idle behavior system              [M]
  7.  Sub-agent constrained idle (local only)         [S]
  8.  Inter-agent social proximity bubbles            [S]

Phase 9c — Token & Cost Analytics                   [M]
  9.  Hook payload token parsing + accumulation       [S]
  10. Per-agent cost badge in TopBar + AgentDetail    [S]
  11. Session cost summary widget                     [S]

Phase 9d — Particle Polish                          [S]
  12. Spawn/despawn pixel burst effect                [S]
  13. Task completion particle ring                   [S]
```

---

## Phase 9a: Walking & Pathfinding

### 9a.1 — Collision Grid

Build a static boolean grid from existing furniture constants. No image-based collision maps. No layout editor dependency.

**Approach:**
- Grid resolution: `TILE_SIZE` (16px) — reuse existing constant
- Grid dimensions: `Math.ceil(480/16) × Math.ceil(270/16)` = 30×17 tiles
- Mark tiles outside room floor bounds as blocked
- Mark tiles as blocked using **authoritative collision rectangles** — not raw `PROP_POSITIONS`

**Authoritative collision rectangles:**

`PROP_POSITIONS` are hit-test/render bounds, not guaranteed collision bounds. Some props draw wider than their bounding box (e.g., server rack). Define a separate `COLLISION_RECTS` array with padding where needed:

```typescript
interface CollisionRect { x: number; y: number; w: number; h: number; }

const COLLISION_RECTS: CollisionRect[] = [
  // Back wall + left wall
  { x: ROOM.backWallX, y: ROOM.backWallY, w: ROOM.backWallW, h: ROOM.backWallH },
  { x: ROOM.leftWallX, y: ROOM.leftWallY, w: ROOM.leftWallW, h: ROOM.leftWallH },
  // Primary desks (use deskX/Y/W/H from WORKSTATIONS)
  ...Object.values(WORKSTATIONS).map(ws => ({ x: ws.deskX, y: ws.deskY, w: ws.deskW, h: ws.deskH })),
  // Aux desks
  ...AUX_DESKS.map(d => ({ x: d.x, y: d.y, w: d.w, h: d.h })),
  // Shared table
  { x: SHARED_TABLE.x, y: SHARED_TABLE.y, w: SHARED_TABLE.w, h: SHARED_TABLE.h },
  // Round table (bounding box of ellipse)
  { x: ROUND_TABLE.cx - ROUND_TABLE.rx, y: ROUND_TABLE.cy - ROUND_TABLE.ry,
    w: ROUND_TABLE.rx * 2, h: ROUND_TABLE.ry * 2 },
  // Sofa (body only — seats are handled separately, see below)
  { x: SOFA.x, y: SOFA.y, w: SOFA.w, h: SOFA.h },
  // Coffee table
  { x: SOFA.coffeeTableX, y: SOFA.coffeeTableY, w: SOFA.coffeeTableW, h: SOFA.coffeeTableH },
  // Perpendicular bookshelf
  { x: PERPENDICULAR_SHELF.x, y: PERPENDICULAR_SHELF.y, w: PERPENDICULAR_SHELF.w, h: PERPENDICULAR_SHELF.h },
  // Props — use padded bounds where render size exceeds prop bounds
  { x: PROP_POSITIONS.serverRack.x - 2, y: PROP_POSITIONS.serverRack.y,
    w: PROP_POSITIONS.serverRack.w + 4, h: PROP_POSITIONS.serverRack.h },  // server rack draws wider
  { x: PROP_POSITIONS.waterCooler.x, y: PROP_POSITIONS.waterCooler.y,
    w: PROP_POSITIONS.waterCooler.w, h: PROP_POSITIONS.waterCooler.h },
  { x: PROP_POSITIONS.largePlant.x, y: PROP_POSITIONS.largePlant.y,
    w: PROP_POSITIONS.largePlant.w, h: PROP_POSITIONS.largePlant.h },
];
```

- Export as `collisionGrid: boolean[][]` (true = blocked)
- Compute once at startup, not per frame

**Destination tile semantics — walkTargetTile vs renderAnchor:**

Seated destinations (sofa, shared table, desk) have their render positions INSIDE blocked furniture. BFS cannot path to a blocked tile. Solution: every destination has two coordinates:

```typescript
interface MovementDestination {
  walkTargetTile: { tx: number; ty: number };  // nearest walkable tile adjacent to furniture
  renderAnchor: { x: number; y: number };       // exact pixel position for seated rendering
  facing: Facing;
}
```

- **walkTargetTile:** The tile BFS paths to. Always walkable (not blocked).
- **renderAnchor:** The exact pixel position where the agent sits/stands. May be inside a blocked tile (e.g., sofa seat at y=213 is inside sofa bounds).
- On walk completion: agent snaps from walkTargetTile to renderAnchor over a short transition (100ms slide).

**Pre-computed destinations:**
| Destination | walkTargetTile | renderAnchor | Notes |
|-------------|---------------|--------------|-------|
| Claude desk | Tile south of desk | `{agentX, agentY}` from WORKSTATIONS | Chair position |
| Sofa seat 1 | Tile east or south of sofa | `{42, 213}` from seats.ts | Inside sofa bounds |
| Sofa seat 2 | Tile east or south of sofa | `{56, 213}` from seats.ts | Inside sofa bounds |
| Shared table seats | Tile north/south of table edge | Seat position from seats.ts | Above/below table |
| POI (water cooler) | Tile east of cooler | Stand position | Not a seat |

Walk targets are computed at startup by scanning for nearest walkable tile adjacent to each destination.

**Non-goals:**
- No dynamic obstacles (agents don't block other agents in Phase 9)
- No collision map image
- No layout editor interaction

**New file:** `client/canvas/pathfinding.ts`

### 9a.2 — BFS Pathfinding

Simple BFS (not A*) on the collision grid. BFS is simpler, sufficient for our small grid, and guarantees shortest path.

**Approach:**
- Input: start tile (x,y), goal tile (x,y)
- Output: `Array<{x: number, y: number}>` of tile-center world positions
- 4-directional movement (no diagonal — keeps implementation simple and paths predictable)
- Max path length cap: 50 tiles (safety — prevent infinite loops on unreachable goals)
- Cache: no caching needed for 30×17 grid (BFS completes in <1ms)

**Agent-agent interaction (Phase 9 only):**
- Agents do NOT block each other on the collision grid
- If two agents walk to the same tile, they overlap — acceptable for Phase 9
- No wait/priority queue, no crowd avoidance

### 9a.3 — Walking Animation

Minimal walking sprite: 2-frame vertical bob (offset y by ±1px per step).

**Approach:**
- Add `walkFrame: 0 | 1` to agent render state
- Toggle `walkFrame` every N tiles traversed (e.g., every 2 tiles)
- Sprite body shifts 1px up on frame 1, returns on frame 0
- No new sprite directions needed — agents face their destination facing direction on arrival
- Walking speed: ~1 tile per 300ms (~53 pixels/sec at 16px tiles) — intentionally slow for cozy office feel (per Gemini review: 200ms felt frantic)

**Non-goals:**
- No per-direction walking sprites (left/right/up/down are separate animations)
- No smooth sub-pixel interpolation (tile-to-tile stepping is fine)
- Actually: smooth lerp between tiles IS needed for visual quality, but no sub-pixel canvas rendering

**Movement rendering:**
- Agent position lerps between current tile center and next tile center
- Lerp progress driven by animation clock (300ms per tile)
- On arrival at final tile, snap to exact position (or slide to renderAnchor if different from walkTargetTile) and set walkFrame = 0

### 9a.4 — Movement Integration

Replace current instant-teleport seat changes with walking paths.

**Transitions that trigger walking:**
| Trigger | From | To | Notes |
|---------|------|----|-------|
| Status → working | Sofa seat | Own desk | Primary returns from sofa |
| Status → idle (60s threshold) | Own desk | Sofa seat | Primary goes to rest |
| Status → blocked | Own desk | Sofa seat | Immediate (no threshold) |
| Handoff accepted | Own desk or sofa | Shared table | Huddle relocation |
| Huddle ended (see trigger below) | Shared table | Own desk | Return from huddle |
| Agent spawned (primary) | Room entry point | Own desk | Arrival walk |
| Session/work ends (primary) | Current position | Own desk → idle | Return to desk, transition to idle (not archived) |

**Entry/exit points:**
- Primary agents enter from bottom of room (y = ROOM.floorY + ROOM.floorH) and walk to their desk on spawn
- Sub-agents continue to use fade-in at assigned seat (no walking for subs)

**Seat system integration:**
- `reconcileIdlePrimary()` continues to manage seat assignment
- New: when seat assignment changes, instead of instant position update, push a walk target
- `getAgentRenderPosition()` returns the *current interpolated* position during walk, not the destination

**Movement priority rules (highest → lowest):**
| Priority | Trigger | Example |
|----------|---------|---------|
| **P0 — Working** | Status changes to typing/reading/waiting | Agent returns to desk immediately |
| **P1 — Blocked** | Status changes to blocked | Agent moves to sofa immediately |
| **P2 — Huddle** | handoff.accepted event | Agent relocates to shared table |
| **P3 — Idle threshold** | 60s idle → sofa | Agent walks to sofa |
| **P4 — Autonomous wander** | Sofa dwell expired | Agent visits a POI |

Higher-priority movement **cancels** any lower-priority movement in progress. An agent wandering to the water cooler (P4) who receives a task (P0) immediately cancels the wander path and walks to their desk instead. The cancelled path is discarded, not queued.

**State machine per agent:**
```
SEATED (at desk/sofa/table) → walk target set → WALKING → arrived → SEATED
```
When a higher-priority movement interrupts WALKING, the current path is replaced (not queued).

**Huddle-end trigger (new in Phase 9):**

Currently, `handoff.accepted` starts huddle relocation but there is no explicit event or predicate for ending it. Phase 9 defines the huddle-end condition:

- **Trigger:** An agent in a huddle seat has their status change to `idle` (task complete / session end) OR their `workflowId` changes OR the workflow they share completes (`workflow.completed` event).
- **Implementation:** In the store batch processor, after processing status changes, check if any agent at a huddle seat (table/round type) no longer shares a `workflowId` with another huddled agent. If so, release their huddle seat and set walk target to their desk (P0 — working, or P3 — idle).
- **Edge case:** If both agents in a huddle pair lose their shared workflowId simultaneously (e.g., workflow completes), both walk back to their respective desks.
- This uses `releaseHuddle()` which already exists in `seats.ts`.

**Additional priority scheme cases:**

| Trigger | Priority | Behavior |
|---------|----------|----------|
| Agent spawn (primary) | P0 | Walk from entry point to desk |
| Session reset | P0 | Cancel all walks, snap to desk positions |
| Unreachable goal | — | If BFS returns empty path, snap to destination (fallback to teleport) |
| Same-priority replacement | — | Replace current path (latest wins) |
| Destination is blocked tile | — | Use `walkTargetTile` (see 9a.1), never path to a blocked tile |

**New types:**
```typescript
interface AgentMovement {
  path: Array<{x: number, y: number}>;  // remaining waypoints
  currentSegmentProgress: number;         // 0..1 lerp between current and next waypoint
  speed: number;                          // tiles per second (default 5)
}
```

### 9a.5 — Y-Sort Depth Ordering

During movement, agents must be drawn at the correct depth.

**Current state:** Agents are drawn after furniture in the render queue. This works because agents sit at fixed Y positions that are pre-sorted relative to furniture.

**Change needed:** When an agent walks, their Y position changes. The agent's `sortY` in the draw queue must update to their current interpolated Y position, not their destination.

**Approach:**
- Agent drawables already have `sortY` — update this to the current lerp position during walks
- No changes to furniture draw order
- Agents walking behind furniture (lower Y) will naturally sort in front of furniture with higher Y — this is correct

**Foreground overlay awareness:**

The renderer currently draws furniture foreground overlays (table front edges, sofa front edges, shelf front edges) AFTER agents, at `LAYER.FOREGROUND`. This creates correct occlusion for seated agents. During walks:
- Agents walking in front of (south of) the shared table or sofa will be drawn BEFORE the foreground overlay, correctly appearing behind the table edge
- This works automatically because foreground overlays use `layer: FOREGROUND (10)` while agents use `layer: DEFAULT (0)` — the existing layer system handles this
- **Test case to verify:** Agent walking south past the shared table should be partially occluded by the table's front edge overlay

---

## Phase 9b: Autonomous Idle Life

### 9b.6 — Primary Agent Idle Behavior System

Primary agents (Claude, Codex, Gemini) get autonomous wandering when idle. This is a **two-stage** system — the stages are explicitly separate in implementation.

#### Stage 1: Idle Threshold → Sofa (existing behavior, now with walking)

This stage already exists in Phase 8 (instant teleport). Phase 9 replaces the teleport with a walk.

- **Trigger:** Agent status is `idle` for >60s (existing `IDLE_COUCH_THRESHOLD_MS`)
- **Action:** Agent walks from desk to sofa via pathfinding
- **Result:** Agent is SEATED at sofa, idle. Stage 1 is complete.
- This is movement priority P3 (see 9a.4).

#### Stage 2: Sofa Dwell → Autonomous Wandering

This stage is **new in Phase 9**. It only begins after Stage 1 completes.

- **Trigger:** Agent has been SEATED at sofa for 30-90s (randomized per occurrence)
- **Prerequisite:** Agent must be at sofa AND status must still be `idle`
- **Behavior loop:**
  1. Pick a random destination from the **POI list**
  2. Walk to POI using pathfinding (movement priority P4 — lowest)
  3. Stay at POI for 15-45s (randomized)
  4. Pick another random POI or return to sofa
  5. Repeat until interrupted
- This is movement priority P4 (see 9a.4) — any higher-priority movement cancels it.

**Points of Interest (POIs):**
| POI | Position | Why |
|-----|----------|-----|
| Water cooler | Near PROP_POSITIONS.waterCooler | Classic idle behavior |
| Bookshelf (back wall) | Near PROP_POSITIONS.bookshelf | "Reading" idle |
| Server rack | Near PROP_POSITIONS.serverRack | "Checking systems" |
| Coffee table | Near SOFA.coffeeTableX/Y | Casual |
| Round table | Near ROUND_TABLE | "Thinking" |
| Window / back wall | ROOM.backWallY + offset | "Looking out" |

**POI positions are stand-near targets, not seats.** Agents walk to a walkable tile 1-2 tiles adjacent to the prop. POI visits do NOT:
- occupy seat slots (no seat assignment changes)
- interfere with seat ownership
- trigger huddle logic or workflow events
- affect the agent's status (still `idle` throughout)

POI positions are pre-computed at startup (pick the nearest walkable tile to each prop).

**Interruption (applies to both Stage 1 and Stage 2):**
When status changes from `idle` to any working status:
- Cancel current walk path immediately (per priority rules)
- Walk directly to own desk via pathfinding
- Resume SEATED state at desk
- Any Stage 2 wander state is fully reset

**Non-goals:**
- No "needs" system (hunger, social meter, etc.)
- No autonomous decision-making based on context
- No agent-to-agent following or mirroring
- Idle life is purely visual — it has no workflow impact
- POI visits are not tracked, logged, or persisted

### 9b.7 — Sub-Agent Constrained Idle

Sub-agents are temporary workflow-driven helpers. They stay near their assigned seat.

**Behavior:**
- **No autonomous wandering** — sub-agents never roam the office
- **Micro-idle animation:** When idle, sub-agent shifts ±1-2px from assigned seat position (fidget)
- **Local repositioning:** If two sub-agents share the same table section, they can shift slightly apart (±4px) to reduce visual overlap
- **No pathfinding needed** — all movement is local offset, not grid-based

**Rationale:** Sub-agents are short-lived helpers. They appear at their work area, do their job, and disappear. They don't have "personalities" or "idle life" — that's reserved for persistent primary agents.

### 9b.8 — Inter-Agent Social Proximity

When two idle primary agents are at POIs near each other, show a social indicator.

**Trigger:** Two primary agents are both idle AND their current positions are within 3 tiles of each other.

**Visual:**
- Small speech bubble with "..." or "💬" (text, not emoji — pixel-art style dots)
- 3-4px bubble, same style as existing speech bubbles
- Shows for 3-5s, then fades
- Maximum once per proximity encounter (don't spam)

**Non-goals:**
- No conversation content
- No chat history
- No social relationship tracking
- This is a visual cue, not a feature

---

## Phase 9c: Token & Cost Analytics

### 9c.9 — Hook Payload Token Parsing

Extract token usage from Claude Code hook payloads.

**PREREQUISITE TASK: Capture real hook payloads.**

The current in-repo fixtures (`server/normalizers/__tests__/fixtures/post-tool-use.json`) only contain `{event, session_id, tool_name, type}`. No token/usage fields exist in the codebase today. Before implementing the token projection:

1. **Capture real PostToolUse payloads** from a live Claude Code session by adding temporary logging to `office-hook.sh` (e.g., `cat >> /tmp/hook-payloads.jsonl`)
2. **Inspect actual payload shape** — verify whether `usage`, `input_tokens`, `output_tokens` fields are present
3. **Update fixtures** with real captured data
4. **If token data is NOT in hook payloads:** fall back to parsing Claude Code's session summary (printed at session end) or accept that Claude token data will also be "—" until a reliable source is found

This prerequisite must complete before 9c.10 and 9c.11 can be designed with confidence.

**Approach (contingent on prerequisite):**
- Token data stored as a **separate normalized field** on CanonicalEvent, not inside `payload` (avoids polluting the payload union):
  ```typescript
  interface CanonicalEvent {
    // ...existing fields...
    tokenUsage?: TokenUsage;  // top-level optional field, not in payload
  }

  interface TokenUsage {
    inputTokens?: number;
    outputTokens?: number;
    cacheReadTokens?: number;
    cacheWriteTokens?: number;
    totalTokens?: number;
    model?: string;           // for cost estimation
  }
  ```
- Claude normalizer extracts token data from hook payload **only if the field exists** — never fabricate
- Accumulate per-agent totals in a new `TokenProjection` (separate from agent/task/workflow projections):
  - `tokensByAgent: Map<string, {input: number, output: number, total: number}>`
  - `tokensByWorkflow: Map<string, {input: number, output: number, total: number}>`
  - `sessionTotal: {input: number, output: number, total: number}`
- For Codex/Gemini: `office-dispatch.sh` currently does NOT capture stdout and does NOT parse token data. Phase 9 will NOT add stdout parsing. Codex/Gemini token data shows "—" unless a future phase adds explicit token emission to the dispatch wrapper.

**Cost estimation:**
- Hardcoded price table per model (can be updated as prices change):
  - Claude Opus: $15/$75 per 1M input/output
  - Claude Sonnet: $3/$15 per 1M input/output
  - Codex: estimated or N/A
  - Gemini: estimated or N/A
- Cost = (inputTokens × inputPrice + outputTokens × outputPrice) / 1_000_000
- Display as `$X.XX` format

**Token data confidence levels:**

| Source | Confidence | Display |
|--------|-----------|---------|
| Claude (hook payload with usage data) | High | Exact numbers |
| Claude (hook payload without usage) | None | "—" |
| Codex (CLI stdout parsed) | Low | Numbers with "~" prefix (e.g., "~$1.20") |
| Codex (no data available) | None | "—" |
| Gemini (CLI stdout parsed) | Low | Numbers with "~" prefix |
| Gemini (no data available) | None | "—" |

**Graceful degradation rules:**
- Never show "0" when data is actually missing — always "—"
- Never show exact numbers for estimated/parsed data — use "~" prefix
- Never imply false precision — if we don't have reliable data, say so
- The UI must be useful even when only Claude has token data and Codex/Gemini show "—"
- Build optimistically: the UI works when data exists and degrades cleanly when it doesn't

### 9c.10 — Per-Agent Cost Badge

Show token/cost information in the UI panels.

**TopBar:** Add session cost next to session timer: `Session: 12m | $2.34`

**AgentDetail panel (existing):**
- Add section: "Session Tokens"
  - Input: 12,345
  - Output: 3,456
  - Estimated cost: $1.23
- Only show when data exists

**Agent label overlay (canvas):** Small cost badge near agent when selected — optional, may be too noisy.

### 9c.11 — Session Cost Summary

Add a collapsible "Cost" section to the TopBar or as a new panel.

**Content:**
- Total session cost (all agents combined)
- Per-agent breakdown (bar chart or simple list)
- Tokens/minute rate (activity indicator)

**Scope:** Keep it simple — a few numbers, not a full analytics dashboard. This is Phase 9, not a billing system.

---

## Phase 9d: Particle Polish

### 9d.12 — Spawn/Despawn Pixel Burst

When an agent spawns (primary or sub), show a brief particle effect.

**Spawn effect:**
- 8-12 pixels in agent's identity color burst outward from spawn position
- Each pixel moves 3-8px outward over 300ms, fading alpha from 1.0 to 0
- Total duration: 300ms

**Despawn effect (sub-agent archive only — primary agents do not despawn):**
- Same particles but inward (converge to center, then vanish)
- Duration: 300ms
- Only triggers for sub-agents being archived. Primary agents (Claude/Codex/Gemini) transition to idle at their desk — they never visually despawn.

**Implementation:**
- Particle array per active effect: `{x, y, vx, vy, alpha, color}`
- Updated in animation clock tick
- Drawn as 1x1 fillRect calls
- Auto-removed when alpha reaches 0
- Max 3 concurrent effects (performance cap)

### 9d.13 — Task Completion Ring

When a task is marked `done`, show a brief expanding ring at the assigned agent's position.

**Effect:**
- Single-pixel ring in agent's identity color
- Starts at radius 4, expands to radius 12 over 400ms
- Alpha fades from 0.6 to 0
- Drawn as arc() with lineWidth 1

**Trigger:** `task.completed` event or `task.status_changed` to `done`

### Particle Visibility Constraint

All particle effects (spawn burst, despawn burst, completion ring) must be **visually secondary**:
- Particles render behind speech bubbles, status icons, and selection indicators
- Particles must not obscure the agent's status icon or identity
- Particles must not interfere with click hit-testing (agents remain selectable during effects)
- Effects are brief (300-400ms) — they accent state transitions, not dominate them
- If an agent is selected, particle effects should not reduce inspection clarity

---

## Non-Goals (Explicit Phase 9 Exclusions)

| Feature | Why excluded |
|---------|-------------|
| **Layout editor** | Requires layout system refactor. Phase 10 candidate. |
| **Full crowd simulation** | Over-engineered for 3 primary agents + a few subs |
| **A* pathfinding** | BFS is sufficient for 30×17 grid |
| **Diagonal movement** | Adds complexity, minimal visual benefit |
| **Agent-agent collision** | Overlap is acceptable in Phase 9 |
| **Sound/audio** | Controversial, low priority, can be added later |
| **VS Code extension** | Different distribution channel, separate project |
| **Transcript inspector** | New UI surface, Phase 10 candidate |
| **Always-On / PiP mode** | Phase 10 candidate |
| **Walking for sub-agents** | Sub-agents use fade-in/out, not walking |
| **Dynamic obstacle grid** | Grid is static, computed once at startup |
| **Sub-agent autonomous roaming** | Sub-agents stay near assigned seat |
| **Agent "needs" system** | No hunger/social/energy meters |
| **Per-direction walking sprites** | 2-frame bob is sufficient |
| **Primary agent "archive/despawn"** | Primary agents (Claude/Codex/Gemini) return to idle at desk when work ends — they are never archived or removed. "Archived" is a sub-agent concept only. |
| **POI seat occupation** | Idle wandering to POIs does not occupy seat slots or affect seat ownership |
| **Token data fabrication** | Never show "0" or exact numbers when data is missing or estimated |

---

## Architecture Notes

### New Files
| File | Purpose |
|------|---------|
| `client/canvas/pathfinding.ts` | Collision grid, BFS, path types |
| `client/canvas/movement.ts` | AgentMovement state, walk integration, POI system |
| `server/projections/token.ts` | TokenProjection — accumulates per-agent/workflow costs |

### Modified Files
| File | Change |
|------|--------|
| `client/canvas/seats.ts` | Walk target instead of instant position change |
| `client/canvas/renderer.ts` | Y-sort with interpolated positions, particle effects |
| `client/canvas/sprites.ts` | Walk frame bob animation |
| `client/canvas/animation.ts` | Drive movement lerp per tick |
| `client/components/TopBar.tsx` | Session cost display |
| `client/components/AgentDetail.tsx` | Token usage section |
| `server/normalizers/claude.ts` | Extract token data from hook payload |
| `server/projections/engine.ts` | Register TokenProjection |
| `shared/types.ts` | TokenUsage type, movement-related types |
| `server/routes/api.ts` | Expose token data via API |

### Non-Regression Requirements

Movement is a visual layer. It must not break any existing workflow truth:

1. **Seat ownership** — An agent walking to the sofa still "owns" their desk. Seat assignment in the registry reflects the destination, not the current interpolated position.
2. **Task ownership** — An agent mid-walk retains all task assignments. Walking does not trigger task reassignment.
3. **Selected agent linkage** — If a user has selected an agent, the selection follows the agent during walking. AgentDetail panel shows the same data regardless of whether the agent is seated or walking.
4. **Workflow state** — Walking does not emit workflow events. POI visits are not logged. Movement is purely visual — the event log sees no difference between Phase 8 (teleport) and Phase 9 (walk).
5. **Hook delivery** — Walking animation does not interfere with hook event processing, WebSocket delivery, or projection updates.
6. **Demo mode** — Demo/simulation mode must continue working. Simulated agents walk too (or fade — either is acceptable for demo).
7. **Persistence** — Movement state is ephemeral (client-only). Walking paths are NOT persisted to events.jsonl. On page refresh, agents appear at their destination position.
8. **Full snapshot during walk** — When `setFullState()` fires (page reconnect, session reset), all active walks are cancelled and agents snap to their correct seated/desk positions derived from the snapshot. No mid-walk state survives a snapshot.
9. **Batched events during walk** — The store's `BATCH_WINDOW_MS` batching continues to work. Multiple status changes in one batch are processed in order; the final status determines the walk target. Intermediate statuses do not spawn intermediate walks.
10. **Session reset mid-walk** — `resetSeats()` is called, all movement state is cleared, agents snap to default positions.

### Risk Assessment
| Risk | Mitigation |
|------|------------|
| Walking feels janky | Tune speed (tiles/sec) and lerp curve. 200ms/tile baseline. |
| Path goes through furniture | Verify collision grid covers all PROP_POSITIONS + furniture bounds |
| Idle wander interruption feels abrupt | Cancel path, walk to desk via pathfinding (not teleport) |
| Token data not available in hooks | Graceful "—" display, never show misleading zeros |
| Particle effects hurt perf | Cap at 3 concurrent effects, 12 particles each |
| Y-sort flicker during walks | Use stable sort; agents at same Y sort by ID |
| Movement breaks workflow truth | Movement is visual-only; seat assignment, task ownership, workflow state unchanged |
| Walking makes agent unselectable | Hit-test uses interpolated position; selection follows walking agent |
| Stage 1/Stage 2 idle collapse | Explicitly separate triggers and state — Stage 2 requires Stage 1 completion |

---

## Testing Plan

### Pathfinding Tests (new)
- Collision grid marks all furniture tiles as blocked
- Collision grid marks floor tiles as walkable
- BFS finds path from desk to sofa
- BFS finds path from sofa to shared table
- BFS returns empty path for unreachable goal
- BFS respects max path length cap

### Movement Integration Tests
- Agent walks to sofa on idle threshold
- Agent walks to desk on status change to working
- Agent walks to shared table on huddle reconciliation
- Walk is interrupted when status changes mid-path
- Sub-agents do NOT walk (fade only)

### Token Projection Tests
- Token data extracted from Claude hook payload
- Tokens accumulate per agent
- Missing token data handled gracefully (no NaN/undefined)
- Session totals correct across multiple agents

### Non-Regression Tests
- Selected agent remains selectable during walk
- AgentDetail panel data unchanged while agent walks
- Task assignments unaffected by agent movement
- Workflow events NOT emitted during walking or POI visits
- Movement state not persisted to events.jsonl
- Page refresh shows agents at destination (no mid-walk state)
- Demo mode continues working with movement enabled
- Primary agents never archived/despawned — only transition to idle
- Full snapshot during walk cancels walk and snaps to correct position
- Session reset mid-walk clears all movement state
- Batched status changes produce single final walk target (no intermediate walks)
- Huddle-end triggers desk return when workflowId diverges
- Unreachable BFS goal falls back to teleport (no stuck agents)
- Path cancellation on `handoff.accepted` during idle wander

### Token Prerequisite Test
- Capture real Claude hook payloads and verify token field presence
- Test against actual payload shape, not mocked fields

### Visual Verification (manual)
- Agents don't walk through desks, walls, or tables
- Walking animation bob is visible and not jarring
- Walking speed feels cozy, not frantic (300ms/tile baseline)
- Idle wandering looks natural (varied timing, different destinations)
- Particle effects are brief and don't persist
- Token display shows real numbers during live session (or "—" gracefully)
- Agents walking past shared table are correctly occluded by table front edge

---

## Appendix: Reviewer Suggestions (Deferred to Tuning / Phase 10)

These suggestions from Gemini and Codex review are acknowledged but deferred from the initial Phase 9 implementation. They can be adopted during visual tuning or in a follow-up:

| Suggestion | Source | Notes |
|-----------|--------|-------|
| **8-directional BFS** | Gemini | Eliminates "staircase" diagonal paths. Minor logic change. Can be adopted during tuning if 4-dir looks too robotic. |
| **Horizontal sprite flip** | Gemini | Flip sprite when moving east/west to reduce "crab-walk" feel. Low-effort. |
| **POI stance variation** | Gemini | Different idle pose at POIs (e.g., "reading" sprite at bookshelf). Adds life. |
| **walkTargetTile + renderAnchor separation** | Codex | Implemented in spec (Blocker 1 fix). |
| **Token data as separate normalized field** | Codex | Implemented in spec (keeps payload union clean). |
