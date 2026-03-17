// Pixel cat — ambient life companion
// Walks between warm spots using BFS pathfinding with personality animations
// Self-contained movement — does NOT use movement.ts or agentAnim.ts

import type { CircadianState } from './circadian';
import { COZY_POSITIONS } from './layout/cozy';
import { bfs, worldToTile, tileToWorld, buildCollisionGrid } from './pathfinding';
import { LAYER } from './layout';

interface CatPosition {
  x: number;
  y: number;
  phases: string[];  // which circadian phases use this position
}

export const CAT_POSITIONS: CatPosition[] = [
  // Morning/afternoon: window sunbeam (on floor below window)
  { x: COZY_POSITIONS.window.x + 16, y: COZY_POSITIONS.window.y + COZY_POSITIONS.window.h + 12, phases: ['dawn', 'day'] },
  // Evening: reading nook lamp (warm spot)
  { x: COZY_POSITIONS.arcLamp.x + 8, y: COZY_POSITIONS.arcLamp.y + 24, phases: ['golden', 'evening'] },
  // Night: server rack (warm electronics)
  { x: 444, y: 50, phases: ['night'] },
];

const CAT_COLORS = {
  body: '#c87840',
  stripes: '#a06030',
  ears: '#1a1a2e',
  belly: '#d8a060',
};

interface CatState {
  x: number;
  y: number;
  targetPos: CatPosition;
  path: Array<{ tx: number; ty: number }> | null;
  pathIndex: number;
  walkTimer: number;
  walkFrame: 0 | 1;
  personality: 'idle' | 'walking' | 'stretching' | 'looking' | 'tail_flick';
  personalityTimer: number;
}

const WALK_SPEED = 500; // ms per tile (slower than agents' 300ms)

// Lazy-init collision grid (cat-private, built once)
let catGrid: boolean[][] | null = null;
function getCatGrid(): boolean[][] {
  if (!catGrid) catGrid = buildCollisionGrid();
  return catGrid;
}

let cat: CatState = {
  x: CAT_POSITIONS[0].x,
  y: CAT_POSITIONS[0].y,
  targetPos: CAT_POSITIONS[0],
  path: null,
  pathIndex: 0,
  walkTimer: 0,
  walkFrame: 0,
  personality: 'idle',
  personalityTimer: 0,
};

export function getCatTargetForPhase(phaseName: string): CatPosition {
  return CAT_POSITIONS.find(p => p.phases.includes(phaseName)) ?? CAT_POSITIONS[0];
}

export function updateCat(circadian: CircadianState): void {
  const target = getCatTargetForPhase(circadian.phaseName);
  const now = Date.now();

  // Start new walk if target changed
  if (target !== cat.targetPos) {
    cat.targetPos = target;
    // Compute BFS path from current position to target
    const grid = getCatGrid();
    const from = worldToTile(cat.x, cat.y);
    const to = worldToTile(target.x, target.y);
    const path = bfs(grid, from.tx, from.ty, to.tx, to.ty);
    if (path && path.length > 0) {
      cat.path = path;
      cat.pathIndex = 0;
      cat.walkTimer = now;
      cat.personality = 'walking';
    } else {
      // Can't pathfind — teleport (fallback)
      cat.x = target.x;
      cat.y = target.y;
      cat.path = null;
      cat.personality = 'stretching';
      cat.personalityTimer = now;
    }
  }

  // Advance along path
  if (cat.path && cat.personality === 'walking') {
    const elapsed = now - cat.walkTimer;
    if (elapsed >= WALK_SPEED) {
      cat.pathIndex++;
      cat.walkTimer = now;
      cat.walkFrame = cat.walkFrame === 0 ? 1 : 0;

      if (cat.pathIndex >= cat.path.length) {
        // Arrived — snap to target and stretch
        cat.x = cat.targetPos.x;
        cat.y = cat.targetPos.y;
        cat.path = null;
        cat.personality = 'stretching';
        cat.personalityTimer = now;
      } else {
        // Move to next tile
        const tile = cat.path[cat.pathIndex];
        const world = tileToWorld(tile.tx, tile.ty);
        cat.x = world.x;
        cat.y = world.y;

        // 20% chance to pause and look
        if (Math.random() < 0.2 && cat.pathIndex < cat.path.length - 1) {
          cat.personality = 'looking';
          cat.personalityTimer = now;
        }
      }
    }
  }

  // Handle personality timers
  if (cat.personality === 'stretching' && now - cat.personalityTimer > 800) {
    cat.personality = 'idle';
  }
  if (cat.personality === 'looking' && now - cat.personalityTimer > 1000) {
    cat.personality = 'walking';
    cat.walkTimer = now; // reset walk timer so next step is immediate
  }
  if (cat.personality === 'tail_flick' && now - cat.personalityTimer > 400) {
    cat.personality = 'idle';
  }
}

export function drawCat(ctx: CanvasRenderingContext2D, frame: number): void {
  const { x, y } = cat;

  // Breathing animation for idle/stretching
  let breathOffset = 0;
  if (cat.personality === 'idle' || cat.personality === 'tail_flick') {
    breathOffset = Math.sin(frame * 0.05) > 0.5 ? -1 : 0;
  }

  // Stretch animation — +1px height
  let stretchDy = 0;
  if (cat.personality === 'stretching') {
    stretchDy = -1;
  }

  const drawY = y + breathOffset + stretchDy;

  ctx.save();

  // Body (7x5 sleeping cat, curled) — or walking variant
  if (cat.personality === 'walking') {
    // Walking cat — slightly different pose with leg movement
    ctx.fillStyle = CAT_COLORS.body;
    ctx.fillRect(x + 1, drawY + 1, 5, 3);
    ctx.fillRect(x, drawY + 2, 7, 2);

    // Head
    ctx.fillRect(x, drawY + 1, 2, 2);

    // Ears
    ctx.fillStyle = CAT_COLORS.ears;
    ctx.fillRect(x, drawY, 1, 1);
    ctx.fillRect(x + 1, drawY, 1, 1);

    // Walking legs — 2-frame alternation
    ctx.fillStyle = CAT_COLORS.stripes;
    if (cat.walkFrame === 0) {
      ctx.fillRect(x + 1, drawY + 4, 1, 1);
      ctx.fillRect(x + 5, drawY + 4, 1, 1);
    } else {
      ctx.fillRect(x + 2, drawY + 4, 1, 1);
      ctx.fillRect(x + 4, drawY + 4, 1, 1);
    }

    // Tail up while walking
    ctx.fillStyle = CAT_COLORS.body;
    ctx.fillRect(x + 6, drawY + 1, 1, 1);
    ctx.fillStyle = CAT_COLORS.stripes;
    ctx.fillRect(x + 6, drawY, 1, 1);
  } else {
    // Sleeping/idle cat — original curled pose
    ctx.fillStyle = CAT_COLORS.body;
    ctx.fillRect(x + 1, drawY + 1, 5, 3);
    ctx.fillRect(x, drawY + 2, 7, 2);

    // Head
    ctx.fillRect(x, drawY + 1, 2, 2);

    // Ears
    ctx.fillStyle = CAT_COLORS.ears;
    ctx.fillRect(x, drawY, 1, 1);
    ctx.fillRect(x + 1, drawY, 1, 1);

    // Tail (wrapping around)
    ctx.fillStyle = CAT_COLORS.body;
    ctx.fillRect(x + 5, drawY + 3, 2, 1);
    // Tail flick — shift tip 1px
    if (cat.personality === 'tail_flick') {
      ctx.fillStyle = CAT_COLORS.stripes;
      ctx.fillRect(x + 7, drawY + 3, 1, 1);
    } else {
      ctx.fillStyle = CAT_COLORS.stripes;
      ctx.fillRect(x + 6, drawY + 3, 1, 1);
    }

    // Stripes
    ctx.fillStyle = CAT_COLORS.stripes;
    ctx.fillRect(x + 2, drawY + 1, 1, 1);
    ctx.fillRect(x + 4, drawY + 1, 1, 1);

    // Belly highlight
    ctx.fillStyle = CAT_COLORS.belly;
    ctx.fillRect(x + 2, drawY + 3, 2, 1);
  }

  ctx.restore();

  // Trigger random tail flick when idle
  if (cat.personality === 'idle' && frame % 120 === 0 && Math.random() < 0.3) {
    cat.personality = 'tail_flick';
    cat.personalityTimer = Date.now();
  }
}

/** Get cat as a drawable for the queue (correct occlusion) */
export function getCatDrawable(animFrame: number): { sortY: number; layer: number; draw: (c: CanvasRenderingContext2D) => void } {
  return {
    sortY: cat.y + 4,
    layer: LAYER.DEFAULT,
    draw: (c) => drawCat(c, animFrame),
  };
}

export function resetCat(): void {
  cat = {
    x: CAT_POSITIONS[0].x,
    y: CAT_POSITIONS[0].y,
    targetPos: CAT_POSITIONS[0],
    path: null,
    pathIndex: 0,
    walkTimer: 0,
    walkFrame: 0,
    personality: 'idle',
    personalityTimer: 0,
  };
}
