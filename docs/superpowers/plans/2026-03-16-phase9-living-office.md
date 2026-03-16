# Phase 9: The Living Office — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add walking/pathfinding, autonomous idle life, token analytics, and particle effects to Agent Office — closing the #1 visual and operator gaps vs competitors.

**Architecture:** Movement is a client-only visual layer on top of the existing event-sourced state model. Pathfinding uses BFS on a static 30×17 collision grid derived from furniture constants. Token analytics adds a new projection on the server. Particles are a self-contained render-time effect system.

**Tech Stack:** TypeScript, Canvas 2D, Zustand, Express, Vitest

**Spec:** `docs/PHASE_9.md`

**Dependency graph:**
```
Task 1 (types)
  ├→ Task 2 (collision grid) → Task 3 (BFS) → Task 4 (movement engine) → Task 5 (movement integration) → Task 6 (Y-sort)
  │                                                                        └→ Task 7 (idle life) → Task 8 (sub-agent fidget) → Task 9 (social bubbles)
  ├→ Task 10 (token prerequisite) → Task 11 (token projection) → Task 12 (token UI)
  └→ Task 13 (particle system)
```

Tasks 10-12 and Task 13 are independent of Tasks 2-9 and can be done in parallel.

---

## Chunk 1: Foundation (Types + Collision Grid + BFS)

### Task 1: Shared Types

**Files:**
- Modify: `shared/types.ts`

- [ ] **Step 1: Add TokenUsage type and MovementDestination types**

```typescript
// Add at end of shared/types.ts

// ── Token Analytics ──

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  totalTokens?: number;
  model?: string;
}

// Add tokenUsage to CanonicalEvent (optional field)
// In the CanonicalEvent interface, add:
//   tokenUsage?: TokenUsage;
```

- [ ] **Step 2: Add `tokenUsage?: TokenUsage` to `CanonicalEvent` interface**

Add the field after `channel?: EventChannel;` in the `CanonicalEvent` interface at line 33.

- [ ] **Step 3: Run type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: Commit**

```bash
git add shared/types.ts
git commit -m "feat(9): add TokenUsage type to CanonicalEvent"
```

---

### Task 2: Collision Grid

**Files:**
- Create: `client/canvas/pathfinding.ts`
- Create: `client/canvas/__tests__/pathfinding.test.ts`

- [ ] **Step 1: Write failing tests for collision grid**

```typescript
// client/canvas/__tests__/pathfinding.test.ts
import { describe, it, expect } from 'vitest';
import { buildCollisionGrid, GRID_COLS, GRID_ROWS, isBlocked } from '../pathfinding';

describe('buildCollisionGrid', () => {
  const grid = buildCollisionGrid();

  it('has correct dimensions', () => {
    expect(grid.length).toBe(GRID_ROWS);       // 17
    expect(grid[0].length).toBe(GRID_COLS);     // 30
  });

  it('marks tiles outside floor bounds as blocked', () => {
    // Top-left corner (0,0) is above the floor — should be blocked
    expect(isBlocked(grid, 0, 0)).toBe(true);
  });

  it('marks back wall tiles as blocked', () => {
    // Back wall spans y=6..46 at x=10..474 → tiles ~(1,0)..(29,2) should be blocked
    expect(isBlocked(grid, 5, 1)).toBe(true);   // mid back-wall
  });

  it('marks desk tiles as blocked', () => {
    // Claude desk at x=60, y=82, w=48, h=20 → tile (3,5) or (4,5)
    const tx = Math.floor(60 / 16);  // 3
    const ty = Math.floor(82 / 16);  // 5
    expect(isBlocked(grid, tx, ty)).toBe(true);
  });

  it('marks sofa tiles as blocked', () => {
    // Sofa at x=32, y=210, w=36, h=14 → tile (2,13)
    const tx = Math.floor(32 / 16);   // 2
    const ty = Math.floor(210 / 16);  // 13
    expect(isBlocked(grid, tx, ty)).toBe(true);
  });

  it('marks floor tiles as walkable', () => {
    // Mid-room open area ~(10, 8) should be walkable
    expect(isBlocked(grid, 10, 8)).toBe(false);
  });

  it('marks shared table tiles as blocked', () => {
    // Shared table at x=140, y=200, w=70, h=24 → tile (8,12)
    const tx = Math.floor(140 / 16);  // 8
    const ty = Math.floor(200 / 16);  // 12
    expect(isBlocked(grid, tx, ty)).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run client/canvas/__tests__/pathfinding.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement collision grid**

```typescript
// client/canvas/pathfinding.ts
import {
  TILE_SIZE, SCENE_WIDTH, SCENE_HEIGHT, ROOM,
  WORKSTATIONS, AUX_DESKS, SHARED_TABLE, ROUND_TABLE,
  SOFA, PERPENDICULAR_SHELF, PROP_POSITIONS,
} from './layout';
import type { Facing } from './seats';

// ── Grid dimensions ──
export const GRID_COLS = Math.ceil(SCENE_WIDTH / TILE_SIZE);   // 30
export const GRID_ROWS = Math.ceil(SCENE_HEIGHT / TILE_SIZE);  // 17

// ── Collision rectangle type ──
interface CollisionRect { x: number; y: number; w: number; h: number }

// ── Authoritative collision bounds ──
// Separate from PROP_POSITIONS — padded where render size exceeds prop bounds
const COLLISION_RECTS: CollisionRect[] = [
  // Walls
  { x: ROOM.backWallX, y: ROOM.backWallY, w: ROOM.backWallW, h: ROOM.backWallH },
  { x: ROOM.leftWallX, y: ROOM.leftWallY, w: ROOM.leftWallW, h: ROOM.leftWallH },
  // Primary desks
  ...Object.values(WORKSTATIONS).map(ws => ({ x: ws.deskX, y: ws.deskY, w: ws.deskW, h: ws.deskH })),
  // Aux desks
  ...AUX_DESKS.map(d => ({ x: d.x, y: d.y, w: d.w, h: d.h })),
  // Tables
  { x: SHARED_TABLE.x, y: SHARED_TABLE.y, w: SHARED_TABLE.w, h: SHARED_TABLE.h },
  { x: ROUND_TABLE.cx - ROUND_TABLE.rx, y: ROUND_TABLE.cy - ROUND_TABLE.ry,
    w: ROUND_TABLE.rx * 2, h: ROUND_TABLE.ry * 2 },
  // Sofa + coffee table
  { x: SOFA.x, y: SOFA.y, w: SOFA.w, h: SOFA.h },
  { x: SOFA.coffeeTableX, y: SOFA.coffeeTableY, w: SOFA.coffeeTableW, h: SOFA.coffeeTableH },
  // Bookshelf
  { x: PERPENDICULAR_SHELF.x, y: PERPENDICULAR_SHELF.y, w: PERPENDICULAR_SHELF.w, h: PERPENDICULAR_SHELF.h },
  // Props (padded where needed)
  { x: PROP_POSITIONS.serverRack.x - 2, y: PROP_POSITIONS.serverRack.y,
    w: PROP_POSITIONS.serverRack.w + 4, h: PROP_POSITIONS.serverRack.h },
  { x: PROP_POSITIONS.waterCooler.x, y: PROP_POSITIONS.waterCooler.y,
    w: PROP_POSITIONS.waterCooler.w, h: PROP_POSITIONS.waterCooler.h },
  { x: PROP_POSITIONS.largePlant.x, y: PROP_POSITIONS.largePlant.y,
    w: PROP_POSITIONS.largePlant.w, h: PROP_POSITIONS.largePlant.h },
];

/** Build static collision grid. true = blocked. Computed once at startup. */
export function buildCollisionGrid(): boolean[][] {
  const grid: boolean[][] = [];
  for (let ty = 0; ty < GRID_ROWS; ty++) {
    grid[ty] = [];
    for (let tx = 0; tx < GRID_COLS; tx++) {
      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;
      // Outside floor bounds = blocked
      if (px < ROOM.floorX || px + TILE_SIZE > ROOM.floorX + ROOM.floorW ||
          py < ROOM.floorY || py + TILE_SIZE > ROOM.floorY + ROOM.floorH) {
        grid[ty][tx] = true;
        continue;
      }
      // Check collision rects
      let blocked = false;
      for (const rect of COLLISION_RECTS) {
        if (px + TILE_SIZE > rect.x && px < rect.x + rect.w &&
            py + TILE_SIZE > rect.y && py < rect.y + rect.h) {
          blocked = true;
          break;
        }
      }
      grid[ty][tx] = blocked;
    }
  }
  return grid;
}

/** Check if a tile is blocked (out-of-bounds = blocked) */
export function isBlocked(grid: boolean[][], tx: number, ty: number): boolean {
  if (tx < 0 || tx >= GRID_COLS || ty < 0 || ty >= GRID_ROWS) return true;
  return grid[ty][tx];
}

/** Convert world pixel position to tile coordinates */
export function worldToTile(x: number, y: number): { tx: number; ty: number } {
  return { tx: Math.floor(x / TILE_SIZE), ty: Math.floor(y / TILE_SIZE) };
}

/** Convert tile coordinates to world pixel center */
export function tileToWorld(tx: number, ty: number): { x: number; y: number } {
  return { x: tx * TILE_SIZE + TILE_SIZE / 2, y: ty * TILE_SIZE + TILE_SIZE / 2 };
}

// ── Movement Destination ──

export interface MovementDestination {
  walkTargetTile: { tx: number; ty: number };
  renderAnchor: { x: number; y: number };
  facing: Facing;
}

/** Find nearest walkable tile adjacent to a world position */
export function findNearestWalkable(
  grid: boolean[][], worldX: number, worldY: number,
): { tx: number; ty: number } | null {
  const center = worldToTile(worldX, worldY);
  // If center is walkable, use it
  if (!isBlocked(grid, center.tx, center.ty)) return center;
  // BFS outward for nearest walkable tile
  const visited = new Set<string>();
  const queue: Array<{ tx: number; ty: number }> = [center];
  visited.add(`${center.tx},${center.ty}`);
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const [dx, dy] of dirs) {
      const nx = curr.tx + dx;
      const ny = curr.ty + dy;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      visited.add(key);
      if (nx < 0 || nx >= GRID_COLS || ny < 0 || ny >= GRID_ROWS) continue;
      if (!grid[ny][nx]) return { tx: nx, ty: ny };
      queue.push({ tx: nx, ty: ny });
    }
  }
  return null;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run client/canvas/__tests__/pathfinding.test.ts`
Expected: All 6 tests PASS

- [ ] **Step 5: Run type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 6: Commit**

```bash
git add client/canvas/pathfinding.ts client/canvas/__tests__/pathfinding.test.ts
git commit -m "feat(9a): collision grid from static furniture bounds"
```

---

### Task 3: BFS Pathfinding

**Files:**
- Modify: `client/canvas/pathfinding.ts`
- Modify: `client/canvas/__tests__/pathfinding.test.ts`

- [ ] **Step 1: Write failing BFS tests**

```typescript
// Add to pathfinding.test.ts
import { bfs } from '../pathfinding';

describe('bfs', () => {
  const grid = buildCollisionGrid();

  it('finds a path between two walkable tiles', () => {
    // Mid-room tile to another mid-room tile
    const path = bfs(grid, 10, 8, 12, 8);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(0);
    // First tile is NOT the start (path is remaining waypoints)
    // Last tile should be the goal
    const last = path![path!.length - 1];
    expect(last.tx).toBe(12);
    expect(last.ty).toBe(8);
  });

  it('returns null for unreachable goal', () => {
    // Goal is a blocked tile with no adjacent walkable (outside bounds)
    const path = bfs(grid, 10, 8, 0, 0);
    expect(path).toBeNull();
  });

  it('returns empty path when start equals goal', () => {
    const path = bfs(grid, 10, 8, 10, 8);
    expect(path).not.toBeNull();
    expect(path!.length).toBe(0);
  });

  it('respects max path length cap', () => {
    // Path across entire room — should still complete within 50 tiles
    const path = bfs(grid, 2, 5, 28, 15);
    if (path) {
      expect(path.length).toBeLessThanOrEqual(50);
    }
  });

  it('path does not go through blocked tiles', () => {
    const path = bfs(grid, 5, 10, 20, 10);
    if (path) {
      for (const tile of path) {
        expect(isBlocked(grid, tile.tx, tile.ty)).toBe(false);
      }
    }
  });
});
```

- [ ] **Step 2: Run tests to verify new tests fail**

Run: `npx vitest run client/canvas/__tests__/pathfinding.test.ts`
Expected: New BFS tests FAIL (bfs not exported)

- [ ] **Step 3: Implement BFS**

Add to `client/canvas/pathfinding.ts`:

```typescript
// ── BFS Pathfinding ──

const MAX_PATH_LENGTH = 50;
const DIRS: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]];

/**
 * BFS pathfinding on collision grid.
 * Returns array of tile coordinates from start (exclusive) to goal (inclusive).
 * Returns null if goal is unreachable or blocked.
 * Returns empty array if start === goal.
 */
export function bfs(
  grid: boolean[][],
  startTx: number, startTy: number,
  goalTx: number, goalTy: number,
): Array<{ tx: number; ty: number }> | null {
  if (startTx === goalTx && startTy === goalTy) return [];
  if (isBlocked(grid, goalTx, goalTy)) return null;

  const visited = new Map<string, string | null>(); // key → parent key
  const startKey = `${startTx},${startTy}`;
  const goalKey = `${goalTx},${goalTy}`;
  visited.set(startKey, null);

  const queue: Array<{ tx: number; ty: number }> = [{ tx: startTx, ty: startTy }];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currKey = `${curr.tx},${curr.ty}`;

    for (const [dx, dy] of DIRS) {
      const nx = curr.tx + dx;
      const ny = curr.ty + dy;
      const nKey = `${nx},${ny}`;

      if (visited.has(nKey)) continue;
      if (isBlocked(grid, nx, ny)) continue;

      visited.set(nKey, currKey);

      if (nKey === goalKey) {
        // Reconstruct path
        const path: Array<{ tx: number; ty: number }> = [];
        let key: string | null = goalKey;
        while (key && key !== startKey) {
          const [tx, ty] = key.split(',').map(Number);
          path.unshift({ tx, ty });
          key = visited.get(key) ?? null;
        }
        return path.length <= MAX_PATH_LENGTH ? path : path.slice(0, MAX_PATH_LENGTH);
      }

      queue.push({ tx: nx, ty: ny });
    }
  }

  return null; // Unreachable
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run client/canvas/__tests__/pathfinding.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Run type check + full test suite**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors, all tests pass (54 existing + ~11 new)

- [ ] **Step 6: Commit**

```bash
git add client/canvas/pathfinding.ts client/canvas/__tests__/pathfinding.test.ts
git commit -m "feat(9a): BFS pathfinding on collision grid"
```

---

## Chunk 2: Movement Engine + Integration

### Task 4: Movement Engine

**Files:**
- Create: `client/canvas/movement.ts`

The movement engine manages per-agent walk state. It is client-only and ephemeral.

- [ ] **Step 1: Create movement engine**

```typescript
// client/canvas/movement.ts
import { buildCollisionGrid, bfs, worldToTile, tileToWorld, findNearestWalkable } from './pathfinding';
import type { MovementDestination } from './pathfinding';
import type { Facing } from './seats';
import {
  WORKSTATIONS, PROP_POSITIONS, SOFA, ROUND_TABLE, ROOM,
} from './layout';

// ── Movement priority ──
export const PRIORITY = {
  WORKING: 0,    // P0 — return to desk
  BLOCKED: 1,    // P1 — move to sofa
  HUDDLE: 2,     // P2 — handoff relocation
  IDLE: 3,       // P3 — idle threshold → sofa
  WANDER: 4,     // P4 — autonomous idle wander
} as const;
export type MovementPriority = typeof PRIORITY[keyof typeof PRIORITY];

// ── Per-agent movement state ──
export interface AgentMovement {
  path: Array<{ tx: number; ty: number }>;
  pathIndex: number;           // current segment: path[pathIndex-1] → path[pathIndex]
  segmentProgress: number;     // 0..1 lerp within current segment
  fromWorld: { x: number; y: number };
  priority: MovementPriority;
  renderAnchor?: { x: number; y: number };  // final seated position (may differ from walk target)
  facing: Facing;
  walkFrame: 0 | 1;
  tilesSinceFlip: number;
}

const TILES_PER_SECOND = 1000 / 300;  // ~3.33 tiles/sec at 300ms/tile

// ── Singleton state ──
let collisionGrid: boolean[][] | null = null;
const movements = new Map<string, AgentMovement>();

export function initMovement(): void {
  collisionGrid = buildCollisionGrid();
}

export function getGrid(): boolean[][] {
  if (!collisionGrid) initMovement();
  return collisionGrid!;
}

/**
 * Start an agent walking to a destination.
 * Higher-priority movements cancel lower-priority ones.
 * Returns true if walk was started, false if blocked by higher priority.
 */
export function startWalk(
  agentId: string,
  fromX: number, fromY: number,
  dest: MovementDestination,
  priority: MovementPriority,
): boolean {
  const grid = getGrid();
  const existing = movements.get(agentId);

  // Don't replace a higher-priority movement
  if (existing && existing.priority < priority) return false;

  const startTile = worldToTile(fromX, fromY);
  // If start tile is blocked, find nearest walkable
  const actualStart = findNearestWalkable(grid, fromX, fromY) ?? startTile;
  const path = bfs(grid, actualStart.tx, actualStart.ty, dest.walkTargetTile.tx, dest.walkTargetTile.ty);

  if (!path || path.length === 0) {
    // Unreachable or already there — snap to destination
    movements.delete(agentId);
    return true;
  }

  movements.set(agentId, {
    path,
    pathIndex: 0,
    segmentProgress: 0,
    fromWorld: tileToWorld(actualStart.tx, actualStart.ty),
    priority,
    renderAnchor: dest.renderAnchor,
    facing: dest.facing,
    walkFrame: 0,
    tilesSinceFlip: 0,
  });
  return true;
}

/** Cancel any active walk for an agent */
export function cancelWalk(agentId: string): void {
  movements.delete(agentId);
}

/** Cancel all active walks (session reset) */
export function cancelAllWalks(): void {
  movements.clear();
}

/** Check if an agent is currently walking */
export function isWalking(agentId: string): boolean {
  return movements.has(agentId);
}

/** Get current interpolated position for a walking agent */
export function getWalkPosition(agentId: string): { x: number; y: number; facing: Facing; walkFrame: 0 | 1 } | null {
  const mv = movements.get(agentId);
  if (!mv) return null;

  if (mv.pathIndex >= mv.path.length) {
    // Arrived — use renderAnchor if set
    const final = mv.renderAnchor ?? tileToWorld(mv.path[mv.path.length - 1].tx, mv.path[mv.path.length - 1].ty);
    return { ...final, facing: mv.facing, walkFrame: 0 };
  }

  const target = tileToWorld(mv.path[mv.pathIndex].tx, mv.path[mv.pathIndex].ty);
  const t = mv.segmentProgress;
  return {
    x: mv.fromWorld.x + (target.x - mv.fromWorld.x) * t,
    y: mv.fromWorld.y + (target.y - mv.fromWorld.y) * t,
    facing: mv.facing,
    walkFrame: mv.walkFrame,
  };
}

/**
 * Advance all active walks by deltaMs.
 * Returns list of agentIds that finished walking this tick.
 */
export function tickMovement(deltaMs: number): string[] {
  const finished: string[] = [];
  const tileProgress = (deltaMs / 1000) * TILES_PER_SECOND;

  for (const [agentId, mv] of movements) {
    if (mv.pathIndex >= mv.path.length) {
      finished.push(agentId);
      continue;
    }

    mv.segmentProgress += tileProgress;

    while (mv.segmentProgress >= 1 && mv.pathIndex < mv.path.length) {
      mv.segmentProgress -= 1;
      mv.fromWorld = tileToWorld(mv.path[mv.pathIndex].tx, mv.path[mv.pathIndex].ty);
      mv.pathIndex++;
      mv.tilesSinceFlip++;
      if (mv.tilesSinceFlip >= 2) {
        mv.walkFrame = mv.walkFrame === 0 ? 1 : 0;
        mv.tilesSinceFlip = 0;
      }
    }

    if (mv.pathIndex >= mv.path.length) {
      mv.segmentProgress = 0;
      finished.push(agentId);
    }
  }

  // Clean up finished walks
  for (const id of finished) {
    movements.delete(id);
  }

  return finished;
}

// ── POI definitions for idle wandering ──

export interface POI {
  name: string;
  worldX: number;
  worldY: number;
}

// Pre-compute POI stand-near positions at init time
let pois: MovementDestination[] = [];

export function getPOIs(): MovementDestination[] {
  if (pois.length > 0) return pois;
  const grid = getGrid();

  const rawPOIs: Array<{ x: number; y: number; facing: Facing }> = [
    { x: PROP_POSITIONS.waterCooler.x + 6, y: PROP_POSITIONS.waterCooler.y + 20, facing: 'north' },
    { x: PROP_POSITIONS.bookshelf.x + 16, y: PROP_POSITIONS.bookshelf.y + 20, facing: 'north' },
    { x: PROP_POSITIONS.serverRack.x + 9, y: PROP_POSITIONS.serverRack.y + 36, facing: 'north' },
    { x: SOFA.coffeeTableX + 12, y: SOFA.coffeeTableY + 14, facing: 'north' },
    { x: ROUND_TABLE.cx, y: ROUND_TABLE.cy + ROUND_TABLE.ry + 8, facing: 'north' },
    { x: ROOM.backWallX + ROOM.backWallW / 2, y: ROOM.floorY + 8, facing: 'north' },
  ];

  pois = rawPOIs.map(poi => {
    const walkTarget = findNearestWalkable(grid, poi.x, poi.y);
    return {
      walkTargetTile: walkTarget ?? worldToTile(poi.x, poi.y),
      renderAnchor: { x: poi.x, y: poi.y },
      facing: poi.facing,
    };
  });

  return pois;
}

/** Build a MovementDestination for a primary agent's desk */
export function getDeskDestination(agentId: string): MovementDestination | null {
  const ws = WORKSTATIONS[agentId];
  if (!ws) return null;
  const grid = getGrid();
  const walkTarget = findNearestWalkable(grid, ws.agentX, ws.agentY);
  if (!walkTarget) return null;
  return {
    walkTargetTile: walkTarget,
    renderAnchor: { x: ws.agentX, y: ws.agentY },
    facing: 'south',
  };
}

/** Build a MovementDestination for a sofa seat */
export function getSofaDestination(seatX: number, seatY: number): MovementDestination {
  const grid = getGrid();
  const walkTarget = findNearestWalkable(grid, seatX, seatY)
    ?? worldToTile(seatX, seatY);
  return {
    walkTargetTile: walkTarget,
    renderAnchor: { x: seatX, y: seatY },
    facing: 'south',
  };
}

/** Build a MovementDestination for a shared table / round table seat */
export function getTableSeatDestination(seatX: number, seatY: number, facing: Facing): MovementDestination {
  const grid = getGrid();
  const walkTarget = findNearestWalkable(grid, seatX, seatY)
    ?? worldToTile(seatX, seatY);
  return {
    walkTargetTile: walkTarget,
    renderAnchor: { x: seatX, y: seatY },
    facing,
  };
}

/** Room entry point for primary agent spawn */
export function getEntryPoint(): { x: number; y: number } {
  return { x: ROOM.floorX + ROOM.floorW / 2, y: ROOM.floorY + ROOM.floorH - 8 };
}
```

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add client/canvas/movement.ts
git commit -m "feat(9a): movement engine with priority system, POI, and destinations"
```

---

### Task 5: Movement Integration with Store + Seats

**Files:**
- Modify: `client/canvas/seats.ts`
- Modify: `client/store/state.ts`
- Modify: `client/canvas/animation.ts`

This is the largest task — it wires walking into the existing seat reconciliation and store batch processing.

- [ ] **Step 1: Update `getAgentRenderPosition` to check walk state**

In `client/canvas/seats.ts`, modify `getAgentRenderPosition()` (line ~222) to return interpolated position during walks:

```typescript
// Add import at top of seats.ts
import { isWalking, getWalkPosition } from './movement';

// Replace the getAgentRenderPosition function body:
export function getAgentRenderPosition(
  agentId: string,
  _agentKind: 'primary' | 'sub',
  _agentStatus: AgentStatus,
): AgentRenderPosition {
  // Walking agent — return interpolated position
  const walkPos = getWalkPosition(agentId);
  if (walkPos) {
    return { x: walkPos.x, y: walkPos.y, facing: walkPos.facing, seatType: 'desk' };
  }

  // Seated agent — existing logic unchanged
  const seat = getSeatForAgent(agentId);
  if (seat) {
    return { x: seat.x, y: seat.y, facing: seat.facing, seatType: seat.type };
  }

  const ws = WORKSTATIONS[agentId];
  if (ws) {
    return { x: ws.agentX, y: ws.agentY, facing: 'south', seatType: 'desk' };
  }

  return { x: 100, y: 100, facing: 'south', seatType: 'desk' };
}
```

- [ ] **Step 2: Add walk triggering to store batch processor**

In `client/store/state.ts`, import movement functions and trigger walks when seat reconciliation occurs.

Add imports at top:
```typescript
import {
  initMovement, startWalk, cancelAllWalks, tickMovement,
  getDeskDestination, getSofaDestination, getTableSeatDestination,
  PRIORITY,
} from '../canvas/movement';
```

In the `applyEvent` batch processor, after `reconcileIdlePrimary()` calls, add walk triggers. This requires modifying the seat reconciliation to emit walk targets instead of instant position changes.

Key changes:
- When `reconcileIdlePrimary` assigns a sofa seat → `startWalk(agentId, currentPos, sofaDest, PRIORITY.IDLE)`
- When `reconcileIdlePrimary` releases sofa seat (working) → `startWalk(agentId, currentPos, deskDest, PRIORITY.WORKING)`
- When `reconcileHuddle` assigns table seat → `startWalk(agentId, currentPos, tableDest, PRIORITY.HUDDLE)`
- On `setFullState` → `cancelAllWalks()`

- [ ] **Step 3: Wire animation clock to tick movement**

In `client/canvas/animation.ts`, the `AnimationClock.tick()` method drives the render loop. The movement tick should be driven from the render callback in `OfficeCanvas.tsx`, not from the animation clock directly (to keep movement and rendering in sync).

Add to the render function in `OfficeCanvas.tsx` (or wherever the animation callback fires):
```typescript
// In the animation callback, before rendering:
const finishedWalks = tickMovement(elapsed);
// finishedWalks contains agentIds that just arrived — no action needed
// (seat assignment already reflects their destination)
```

- [ ] **Step 4: Run type check + existing tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 type errors, all existing tests still pass

- [ ] **Step 5: Commit**

```bash
git add client/canvas/seats.ts client/store/state.ts client/canvas/movement.ts
git commit -m "feat(9a): wire movement engine into seat reconciliation and store"
```

---

### Task 6: Y-Sort + Walking Bob in Renderer

**Files:**
- Modify: `client/canvas/renderer.ts`
- Modify: `client/canvas/sprites.ts`

- [ ] **Step 1: Add walkFrame bob to sprite drawing**

In `client/canvas/sprites.ts`, modify `drawAgent()` to accept an optional `walkFrame` parameter and offset Y by -1 when walkFrame is 1:

```typescript
// Add walkBob parameter to drawAgent signature
export function drawAgent(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  colors: SpriteColors,
  status: string,
  facing: 'north' | 'south',
  frame: number,
  scale: number = 1,
  walkBob: number = 0,  // 0 or -1
) {
  // Apply walk bob to the y position
  const drawY = y + walkBob;
  // ... rest of existing drawAgent using drawY instead of y
```

- [ ] **Step 2: Update renderer to pass walk state and use interpolated sortY**

In `client/canvas/renderer.ts`, when adding agent drawables to the queue, use the interpolated Y position for `sortY`:

```typescript
// In the agent drawing section of renderScene():
// The existing getAgentRenderPosition already returns interpolated position
// during walks (from Task 5), so sortY will naturally update.
// Just need to pass walkFrame to drawAgent:

import { getWalkPosition } from './movement';

// When building agent drawable:
const walkPos = getWalkPosition(agentId);
const walkBob = walkPos?.walkFrame === 1 ? -1 : 0;
// Pass walkBob to drawAgent call
```

- [ ] **Step 3: Run type check + full tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All pass

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderer.ts client/canvas/sprites.ts
git commit -m "feat(9a): walking animation bob + Y-sort depth during movement"
```

---

## Chunk 3: Autonomous Idle Life

### Task 7: Primary Agent Idle Wander System

**Files:**
- Create: `client/canvas/idleLife.ts`

- [ ] **Step 1: Create idle life manager**

```typescript
// client/canvas/idleLife.ts
import { isWalking, startWalk, getPOIs, getSofaDestination, getDeskDestination, PRIORITY } from './movement';
import type { MovementDestination } from './pathfinding';
import { getSeatForAgent } from './seats';
import type { AgentStatus } from '@shared/types';

// ── Per-agent idle wander state ──
interface IdleWanderState {
  stage: 'at_sofa' | 'walking_to_poi' | 'at_poi' | 'walking_to_sofa';
  dwellUntil: number;     // timestamp when current dwell expires
  lastPOIIndex: number;   // avoid visiting same POI twice in a row
}

const wanderStates = new Map<string, IdleWanderState>();

const SOFA_DWELL_MIN = 30_000;   // 30s
const SOFA_DWELL_MAX = 90_000;   // 90s
const POI_DWELL_MIN = 15_000;    // 15s
const POI_DWELL_MAX = 45_000;    // 45s

function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Called every animation tick for each primary agent.
 * Manages the two-stage idle behavior system.
 */
export function tickIdleLife(
  agentId: string,
  status: AgentStatus,
  now: number,
): void {
  // Only primary agents that are idle participate
  if (status !== 'idle') {
    // Agent became active — reset wander state
    wanderStates.delete(agentId);
    return;
  }

  // Check if agent is on sofa (Stage 1 complete)
  const seat = getSeatForAgent(agentId);
  if (!seat || seat.type !== 'sofa') {
    // Not on sofa yet — Stage 1 not complete, idle life doesn't start
    wanderStates.delete(agentId);
    return;
  }

  // Don't start wander if already walking for a higher-priority reason
  if (isWalking(agentId)) return;

  let state = wanderStates.get(agentId);

  if (!state) {
    // Initialize: just arrived at sofa, start dwell timer
    state = {
      stage: 'at_sofa',
      dwellUntil: now + randomRange(SOFA_DWELL_MIN, SOFA_DWELL_MAX),
      lastPOIIndex: -1,
    };
    wanderStates.set(agentId, state);
    return;
  }

  if (state.stage === 'at_sofa' && now >= state.dwellUntil) {
    // Sofa dwell expired → pick a random POI and walk there
    const pois = getPOIs();
    if (pois.length === 0) return;

    let poiIndex: number;
    do {
      poiIndex = Math.floor(Math.random() * pois.length);
    } while (poiIndex === state.lastPOIIndex && pois.length > 1);

    const poi = pois[poiIndex];
    const started = startWalk(agentId, seat.x, seat.y, poi, PRIORITY.WANDER);
    if (started) {
      state.stage = 'walking_to_poi';
      state.lastPOIIndex = poiIndex;
    }
    return;
  }

  if (state.stage === 'walking_to_poi' && !isWalking(agentId)) {
    // Arrived at POI — start dwell
    state.stage = 'at_poi';
    state.dwellUntil = now + randomRange(POI_DWELL_MIN, POI_DWELL_MAX);
    return;
  }

  if (state.stage === 'at_poi' && now >= state.dwellUntil) {
    // POI dwell expired → pick next POI or return to sofa
    const returnToSofa = Math.random() < 0.3; // 30% chance to return
    if (returnToSofa && seat) {
      const sofaDest = getSofaDestination(seat.x, seat.y);
      startWalk(agentId, seat.x, seat.y, sofaDest, PRIORITY.WANDER);
      state.stage = 'walking_to_sofa';
    } else {
      // Pick another POI
      const pois = getPOIs();
      let poiIndex: number;
      do {
        poiIndex = Math.floor(Math.random() * pois.length);
      } while (poiIndex === state.lastPOIIndex && pois.length > 1);

      const poi = pois[poiIndex];
      // Use current POI render anchor as start position
      const currentPOI = pois[state.lastPOIIndex];
      const startPos = currentPOI?.renderAnchor ?? { x: seat.x, y: seat.y };
      startWalk(agentId, startPos.x, startPos.y, poi, PRIORITY.WANDER);
      state.stage = 'walking_to_poi';
      state.lastPOIIndex = poiIndex;
    }
    return;
  }

  if (state.stage === 'walking_to_sofa' && !isWalking(agentId)) {
    // Back at sofa — restart dwell cycle
    state.stage = 'at_sofa';
    state.dwellUntil = now + randomRange(SOFA_DWELL_MIN, SOFA_DWELL_MAX);
    return;
  }
}

/** Reset all idle wander state (session reset) */
export function resetIdleLife(): void {
  wanderStates.clear();
}
```

- [ ] **Step 2: Wire into render loop**

In the animation tick (where `tickMovement` is called), also call `tickIdleLife` for each primary agent:

```typescript
// After tickMovement(elapsed):
const agents = store.getState().agents.active;
const now = Date.now();
for (const agent of Object.values(agents)) {
  if (agent.kind === 'primary') {
    tickIdleLife(agent.id, agent.status, now);
  }
}
```

- [ ] **Step 3: Run type check + tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All pass

- [ ] **Step 4: Commit**

```bash
git add client/canvas/idleLife.ts
git commit -m "feat(9b): primary agent autonomous idle wander system"
```

---

### Task 8: Sub-Agent Micro-Fidget

**Files:**
- Modify: `client/canvas/seats.ts`

- [ ] **Step 1: Add fidget offset to sub-agent position**

In `getAgentRenderPosition()`, for sub-agents that are idle, add a small ±1-2px offset that changes slowly:

```typescript
// In getAgentRenderPosition, for sub-agents at a seat:
if (seat && _agentKind === 'sub' && _agentStatus === 'idle') {
  // Micro-fidget: deterministic per agentId, slow oscillation
  const hash = agentId.charCodeAt(agentId.length - 1) || 0;
  const fidgetX = Math.sin(Date.now() / 2000 + hash) * 1.5;
  const fidgetY = Math.cos(Date.now() / 3000 + hash) * 1;
  return {
    x: seat.x + Math.round(fidgetX),
    y: seat.y + Math.round(fidgetY),
    facing: seat.facing,
    seatType: seat.type,
  };
}
```

- [ ] **Step 2: Run type check + tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All pass

- [ ] **Step 3: Commit**

```bash
git add client/canvas/seats.ts
git commit -m "feat(9b): sub-agent micro-fidget idle animation"
```

---

### Task 9: Social Proximity Bubbles

**Files:**
- Modify: `client/canvas/renderer.ts`

- [ ] **Step 1: Add proximity detection and chat bubble rendering**

In the renderer, after drawing agents, check if two idle primary agents are within 3 tiles of each other and show a "..." chat bubble:

```typescript
// Add to renderScene, after agent drawing section:
// Social proximity — show "..." when two idle primaries are near each other
const idlePrimaries = Object.values(state.agents.active)
  .filter(a => a.kind === 'primary' && a.status === 'idle');

for (let i = 0; i < idlePrimaries.length; i++) {
  for (let j = i + 1; j < idlePrimaries.length; j++) {
    const posA = getAgentRenderPosition(idlePrimaries[i].id, 'primary', 'idle');
    const posB = getAgentRenderPosition(idlePrimaries[j].id, 'primary', 'idle');
    const dist = Math.abs(posA.x - posB.x) + Math.abs(posA.y - posB.y);
    if (dist < 3 * TILE_SIZE) {
      // Draw small "..." bubble on both agents (reuse existing speech bubble style)
      // Only if neither has an active speech bubble already
      // Use a time-based gate to show for 3-5s, then hide for 30s
      const cycleMs = 35_000; // 35s total cycle
      const showMs = 4_000;   // show for 4s
      const phase = (Date.now() % cycleMs);
      if (phase < showMs) {
        drawSpeechBubble(ctx, posA.x, posA.y - 16, '...', 3);
        drawSpeechBubble(ctx, posB.x, posB.y - 16, '...', 3);
      }
    }
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add client/canvas/renderer.ts
git commit -m "feat(9b): social proximity chat bubbles for idle primaries"
```

---

## Chunk 4: Token Analytics

### Task 10: Token Payload Prerequisite — Capture Real Payloads

**Files:**
- Modify: `scripts/office-hook.sh` (temporary logging)

- [ ] **Step 1: Add temporary payload logging to hook script**

Add a line to `office-hook.sh` to capture raw payloads:

```bash
# Add near the top of the POST section:
echo "$PAYLOAD" >> /tmp/agent-office-hook-payloads.jsonl
```

- [ ] **Step 2: Run a live Claude Code session and capture payloads**

Perform a few tool uses (Read, Write, Bash) in Claude Code while Agent Office is running.

- [ ] **Step 3: Inspect captured payloads**

Run: `cat /tmp/agent-office-hook-payloads.jsonl | python3 -m json.tool | head -100`

Look for: `usage`, `input_tokens`, `output_tokens`, `total_tokens`, `model` fields.

- [ ] **Step 4: Update fixtures with real payload shape**

Update `server/normalizers/__tests__/fixtures/post-tool-use.json` with the actual payload structure discovered.

- [ ] **Step 5: Remove temporary logging from hook script**

Remove the `echo "$PAYLOAD"` line added in Step 1.

- [ ] **Step 6: Commit**

```bash
git add server/normalizers/__tests__/fixtures/post-tool-use.json scripts/office-hook.sh
git commit -m "feat(9c): update hook fixtures with real payload shape for token data"
```

---

### Task 11: Token Projection

**Files:**
- Create: `server/projections/token.ts`
- Create: `server/projections/__tests__/token.test.ts`
- Modify: `server/projections/engine.ts`
- Modify: `server/normalizers/claude.ts`
- Modify: `server/routes/api.ts`

Note: The exact implementation of this task depends on the payload shape discovered in Task 10. The structure below assumes token data IS available in hook payloads. If it is NOT, this task simplifies to a stub projection that always returns empty data.

- [ ] **Step 1: Write failing token projection tests**

```typescript
// server/projections/__tests__/token.test.ts
import { describe, it, expect } from 'vitest';
import { TokenProjectionHandler } from '../token';

describe('TokenProjectionHandler', () => {
  it('accumulates tokens per agent', () => {
    const handler = new TokenProjectionHandler();
    handler.apply({
      eventId: '1', type: 'agent.status_changed', timestamp: 1, ingestedAt: 1,
      source: 'claude', schemaVersion: 1,
      payload: { id: 'claude', status: 'typing' },
      tokenUsage: { inputTokens: 100, outputTokens: 50 },
    });
    handler.apply({
      eventId: '2', type: 'agent.status_changed', timestamp: 2, ingestedAt: 2,
      source: 'claude', schemaVersion: 1,
      payload: { id: 'claude', status: 'reading' },
      tokenUsage: { inputTokens: 200, outputTokens: 100 },
    });

    const state = handler.getState();
    expect(state.byAgent.claude).toEqual({ input: 300, output: 150, total: 450 });
    expect(state.sessionTotal).toEqual({ input: 300, output: 150, total: 450 });
  });

  it('handles events without token data gracefully', () => {
    const handler = new TokenProjectionHandler();
    handler.apply({
      eventId: '1', type: 'agent.status_changed', timestamp: 1, ingestedAt: 1,
      source: 'claude', schemaVersion: 1,
      payload: { id: 'claude', status: 'typing' },
      // no tokenUsage field
    });

    const state = handler.getState();
    expect(state.byAgent.claude).toBeUndefined();
    expect(state.sessionTotal).toEqual({ input: 0, output: 0, total: 0 });
  });

  it('separates tokens by agent', () => {
    const handler = new TokenProjectionHandler();
    handler.apply({
      eventId: '1', type: 'agent.status_changed', timestamp: 1, ingestedAt: 1,
      source: 'claude', schemaVersion: 1,
      payload: { id: 'claude', status: 'typing' },
      tokenUsage: { inputTokens: 100, outputTokens: 50 },
    });
    handler.apply({
      eventId: '2', type: 'agent.status_changed', timestamp: 2, ingestedAt: 2,
      source: 'codex', schemaVersion: 1,
      payload: { id: 'codex', status: 'typing' },
      tokenUsage: { inputTokens: 200, outputTokens: 75 },
    });

    const state = handler.getState();
    expect(state.byAgent.claude).toEqual({ input: 100, output: 50, total: 150 });
    expect(state.byAgent.codex).toEqual({ input: 200, output: 75, total: 275 });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run server/projections/__tests__/token.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement TokenProjectionHandler**

```typescript
// server/projections/token.ts
import type { CanonicalEvent } from '../../shared/types.js';

export interface TokenTotals {
  input: number;
  output: number;
  total: number;
}

export interface TokenState {
  byAgent: Record<string, TokenTotals>;
  sessionTotal: TokenTotals;
}

export class TokenProjectionHandler {
  private state: TokenState = {
    byAgent: {},
    sessionTotal: { input: 0, output: 0, total: 0 },
  };

  apply(event: CanonicalEvent): boolean {
    if (!event.tokenUsage) return false;

    const { inputTokens = 0, outputTokens = 0 } = event.tokenUsage;
    if (inputTokens === 0 && outputTokens === 0) return false;

    const agentId = (event.payload?.id as string) ?? event.source;

    if (!this.state.byAgent[agentId]) {
      this.state.byAgent[agentId] = { input: 0, output: 0, total: 0 };
    }

    this.state.byAgent[agentId].input += inputTokens;
    this.state.byAgent[agentId].output += outputTokens;
    this.state.byAgent[agentId].total += inputTokens + outputTokens;

    this.state.sessionTotal.input += inputTokens;
    this.state.sessionTotal.output += outputTokens;
    this.state.sessionTotal.total += inputTokens + outputTokens;

    return true;
  }

  getState(): TokenState {
    return this.state;
  }

  reset(): void {
    this.state = { byAgent: {}, sessionTotal: { input: 0, output: 0, total: 0 } };
  }
}
```

- [ ] **Step 4: Run token tests**

Run: `npx vitest run server/projections/__tests__/token.test.ts`
Expected: All PASS

- [ ] **Step 5: Register in ProjectionEngine and add API route**

In `server/projections/engine.ts`, add:
```typescript
import { TokenProjectionHandler } from './token.js';
// Add to class:
readonly tokens = new TokenProjectionHandler();
// In apply(): this.tokens.apply(event);
// In getFullState(): tokens: this.tokens.getState(),
// In reset(): this.tokens.reset();
```

In `server/routes/api.ts`, add a `/api/tokens` endpoint that returns `engine.tokens.getState()`.

- [ ] **Step 6: Extract token data in Claude normalizer (if available)**

In `server/normalizers/claude.ts`, if the real payload contains token fields (discovered in Task 10), extract them:

```typescript
// In the PostToolUse handler, after creating the event:
// If payload contains usage data, attach it
const usage = payload.usage as Record<string, unknown> | undefined;
if (usage) {
  event.tokenUsage = {
    inputTokens: (usage.input_tokens as number) ?? undefined,
    outputTokens: (usage.output_tokens as number) ?? undefined,
    model: (usage.model as string) ?? undefined,
  };
}
```

- [ ] **Step 7: Run full test suite**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All tests pass

- [ ] **Step 8: Commit**

```bash
git add server/projections/token.ts server/projections/__tests__/token.test.ts \
  server/projections/engine.ts server/normalizers/claude.ts server/routes/api.ts
git commit -m "feat(9c): token projection with per-agent accumulation and API"
```

---

### Task 12: Token Analytics UI

**Files:**
- Modify: `client/components/TopBar.tsx`
- Modify: `client/components/AgentDetail.tsx`
- Modify: `client/store/state.ts`

- [ ] **Step 1: Add token state to store**

Fetch token data from `/api/tokens` on interval (every 5s) or include in WebSocket broadcasts.

- [ ] **Step 2: Add session cost to TopBar**

Display next to session timer: `Session: 12m | $2.34` or `Session: 12m | —` if no data.

- [ ] **Step 3: Add token section to AgentDetail**

Show Input/Output/Cost when agent is selected and data exists.

- [ ] **Step 4: Run type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 5: Commit**

```bash
git add client/components/TopBar.tsx client/components/AgentDetail.tsx client/store/state.ts
git commit -m "feat(9c): token cost display in TopBar and AgentDetail"
```

---

## Chunk 5: Particle Polish

### Task 13: Particle Effects System

**Files:**
- Create: `client/canvas/particles.ts`
- Modify: `client/canvas/renderer.ts`

- [ ] **Step 1: Create particle system**

```typescript
// client/canvas/particles.ts

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  alpha: number;
  color: string;
}

interface ParticleEffect {
  particles: Particle[];
  startTime: number;
  duration: number;
}

const MAX_CONCURRENT_EFFECTS = 3;
const activeEffects: ParticleEffect[] = [];

/** Spawn burst: 8-12 pixels burst outward */
export function emitSpawnBurst(x: number, y: number, color: string): void {
  if (activeEffects.length >= MAX_CONCURRENT_EFFECTS) return;
  const count = 8 + Math.floor(Math.random() * 5);
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
    const speed = 3 + Math.random() * 5;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      alpha: 1,
      color,
    });
  }
  activeEffects.push({ particles, startTime: Date.now(), duration: 300 });
}

/** Despawn burst: particles converge inward */
export function emitDespawnBurst(x: number, y: number, color: string): void {
  if (activeEffects.length >= MAX_CONCURRENT_EFFECTS) return;
  const count = 8 + Math.floor(Math.random() * 5);
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    const dist = 6 + Math.random() * 4;
    particles.push({
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist,
      vx: -Math.cos(angle) * dist / 0.3,
      vy: -Math.sin(angle) * dist / 0.3,
      alpha: 1,
      color,
    });
  }
  activeEffects.push({ particles, startTime: Date.now(), duration: 300 });
}

/** Completion ring: expanding arc */
export function emitCompletionRing(x: number, y: number, color: string): void {
  if (activeEffects.length >= MAX_CONCURRENT_EFFECTS) return;
  // Ring is drawn as a special single-particle effect
  activeEffects.push({
    particles: [{ x, y, vx: 0, vy: 0, alpha: 0.6, color }],
    startTime: Date.now(),
    duration: 400,
  });
}

/** Draw all active particle effects. Call this in the render loop. */
export function drawParticles(ctx: CanvasRenderingContext2D): void {
  const now = Date.now();
  let i = activeEffects.length;
  while (i--) {
    const effect = activeEffects[i];
    const elapsed = now - effect.startTime;
    const t = Math.min(elapsed / effect.duration, 1);

    if (t >= 1) {
      activeEffects.splice(i, 1);
      continue;
    }

    // Special case: completion ring
    if (effect.particles.length === 1 && effect.particles[0].vx === 0) {
      const p = effect.particles[0];
      const radius = 4 + 8 * t;
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = p.alpha * (1 - t);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    // Normal particle burst
    ctx.save();
    for (const p of effect.particles) {
      const px = p.x + p.vx * t;
      const py = p.y + p.vy * t;
      ctx.globalAlpha = p.alpha * (1 - t);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
    }
    ctx.restore();
  }
}

/** Reset all active effects */
export function resetParticles(): void {
  activeEffects.length = 0;
}
```

- [ ] **Step 2: Wire into renderer**

In `client/canvas/renderer.ts`, call `drawParticles(ctx)` after drawing agents but before foreground overlays (so particles are behind status icons):

```typescript
import { drawParticles } from './particles';
// In renderScene, after agent drawables but before LAYER.FOREGROUND:
drawParticles(ctx);
```

- [ ] **Step 3: Trigger particles on spawn/archive/task-complete**

In `client/store/state.ts`, when `transitionAgents` are created:
- On `spawn`: call `emitSpawnBurst(agentX, agentY, agentColor)`
- On `archive` (sub-agent only): call `emitDespawnBurst(agentX, agentY, agentColor)`
- On `task.completed`: call `emitCompletionRing(agentX, agentY, agentColor)`

- [ ] **Step 4: Run type check + full tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All pass

- [ ] **Step 5: Commit**

```bash
git add client/canvas/particles.ts client/canvas/renderer.ts client/store/state.ts
git commit -m "feat(9d): particle effects — spawn burst, despawn burst, completion ring"
```

---

## Final: Verification + Cleanup

### Task 14: Full Verification

- [ ] **Step 1: Run full test suite**

Run: `npx vitest run`
Expected: All tests pass (54 existing + ~14 new)

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Visual verification with live session**

Start Agent Office, connect via `/agent-office`, and verify:
- [ ] Primary agents walk (not teleport) to sofa after 60s idle
- [ ] Primary agents walk back to desk when they start working
- [ ] Idle agents wander to POIs after dwelling on sofa
- [ ] Agents don't walk through furniture
- [ ] Sub-agents fidget but don't wander
- [ ] Spawn particles appear when agents connect
- [ ] Selected agent remains selectable during walk
- [ ] Token cost shows in TopBar (if data available) or "—"

- [ ] **Step 4: Final commit with version bump**

```bash
git add -A
git commit -m "milestone: Phase 9 — The Living Office complete"
```
