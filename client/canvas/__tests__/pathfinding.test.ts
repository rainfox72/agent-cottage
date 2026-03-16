import { describe, it, expect } from 'vitest';
import { buildCollisionGrid, GRID_COLS, GRID_ROWS, isBlocked, bfs, findNearestWalkable } from '../pathfinding';

describe('buildCollisionGrid', () => {
  const grid = buildCollisionGrid();

  it('has correct dimensions', () => {
    expect(grid.length).toBe(GRID_ROWS);
    expect(grid[0].length).toBe(GRID_COLS);
  });

  it('marks tiles outside floor bounds as blocked', () => {
    expect(isBlocked(grid, 0, 0)).toBe(true);
  });

  it('marks back wall tiles as blocked', () => {
    expect(isBlocked(grid, 5, 1)).toBe(true);
  });

  it('marks desk tiles as blocked', () => {
    // Claude desk at x=120, y=82, w=48, h=20 (Phase 10b: shifted right)
    const tx = Math.floor(120 / 16);  // 7
    const ty = Math.floor(82 / 16);   // 5
    expect(isBlocked(grid, tx, ty)).toBe(true);
  });

  it('marks sofa tiles as blocked', () => {
    const tx = Math.floor(32 / 16);   // 2
    const ty = Math.floor(210 / 16);  // 13
    expect(isBlocked(grid, tx, ty)).toBe(true);
  });

  it('marks floor tiles as walkable', () => {
    expect(isBlocked(grid, 17, 8)).toBe(false);  // Phase 10b: tile (17,8) = open floor between desks
  });

  it('marks shared table tiles as blocked', () => {
    const tx = Math.floor(210 / 16);  // 13 (Phase 10b: shared table shifted right)
    const ty = Math.floor(200 / 16);  // 12
    expect(isBlocked(grid, tx, ty)).toBe(true);
  });
});

describe('bfs', () => {
  const grid = buildCollisionGrid();

  it('finds a path between two walkable tiles', () => {
    const path = bfs(grid, 17, 8, 14, 8);  // Phase 10b: adjusted for new layout
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(0);
    const last = path![path!.length - 1];
    expect(last.tx).toBe(14);  // Phase 10b: adjusted goal
    expect(last.ty).toBe(8);
  });

  it('returns null for unreachable blocked goal', () => {
    // (0,0) is outside floor bounds — blocked
    const path = bfs(grid, 10, 8, 0, 0);
    expect(path).toBeNull();
  });

  it('returns empty path when start equals goal', () => {
    const path = bfs(grid, 10, 8, 10, 8);
    expect(path).not.toBeNull();
    expect(path!.length).toBe(0);
  });

  it('respects max path length cap', () => {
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

describe('findNearestWalkable', () => {
  const grid = buildCollisionGrid();

  it('returns the tile itself if walkable', () => {
    const result = findNearestWalkable(grid, 160, 128);  // mid-room
    expect(result).not.toBeNull();
    expect(isBlocked(grid, result!.tx, result!.ty)).toBe(false);
  });

  it('finds adjacent walkable tile for blocked position', () => {
    // Sofa at x=32, y=210 — blocked, but adjacent tile should be walkable
    const result = findNearestWalkable(grid, 50, 213);
    expect(result).not.toBeNull();
    expect(isBlocked(grid, result!.tx, result!.ty)).toBe(false);
  });
});
