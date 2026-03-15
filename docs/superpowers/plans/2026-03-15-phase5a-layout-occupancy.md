# Phase 5a: Layout & Occupancy Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign room layout with auxiliary furniture (aux desks, shared table, round table, sofa) and implement a client-only seat registry so sub-agents occupy real work areas with biased random distribution.

**Architecture:** Client-only seat registry in a new `seats.ts` module. Renderer switches from fixed WORKSTATIONS lookups to a `getAgentRenderPosition()` derived model. North-facing sprite variant added for agents facing away. Furniture split between bg cache (static bases) and foreground overlay drawables (front rims for occlusion).

**Tech Stack:** TypeScript, Canvas 2D, Zustand, Vite + React

---

## File Structure

| File | Action | Responsibility |
|------|--------|----------------|
| `client/canvas/layout.ts` | Modify | New WORKSTATIONS positions, furniture configs (AUX_DESKS, SHARED_TABLE, ROUND_TABLE, SOFA, PERPENDICULAR_SHELF), new draw functions, updated PROP_POSITIONS |
| `client/canvas/seats.ts` | Create | Seat registry (16 seats), biased random assignment, idle primary reconciliation, `getAgentRenderPosition()` |
| `client/canvas/renderer.ts` | Modify | Use seat-based positioning, new furniture in bg cache + foreground overlays, updated hit testing |
| `client/canvas/sprites.ts` | Modify | `drawAgentNorth()` variant, `drawLaptop()`, `drawLaptopOnLap()`, facing parameter on `drawAgent()` |
| `client/store/state.ts` | Modify | Add seat reconciliation on agent status changes |

---

## Chunk 1: Furniture Layout + Seat Registry (Build Steps 1–2)

### Task 1: Update Primary Workstation Positions

**Files:**
- Modify: `client/canvas/layout.ts:52-71`

- [ ] **Step 1: Update WORKSTATIONS positions**

Change the three primary desk positions from the current staggered layout to the new Phase 5a positions:

```typescript
export const WORKSTATIONS: Record<string, WorkstationConfig> = {
  claude: makeWorkstation('claude', 60, 82),     // left zone
  gemini: makeWorkstation('gemini', 170, 86),     // center, 4px stagger
  codex:  makeWorkstation('codex',  285, 82),     // right zone
};
```

- [ ] **Step 2: Verify app still renders**

Run: `npm run dev`
Expected: App loads, primary agents appear at new desk positions. Sub-agents may look odd (parent-relative offsets from old positions) — this is expected and will be fixed in Task 5.

- [ ] **Step 3: Commit**

```bash
git add client/canvas/layout.ts
git commit -m "feat(layout): reposition primary desks for Phase 5a layout"
```

### Task 2: Add Auxiliary Furniture Configs

**Files:**
- Modify: `client/canvas/layout.ts`

- [ ] **Step 1: Add furniture config interfaces and constants**

Add after the WORKSTATIONS block (~line 72):

```typescript
// ── Auxiliary Desk Config ──
export interface AuxDeskConfig {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  facing: 'north' | 'south';  // which way the agent at this desk faces
  monitorOffsetX: number;
  monitorOffsetY: number;
}

export const AUX_DESKS: AuxDeskConfig[] = [
  // Pair 1 (left cluster)
  { id: 'aux-1', x: 65,  y: 135, w: 38, h: 16, facing: 'north', monitorOffsetX: 14, monitorOffsetY: -8 },
  { id: 'aux-2', x: 65,  y: 159, w: 38, h: 16, facing: 'south', monitorOffsetX: 14, monitorOffsetY: -8 },
  // Pair 2 (right cluster)
  { id: 'aux-3', x: 230, y: 135, w: 38, h: 16, facing: 'north', monitorOffsetX: 14, monitorOffsetY: -8 },
  { id: 'aux-4', x: 230, y: 159, w: 38, h: 16, facing: 'south', monitorOffsetX: 14, monitorOffsetY: -8 },
];

// ── Shared Table ──
export const SHARED_TABLE = {
  x: 140, y: 200, w: 70, h: 24,
} as const;

// ── Round Table ──
export const ROUND_TABLE = {
  cx: 400, cy: 162, rx: 24, ry: 16,
} as const;

// ── Sofa ──
export const SOFA = {
  x: 32, y: 210, w: 36, h: 14,
  coffeeTableX: 38, coffeeTableY: 232, coffeeTableW: 24, coffeeTableH: 10,
} as const;

// ── Perpendicular Bookshelf ──
export const PERPENDICULAR_SHELF = {
  x: 350, y: 46, w: 12, h: 44,
} as const;
```

- [ ] **Step 2: Update PROP_POSITIONS**

Update the PROP_POSITIONS to match the spec's adjusted positions:

```typescript
export const PROP_POSITIONS = {
  serverRack:  { x: 440, y: 14,  w: 18, h: 32 },   // slightly narrower, tucked right
  whiteboard:  { x: 80,  y: 14,  w: 48, h: 20 },    // renamed conceptually to corkboard in 5b
  plant:       { x: 30,  y: 220, w: 12, h: 16 },    // break area
  waterCooler: { x: 30,  y: 190, w: 12, h: 20 },    // break area
  bookshelf:   { x: 200, y: 14,  w: 32, h: 16 },    // back wall
  painting:    { x: 290, y: 16,  w: 20, h: 14 },    // back wall
  clock:       { x: 170, y: 12,  w: 8,  h: 16 },    // back wall
  bin:         { x: 140, y: 118, w: 16, h: 16 },     // near desks
  largePlant:  { x: 14,  y: 195, w: 14, h: 24 },    // near sofa
  coffeeTable: { x: 38,  y: 232, w: 24, h: 10 },    // in front of sofa
  hangingPlant:{ x: 14,  y: 70,  w: 10, h: 20 },    // left wall
  wallArt2:    { x: 350, y: 16,  w: 16, h: 12 },    // new wall art
} as const;
```

- [ ] **Step 3: Commit**

```bash
git add client/canvas/layout.ts
git commit -m "feat(layout): add furniture configs for aux desks, shared table, round table, sofa"
```

### Task 3: Add Furniture Draw Functions

**Files:**
- Modify: `client/canvas/layout.ts`

- [ ] **Step 1: Add drawAuxDesk function**

Add after the existing desk draw functions:

```typescript
/** Auxiliary desk — smaller (38×16), with small monitor */
export function drawAuxDesk(ctx: CanvasRenderingContext2D, desk: AuxDeskConfig) {
  const { x, y, w, h } = desk;

  // Desk surface
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x + 1, y, w - 2, 1);

  // Front panel
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y + 3, w, h - 3);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y + 3, w, 1);

  // Legs
  ctx.fillStyle = '#261c10';
  ctx.fillRect(x + 1, y + h, 2, 3);
  ctx.fillRect(x + w - 3, y + h, 2, 3);

  // Small monitor (10×7)
  const mx = x + desk.monitorOffsetX;
  const my = y + desk.monitorOffsetY;
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(mx, my, 10, 7);
  ctx.fillStyle = PALETTE.monitorGlow;
  ctx.globalAlpha = 0.2;
  ctx.fillRect(mx + 1, my + 1, 8, 5);
  ctx.globalAlpha = 1;
  // Stand
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(mx + 3, my + 7, 4, 2);
}

/** Perpendicular bookshelf divider */
export function drawPerpendicularShelf(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = PERPENDICULAR_SHELF;
  // Main body
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, w, h);
  // Shelf lines
  ctx.fillStyle = PALETTE.surface;
  for (let i = 1; i <= 3; i++) {
    ctx.fillRect(x + 1, y + i * 10, w - 2, 1);
  }
  // Top highlight
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y, w, 1);
  // Side edge
  ctx.fillStyle = PALETTE.wallDark;
  ctx.fillRect(x + w - 1, y, 1, h);
}

/** Shared standing-height table */
export function drawSharedTable(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = SHARED_TABLE;
  // Shadow
  ctx.fillStyle = PALETTE.shadow;
  ctx.fillRect(x - 1, y + h, w + 2, 3);
  // Table top
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(x, y, w, 3);
  // Table items (papers, cup)
  ctx.fillStyle = '#d8d0c0';
  ctx.fillRect(x + 8, y + 4, 6, 4);   // papers
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x + 56, y + 4, 3, 3);   // cup
  ctx.fillStyle = '#e0e0e8';
  ctx.fillRect(x + 57, y + 5, 1, 1);   // cup highlight
  // Legs
  ctx.fillStyle = '#261c10';
  ctx.fillRect(x + 2, y + h, 2, 4);
  ctx.fillRect(x + w - 4, y + h, 2, 4);
}

/** Shared table front edge — foreground overlay for occlusion */
export function drawSharedTableFront(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = SHARED_TABLE;
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y + h - 1, w, 1);
}

/** Round table (ellipse approximation with rects) */
export function drawRoundTable(ctx: CanvasRenderingContext2D) {
  const { cx, cy, rx, ry } = ROUND_TABLE;
  // Shadow
  ctx.fillStyle = PALETTE.shadow;
  ctx.fillRect(cx - rx + 2, cy + ry - 2, rx * 2 - 4, 4);
  // Table body (filled ellipse via rects — approximation)
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(cx - rx + 4, cy - ry, rx * 2 - 8, ry * 2);
  ctx.fillRect(cx - rx + 2, cy - ry + 2, rx * 2 - 4, ry * 2 - 4);
  ctx.fillRect(cx - rx, cy - ry + 4, rx * 2, ry * 2 - 8);
  // Highlight rim
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(cx - rx + 4, cy - ry, rx * 2 - 8, 2);
  ctx.fillRect(cx - rx + 2, cy - ry + 2, 2, 2);
  ctx.fillRect(cx + rx - 4, cy - ry + 2, 2, 2);
  // Tea set centerpiece
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(cx - 4, cy - 3, 3, 3);    // teapot
  ctx.fillRect(cx + 2, cy - 2, 2, 2);    // cup
}

/** Round table front rim — foreground overlay for occlusion */
export function drawRoundTableFront(ctx: CanvasRenderingContext2D) {
  const { cx, cy, rx, ry } = ROUND_TABLE;
  // Bottom edge of ellipse — agents behind this line get occluded
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(cx - rx + 4, cy + ry - 2, rx * 2 - 8, 2);
  ctx.fillRect(cx - rx + 2, cy + ry - 4, 2, 2);
  ctx.fillRect(cx + rx - 4, cy + ry - 4, 2, 2);
}

/** Sofa (with armrests) */
export function drawSofa(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = SOFA;
  // Shadow
  ctx.fillStyle = PALETTE.shadow;
  ctx.fillRect(x - 1, y + h, w + 2, 3);
  // Sofa back
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(x, y - 4, w, 5);
  // Seat cushion
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x + 4, y, w - 8, h);
  // Armrests
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(x, y, 4, h);       // left armrest
  ctx.fillRect(x + w - 4, y, 4, h);  // right armrest
  // Armrest highlights
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y, 4, 1);
  ctx.fillRect(x + w - 4, y, 4, 1);
}

/** Sofa armrests front — foreground overlay for occlusion */
export function drawSofaFront(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = SOFA;
  // Front edge of armrests drawn over agents
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y + h - 1, 4, 1);       // left armrest front
  ctx.fillRect(x + w - 4, y + h - 1, 4, 1); // right armrest front
}

/** Sofa coffee table */
export function drawSofaCoffeeTable(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(SOFA.coffeeTableX, SOFA.coffeeTableY, SOFA.coffeeTableW, SOFA.coffeeTableH);
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(SOFA.coffeeTableX, SOFA.coffeeTableY, SOFA.coffeeTableW, 2);
  // Legs
  ctx.fillStyle = '#261c10';
  ctx.fillRect(SOFA.coffeeTableX + 1, SOFA.coffeeTableY + SOFA.coffeeTableH, 2, 2);
  ctx.fillRect(SOFA.coffeeTableX + SOFA.coffeeTableW - 3, SOFA.coffeeTableY + SOFA.coffeeTableH, 2, 2);
}
```

- [ ] **Step 2: Verify the file compiles**

Run: `npx tsc --noEmit`
Expected: No type errors

- [ ] **Step 3: Commit**

```bash
git add client/canvas/layout.ts
git commit -m "feat(layout): add draw functions for aux desks, tables, sofa, shelf"
```

### Task 4: Integrate New Furniture into Renderer

**Files:**
- Modify: `client/canvas/renderer.ts:1-97` (imports + ensureBgCache)

- [ ] **Step 1: Update imports in renderer.ts**

Add the new functions and configs to the import statement:

```typescript
import {
  drawFloor, drawWalls, drawDeskRear, drawDeskMonitor, drawDeskFront,
  drawServerRack, drawServerRackLEDs, drawWhiteboard, drawPlant, drawWaterCooler,
  drawCableRuns, drawChair, drawPngProps, drawDeskLampGlow, drawDeskLampBody, drawMonitorScreenContent,
  drawAuxDesk, drawSharedTable, drawRoundTable, drawSofa, drawSofaCoffeeTable,
  drawPerpendicularShelf,
  DESK_POSITIONS, WORKSTATIONS, getSubAgentPosition,
  SCENE_WIDTH, SCENE_HEIGHT, ROOM, PALETTE, PROP_POSITIONS, LAYER,
  LAMP_CONFIG, MONITOR_FLICKER,
  AUX_DESKS, SHARED_TABLE, ROUND_TABLE, SOFA, PERPENDICULAR_SHELF,
} from './layout';
```

- [ ] **Step 2: Add new furniture to ensureBgCache()**

Add after the existing desk drawing loop (after lamp bodies, before `this.bgCache = bg`):

```typescript
    // Auxiliary desks
    for (const desk of AUX_DESKS) {
      // Desk shadow
      c.fillStyle = PALETTE.shadow;
      c.fillRect(desk.x - 1, desk.y + desk.h, desk.w + 2, 3);
      drawAuxDesk(c, desk);
    }

    // Shared table (static base — front edge is foreground overlay)
    drawSharedTable(c);

    // Round table (static base — front rim is foreground overlay)
    drawRoundTable(c);

    // Sofa
    drawSofa(c);
    drawSofaCoffeeTable(c);

    // Perpendicular bookshelf divider
    drawPerpendicularShelf(c);
```

- [ ] **Step 3: Verify app renders new furniture**

Run: `npm run dev`
Expected: All new furniture visible in the room. Agents still at primary desks. Sub-agents may overlap furniture (expected — will be fixed in Task 5).

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderer.ts
git commit -m "feat(renderer): draw new furniture in bg cache"
```

### Task 5: Create Seat Registry Module

**Files:**
- Create: `client/canvas/seats.ts`

- [ ] **Step 1: Create seats.ts with all seat definitions and assignment logic**

```typescript
// Seat registry — client-only occupancy state for sub-agents and idle primaries
// No server events or WebSocket changes needed (per Codex review)

import type { AgentStatus } from '@shared/types';
import { WORKSTATIONS } from './layout';

export type SeatType = 'aux' | 'table' | 'round' | 'sofa';
export type Facing = 'north' | 'south';

export interface Seat {
  id: string;
  type: SeatType;
  x: number;       // world-space X for agent position
  y: number;       // world-space Y for agent position
  facing: Facing;
  occupantId: string | null;
}

// ── All 16 seats ──

function createSeats(): Seat[] {
  return [
    // Aux desk seats (4) — agent sits on the open side of desk, faces toward monitor
    // Desk A (y=135, south-facing): agent below desk at y≈153, faces north toward monitor
    { id: 'aux-1', type: 'aux', x: 65 + 14,  y: 153, facing: 'north', occupantId: null },
    // Desk B (y=159, north-facing): agent above desk at y≈147, faces south toward monitor
    { id: 'aux-2', type: 'aux', x: 65 + 14,  y: 147, facing: 'south', occupantId: null },
    // Desk C (y=135, south-facing)
    { id: 'aux-3', type: 'aux', x: 230 + 14, y: 153, facing: 'north', occupantId: null },
    // Desk D (y=159, north-facing)
    { id: 'aux-4', type: 'aux', x: 230 + 14, y: 147, facing: 'south', occupantId: null },

    // Shared table seats (6) — 3 top, 3 bottom
    { id: 'table-1', type: 'table', x: 150, y: 190, facing: 'south', occupantId: null },
    { id: 'table-2', type: 'table', x: 172, y: 190, facing: 'south', occupantId: null },
    { id: 'table-3', type: 'table', x: 194, y: 190, facing: 'south', occupantId: null },
    { id: 'table-4', type: 'table', x: 150, y: 228, facing: 'north', occupantId: null },
    { id: 'table-5', type: 'table', x: 172, y: 228, facing: 'north', occupantId: null },
    { id: 'table-6', type: 'table', x: 194, y: 228, facing: 'north', occupantId: null },

    // Round table seats (4) — diagonal positions (per Gemini R2)
    { id: 'round-nw', type: 'round', x: 380, y: 148, facing: 'south', occupantId: null },
    { id: 'round-ne', type: 'round', x: 420, y: 148, facing: 'south', occupantId: null },
    { id: 'round-sw', type: 'round', x: 380, y: 176, facing: 'north', occupantId: null },
    { id: 'round-se', type: 'round', x: 420, y: 176, facing: 'north', occupantId: null },

    // Sofa seats (2) — agent sits within sofa cushion area (sofa y=210, h=14)
    { id: 'sofa-1', type: 'sofa', x: 42, y: 213, facing: 'south', occupantId: null },
    { id: 'sofa-2', type: 'sofa', x: 56, y: 213, facing: 'south', occupantId: null },
  ];
}

let seats: Seat[] = createSeats();

// ── Working status helper ──

const WORKING_STATUSES: AgentStatus[] = ['typing', 'reading', 'waiting', 'blocked'];
export const isWorking = (status: AgentStatus) => WORKING_STATUSES.includes(status);

// ── Biased random weights ──

const SEAT_WEIGHTS: Record<SeatType, number> = {
  aux: 3,
  table: 2,
  round: 2,
  sofa: 0,  // excluded from normal selection
};

// ── Assignment functions ──

/** Assign a sub-agent to a seat using biased random selection */
export function assignSubAgentSeat(agentId: string): Seat | null {
  // Enforce invariant: release any existing seat first
  releaseSeat(agentId);

  // Build weighted pool from free non-sofa seats
  const free = seats.filter(s => s.type !== 'sofa' && !s.occupantId);
  if (free.length > 0) {
    const weighted = free.map(s => ({ seat: s, weight: SEAT_WEIGHTS[s.type] }));
    const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const { seat, weight } of weighted) {
      roll -= weight;
      if (roll <= 0) {
        seat.occupantId = agentId;
        return seat;
      }
    }
    // Rounding fallback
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

  return null; // No seat available — fall back to parent-relative offset
}

/** Reconcile primary agent idle ↔ working transitions */
export function reconcileIdlePrimary(agentId: string, status: AgentStatus): void {
  const heldSofa = seats.find(s => s.occupantId === agentId && s.type === 'sofa');

  if (status === 'idle' && !heldSofa) {
    // Try to move to sofa
    const freeSofa = seats.find(s => s.type === 'sofa' && !s.occupantId);
    if (freeSofa) freeSofa.occupantId = agentId;
  } else if (status !== 'idle' && heldSofa) {
    // Return to desk
    heldSofa.occupantId = null;
  }
}

/** Release any seat held by an agent */
export function releaseSeat(agentId: string): void {
  const seat = seats.find(s => s.occupantId === agentId);
  if (seat) seat.occupantId = null;
}

/** Reset all seats (simulation reset) */
export function resetSeats(): void {
  seats = createSeats();
}

/** Get the seat for an agent (or null) */
export function getSeatForAgent(agentId: string): Seat | null {
  return seats.find(s => s.occupantId === agentId) || null;
}

/** Get all seats (for debugging/rendering) */
export function getAllSeats(): readonly Seat[] {
  return seats;
}

// ── Derived render position ──

export interface AgentRenderPosition {
  x: number;
  y: number;
  facing: Facing;
  seatType: SeatType | 'desk';
}

/** Get agent's current visual position based on seat or primary desk */
export function getAgentRenderPosition(
  agentId: string,
  agentKind: 'primary' | 'sub',
  agentStatus: AgentStatus,
): AgentRenderPosition {
  // Check if agent has a seat assignment
  const seat = getSeatForAgent(agentId);
  if (seat) {
    return { x: seat.x, y: seat.y, facing: seat.facing, seatType: seat.type };
  }

  // Primary agent at own desk (default)
  const ws = WORKSTATIONS[agentId];
  if (ws) {
    return { x: ws.agentX, y: ws.agentY, facing: 'south', seatType: 'desk' };
  }

  // Fallback for unknown agents
  return { x: 100, y: 100, facing: 'south', seatType: 'desk' };
}
```

- [ ] **Step 2: Verify compilation**

Run: `npx tsc --noEmit`
Expected: No type errors

- [ ] **Step 3: Commit**

```bash
git add client/canvas/seats.ts
git commit -m "feat(seats): add client-only seat registry with biased random assignment"
```

### --- Codex Code Review Checkpoint 1 ---

**Scope:** Tasks 1–5 (furniture layout + seat registry)
**Review focus:** (1) furniture positions don't overlap each other or go off-canvas, (2) seat coordinates align with furniture, (3) biased random logic is correct, (4) occupancy invariants are enforced, (5) no regressions in existing rendering.

---

## Chunk 2: Agents on Seats + Facing Direction (Build Steps 3–4)

### Task 6: Wire Sub-Agent Positioning to Seat Registry

**Files:**
- Modify: `client/canvas/renderer.ts`

- [ ] **Step 1: Import seat functions**

Add to the renderer imports:

```typescript
import {
  getAgentRenderPosition, getSeatForAgent, isWorking,
} from './seats';
import type { AgentRenderPosition, Facing } from './seats';
```

- [ ] **Step 2: Replace sub-agent position computation**

Replace the existing sub-agent position pre-computation block (the two `for` loops at lines ~127–147) with seat-based positioning:

```typescript
    // Pre-compute all agent positions using seat registry
    const agentPositions: Record<string, AgentRenderPosition> = {};

    // Primary agents
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'primary') {
        agentPositions[agent.id] = getAgentRenderPosition(agent.id, 'primary', agent.status);
      }
    }

    // Sub-agents (seats assigned in store on spawn, NOT here in render)
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'sub') {
        agentPositions[agent.id] = getAgentRenderPosition(agent.id, 'sub', agent.status);
      }
    }
```

- [ ] **Step 3: Update primary agent drawable to use agentPositions**

Replace the primary agent loop's position lookup. Instead of using `ws.agentX`/`ws.agentY` directly, use the computed position:

```typescript
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'primary') {
        const pos = agentPositions[agent.id];
        if (!pos) continue;

        const ax = pos.x;
        const ay = pos.y;
        // ... rest stays the same, but use ax/ay everywhere
```

(Chair and desk lamp glow still reference WORKSTATIONS for the desk position — that's correct since the desk doesn't move.)

- [ ] **Step 4: Update sub-agent drawable to use agentPositions**

Replace the sub-agent position lookup. Instead of using the old `agentPositions[agent.id]` (which was `{x, y}`), use the new `AgentRenderPosition`:

```typescript
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'sub' && agent.parentId) {
        const renderPos = agentPositions[agent.id];
        const parentRenderPos = agentPositions[agent.parentId];
        if (!renderPos || !parentRenderPos) continue;

        const subPos = { x: renderPos.x, y: renderPos.y };
        const parentPos = { x: parentRenderPos.x, y: parentRenderPos.y };
        // ... rest stays the same
```

- [ ] **Step 5: Update hit testing to use render positions**

Update the hit box registration for both primary and sub-agents to use the computed position from `agentPositions`:

```typescript
        // Hit box uses actual render position
        this.hitBoxes.push({
          agentId: agent.id,
          x: ax - 12,
          y: ay - 2,
          width: 24,
          height: 26,
        });
```

(This is already the case for primaries using `ax`/`ay`, but verify sub-agents also use `subPos.x`/`subPos.y`.)

- [ ] **Step 6: Update _lastAgentPositions to work with new position format**

```typescript
    // Snapshot positions for archive transitions
    this._lastAgentPositions = {};
    for (const [id, pos] of Object.entries(agentPositions)) {
      this._lastAgentPositions[id] = { x: pos.x, y: pos.y };
    }
```

- [ ] **Step 7: Verify sub-agents appear at seats**

Run: `npm run dev`, click "Start Demo"
Expected: Sub-agents appear at aux desks, shared table, or round table positions instead of clustered near parent desks. Distribution varies between runs.

- [ ] **Step 8: Commit**

```bash
git add client/canvas/renderer.ts
git commit -m "feat(renderer): use seat registry for sub-agent positioning"
```

### Task 7: Handle Seat Lifecycle (Spawn/Archive/Reset)

**Files:**
- Modify: `client/canvas/renderer.ts` or `client/store/state.ts`

- [ ] **Step 1: Assign seat on sub-agent spawn (NOT in render)**

In `client/store/state.ts`, import seat functions:

```typescript
import { assignSubAgentSeat, releaseSeat, resetSeats, reconcileIdlePrimary } from '../canvas/seats';
```

In `applyEvent`, assign a seat when a sub-agent spawns:

```typescript
    // Assign seat when sub-agent spawns
    if (msg.event.type === 'agent.spawned') {
      const agentId = (msg.event.payload as { id: string }).id;
      // Check if this is a sub-agent (after projections are applied)
      const updatedAgents = msg.projections.agents || state.agents;
      const agent = updatedAgents.active[agentId];
      if (agent && agent.kind === 'sub') {
        assignSubAgentSeat(agentId);
      }
      // ... existing transition code
    }
```

**Important:** Seat assignment must happen in the store (on events), never in the render loop. This prevents seat flicker from rapid re-renders (spec line 354).

- [ ] **Step 2: Release seats on agent archive**

In `applyEvent`, add seat release on archive:

```typescript
    // Release seat when agent is archived
    if (msg.event.type === 'agent.archived') {
      const agentId = (msg.event.payload as { id: string }).id;
      releaseSeat(agentId);
      // ... existing transition code
    }
```

- [ ] **Step 3: Reset seats on full state reset**

In `setFullState`, add seat reset:

```typescript
  setFullState: (snapshot) => {
    resetSeats();
    set({
      // ... existing code
    });
  },
```

- [ ] **Step 4: Reconcile idle primaries on status change**

In `applyEvent`, add primary idle reconciliation after projections are updated:

```typescript
    // After setting new state, reconcile idle primaries
    if (msg.event.type === 'agent.status_changed') {
      const payload = msg.event.payload as { id: string; status: AgentStatus };
      // Check if this is a primary agent
      const updatedAgents = msg.projections.agents || state.agents;
      const agent = updatedAgents.active[payload.id];
      if (agent && agent.kind === 'primary') {
        reconcileIdlePrimary(payload.id, payload.status);
      }
    }
```

Note: `AgentStatus` type is likely already imported in `state.ts`. If not, add it to the existing `@shared/types` import.

- [ ] **Step 5: Verify lifecycle**

Run: `npm run dev`, run simulation demo
Expected: Sub-agents get seats on spawn, seats are freed on archive. Idle primary agents move to sofa.

- [ ] **Step 6: Commit**

```bash
git add client/store/state.ts
git commit -m "feat(seats): wire seat lifecycle to store events (archive, reset, idle)"
```

### Task 8: Add North-Facing Sprite Variant

**Files:**
- Modify: `client/canvas/sprites.ts`

- [ ] **Step 1: Add facing parameter to drawAgent**

Update the `drawAgent` function signature. The new `facing` parameter has a default value of `'south'`, so all existing callers that omit it continue to work unchanged:

```typescript
export function drawAgent(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  colors: SpriteColors,
  isPrimary: boolean,
  status: AgentStatus,
  animFrame: number,
  identity?: AgentIdentity,
  facing: 'north' | 'south' = 'south',
) {
  ctx.save();

  if (!isPrimary) {
    if (facing === 'north') {
      drawSubAgentSpriteNorth(ctx, Math.round(x), Math.round(y), colors, status, animFrame);
    } else {
      drawSubAgentSprite(ctx, Math.round(x), Math.round(y), colors, status, animFrame);
    }
    ctx.restore();
    return;
  }

  const rx = Math.round(x);
  const ry = Math.round(y);

  if (facing === 'north') {
    drawPrimaryAgentNorth(ctx, rx, ry, colors, status, animFrame);
  } else if (identity === 'codex') {
    drawCodexSprite(ctx, rx, ry, colors, status, animFrame);
  } else if (identity === 'gemini') {
    drawGeminiSprite(ctx, rx, ry, colors, status, animFrame);
  } else {
    drawClaudeSprite(ctx, rx, ry, colors, status, animFrame);
  }

  ctx.restore();
}
```

- [ ] **Step 2: Add north-facing primary agent sprite**

A simplified back-view — no face details, just body + head from behind:

```typescript
/** Primary agent facing north (back view) — simplified, no identity distinction */
function drawPrimaryAgentNorth(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number) {
  let bobY = 0;
  if (status === 'idle') bobY = Math.round(Math.sin(frame * 0.06) * 1);
  else if (status === 'typing') bobY = Math.round(Math.sin(frame * 0.15) * 0.5);
  const dy = bobY;

  // Head (back of head — solid color, no face)
  px(ctx, x + 5, y + 1 + dy, 6, 5, colors.body);
  px(ctx, x + 6, y + 1 + dy, 4, 1, colors.bodyLight);  // top highlight

  // Body
  px(ctx, x + 4, y + 6 + dy, 8, 1, colors.body);
  px(ctx, x + 3, y + 7 + dy, 10, 6, colors.body);

  // Back detail (subtle vertical line)
  px(ctx, x + 7, y + 7 + dy, 2, 5, colors.shadow);

  // Legs
  px(ctx, x + 5, y + 13 + dy, 2, 2, colors.shadow);
  px(ctx, x + 9, y + 13 + dy, 2, 2, colors.shadow);

  // Status indicators (typing hands still visible from behind)
  if (status === 'typing') {
    const handFrame = Math.floor(frame * 0.2) % 2;
    px(ctx, x + 3, y + 12 + dy, 2, 1, handFrame ? colors.accent : colors.bodyLight);
    px(ctx, x + 11, y + 12 + dy, 2, 1, handFrame ? colors.bodyLight : colors.accent);
  }
}
```

- [ ] **Step 3: Add north-facing sub-agent sprite**

```typescript
/** Sub-agent facing north (back view) */
function drawSubAgentSpriteNorth(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number) {
  let bobY = 0;
  if (status === 'idle') bobY = Math.round(Math.sin(frame * 0.07) * 1);
  const dy = bobY;

  // Head (back)
  px(ctx, x + 2, y + 1 + dy, 6, 4, colors.body);

  // Body (back)
  px(ctx, x + 3, y + 5 + dy, 4, 4, colors.body);

  // Back stripe
  px(ctx, x + 4, y + 5 + dy, 2, 3, colors.bodyLight);

  // Status dot
  if (status === 'typing') {
    const on = Math.floor(frame * 0.2) % 2;
    px(ctx, x + 4, y + 6 + dy, 2, 1, on ? colors.accent : colors.bodyLight);
  }
}
```

- [ ] **Step 4: Pass facing to drawAgent calls in renderer**

In `renderer.ts`, update the `drawAgent` calls to pass the facing direction from `agentPositions`:

For primary agents:
```typescript
drawAgent(c, ax - 8, ay, colors, true, agent.status, frame, agent.identity, pos.facing);
```

For sub-agents:
```typescript
drawAgent(c, subPos.x, subPos.y, colors, false, agent.status, frame, agent.identity, renderPos.facing);
```

- [ ] **Step 5: Verify north/south facing**

Run: `npm run dev`, run simulation
Expected: Agents at south-facing desks (aux-2, aux-4) and shared table bottom row face north. Agents at north-facing desks (aux-1, aux-3) and table top row face south (toward monitor). Visual: north-facing agents show back-of-head, no eyes.

- [ ] **Step 6: Commit**

```bash
git add client/canvas/sprites.ts client/canvas/renderer.ts
git commit -m "feat(sprites): add north-facing sprite variants for seated agents"
```

### --- Codex Code Review Checkpoint 2 ---

**Scope:** Tasks 6–8 (seat-based positioning + facing direction)
**Review focus:** (1) seat assignment is idempotent — no seat flicker, (2) facing direction is correct per spec table, (3) hit testing uses actual render position, (4) archive/reset properly frees seats, (5) no `globalAlpha` leaks from new sprite functions.

---

## Chunk 3: Work Props, Sofa Behavior, Occlusion (Build Steps 5–7)

### Task 9: Add Laptop Sprites

**Files:**
- Modify: `client/canvas/sprites.ts`

- [ ] **Step 1: Add laptop drawing functions**

```typescript
/** Laptop sprite for table/round seats — drawn on table surface */
export function drawLaptop(ctx: CanvasRenderingContext2D, x: number, y: number, screenColor: string) {
  // Base (8×5)
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 8, 5);
  // Screen (6×3)
  ctx.fillStyle = screenColor;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(x + 1, y + 1, 6, 3);
  ctx.globalAlpha = 1;
  // Hinge line
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y, 8, 1);
}

/** Smaller laptop for sofa (on agent's lap) */
export function drawLaptopOnLap(ctx: CanvasRenderingContext2D, x: number, y: number, screenColor: string) {
  // Base (7×4)
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 7, 4);
  // Screen (5×2)
  ctx.fillStyle = screenColor;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(x + 1, y + 1, 5, 2);
  ctx.globalAlpha = 1;
}
```

Note: Need to import `PALETTE` in sprites.ts. Add at the top:

```typescript
import { PALETTE } from './layout';
```

- [ ] **Step 2: Verify compilation**

Run: `npx tsc --noEmit`
Expected: No type errors

- [ ] **Step 3: Commit**

```bash
git add client/canvas/sprites.ts
git commit -m "feat(sprites): add laptop and laptop-on-lap sprites"
```

### Task 10: Render Laptop Props for Seated Agents

**Files:**
- Modify: `client/canvas/renderer.ts`

- [ ] **Step 1: Import laptop drawing functions**

```typescript
import { drawAgent, drawSpeechBubble, drawParentLink, getColors, getSubAgentColors, drawLaptop, drawLaptopOnLap } from './sprites';
```

- [ ] **Step 2: Add laptop rendering in sub-agent drawable section**

After drawing the sub-agent sprite, conditionally draw a laptop based on seat type:

```typescript
        // Laptop prop based on seat type
        const seat = getSeatForAgent(agent.id);
        if (seat) {
          const screenColor = getColors(agent.identity).screen;
          if (seat.type === 'table' || seat.type === 'round') {
            // Laptop on table surface
            const laptopX = subPos.x + (renderPos.facing === 'south' ? -2 : 2);
            const laptopY = renderPos.facing === 'south' ? subPos.y + 12 : subPos.y - 6;
            drawables.push({
              sortY: laptopY,
              layer: LAYER.DEFAULT,
              draw: (c) => {
                c.save();
                c.globalAlpha = transAlpha;
                drawLaptop(c, laptopX, laptopY, screenColor);
                c.restore();
              },
            });
          } else if (seat.type === 'sofa' && isWorking(agent.status)) {
            // Laptop on lap (sub-agent overflow on sofa, working)
            drawables.push({
              sortY: subPos.y + 8,
              layer: LAYER.DEFAULT,
              draw: (c) => {
                c.save();
                c.globalAlpha = transAlpha;
                drawLaptopOnLap(c, subPos.x + 1, subPos.y + 8, screenColor);
                c.restore();
              },
            });
          }
          // aux seats use the desk monitor — no extra laptop needed
        }
```

- [ ] **Step 3: Verify laptops render**

Run: `npm run dev`, run simulation
Expected: Sub-agents at shared table and round table have visible laptop sprites. Sub-agents at aux desks use the desk's monitor (no laptop). Sofa agents with working status show laptop on lap.

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderer.ts
git commit -m "feat(renderer): render laptop props for table and sofa seated agents"
```

### Task 11: Add Furniture Foreground Overlays (Occlusion)

**Files:**
- Modify: `client/canvas/renderer.ts`

- [ ] **Step 1: Import foreground overlay functions**

Add to renderer imports:

```typescript
import {
  // ... existing imports ...
  drawSharedTableFront, drawRoundTableFront, drawSofaFront,
} from './layout';
```

- [ ] **Step 2: Add foreground overlay drawables to render queue**

Add after the sub-agent drawable loop, before the sort/draw section:

```typescript
    // ── Furniture foreground overlays (occlusion) ──
    // These draw over agents seated behind furniture edges

    // Shared table front edge
    drawables.push({
      sortY: SHARED_TABLE.y + SHARED_TABLE.h,
      layer: LAYER.FOREGROUND,
      draw: (c) => drawSharedTableFront(c),
    });

    // Round table front rim
    drawables.push({
      sortY: ROUND_TABLE.cy + ROUND_TABLE.ry,
      layer: LAYER.FOREGROUND,
      draw: (c) => drawRoundTableFront(c),
    });

    // Sofa armrest fronts
    drawables.push({
      sortY: SOFA.y + SOFA.h,
      layer: LAYER.FOREGROUND,
      draw: (c) => drawSofaFront(c),
    });
```

- [ ] **Step 3: Verify occlusion**

Run: `npm run dev`, run simulation
Expected: Agents seated at the south side of shared table are partially occluded by the table's front edge. Agents in sofa seats are partially behind armrests. Round table bottom seats are occluded by the front rim.

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderer.ts
git commit -m "feat(renderer): add furniture foreground overlays for occlusion"
```

### Task 12: Visual Testing and Position Tuning

**Files:**
- Modify: `client/canvas/seats.ts` (position adjustments if needed)
- Modify: `client/canvas/layout.ts` (position adjustments if needed)

- [ ] **Step 1: Run full demo and check all 15 verification items from spec**

Run: `npm run dev`, run simulation demo

Checklist:
1. Room displays all new furniture (aux desks, shared table, round table, sofa, perpendicular shelf)
2. Primary agents spawn at their desks
3. Sub-agents distribute across aux desks, shared table, and round table (biased random)
4. Sub-agents face correct direction at each seat
5. Table/round sub-agents have visible laptops
6. Aux desk sub-agents use desk monitor
7. Idle primaries move to sofa
8. Primaries return to desk when working
9. Sub-agent overflow on sofa shows laptop when working
10. Archive frees seats
11. Multiple sub-agents fill seats across areas
12. Click any agent → detail panel works
13. No visual overlaps between furniture/agents
14. Run demo 3+ times → distribution varies
15. No agent occupies two seats, no seat has two agents

- [ ] **Step 2: Adjust positions as needed**

Fix any overlaps, off-canvas elements, or misaligned seat coordinates. The spec notes: "All pixel positions are target values, not sacred constants." Prioritize visual testing.

- [ ] **Step 3: Commit any adjustments**

```bash
git add client/canvas/seats.ts client/canvas/layout.ts client/canvas/renderer.ts client/canvas/sprites.ts
git commit -m "fix(layout): tune furniture and seat positions after visual testing"
```

### --- Codex Code Review Checkpoint 3 (Final) ---

**Scope:** Tasks 9–12 (laptop props + sofa behavior + occlusion + polish)
**Review focus:** (1) laptop sprites render at correct positions for each seat type, (2) occlusion overlays work correctly with sort order, (3) no globalAlpha leaks in new drawing code, (4) primary idle-to-sofa behavior is correct (idle only, never working on sofa), (5) overall visual quality and no performance regressions.

---

## Summary

| Task | Build Step | Description |
|------|-----------|-------------|
| 1 | Step 1 | Update primary workstation positions |
| 2 | Step 1 | Add auxiliary furniture configs |
| 3 | Step 1 | Add furniture draw functions |
| 4 | Step 1 | Integrate furniture into renderer bg cache |
| 5 | Step 2 | Create seat registry module |
| **Review 1** | | Codex reviews furniture + seats |
| 6 | Step 3 | Wire sub-agents to seat registry |
| 7 | Step 3 | Handle seat lifecycle (spawn/archive/reset) |
| 8 | Step 4 | Add north-facing sprite variant |
| **Review 2** | | Codex reviews positioning + facing |
| 9 | Step 5 | Add laptop sprites |
| 10 | Step 5 | Render laptops for seated agents |
| 11 | Step 7 | Add furniture foreground overlays |
| 12 | — | Visual testing and position tuning |
| **Review 3** | | Codex final review |
