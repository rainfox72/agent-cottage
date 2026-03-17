// Collision grid + BFS pathfinding for agent walking
// Grid is static, computed once from furniture constants at startup

import {
  TILE_SIZE, SCENE_WIDTH, SCENE_HEIGHT, ROOM,
  WORKSTATIONS, AUX_DESKS, SHARED_TABLE, ROUND_TABLE,
  SOFA, PERPENDICULAR_SHELF, PROP_POSITIONS,
} from './layout';
import type { ArrivalFacing } from './facing';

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
  // Bookshelf (Phase 10b: moved right to x:410)
  { x: PERPENDICULAR_SHELF.x, y: PERPENDICULAR_SHELF.y, w: PERPENDICULAR_SHELF.w, h: PERPENDICULAR_SHELF.h },
  // Props (padded where needed)
  { x: PROP_POSITIONS.serverRack.x - 2, y: PROP_POSITIONS.serverRack.y,
    w: PROP_POSITIONS.serverRack.w + 4, h: PROP_POSITIONS.serverRack.h },
  { x: PROP_POSITIONS.waterCooler.x, y: PROP_POSITIONS.waterCooler.y,
    w: PROP_POSITIONS.waterCooler.w, h: PROP_POSITIONS.waterCooler.h },
  { x: PROP_POSITIONS.largePlant.x, y: PROP_POSITIONS.largePlant.y,
    w: PROP_POSITIONS.largePlant.w, h: PROP_POSITIONS.largePlant.h },
  // Bin
  { x: PROP_POSITIONS.bin.x, y: PROP_POSITIONS.bin.y,
    w: PROP_POSITIONS.bin.w, h: PROP_POSITIONS.bin.h },
  // Planter divider (Phase 10b: shifted right)
  { x: 96, y: 216, w: 16, h: 6 },
  // Phase 10b: game console
  { x: 22, y: 188, w: 24, h: 6 },
  // Phase 10: Reading nook
  { x: 380, y: 195, w: 22, h: 24 },   // wingback chair
  { x: 406, y: 205, w: 12, h: 10 },   // side table
  // Phase 10: TV (wall-mounted, but extends into walkable zone)
  { x: 22, y: 175, w: 24, h: 14 },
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

  const visited = new Map<string, string | null>();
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
        const path: Array<{ tx: number; ty: number }> = [];
        let key: string | null = goalKey;
        while (key && key !== startKey) {
          const [ptx, pty] = key.split(',').map(Number);
          path.unshift({ tx: ptx, ty: pty });
          key = visited.get(key) ?? null;
        }
        return path.length <= MAX_PATH_LENGTH ? path : path.slice(0, MAX_PATH_LENGTH);
      }

      queue.push({ tx: nx, ty: ny });
    }
  }

  return null;
}

// ── Tile coordinate type ──
export type TileCoord = { col: number; row: number };

// ── Movement Destination ──

export interface MovementDestination {
  walkTargetTile: { tx: number; ty: number };
  renderAnchor: { x: number; y: number };
  facing: ArrivalFacing;
}

/** Find nearest walkable tile adjacent to a world position */
export function findNearestWalkable(
  grid: boolean[][], worldX: number, worldY: number,
): { tx: number; ty: number } | null {
  const center = worldToTile(worldX, worldY);
  if (!isBlocked(grid, center.tx, center.ty)) return center;
  // BFS outward for nearest walkable tile
  const visited = new Set<string>();
  const queue: Array<{ tx: number; ty: number }> = [center];
  visited.add(`${center.tx},${center.ty}`);
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const [dx, dy] of DIRS) {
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
