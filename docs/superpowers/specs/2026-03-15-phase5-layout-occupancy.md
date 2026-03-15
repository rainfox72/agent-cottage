# Phase 5: Layout, Occupancy & Home Studio

> Split into **Phase 5a** (Layout & Occupancy) and **Phase 5b** (Warmth & Polish).
> Reviewed by Gemini (art direction) and Codex (engineering feasibility).

## Goal

Push Agent Office from "warm cozy room with agents" toward "well-organized, believable shared home studio where primary agents and sub-agents occupy real work areas."

Phase 5a focuses on **layout redesign** and **occupancy logic**.
Phase 5b (separate) focuses on **warmth props and visual polish**.

---

## Phase 5a: Layout & Occupancy

### Room Structure

Canvas: 480×270px. Tile size: 16px.
Room bounds: floor at (10, 46) → (474, 266).

**Note:** All pixel positions in this spec are **target values, not sacred constants.** Phase 5a packs significant furniture density into 480×270. Visual testing during implementation should take priority — adjust positions as needed to avoid overlaps and maintain readability.

Three zones emerge from furniture placement (no explicit zone rendering):

| Zone | Area | Purpose |
|------|------|---------|
| Work Zone | Upper (y < ~130) | Primary desks, wall decor, infrastructure |
| Collaborative Zone | Center (y ~130–190) | Paired aux desks, perpendicular shelf divider |
| Social Zone | Lower + right (y > ~190 + round table) | Shared table, round table, sofa, break area |

### Primary Workstations (3)

Staggered row in the upper zone. Slightly offset Y to avoid rigid grid feel.

| Agent | Desk X | Desk Y | Desk Size | Notes |
|-------|--------|--------|-----------|-------|
| Claude | 60 | 82 | 48×20 | Left position |
| Gemini | 170 | 86 | 48×20 | Center, 4px lower stagger |
| Codex | 285 | 82 | 48×20 | Right position |

Each primary workstation has:
- Desk surface (48×20px) with monitor (12×10px), keyboard, lamp
- Wooden chair behind agent
- Agent sprite (12×16px body + 8×6px head)

### Auxiliary Desks (4, paired face-to-face)

Two pairs of desks facing each other, creating collaborative clusters between the primary and social zones.

| Pair | Desk | X | Y | Facing | Size |
|------|------|---|---|--------|------|
| 1 | A (south-facing) | 65 | 135 | South | 38×16 |
| 1 | B (north-facing) | 65 | 151 | North | 38×16 |
| 2 | C (south-facing) | 230 | 135 | South | 38×16 |
| 2 | D (north-facing) | 230 | 151 | North | 38×16 |

Gap between paired desks: 12px (tighter pod feel per Gemini R2 review).

Each aux desk has:
- Smaller desk surface (38×16px)
- Small monitor (10×7px)
- Stool instead of chair (circular, ~8px diameter)

### Shared Table (standing height, center)

| Property | Value |
|----------|-------|
| Position | x=140, y=200 |
| Size | 70×24px |
| Seats | 6 standing spots (3 top at y≈194, 3 bottom at y≈230) |
| Height | Standing — no chairs |

Items on table: papers, coffee cup, notebook (drawn in bg cache).

### Round Table (right social nook)

| Property | Value |
|----------|-------|
| Center | x=400, y=162 |
| Radii | rx=24, ry=16 (squashed ellipse for depth) |
| Seats | 4 diagonal: NW (x≈380, y≈148), NE (x≈420, y≈148), SW (x≈380, y≈176), SE (x≈420, y≈176) |

Diagonal seating (per Gemini R2 critical finding): avoids agents overlapping the table rim at cardinal positions. Keeps tea set centerpiece visible.

Items: tea set, notebooks (drawn in bg cache). On a sage green rug (Phase 5b).

### Sofa (bottom-left cozy nook)

| Property | Value |
|----------|-------|
| Position | x=32, y=210 |
| Size | 36×14px with armrests (4px each side) |
| Seats | 2 |
| Coffee table | x=38, y=232, 24×10px in front |

Used by idle primary agents and overflow sub-agents.

### Perpendicular Bookshelf (room divider)

| Property | Value |
|----------|-------|
| Position | x=350, y=46 |
| Size | 12×44px |
| Purpose | Divides work zone from social nook, breaks "gymnasium" feel |

Sticks out perpendicular from back wall. Has shelf lines for visual texture.

### Updated Prop Positions

| Prop | Position | Size | Notes |
|------|----------|------|-------|
| Corkboard | x=80, y=14 | 48×20 | Replaces whiteboard (Phase 5b colors post-its) |
| Wall bookshelf | x=200, y=14 | 32×16 | Existing |
| Clock | x=170, y=12 | 8×16 | Existing |
| Wall art 1 | x=290, y=16 | 20×14 | Existing |
| Wall art 2 | x=350, y=16 | 16×12 | New |
| Server rack | x=440, y=14 | 18×32 | Slightly narrower, tucked right |
| Hanging plant | x=14, y=70 | 10×20 | Left wall |
| Large plant | x=14, y=195 | 14×24 | Near sofa |
| Small plants | Various | Various | Phase 5b |

---

## Occupancy System

### Seat Registry

**Client-only state** (per Codex review: seats are presentation state, not domain state. No server events or WebSocket snapshot changes needed).

```typescript
type SeatType = 'aux' | 'table' | 'round' | 'sofa';
type Facing = 'north' | 'south';  // Phase 5a: minimal north/south only

interface Seat {
  id: string;           // e.g., "aux-1", "table-3", "round-nw", "sofa-1"
  type: SeatType;
  x: number;            // world-space X for agent position
  y: number;            // world-space Y for agent position
  facing: Facing;       // precomputed per seat
  occupantId: string | null;  // agent ID or null if free
}
```

**Occupancy invariants:**
- One agent may occupy at most one seat
- One seat may hold at most one agent
- These invariants must be enforced by `assignSubAgentSeat()` and `reconcileIdlePrimary()`

**Working status definition:**
```typescript
const WORKING_STATUSES: AgentStatus[] = ['typing', 'reading', 'waiting', 'blocked'];
const isWorking = (status: AgentStatus) => WORKING_STATUSES.includes(status);
// 'idle' is the only non-working status
```

**16 total seats:**
- 4 aux desk seats (S1–S4)
- 6 shared table seats (S5–S10)
- 4 round table seats (S11–S14)
- 2 sofa seats (S15–S16, reserved for idle primaries first)

### Derived Render Position Model

Per Codex review: add a `getAgentRenderPosition(agent)` function that returns the agent's current visual position based on seat assignments, replacing direct WORKSTATIONS lookups in the renderer.

```typescript
function getAgentRenderPosition(agent: AgentState): { x: number; y: number; facing: Facing } {
  // Check if agent has a seat assignment (sub-agent or idle primary on sofa)
  const seat = seats.find(s => s.occupantId === agent.id);
  if (seat) return { x: seat.x, y: seat.y, facing: seat.facing };

  // Primary agent at own desk (default)
  const ws = WORKSTATIONS[agent.id];
  if (ws) return { x: ws.agentX, y: ws.agentY, facing: 'south' };

  // Fallback
  return { x: 100, y: 100, facing: 'south' };
}
```

Seat assignments are reconciled from latest agent statuses on each store update (not during render), ensuring idempotency for rapid status changes like `idle → typing → idle`.

### Seat Assignment Logic

**Sub-agents:** On spawn, use **biased random selection** across aux, table, and round seats. Sofa seats are overflow only (reserved for idle primaries first).

The goal is a believable, varied distribution — not strict priority, not flat random:

| Seat Type | Weight | Rationale |
|-----------|--------|-----------|
| `aux` | 3 | Preferred — proper desk workstation with monitor |
| `table` | 2 | Common — standing/laptop collaborative work |
| `round` | 2 | Normal — laptop collaborative work area |
| `sofa` | 0 (overflow) | Only when all 14 other seats are full |

The weights mean: if 2 aux seats, 3 table seats, and 2 round seats are free, the probability is roughly 6:6:4 (aux:table:round). Aux desks are slightly favored but table and round are fully normal working locations.

```typescript
const SEAT_WEIGHTS: Record<SeatType, number> = {
  aux: 3,
  table: 2,
  round: 2,
  sofa: 0,  // excluded from normal selection
};

function assignSubAgentSeat(agentId: string): Seat | null {
  // Build weighted pool from free non-sofa seats
  const free = seats.filter(s => s.type !== 'sofa' && !s.occupantId);
  if (free.length > 0) {
    // Weight each free seat by its type
    const weighted: { seat: Seat; weight: number }[] = free.map(s => ({
      seat: s,
      weight: SEAT_WEIGHTS[s.type],
    }));
    const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const { seat, weight } of weighted) {
      roll -= weight;
      if (roll <= 0) {
        seat.occupantId = agentId;
        return seat;
      }
    }
    // Fallback (rounding): pick last
    const last = weighted[weighted.length - 1].seat;
    last.occupantId = agentId;
    return last;
  }

  // Overflow: try sofa seats (all 14 work seats full)
  const overflow = seats.filter(s => s.type === 'sofa' && !s.occupantId);
  if (overflow.length > 0) {
    overflow[0].occupantId = agentId;
    return overflow[0];
  }
  return null; // Fall back to parent-relative offset (legacy)
}
```

**Primary agents (idle behavior):**
- When status changes to `idle`: check if a sofa seat is free → move agent to sofa
- When status changes from `idle` to any work status: release sofa seat → return agent to own desk
- If no sofa seat is free (occupied by sub-agent overflow or other idle primary): agent stays at own desk

```typescript
function reconcileIdlePrimary(agentId: string, status: AgentStatus): void {
  const heldSofa = seats.find(s => s.occupantId === agentId && s.type === 'sofa');
  if (status === 'idle' && !heldSofa) {
    const freeSofa = seats.find(s => s.type === 'sofa' && !s.occupantId);
    if (freeSofa) freeSofa.occupantId = agentId;
  } else if (status !== 'idle' && heldSofa) {
    heldSofa.occupantId = null;
  }
}
```

### Facing Direction (Phase 5a: North/South Only)

Per Codex review: full 8-way sprites are deferred. Phase 5a implements only `north` and `south` facing variants. Round table diagonal positions are mapped to the nearest cardinal direction.

| Seat Type | Facing |
|-----------|--------|
| Aux desk A/C (south-facing desk) | North |
| Aux desk B/D (north-facing desk) | South |
| Shared table top row (S5–S7) | South |
| Shared table bottom row (S8–S10) | North |
| Round table NW/NE (S11–S12) | South |
| Round table SW/SE (S13–S14) | North |
| Sofa (S15–S16) | South |

### Work Props by Seat Type

Agents at non-desk seats need visible work props so every position reads as a believable working spot.

| Seat Type | Agent Status | Work Prop | Visual |
|-----------|-------------|-----------|--------|
| `aux` (desk) | `isWorking()` or `idle` | Desktop monitor + keyboard | Same as primary desk, slightly smaller (10×7 monitor) |
| `table` (shared) | `isWorking()` or `idle` | Laptop | Small laptop sprite (8×5px) on table surface near agent |
| `round` | `isWorking()` or `idle` | Laptop | Small laptop sprite (8×5px) on table surface near agent |
| `sofa` | `idle` (primary) | None (relaxed) | No prop — agent is on break |
| `sofa` | `isWorking()` (sub-agent overflow) | Laptop on lap | Laptop sprite (7×4px) rendered on agent's lap area |

**Note on sofa occupancy:**
- Primary agents only go to the sofa when `idle`. They return to their desk immediately on any working status change. A primary agent is never in a working state on the sofa.
- Sub-agents may occupy the sofa as overflow (when all 14 other seats are full). Sub-agents on the sofa show a laptop when in a working status.

**Laptop sprite (Phase 5a):** A minimal pixel-art laptop:
- Base: 8×5px rectangle in `PALETTE.surfaceDark`
- Screen: 6×3px rectangle in agent's identity `screen` color (matches their monitor glow)
- Screen hinge: 1px line in `PALETTE.surfaceLight`

The laptop is drawn as part of the agent's drawable (not bg cache) at the appropriate offset based on seat facing direction:
- Facing south: laptop drawn at agent's front (y + bodyHeight)
- Facing north: laptop drawn behind agent (y - 2), partially hidden

**Table surface laptops** (shared table + round table): The laptop sits on the table surface at the agent's assigned seat position. Drawn in the render queue at the table's sortY so it appears on top of the table.

### Seat Release

Seats are released when:
- Sub-agent is archived/despawned
- Primary agent leaves idle state (sofa seats only)
- Simulation reset (all seats cleared)

---

## Phase 5b: Warmth & Polish (Separate Scope)

Deferred to a follow-up phase. Includes:

### Warmth Props
- Corkboard with colored post-it notes (replace whiteboard visual)
- Terracotta rug (under shared table, ~100×38px, `#a65e4a` at 15% opacity)
- Sage green rug (under round table, ~64×48px, `#5a7a5c` at 15% opacity)
- 2 floor lamps with warm radial glow pools (`#d89040`)
- Sofa cushions tinted with agent identity colors
- Plants at 3 different heights
- Tea set on round table, coffee cups on shared table
- Book stacks between paired desks

### Polish
- Cable bundle detail (dark lines from desks to power strip)
- Additional wall art / second painting
- "zzz" idle animation for agents on sofa
- "sip" occasional animation at round table
- Stool sprites (circular) for aux desks
- Clutter clusters in corners

### Gemini R2 Deferred Items
- Dim monitors when primary agent leaves desk (active/idle desk state)
- Planter box divider at x≈80, y≈210 to ground sofa area
- Large potted tree near perpendicular shelf (x≈360, y≈100) to fill dead zone
- Floor lamp A at x≈20, y≈200 (sofa warmth); Lamp B at x≈360, y≈140 (round table warmth)

---

## Implementation Considerations

### Build Order (per Codex review — keeps app runnable at every step)

1. **New layout configs + furniture drawing** — Update WORKSTATIONS positions, add aux/table/round/sofa configs, add draw functions, update ensureBgCache(). Existing agent placement still works with old offsets.
2. **Client-only seat registry** — Add SEATS array with all 16 seats, biased-random assignment/release helpers in a new `client/canvas/seats.ts` module. No server changes.
3. **Sub-agents onto seats** — Replace `getSubAgentPosition()` with seat-based positioning. Ship positions + seat logic together to avoid awkward intermediate states.
4. **Minimal north/south sprite support** — Add `drawAgentNorth()` variant. Keep south as default. No east/west for 5a.
5. **Laptop/mobile-work props** — Add `drawLaptop()` sprite. Render laptops for agents at table, round, and sofa (working) seats. Aux desk agents use existing monitor setup.
6. **Primary idle-to-sofa behavior** — Add `reconcileIdlePrimary()`, wire to store status changes. Use `getAgentRenderPosition()` for all agent positioning.
7. **Furniture occlusion overlays** — Split front rims/armrests of sofa, round table, shared table into foreground drawables in render queue.

### Critical Implementation Notes

**Occlusion (per Codex review):** Do NOT bake all furniture into bg cache. Keep large static surfaces in cache, but furniture that needs to render in front of seated agents (sofa armrests, table front edges) must be split into foreground overlay drawables in the render queue.

**Seat stability (per Codex review):** Assign seats once in store/controller state on agent spawn/status change. Never assign seats inside `render()` — that causes seat flicker.

**Deploy atomically:** New primary desk positions and new sub-agent seat logic must land together. Changing WORKSTATIONS positions without the seat system would break sub-agent offsets.

**Hit testing must use render positions:** Now that agents can be at any seat in the room, clickable hit boxes must derive from `getAgentRenderPosition()`, not from fixed WORKSTATIONS coordinates.

### Layout Changes (5a)
1. Update `WORKSTATIONS` config with new primary desk positions (48×20, staggered)
2. Add `AUX_DESKS` config for the 4 auxiliary desks (paired face-to-face)
3. Add `SHARED_TABLE`, `ROUND_TABLE`, `SOFA` position configs
4. Add `SEATS` registry with all 16 seats (client-only)
5. Add `PERPENDICULAR_SHELF` to prop positions
6. Update `ensureBgCache()` for static furniture bases
7. Add foreground overlay drawables for furniture front edges
8. Add new draw functions: `drawAuxDesk()`, `drawSharedTable()`, `drawRoundTable()`, `drawSofa()`, `drawPerpendicularShelf()`
9. Add `getAgentRenderPosition()` derived position model
10. Add `assignSubAgentSeat()` / `reconcileIdlePrimary()` / `releaseSeat()` logic
11. Update hit-test boxes for new furniture positions

### Sprite Changes (5a)
- Add `facing: Facing` parameter to `drawAgent()` (default: 'south')
- Add `drawAgentNorth()` back-facing variant (minimal: reversed head, body)
- No east/west sprites in 5a
- Add `drawLaptop(ctx, x, y, screenColor)` — minimal 8×5px laptop sprite
- Add `drawLaptopOnLap(ctx, x, y, screenColor)` — 7×4px variant for sofa seating
- Render laptop as part of agent drawable when seat type is `table`, `round`, or `sofa` (working)

### State Changes (5a)
- Add `seatAssignments: Record<string, string>` to Zustand store (agentId → seatId)
- Seat reconciliation runs on store update, not on render
- No server-side seat state, no new event types, no WebSocket snapshot changes

---

## Verification

### Phase 5a
1. `npm run dev` → room displays new layout with all furniture (aux desks, shared table, round table, sofa, perpendicular shelf)
2. Click "Start Demo" → primary agents spawn at their desks
3. Sub-agents spawn → biased random seating distributes them across aux desks, shared table, and round table (not all clustering in one area)
4. Sub-agents face the correct direction at each seat type (north or south)
5. Sub-agents at shared table / round table have visible laptop props
6. Sub-agents at aux desks use the desk monitor (no laptop)
7. Idle primary agents move to sofa when status = idle (relaxed, no laptop)
8. Primary agents return to desk when status changes from idle
9. Sub-agent overflow on sofa (14+ sub-agents) shows laptop when working
10. Sub-agent archive → seat is freed, laptop disappears
11. Multiple sub-agents → seats fill up across all areas with believable distribution
12. Click any agent (at any seat) → detail panel shows correct info (hit testing uses actual render position, not workstation defaults)
13. No visual overlaps between furniture or agents
14. Run demo 3+ times → seat distribution varies naturally (not identical each run)
15. Occupancy invariants hold: no agent in two seats, no seat with two agents

### Phase 5b
1. Rugs visible under tables
2. Floor lamps cast warm glow
3. Corkboard has colored post-its
4. Idle agents show "zzz" animation
5. Room feels warmer and more lived-in

---

## Design Review History

- **Round 1 (Gemini):** Initial design review — recommended corkboard, rugs, floor lamps, perpendicular shelves, varied seating, face-to-face aux desks, round table as "kitchen table heart"
- **Round 2 (Gemini):** Reviewed final design. Two critical findings accepted: (1) round table needs diagonal seating (NE/NW/SE/SW) to avoid agent-table overlap, (2) shared table depth increased 16→24px for south-side agent clearance. Two important findings partially accepted: kept 48×20 desk size (not 42×20), tightened aux desk pair gap from 20→12px. Nice-to-have items (dim monitors on idle, planter box divider, dead zone fill) deferred to 5b.
- **Codex engineering review:** 9 findings. Two critical accepted: (1) seat state must be client-only — no server events/snapshot, (2) facing direction simplified to north/south for 5a. Five important accepted: derived render position model, sofa seats reserved for primaries first, furniture occlusion split (bg cache + foreground overlays), atomic deploy of positions + seat logic, recommended build order. Two nice-to-have noted: minimal sprite variants, assign seats in store not render.
