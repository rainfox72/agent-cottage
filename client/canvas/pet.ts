// Pixel cat — ambient life companion
// Sleeps in different warm spots based on time of day
// Does NOT use pathfinding — fades between predetermined positions

import type { CircadianState } from './circadian';
import { COZY_POSITIONS } from './layout/cozy';

interface CatPosition {
  x: number;
  y: number;
  phases: string[];  // which circadian phases use this position
}

const CAT_POSITIONS: CatPosition[] = [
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

let currentCatPos = CAT_POSITIONS[0];
let catAlpha = 1;
let transitioningTo: CatPosition | null = null;
let transitionStart = 0;
const TRANSITION_DURATION = 2000; // 2s fade

function getCatPositionForPhase(phaseName: string): CatPosition {
  return CAT_POSITIONS.find(p => p.phases.includes(phaseName)) ?? CAT_POSITIONS[0];
}

export function updateCat(circadian: CircadianState): void {
  const target = getCatPositionForPhase(circadian.phaseName);

  if (target !== currentCatPos && !transitioningTo) {
    transitioningTo = target;
    transitionStart = Date.now();
  }

  if (transitioningTo) {
    const elapsed = Date.now() - transitionStart;
    if (elapsed < TRANSITION_DURATION / 2) {
      // Fade out at current position
      catAlpha = 1 - (elapsed / (TRANSITION_DURATION / 2));
    } else if (elapsed < TRANSITION_DURATION) {
      // Fade in at new position
      currentCatPos = transitioningTo;
      catAlpha = (elapsed - TRANSITION_DURATION / 2) / (TRANSITION_DURATION / 2);
    } else {
      currentCatPos = transitioningTo;
      transitioningTo = null;
      catAlpha = 1;
    }
  }
}

export function drawCat(ctx: CanvasRenderingContext2D, frame: number): void {
  if (catAlpha <= 0.01) return;

  const { x, y } = currentCatPos;
  // Breathing animation: ±1px vertical every 60 frames
  const breathOffset = Math.sin(frame * 0.05) > 0.5 ? -1 : 0;
  const drawY = y + breathOffset;

  ctx.save();
  ctx.globalAlpha = catAlpha;

  // Body (7×5 sleeping cat, curled)
  // Main body oval
  ctx.fillStyle = CAT_COLORS.body;
  ctx.fillRect(x + 1, drawY + 1, 5, 3);     // body mass
  ctx.fillRect(x, drawY + 2, 7, 2);          // wider middle

  // Head
  ctx.fillRect(x, drawY + 1, 2, 2);

  // Ears
  ctx.fillStyle = CAT_COLORS.ears;
  ctx.fillRect(x, drawY, 1, 1);
  ctx.fillRect(x + 1, drawY, 1, 1);

  // Tail (wrapping around)
  ctx.fillStyle = CAT_COLORS.body;
  ctx.fillRect(x + 5, drawY + 3, 2, 1);
  ctx.fillStyle = CAT_COLORS.stripes;
  ctx.fillRect(x + 6, drawY + 3, 1, 1);

  // Stripes
  ctx.fillStyle = CAT_COLORS.stripes;
  ctx.fillRect(x + 2, drawY + 1, 1, 1);
  ctx.fillRect(x + 4, drawY + 1, 1, 1);

  // Belly highlight
  ctx.fillStyle = CAT_COLORS.belly;
  ctx.fillRect(x + 2, drawY + 3, 2, 1);

  ctx.restore();
}

export function resetCat(): void {
  currentCatPos = CAT_POSITIONS[0];
  catAlpha = 1;
  transitioningTo = null;
}
