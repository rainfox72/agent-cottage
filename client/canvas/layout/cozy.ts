// Phase 10: Cozy furniture and prop draw functions
// Kitchen corner, sunbeam window, reading nook, TV, environmental clutter

import { PALETTE } from './constants';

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

  // Extra plants (Phase 10b)
  plantB:        { x: 92, y: 192, w: 12, h: 20 },   // between rest + work zones
  plantC:        { x: 430, y: 200, w: 10, h: 18 },   // right side reading nook area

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

export function drawWindowSky(ctx: CanvasRenderingContext2D, skyColor: string, isNight: boolean) {
  const { x, y, w, h } = COZY_POSITIONS.window;
  // Sky fill inside frame
  ctx.fillStyle = skyColor;
  ctx.fillRect(x + 2, y + 2, w / 2 - 3, h / 2 - 3);
  ctx.fillRect(x + w / 2 + 1, y + 2, w / 2 - 3, h / 2 - 3);
  ctx.fillRect(x + 2, y + h / 2 + 1, w / 2 - 3, h / 2 - 3);
  ctx.fillRect(x + w / 2 + 1, y + h / 2 + 1, w / 2 - 3, h / 2 - 3);

  // Glass shine
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 4, y + 3, 8, 1);
  ctx.fillRect(x + 5, y + 4, 6, 1);
  ctx.restore();

  // Night stars
  if (isNight) {
    ctx.fillStyle = '#e0e0ff';
    ctx.fillRect(x + 8, y + 5, 1, 1);
    ctx.fillRect(x + w - 12, y + 8, 1, 1);
  }
}

export function drawWindowCurtains(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = COZY_POSITIONS.window;
  const curtainColor = '#d8c8a8';
  const foldColor = '#c8b898';

  // Left curtain
  ctx.fillStyle = curtainColor;
  ctx.fillRect(x - 4, y, 6, h + 3);
  ctx.fillStyle = foldColor;
  ctx.fillRect(x - 2, y + 2, 1, h - 1);
  ctx.fillRect(x, y + 3, 1, h - 2);

  // Right curtain
  ctx.fillStyle = curtainColor;
  ctx.fillRect(x + w - 2, y, 6, h + 3);
  ctx.fillStyle = foldColor;
  ctx.fillRect(x + w, y + 2, 1, h - 1);
  ctx.fillRect(x + w + 2, y + 3, 1, h - 2);
}

export function drawWindowHerbs(ctx: CanvasRenderingContext2D) {
  const { x, y, h } = COZY_POSITIONS.window;
  const sillY = y + h + 1;

  // 3 tiny herb pots on windowsill
  const potColor = '#5c6b50';
  const leafColor = '#6b8a50';
  const potPositions = [x + 8, x + 22, x + 36];

  for (const px of potPositions) {
    // Pot
    ctx.fillStyle = potColor;
    ctx.fillRect(px, sillY, 5, 3);
    // Leaves
    ctx.fillStyle = leafColor;
    ctx.fillRect(px + 1, sillY - 2, 1, 2);
    ctx.fillRect(px + 3, sillY - 3, 1, 3);
    ctx.fillRect(px + 2, sillY - 1, 1, 1);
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
export function drawPlantB(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantB;
  // Pot
  ctx.fillStyle = '#6a5040';
  ctx.fillRect(x + 2, y + 14, 8, 6);
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(x + 3, y + 15, 6, 4);
  // Leaves (bushy)
  ctx.fillStyle = '#3a6838';
  ctx.fillRect(x + 1, y + 6, 10, 8);
  ctx.fillStyle = '#4a7848';
  ctx.fillRect(x + 3, y + 2, 6, 6);
  ctx.fillStyle = '#2a5828';
  ctx.fillRect(x, y + 8, 3, 4);
  ctx.fillRect(x + 9, y + 8, 3, 4);
  // Stem
  ctx.fillStyle = '#5a8a48';
  ctx.fillRect(x + 5, y + 10, 2, 4);
}

export function drawPlantC(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.plantC;
  // Tall snake plant style
  // Pot
  ctx.fillStyle = '#5c6b50';
  ctx.fillRect(x + 1, y + 12, 8, 6);
  // Leaves (tall, thin)
  ctx.fillStyle = '#3a6838';
  ctx.fillRect(x + 3, y, 2, 12);
  ctx.fillRect(x + 6, y + 2, 2, 10);
  ctx.fillStyle = '#4a8048';
  ctx.fillRect(x + 1, y + 4, 2, 8);
  // Yellow edges (snake plant pattern)
  ctx.fillStyle = '#8a9a48';
  ctx.fillRect(x + 3, y + 1, 1, 3);
  ctx.fillRect(x + 7, y + 3, 1, 3);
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
