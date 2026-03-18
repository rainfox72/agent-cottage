// Pixel cat — ambient life companion
// Walks between warm spots using BFS pathfinding with personality animations
// Self-contained movement — does NOT use movement.ts or agentAnim.ts

import type { CircadianState } from './circadian';
import { COZY_POSITIONS } from './layout/cozy';
import { bfs, worldToTile, tileToWorld, buildCollisionGrid, findNearestWalkable } from './pathfinding';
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

// ── Interaction mood system ──
// Cycle: flee 2x → allow 5 pets (tail flick) → annoyed flee 2x → repeat
type CatMood = 'skittish' | 'friendly' | 'annoyed';

interface CatState {
  x: number;
  y: number;
  targetPos: CatPosition;
  path: Array<{ tx: number; ty: number }> | null;
  pathIndex: number;
  walkTimer: number;
  walkFrame: 0 | 1;
  personality: 'idle' | 'walking' | 'stretching' | 'looking' | 'tail_flick' | 'fleeing';
  personalityTimer: number;
  fleeStepsLeft: number;
  // Mood counters
  mood: CatMood;
  fleeCount: number;    // how many times fled in current skittish/annoyed phase
  petCount: number;      // how many times petted in friendly phase
}

const WALK_SPEED = 500; // ms per tile (slower than agents' 300ms)
const FLEE_THRESHOLD = 2;  // flee this many times before becoming friendly
const PET_THRESHOLD = 5;   // allow this many pets before becoming annoyed

// Lazy-init collision grid (cat-private, built once)
let catGrid: boolean[][] | null = null;
function getCatGrid(): boolean[][] {
  if (!catGrid) catGrid = buildCollisionGrid();
  return catGrid;
}

/** Find a walkable start tile near the cat's current position */
function getWalkableStart(grid: boolean[][]): { tx: number; ty: number } | null {
  const raw = worldToTile(cat.x, cat.y);
  // If cat's tile is walkable, use it directly
  if (raw.ty >= 0 && raw.ty < grid.length && raw.tx >= 0 && raw.tx < (grid[0]?.length ?? 0) && !grid[raw.ty]?.[raw.tx]) {
    return raw;
  }
  // Otherwise find nearest walkable tile
  return findNearestWalkable(grid, cat.x, cat.y);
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
  fleeStepsLeft: 0,
  mood: 'skittish',
  fleeCount: 0,
  petCount: 0,
};

export function getCatTargetForPhase(phaseName: string): CatPosition {
  return CAT_POSITIONS.find(p => p.phases.includes(phaseName)) ?? CAT_POSITIONS[0];
}

/** Check if a scene-space click hits the cat (generous hit box around 7×5 sprite) */
export function hitTestCat(sceneX: number, sceneY: number): boolean {
  const margin = 3;
  return sceneX >= cat.x - margin && sceneX <= cat.x + 7 + margin
      && sceneY >= cat.y - margin && sceneY <= cat.y + 5 + margin;
}

/** Handle click on cat — behavior depends on mood */
export function scareCat(clickX: number, clickY: number): void {
  if (cat.personality === 'fleeing') return;

  if (cat.mood === 'friendly') {
    // Friendly mode: cat enjoys being petted (tail flick)
    cat.petCount++;
    cat.personality = 'tail_flick';
    cat.personalityTimer = Date.now();
    if (cat.petCount >= PET_THRESHOLD) {
      // Had enough — switch to annoyed
      cat.mood = 'annoyed';
      cat.petCount = 0;
      cat.fleeCount = 0;
    }
    return;
  }

  // Skittish or annoyed: flee!
  fleeCat(clickX, clickY);
  cat.fleeCount++;
  if (cat.fleeCount >= FLEE_THRESHOLD) {
    // Calmed down — switch to friendly
    cat.mood = 'friendly';
    cat.fleeCount = 0;
    cat.petCount = 0;
  }
}

/** Make the cat run away from a point */
function fleeCat(clickX: number, clickY: number): void {
  const FLEE_STEPS = 3 + Math.floor(Math.random() * 3); // 3-5 tiles
  const grid = getCatGrid();
  const from = getWalkableStart(grid);
  if (!from) return; // can't find walkable start — give up

  // Flee direction: away from click
  const dx = cat.x - clickX;
  const dy = cat.y - clickY;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;
  const ndx = dx / dist;
  const ndy = dy / dist;

  // Try multiple directions if the primary flee direction hits a wall
  const directions = [
    { nx: ndx, ny: ndy },                   // primary: away from click
    { nx: ndy, ny: -ndx },                  // 90° clockwise
    { nx: -ndy, ny: ndx },                  // 90° counter-clockwise
    { nx: -ndx, ny: -ndy },                 // opposite (toward click — last resort)
  ];

  let path: Array<{ tx: number; ty: number }> | null = null;
  for (const dir of directions) {
    for (let steps = FLEE_STEPS; steps >= 2; steps--) {
      const targetTx = Math.round(from.tx + dir.nx * steps);
      const targetTy = Math.round(from.ty + dir.ny * steps);

      const cols = grid[0]?.length ?? 30;
      const rows = grid.length;
      const clampedTx = Math.max(1, Math.min(cols - 2, targetTx));
      const clampedTy = Math.max(1, Math.min(rows - 2, targetTy));

      const walkable = findNearestWalkable(grid, tileToWorld(clampedTx, clampedTy).x, tileToWorld(clampedTx, clampedTy).y);
      if (!walkable) continue;
      // Don't flee to same tile
      if (walkable.tx === from.tx && walkable.ty === from.ty) continue;

      path = bfs(grid, from.tx, from.ty, walkable.tx, walkable.ty);
      if (path && path.length > 0) break;
    }
    if (path && path.length > 0) break;
  }

  if (path && path.length > 0) {
    cat.path = path;
    cat.pathIndex = 0;
    cat.walkTimer = Date.now();
    cat.personality = 'fleeing';
    cat.fleeStepsLeft = path.length;
  }
}

export function updateCat(circadian: CircadianState): void {
  const target = getCatTargetForPhase(circadian.phaseName);
  const now = Date.now();

  // Fleeing takes priority — fast run, then settle back to idle
  if (cat.personality === 'fleeing' && cat.path) {
    const elapsed = now - cat.walkTimer;
    const fleeSpeed = 200; // faster than normal walk
    if (elapsed >= fleeSpeed) {
      cat.pathIndex++;
      cat.walkTimer = now;
      cat.walkFrame = cat.walkFrame === 0 ? 1 : 0;

      if (cat.pathIndex >= cat.path.length) {
        cat.path = null;
        cat.personality = 'idle';
        cat.fleeStepsLeft = 0;
      } else {
        const tile = cat.path[cat.pathIndex];
        const world = tileToWorld(tile.tx, tile.ty);
        cat.x = world.x;
        cat.y = world.y;
      }
    }
    return; // skip normal movement while fleeing
  }

  // Start new walk if target changed
  if (target !== cat.targetPos) {
    cat.targetPos = target;
    const grid = getCatGrid();
    const from = getWalkableStart(grid);
    const to = findNearestWalkable(grid, target.x, target.y);
    if (from && to) {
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
    } else {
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
    cat.walkTimer = now;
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

  if (cat.personality === 'walking' || cat.personality === 'fleeing') {
    // Walking/fleeing cat — legs moving, tail up
    ctx.fillStyle = CAT_COLORS.body;
    ctx.fillRect(x + 1, drawY + 1, 5, 3);
    ctx.fillRect(x, drawY + 2, 7, 2);

    ctx.fillRect(x, drawY + 1, 2, 2); // head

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

    ctx.fillRect(x, drawY + 1, 2, 2); // head

    ctx.fillStyle = CAT_COLORS.ears;
    ctx.fillRect(x, drawY, 1, 1);
    ctx.fillRect(x + 1, drawY, 1, 1);

    // Tail (wrapping around)
    ctx.fillStyle = CAT_COLORS.body;
    ctx.fillRect(x + 5, drawY + 3, 2, 1);
    if (cat.personality === 'tail_flick') {
      ctx.fillStyle = CAT_COLORS.stripes;
      ctx.fillRect(x + 7, drawY + 3, 1, 1); // flicked tip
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

// Phase 15d: Cat eye glint (night only)
let lastGlintFrame = 0;
let glintActive = false;
let glintEndFrame = 0;

export function getCatEyeGlint(animFrame: number, isNight: boolean): { x: number; y: number } | null {
  if (!isNight) return null;

  if (glintActive) {
    if (animFrame > glintEndFrame) {
      glintActive = false;
      lastGlintFrame = animFrame;
    }
    return { x: cat.x + 2, y: cat.y };
  }

  if (animFrame - lastGlintFrame > 300 + Math.floor(Math.sin(animFrame * 0.001) * 300)) {
    glintActive = true;
    glintEndFrame = animFrame + 12;
    return { x: cat.x + 2, y: cat.y };
  }
  return null;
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
    fleeStepsLeft: 0,
    mood: 'skittish',
    fleeCount: 0,
    petCount: 0,
  };
}
