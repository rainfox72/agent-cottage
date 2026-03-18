// Phase 10: Cozy furniture and prop draw functions
// Kitchen corner, sunbeam window, reading nook, TV, environmental clutter

import { PALETTE } from './constants';
import type { CircadianState } from '../circadian';

// ── Cozy prop positions ──
export const COZY_POSITIONS = {
  // Kitchenette (back wall, left)
  coffeeMachine: { x: 38, y: 24, w: 12, h: 14 },
  fridge:        { x: 54, y: 18, w: 14, h: 24 },
  counter:       { x: 34, y: 38, w: 40, h: 4 },
  snackShelf:    { x: 36, y: 14, w: 28, h: 6 },

  // Sunbeam window (center back wall)
  window:        { x: 140, y: 8, w: 52, h: 28 },

  // Reading nook (right side)
  wingbackChair: { x: 380, y: 195, w: 22, h: 24 },
  sideTable:     { x: 406, y: 205, w: 12, h: 10 },
  arcLamp:       { x: 375, y: 185 },

  // TV + game console (near sofa — rest zone)
  tv:            { x: 20, y: 168, w: 28, h: 16 },   // Phase 10b: slightly larger
  gameConsole:   { x: 22, y: 188, w: 24, h: 6 },    // Phase 10b: media shelf under TV

  // Bushy plants (Phase 10b — user prefers this style)
  plantB:        { x: 92, y: 192, w: 12, h: 20 },    // between rest + work zones
  plantC:        { x: 430, y: 200, w: 12, h: 20 },   // right side reading nook area
  plantD:        { x: 108, y: 62, w: 14, h: 22 },    // kitchen-work zone boundary
  plantE:        { x: 310, y: 120, w: 12, h: 20 },   // between aux desks, right cluster
  plantF:        { x: 190, y: 192, w: 14, h: 22 },   // left of shared table
  plantG:        { x: 456, y: 110, w: 12, h: 20 },   // far right wall accent

  // Phase 12b: More plants for lush feel
  plantH:        { x: 160, y: 68, w: 10, h: 18 },    // between Claude + Gemini desks
  plantI:        { x: 280, y: 68, w: 10, h: 18 },    // between Gemini + Codex desks
  plantJ:        { x: 405, y: 50, w: 12, h: 20 },    // near perpendicular bookshelf
  plantK:        { x: 28, y: 108, w: 10, h: 18 },    // left wall below kitchen

  // Environmental clutter
  photoFrames:   [
    { x: 250, y: 16, w: 8, h: 6 },
    { x: 262, y: 18, w: 6, h: 5 },
    { x: 320, y: 16, w: 7, h: 6 },
  ],
  shoes:         { x: 48, y: 244, w: 8, h: 3 },
  openBook:      { x: 212, y: 198, w: 6, h: 4 },   // ON shared table surface (was y:203, floor)
  scatteredPapers: [
    { x: 240, y: 84, w: 4, h: 3 },   // ON Gemini desk surface (was x:142, y:120 on floor)
    { x: 350, y: 80, w: 3, h: 4 },   // ON Codex desk surface
  ],
} as const;

// ── Coffee Machine ──
export function drawCoffeeMachine(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.coffeeMachine;
  // Body
  ctx.fillStyle = '#2a2018';
  ctx.fillRect(x, y, 12, 14);
  ctx.fillStyle = '#3a2e20';
  ctx.fillRect(x + 1, y + 1, 10, 12);
  // Carafe
  ctx.fillStyle = '#8a6040';
  ctx.fillRect(x + 2, y + 8, 5, 5);
  ctx.fillStyle = '#a07850';
  ctx.fillRect(x + 3, y + 9, 3, 3);
  // Power LED
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(x + 9, y + 3, 2, 1);
  // Top
  ctx.fillStyle = '#4a3828';
  ctx.fillRect(x + 1, y, 10, 2);
  // Steam vent (small notch)
  ctx.fillStyle = '#5a4838';
  ctx.fillRect(x + 4, y, 3, 1);
}

// ── Mini-Fridge ──
export function drawFridge(ctx: CanvasRenderingContext2D, isOpen = false) {
  const { x, y } = COZY_POSITIONS.fridge;
  // Body
  ctx.fillStyle = '#d8d0c0';
  ctx.fillRect(x, y, 14, 24);
  // Door line
  ctx.fillStyle = '#c0b8a8';
  ctx.fillRect(x, y + 10, 14, 1);
  // Handle
  ctx.fillStyle = '#8a7860';
  ctx.fillRect(x + 12, y + 4, 1, 4);
  ctx.fillRect(x + 12, y + 14, 1, 4);
  // Top edge highlight
  ctx.fillStyle = '#e8e0d0';
  ctx.fillRect(x + 1, y, 12, 1);
  // Shadow
  ctx.fillStyle = '#b0a898';
  ctx.fillRect(x, y + 23, 14, 1);

  if (isOpen) {
    // Open door — white glow spill on floor
    ctx.save();
    ctx.fillStyle = '#ffe8c0';
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x - 2, y + 24, 18, 6);
    ctx.restore();
    // Door offset
    ctx.fillStyle = '#e8e0d0';
    ctx.fillRect(x + 14, y + 12, 4, 10);
  }
}

// ── Kitchen Counter ──
export function drawCounter(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = COZY_POSITIONS.counter;
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(x, y, w, 1);
}

// ── Snack Shelf ──
export function drawSnackShelf(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = COZY_POSITIONS.snackShelf;
  // Shelf board
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y + h - 1, w, 1);
  // Colorful snack boxes
  const colors = ['#e06040', '#4a8a60', '#d0a030', '#6080c0'];
  for (let i = 0; i < colors.length; i++) {
    ctx.fillStyle = colors[i];
    ctx.fillRect(x + 2 + i * 7, y, 5, h - 1);
    // Box highlight
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(x + 3 + i * 7, y, 3, 1);
  }
}

// ── Sunbeam Window ──
export function drawWindowFrame(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = COZY_POSITIONS.window;
  // Frame
  ctx.fillStyle = '#e0e0e8';
  ctx.fillRect(x, y, w, h);
  // Cross bars
  ctx.fillRect(x + w / 2 - 1, y, 2, h);
  ctx.fillRect(x, y + h / 2 - 1, w, 2);
  // Sill
  ctx.fillStyle = '#c8c0b0';
  ctx.fillRect(x - 2, y + h, w + 4, 3);
  // Sill shadow
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fillRect(x - 2, y + h + 3, w + 4, 1);
}

/** Sky color fill only — Phase 15 theater layers go between this and glass shine */
export function drawWindowSkyFill(ctx: CanvasRenderingContext2D, skyColor: string) {
  const { x, y, w, h } = COZY_POSITIONS.window;
  ctx.fillStyle = skyColor;
  ctx.fillRect(x + 2, y + 2, w / 2 - 3, h / 2 - 3);
  ctx.fillRect(x + w / 2 + 1, y + 2, w / 2 - 3, h / 2 - 3);
  ctx.fillRect(x + 2, y + h / 2 + 1, w / 2 - 3, h / 2 - 3);
  ctx.fillRect(x + w / 2 + 1, y + h / 2 + 1, w / 2 - 3, h / 2 - 3);
}

/** Glass shine — drawn AFTER theater layers, BEFORE curtains */
export function drawWindowGlassShine(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.window;
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 4, y + 3, 8, 1);
  ctx.fillRect(x + 5, y + 4, 6, 1);
  ctx.restore();
}

// ── Phase 15a: Window Theater — module-level state ──

// Cloud positions (persist across frames, drift slowly)
const clouds: Array<{ x: number; y: number; w: number; speed: number }> = [
  { x: 5, y: 3, w: 8, speed: 0.03 },
  { x: 22, y: 5, w: 10, speed: 0.04 },
  { x: 38, y: 2, w: 6, speed: 0.05 },
];

// Bird state (sparse — max 1 at a time)
let birdActive = false;
let birdX = 0;
let birdY = 0;
let birdCooldown = 0; // frames until next bird can appear

// Star twinkle phases (independent per star)
const starPhases = [0, 1.3, 2.7, 0.8, 3.9, 1.6, 4.2, 2.1];

/** Phase 15a: Animated window theater — clouds, treeline, stars, birds */
export function drawWindowTheater(
  ctx: CanvasRenderingContext2D,
  circadian: CircadianState,
  animFrame: number,
) {
  const win = COZY_POSITIONS.window;
  const cx = win.x + 2;
  const cy = win.y + 2;
  const cw = win.w - 4;
  const ch = win.h - 4;
  const midY = win.y + win.h / 2;

  ctx.save();

  // Clip to the 4 window panes (avoids drawing over frame/cross bars)
  ctx.beginPath();
  ctx.rect(cx, cy, win.w / 2 - 3, win.h / 2 - 3);                       // top-left
  ctx.rect(win.x + win.w / 2 + 1, cy, win.w / 2 - 3, win.h / 2 - 3);   // top-right
  ctx.rect(cx, win.y + win.h / 2 + 1, win.w / 2 - 3, win.h / 2 - 3);   // bottom-left
  ctx.rect(win.x + win.w / 2 + 1, win.y + win.h / 2 + 1, win.w / 2 - 3, win.h / 2 - 3); // bottom-right
  ctx.clip();

  // ── Treeline (lower portion of window) ──
  const treeColors: Record<string, string> = {
    dawn: '#3a4a5a', day: '#2a5a3a', golden: '#8a6a3a',
    evening: '#2a3a4a', night: '#1a2a1a',
  };
  const treeColor = treeColors[circadian.phaseName] ?? '#2a5a3a';
  const treeBaseY = cy + ch - 6; // trees sit near the bottom

  // 5 irregular crown shapes
  const treeCrowns = [
    { tx: cx + 2, tw: 6, th: 5 },
    { tx: cx + 9, tw: 8, th: 7 },
    { tx: cx + 18, tw: 7, th: 6 },
    { tx: cx + 26, tw: 9, th: 7 },
    { tx: cx + 36, tw: 7, th: 5 },
  ];

  ctx.fillStyle = treeColor;
  for (const crown of treeCrowns) {
    // Main crown body
    ctx.fillRect(crown.tx, treeBaseY - crown.th, crown.tw, crown.th + 2);
    // Rounded top (1px narrower)
    ctx.fillRect(crown.tx + 1, treeBaseY - crown.th - 1, crown.tw - 2, 1);
  }

  // ── Golden-hour rim lighting (signature moment) ──
  if (circadian.phaseName === 'golden') {
    ctx.fillStyle = '#ffb854';
    for (const crown of treeCrowns) {
      // 1px highlight along top edge of each crown
      ctx.fillRect(crown.tx + 1, treeBaseY - crown.th - 1, crown.tw - 2, 1);
    }
    // Warm wash above treeline
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = '#ffb854';
    ctx.fillRect(cx, treeBaseY - 10, cw, 4);
    ctx.restore();
  }

  // ── Clouds (not visible at night) ──
  if (circadian.phaseName !== 'night') {
    const cloudColors: Record<string, string> = {
      dawn: '#d8b8c0', day: '#e8e4dc', golden: '#e8c890', evening: '#8070a0',
    };
    const cloudColor = cloudColors[circadian.phaseName] ?? '#e8e4dc';
    ctx.fillStyle = cloudColor;

    for (const cloud of clouds) {
      // Drift cloud position (wrap around window width)
      cloud.x += cloud.speed;
      if (cloud.x > cw + cloud.w) cloud.x = -cloud.w;

      // Draw cloud (relative to window content area)
      const drawX = cx + ((cloud.x % (cw + cloud.w)) + cw + cloud.w) % (cw + cloud.w) - cloud.w;
      ctx.fillRect(Math.round(drawX), cy + cloud.y, cloud.w, 2);
      // Slightly narrower top row for shape
      ctx.fillRect(Math.round(drawX) + 1, cy + cloud.y - 1, cloud.w - 2, 1);
    }
  }

  // ── Starfield + distant cottage light (night / evening transition) ──
  if (circadian.phaseName === 'night' || circadian.phaseName === 'evening') {
    // Stars fade in during evening→night transition
    let starAlpha = circadian.phaseName === 'night' ? 0.8 : circadian.transitionProgress * 0.6;

    // 6 stars at fixed positions within the window sky area (above treeline)
    const starPositions = [
      { sx: cx + 4, sy: cy + 1 },
      { sx: cx + 12, sy: cy + 3 },
      { sx: cx + 20, sy: cy + 1 },
      { sx: cx + 30, sy: cy + 4 },
      { sx: cx + 38, sy: cy + 2 },
      { sx: cx + 44, sy: cy + 1 },
    ];

    ctx.fillStyle = '#e0e0ff';
    for (let i = 0; i < starPositions.length; i++) {
      // Independent twinkle cycle per star
      const twinkle = 0.5 + 0.5 * Math.sin(animFrame * 0.04 + starPhases[i]);
      ctx.save();
      ctx.globalAlpha = starAlpha * twinkle;
      ctx.fillRect(starPositions[i].sx, starPositions[i].sy, 1, 1);
      ctx.restore();
    }

    // Distant cottage light in the treeline (warm 1px glow)
    if (circadian.phaseName === 'night') {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(cx + 28, treeBaseY - 2, 1, 1);
      ctx.restore();
    }
  }

  // ── Birds (day/golden only, very sparse) ──
  if (circadian.phaseName === 'day' || circadian.phaseName === 'golden') {
    if (birdActive) {
      // Move bird across sky
      birdX += 0.25;
      if (birdX > cw + 2) {
        birdActive = false;
        birdCooldown = 300 + Math.floor(Math.random() * 300); // 300-600 frames
      } else {
        ctx.fillStyle = '#2a2a2a';
        ctx.fillRect(Math.round(cx + birdX), cy + birdY, 1, 1);
      }
    } else {
      birdCooldown--;
      if (birdCooldown <= 0) {
        birdActive = true;
        birdX = -1;
        birdY = 1 + Math.floor(Math.random() * 5); // random height in upper sky
        birdCooldown = 0;
      }
    }
  }

  ctx.restore();
}

export function drawWindowCurtains(ctx: CanvasRenderingContext2D, swayOffset: number = 0) {
  const { x, y, w, h } = COZY_POSITIONS.window;
  const curtainColor = '#d8c8a8';
  const foldColor = '#c8b898';

  // Left curtain (sway with offset)
  const leftSway = Math.round(swayOffset);
  ctx.fillStyle = curtainColor;
  ctx.fillRect(x - 4 + leftSway, y, 6, h + 3);
  ctx.fillStyle = foldColor;
  ctx.fillRect(x - 2 + leftSway, y + 2, 1, h - 1);
  ctx.fillRect(x + leftSway, y + 3, 1, h - 2);

  // Right curtain (opposite phase, slightly different amplitude)
  const rightSway = Math.round(-swayOffset * 0.8);
  ctx.fillStyle = curtainColor;
  ctx.fillRect(x + w - 2 + rightSway, y, 6, h + 3);
  ctx.fillStyle = foldColor;
  ctx.fillRect(x + w + rightSway, y + 2, 1, h - 1);
  ctx.fillRect(x + w + 2 + rightSway, y + 3, 1, h - 2);
}

export function drawWindowHerbs(ctx: CanvasRenderingContext2D, animFrame: number = 0) {
  const { x, y, h } = COZY_POSITIONS.window;
  const sillY = y + h + 1;
  const potColor = '#5c6b50';
  const leafColor = '#6b8a50';
  const potPositions = [x + 8, x + 22, x + 36];

  for (let i = 0; i < potPositions.length; i++) {
    const px = potPositions[i];
    // Pot stays fixed
    ctx.fillStyle = potColor;
    ctx.fillRect(px, sillY, 5, 3);
    // Leaves sway (1px vertical bob, different phase per pot)
    const leafSway = Math.round(Math.sin(animFrame / (200 + i * 40) * Math.PI * 2) * 0.5);
    ctx.fillStyle = leafColor;
    ctx.fillRect(px + 1, sillY - 2 + leafSway, 1, 2);
    ctx.fillRect(px + 3, sillY - 3 + leafSway, 1, 3);
    ctx.fillRect(px + 2, sillY - 1 + leafSway, 1, 1);
  }
}

// ── Wingback Chair ──
export function drawWingbackChair(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = COZY_POSITIONS.wingbackChair;
  const chairColor = '#3e5d5e';    // dusty teal (Gemini approved)
  const darkColor = '#2e4d4e';
  const lightColor = '#4e6d6e';

  // Back
  ctx.fillStyle = chairColor;
  ctx.fillRect(x + 2, y, w - 4, h - 6);
  // Wings
  ctx.fillStyle = darkColor;
  ctx.fillRect(x, y + 2, 3, h - 10);
  ctx.fillRect(x + w - 3, y + 2, 3, h - 10);
  // Seat cushion
  ctx.fillStyle = lightColor;
  ctx.fillRect(x + 2, y + h - 8, w - 4, 4);
  // Legs
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x + 3, y + h - 2, 2, 2);
  ctx.fillRect(x + w - 5, y + h - 2, 2, 2);
  // Top highlight
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(x + 4, y + 1, w - 8, 1);
}

// ── Side Table ──
export function drawSideTable(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = COZY_POSITIONS.sideTable;
  // Surface
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x + 1, y, w - 2, 1);
  // Legs
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x + 1, y + 3, 2, h - 3);
  ctx.fillRect(x + w - 3, y + 3, 2, h - 3);
  // Book stack
  ctx.fillStyle = '#8a6848';
  ctx.fillRect(x + 2, y - 3, 4, 3);
  ctx.fillStyle = '#6a8858';
  ctx.fillRect(x + 2, y - 4, 4, 1);
  // Tea cup
  ctx.fillStyle = '#e0e0e8';
  ctx.fillRect(x + 7, y - 2, 3, 2);
  ctx.fillStyle = '#c0a880';
  ctx.fillRect(x + 8, y - 1, 1, 1);
}

// ── Arc Floor Lamp ──
export function drawArcLamp(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.arcLamp;
  // Base
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y + 28, 6, 2);
  // Pole (curved — approximate with pixels)
  ctx.fillStyle = '#8a7860';
  ctx.fillRect(x + 2, y + 6, 1, 22);
  ctx.fillRect(x + 3, y + 3, 1, 4);
  ctx.fillRect(x + 4, y + 1, 1, 3);
  ctx.fillRect(x + 5, y, 6, 1);
  // Shade
  ctx.fillStyle = '#d8c8a8';
  ctx.fillRect(x + 8, y - 1, 8, 4);
  ctx.fillStyle = '#c8b898';
  ctx.fillRect(x + 9, y, 6, 2);
}

export function drawArcLampGlow(ctx: CanvasRenderingContext2D, multiplier: number) {
  const glowX = COZY_POSITIONS.arcLamp.x + 12;
  const glowY = COZY_POSITIONS.arcLamp.y + 6;
  const radius = 14;
  const alpha = 0.06 * multiplier;  // Gemini: 0.04 too subtle at night, bumped to 0.06

  ctx.save();
  const gradient = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, radius);
  gradient.addColorStop(0, `rgba(216, 144, 64, ${alpha})`);
  gradient.addColorStop(1, 'rgba(216, 144, 64, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(glowX - radius, glowY - radius, radius * 2, radius * 2);
  ctx.restore();
}

// ── TV ──
export function drawTV(ctx: CanvasRenderingContext2D, frame: number) {
  const { x, y, w, h } = COZY_POSITIONS.tv;
  // Frame
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(x, y, w, h);
  // Screen content (flickering)
  ctx.save();
  const flickerAlpha = 0.2 + Math.sin(frame * 0.06) * 0.05;
  ctx.globalAlpha = flickerAlpha;
  ctx.fillStyle = '#4060a0';
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  // Content lines
  ctx.globalAlpha = flickerAlpha * 0.6;
  ctx.fillStyle = '#6080c0';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(x + 4, y + 4 + i * 3, w - 8, 1);
  }
  ctx.restore();
  // Stand
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x + w / 2 - 3, y + h, 6, 2);
}

// ── Game Console (media shelf under TV) ──
export function drawGameConsole(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = COZY_POSITIONS.gameConsole;
  // Shelf
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(x, y, w, 1);
  // Console body (Switch-like)
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(x + 3, y + 1, 12, 4);
  // Power LED
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(x + 14, y + 2, 1, 1);
  // Controller (right side)
  ctx.fillStyle = '#2a2a3e';
  ctx.fillRect(x + 17, y + 2, 4, 3);
  ctx.fillStyle = '#4060a0';
  ctx.fillRect(x + 18, y + 3, 2, 1);
}

// ── Extra Plants ──
/** Reusable bushy plant — multi-layered green with pot (user's preferred style) */
function drawBushyPlant(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  size: 'small' | 'medium' | 'large',
  potColor: string = '#6a5040',
  variant: number = 0,  // 0-3 for leaf pattern variation
) {
  const s = size === 'small' ? 0.8 : size === 'large' ? 1.3 : 1.0;
  const pw = Math.round(8 * s);
  const ph = Math.round(6 * s);
  const lw = Math.round(12 * s);
  const lh = Math.round(10 * s);

  // Pot
  ctx.fillStyle = potColor;
  ctx.fillRect(x + Math.round(2 * s), y + Math.round(14 * s), pw, ph);
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(x + Math.round(3 * s), y + Math.round(15 * s), pw - 2, ph - 2);

  // Stem
  ctx.fillStyle = '#4a7838';
  ctx.fillRect(x + Math.round(5 * s), y + Math.round(10 * s), Math.round(2 * s), Math.round(4 * s));

  // Main leaf mass (dark green)
  ctx.fillStyle = '#2a5828';
  ctx.fillRect(x + Math.round(1 * s), y + Math.round(4 * s), lw - 2, lh - 2);

  // Mid-green layer
  ctx.fillStyle = '#3a6838';
  ctx.fillRect(x + Math.round(2 * s), y + Math.round(2 * s), lw - 4, lh - 2);

  // Light green highlights (vary by variant)
  ctx.fillStyle = '#4a8848';
  if (variant === 0) {
    ctx.fillRect(x + Math.round(3 * s), y + Math.round(1 * s), Math.round(4 * s), Math.round(3 * s));
    ctx.fillRect(x + Math.round(7 * s), y + Math.round(3 * s), Math.round(3 * s), Math.round(3 * s));
  } else if (variant === 1) {
    ctx.fillRect(x + Math.round(1 * s), y + Math.round(3 * s), Math.round(3 * s), Math.round(4 * s));
    ctx.fillRect(x + Math.round(5 * s), y + Math.round(1 * s), Math.round(5 * s), Math.round(3 * s));
  } else if (variant === 2) {
    ctx.fillRect(x + Math.round(2 * s), y + Math.round(2 * s), Math.round(5 * s), Math.round(2 * s));
    ctx.fillRect(x + Math.round(6 * s), y + Math.round(5 * s), Math.round(4 * s), Math.round(3 * s));
  } else {
    ctx.fillRect(x + Math.round(4 * s), y + Math.round(1 * s), Math.round(3 * s), Math.round(4 * s));
    ctx.fillRect(x + Math.round(1 * s), y + Math.round(5 * s), Math.round(4 * s), Math.round(3 * s));
  }

  // Bright leaf tips
  ctx.fillStyle = '#5a9a58';
  ctx.fillRect(x + Math.round(3 * s), y, Math.round(2 * s), Math.round(2 * s));
  ctx.fillRect(x + Math.round(8 * s), y + Math.round(2 * s), Math.round(2 * s), Math.round(1 * s));

  // Outer drooping leaves
  ctx.fillStyle = '#2a5828';
  ctx.fillRect(x, y + Math.round(6 * s), Math.round(2 * s), Math.round(4 * s));
  ctx.fillRect(x + lw - Math.round(2 * s), y + Math.round(6 * s), Math.round(2 * s), Math.round(4 * s));
}

export function drawPlantB(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantB;
  drawBushyPlant(ctx, x, y, 'medium', '#6a5040', 0);
}

export function drawPlantC(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantC;
  drawBushyPlant(ctx, x, y, 'medium', '#5c6b50', 1);
}

export function drawPlantD(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantD;
  drawBushyPlant(ctx, x, y, 'large', '#6a5040', 2);
}

export function drawPlantE(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantE;
  drawBushyPlant(ctx, x, y, 'small', '#5a4838', 3);
}

export function drawPlantF(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantF;
  drawBushyPlant(ctx, x, y, 'large', '#6a5040', 1);
}

export function drawPlantG(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantG;
  drawBushyPlant(ctx, x, y, 'medium', '#5c6b50', 0);
}

// Phase 12b: More plants
export function drawPlantH(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantH;
  drawBushyPlant(ctx, x, y, 'small', '#5a4838', 2);
}

export function drawPlantI(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantI;
  drawBushyPlant(ctx, x, y, 'small', '#6a5040', 3);
}

export function drawPlantJ(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantJ;
  drawBushyPlant(ctx, x, y, 'medium', '#5c6b50', 1);
}

export function drawPlantK(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantK;
  drawBushyPlant(ctx, x, y, 'small', '#6a5040', 0);
}

// ── Environmental Clutter ──
export function drawPhotoFrames(ctx: CanvasRenderingContext2D) {
  const frameColors = ['#c87840', '#8a6848', '#6a8858'];
  for (let i = 0; i < COZY_POSITIONS.photoFrames.length; i++) {
    const { x, y, w, h } = COZY_POSITIONS.photoFrames[i];
    // Dark border
    ctx.fillStyle = '#2a2018';
    ctx.fillRect(x, y, w, h);
    // Photo content
    ctx.fillStyle = frameColors[i % frameColors.length];
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  }
}

export function drawShoes(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.shoes;
  ctx.fillStyle = '#3a2e20';
  // Left shoe
  ctx.fillRect(x, y, 3, 2);
  ctx.fillRect(x + 3, y + 1, 1, 1);
  // Right shoe (slightly rotated)
  ctx.fillRect(x + 5, y, 3, 2);
  ctx.fillRect(x + 4, y + 1, 1, 1);
}

export function drawOpenBook(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.openBook;
  // Pages (open, face-down triangle shape)
  ctx.fillStyle = '#e8e0d0';
  ctx.fillRect(x, y, 6, 3);
  ctx.fillStyle = '#d8d0c0';
  ctx.fillRect(x + 2, y, 2, 3);
  // Spine
  ctx.fillStyle = '#8a5030';
  ctx.fillRect(x + 2, y - 1, 2, 1);
}

export function drawScatteredPapers(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#e0d8c8';
  for (const { x, y, w, h } of COZY_POSITIONS.scatteredPapers) {
    ctx.fillRect(x, y, w, h);
    // Subtle line
    ctx.fillStyle = '#c8c0b0';
    ctx.fillRect(x + 1, y + 1, w - 2, 1);
    ctx.fillStyle = '#e0d8c8';
  }
}
