// Movement engine — client-only ephemeral walk state for agents
// Manages per-agent walk paths, priorities, interpolation, and POI destinations

import { buildCollisionGrid, bfs, worldToTile, tileToWorld, findNearestWalkable } from './pathfinding';
import type { MovementDestination } from './pathfinding';
import type { ArrivalFacing, Facing } from './facing';
import { getWalkFacing } from './facing';
import {
  WORKSTATIONS, PROP_POSITIONS, SOFA, ROUND_TABLE, ROOM, TILE_SIZE,
} from './layout';

// ── Movement priority ──
export const PRIORITY = {
  WORKING: 0,    // P0 — return to desk / spawn
  BLOCKED: 1,    // P1 — move to sofa
  HUDDLE: 2,     // P2 — handoff relocation
  IDLE: 3,       // P3 — idle threshold → sofa
  WANDER: 4,     // P4 — autonomous idle wander
} as const;
export type MovementPriority = typeof PRIORITY[keyof typeof PRIORITY];

// ── Per-agent movement state ──
export interface AgentMovement {
  path: Array<{ tx: number; ty: number }>;
  pathIndex: number;
  segmentProgress: number;
  fromWorld: { x: number; y: number };
  priority: MovementPriority;
  renderAnchor?: { x: number; y: number };
  walkFacing: Facing;
  walkFrame: 0 | 1;
  tilesSinceFlip: number;
}

const SPEED = 1000 / 300;  // ~3.33 tiles/sec at 300ms/tile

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
 */
export function startWalk(
  agentId: string,
  fromX: number, fromY: number,
  dest: MovementDestination,
  priority: MovementPriority,
): boolean {
  const grid = getGrid();
  const existing = movements.get(agentId);

  if (existing && existing.priority < priority) return false;

  const startTile = worldToTile(fromX, fromY);
  const actualStart = findNearestWalkable(grid, fromX, fromY) ?? startTile;
  const path = bfs(grid, actualStart.tx, actualStart.ty, dest.walkTargetTile.tx, dest.walkTargetTile.ty);

  if (!path || path.length === 0) {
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
    walkFacing: dest.facing,
    walkFrame: 0,
    tilesSinceFlip: 0,
  });
  return true;
}

export function cancelWalk(agentId: string): void {
  movements.delete(agentId);
}

export function cancelAllWalks(): void {
  movements.clear();
}

export function isWalking(agentId: string): boolean {
  return movements.has(agentId);
}

export function getWalkPosition(agentId: string): { x: number; y: number; facing: Facing; walkFrame: 0 | 1 } | null {
  const mv = movements.get(agentId);
  if (!mv) return null;

  if (mv.pathIndex >= mv.path.length) {
    const last = mv.path[mv.path.length - 1];
    const final = mv.renderAnchor ?? tileToWorld(last.tx, last.ty);
    return { ...final, facing: mv.walkFacing, walkFrame: 0 };
  }

  const target = tileToWorld(mv.path[mv.pathIndex].tx, mv.path[mv.pathIndex].ty);
  const t = mv.segmentProgress;
  return {
    x: mv.fromWorld.x + (target.x - mv.fromWorld.x) * t,
    y: mv.fromWorld.y + (target.y - mv.fromWorld.y) * t,
    facing: mv.walkFacing,
    walkFrame: mv.walkFrame,
  };
}

/**
 * Advance all active walks by deltaMs.
 * Returns list of agentIds that finished walking this tick.
 */
export function tickMovement(deltaMs: number): string[] {
  const finished: string[] = [];
  const tileProgress = (deltaMs / 1000) * SPEED;

  for (const [agentId, mv] of movements) {
    if (mv.pathIndex >= mv.path.length) {
      finished.push(agentId);
      continue;
    }

    mv.segmentProgress += tileProgress;

    while (mv.segmentProgress >= 1 && mv.pathIndex < mv.path.length) {
      mv.segmentProgress -= 1;
      const prevTile = mv.path[mv.pathIndex];
      mv.fromWorld = tileToWorld(prevTile.tx, prevTile.ty);
      mv.pathIndex++;
      // Compute dynamic walk facing from tile movement
      if (mv.pathIndex < mv.path.length) {
        mv.walkFacing = getWalkFacing(prevTile.tx, prevTile.ty, mv.path[mv.pathIndex].tx, mv.path[mv.pathIndex].ty);
      }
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

  for (const id of finished) {
    movements.delete(id);
  }

  return finished;
}

/** Get IDs of agents currently walking (path not yet complete) */
export function getWalkingAgentIds(): string[] {
  return Array.from(movements.keys()).filter(id => {
    const m = movements.get(id);
    return m && m.pathIndex < m.path.length;
  });
}

// ── Enriched POI definitions for idle wandering ──

export interface EnrichedPOI extends MovementDestination {
  id: string;
  dwellMin: number;
  dwellMax: number;
  facingOverride?: Facing;
  onDwellStart?: string;  // prop state action
}

let pois: EnrichedPOI[] = [];

// ── POI occupancy tracking ──
const poiOccupants = new Map<string, string>();  // poiId → agentId

export function occupyPOI(poiId: string, agentId: string): boolean {
  const current = poiOccupants.get(poiId);
  if (current && current !== agentId) return false;  // already occupied
  poiOccupants.set(poiId, agentId);
  return true;
}

export function releasePOI(agentId: string): void {
  for (const [poiId, occupant] of poiOccupants) {
    if (occupant === agentId) {
      poiOccupants.delete(poiId);
      return;
    }
  }
}

export function resetPOIOccupancy(): void {
  poiOccupants.clear();
}

export function getPOIs(): EnrichedPOI[] {
  if (pois.length > 0) return pois;
  const grid = getGrid();

  const rawPOIs: Array<{
    id: string; x: number; y: number; facing: ArrivalFacing;
    dwellMin: number; dwellMax: number; onDwellStart?: string;
  }> = [
    { id: 'water-cooler', x: PROP_POSITIONS.waterCooler.x + 6, y: PROP_POSITIONS.waterCooler.y + 24,
      facing: 'north', dwellMin: 10_000, dwellMax: 25_000 },
    { id: 'bookshelf', x: PROP_POSITIONS.bookshelf.x + 16, y: PROP_POSITIONS.bookshelf.y + 20,
      facing: 'north', dwellMin: 15_000, dwellMax: 30_000 },
    { id: 'server-rack', x: PROP_POSITIONS.serverRack.x + 9, y: PROP_POSITIONS.serverRack.y + 36,
      facing: 'north', dwellMin: 10_000, dwellMax: 20_000 },
    // Phase 10: Kitchen POIs
    { id: 'coffee-machine', x: 42, y: 46, facing: 'north',
      dwellMin: 3_000, dwellMax: 5_000, onDwellStart: 'coffee-machine' },
    { id: 'fridge', x: 60, y: 46, facing: 'north',
      dwellMin: 2_000, dwellMax: 4_000, onDwellStart: 'fridge' },
    // Phase 10: Window
    { id: 'window', x: 166, y: 46, facing: 'north',
      dwellMin: 8_000, dwellMax: 15_000 },
    // Phase 10: Reading nook
    { id: 'reading-nook', x: 390, y: 220, facing: 'south',
      dwellMin: 15_000, dwellMax: 30_000 },
    // Phase 10: TV area
    { id: 'tv-area', x: 34, y: 192, facing: 'north',
      dwellMin: 10_000, dwellMax: 20_000 },
    // Original POIs
    { id: 'coffee-table', x: SOFA.coffeeTableX + 12, y: SOFA.coffeeTableY + 14,
      facing: 'north', dwellMin: 15_000, dwellMax: 30_000 },
    { id: 'round-table', x: ROUND_TABLE.cx, y: ROUND_TABLE.cy + ROUND_TABLE.ry + 8,
      facing: 'north', dwellMin: 15_000, dwellMax: 30_000 },
  ];

  pois = rawPOIs.map(poi => {
    const walkTarget = findNearestWalkable(grid, poi.x, poi.y);
    // Render anchor = walk target tile center (not original POI coords)
    // This prevents agents snapping into walls/furniture during dwell
    const wt = walkTarget ?? worldToTile(poi.x, poi.y);
    const anchor = tileToWorld(wt.tx, wt.ty);
    return {
      id: poi.id,
      walkTargetTile: wt,
      renderAnchor: anchor,
      facing: poi.facing,
      facingOverride: poi.facing,
      dwellMin: poi.dwellMin,
      dwellMax: poi.dwellMax,
      onDwellStart: poi.onDwellStart,
    };
  });

  return pois;
}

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

export function getTableSeatDestination(seatX: number, seatY: number, facing: ArrivalFacing): MovementDestination {
  const grid = getGrid();
  const walkTarget = findNearestWalkable(grid, seatX, seatY)
    ?? worldToTile(seatX, seatY);
  return {
    walkTargetTile: walkTarget,
    renderAnchor: { x: seatX, y: seatY },
    facing,
  };
}

export function getEntryPoint(): { x: number; y: number } {
  return { x: ROOM.floorX + ROOM.floorW / 2, y: ROOM.floorY + ROOM.floorH - 8 };
}
