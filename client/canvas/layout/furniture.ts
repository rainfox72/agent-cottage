// Furniture draw functions

import {
  PALETTE,
  PERPENDICULAR_SHELF,
  SHARED_TABLE,
  ROUND_TABLE,
  SOFA,
  type AuxDeskConfig,
} from './constants';

// ── Desk layers (wider desks: 48px) ──

/** Desk rear/top surface + items. */
export function drawDeskRear(ctx: CanvasRenderingContext2D, deskX: number, deskY: number, w = 48) {
  // Top surface
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(deskX, deskY, w, 4);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(deskX + 1, deskY, w - 2, 1);

  // Phase 12: Wood grain dithering (subtle texture)
  ctx.fillStyle = PALETTE.surfaceDark;
  for (let gx = 0; gx < w; gx += 3) {
    if ((gx + deskX) % 7 < 2) {
      ctx.fillRect(deskX + gx, deskY + 1, 1, 1);
    }
  }
  // Knot (one per desk — position varies by desk X)
  ctx.fillRect(deskX + Math.floor(w * 0.6), deskY + 2, 2, 2);

  // Keyboard (10x3)
  ctx.fillStyle = '#221c12';
  ctx.fillRect(deskX + 18, deskY + 1, 10, 3);
  ctx.fillStyle = '#382e20';
  ctx.fillRect(deskX + 19, deskY + 1, 8, 1);

  // Coffee mug right side
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(deskX + 40, deskY, 3, 3);
  ctx.fillStyle = '#e0e0e8';
  ctx.fillRect(deskX + 41, deskY + 1, 1, 1);

  // Paper stack left side
  ctx.fillStyle = '#d8d0c0';
  ctx.fillRect(deskX + 2, deskY + 1, 4, 2);
  ctx.fillStyle = '#b8b0a0';
  ctx.fillRect(deskX + 3, deskY + 2, 3, 1);

  // Pen holder
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(deskX + 8, deskY + 1, 2, 3);
  ctx.fillStyle = '#c08040';
  ctx.fillRect(deskX + 9, deskY, 1, 2);  // pen tip

  // Specular highlight under lamp shade (Gemini R4)
  ctx.save();
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(deskX + 32, deskY + 1, 2, 1);
  ctx.restore();
}

/** Monitor on desk (taller: 12x10) */
export function drawDeskMonitor(ctx: CanvasRenderingContext2D, deskX: number, deskY: number, accentColor: string, monitorOffsetX = 18, monitorOffsetY = -10) {
  const mx = deskX + monitorOffsetX;
  const my = deskY + monitorOffsetY;

  // Monitor frame (12x10)
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(mx, my, 12, 10);

  // Screen glow
  ctx.save();
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(mx + 1, my + 1, 10, 8);
  ctx.restore();

  // Screen content lines moved to drawMonitorScreenContent (dynamic queue)

  // Monitor stand
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(mx + 4, my + 10, 4, 2);

  // Accent LED
  ctx.save();
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.7;
  ctx.fillRect(mx + 5, my, 2, 1);
  ctx.restore();
}

/** Desk front panel + legs */
export function drawDeskFront(ctx: CanvasRenderingContext2D, deskX: number, deskY: number, w = 48) {
  // Front panel
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(deskX, deskY + 4, w, 14);

  // Front panel highlight
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(deskX, deskY + 4, w, 1);

  // Legs (2x4 at bottom corners)
  ctx.fillStyle = '#261c10';
  ctx.fillRect(deskX + 1, deskY + 18, 2, 4);
  ctx.fillRect(deskX + w - 3, deskY + 18, 2, 4);
}

/** Desk chair (10x8, identity-tinted) — drawn in dynamic queue before agent */
export function drawChair(ctx: CanvasRenderingContext2D, x: number, y: number, accentColor: string) {
  // Chair back (10x4)
  ctx.save();
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.3;
  ctx.fillRect(x, y, 10, 4);
  ctx.restore();

  // Chair back frame
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 10, 1);        // top
  ctx.fillRect(x, y, 1, 4);         // left
  ctx.fillRect(x + 9, y, 1, 4);     // right

  // Chair seat (10x3)
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(x, y + 4, 10, 3);

  // Chair legs
  ctx.fillStyle = '#261c10';
  ctx.fillRect(x + 1, y + 7, 2, 1);
  ctx.fillRect(x + 7, y + 7, 2, 1);
}

// ── Auxiliary furniture draw functions ──

/** Auxiliary desk — smaller (38x16), with small monitor */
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

  // Small monitor (10x7)
  const mx = x + desk.monitorOffsetX;
  const my = y + desk.monitorOffsetY;
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(mx, my, 10, 7);
  ctx.save();
  ctx.fillStyle = PALETTE.monitorGlow;
  ctx.globalAlpha = 0.2;
  ctx.fillRect(mx + 1, my + 1, 8, 5);
  ctx.restore();
  // Stand
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(mx + 3, my + 7, 4, 2);
}

/** Perpendicular bookshelf divider */
export function drawPerpendicularShelf(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = PERPENDICULAR_SHELF;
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
  ctx.fillRect(x + 8, y + 4, 6, 4);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x + 56, y + 4, 3, 3);
  ctx.fillStyle = '#e0e0e8';
  ctx.fillRect(x + 57, y + 5, 1, 1);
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
  // Table body (filled ellipse via rects)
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
  ctx.fillRect(cx - 4, cy - 3, 3, 3);
  ctx.fillRect(cx + 2, cy - 2, 2, 2);
}

/** Round table front rim — foreground overlay for occlusion */
export function drawRoundTableFront(ctx: CanvasRenderingContext2D) {
  const { cx, cy, rx, ry } = ROUND_TABLE;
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
  ctx.fillRect(x, y, 4, h);
  ctx.fillRect(x + w - 4, y, 4, h);
  // Armrest highlights
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y, 4, 1);
  ctx.fillRect(x + w - 4, y, 4, 1);
}

/** Sofa armrests front — foreground overlay for occlusion */
export function drawSofaFront(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = SOFA;
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y + h - 1, 4, 1);
  ctx.fillRect(x + w - 4, y + h - 1, 4, 1);
}

/** Sofa coffee table */
export function drawSofaCoffeeTable(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(SOFA.coffeeTableX, SOFA.coffeeTableY, SOFA.coffeeTableW, SOFA.coffeeTableH);
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(SOFA.coffeeTableX, SOFA.coffeeTableY, SOFA.coffeeTableW, 2);
  ctx.fillStyle = '#261c10';
  ctx.fillRect(SOFA.coffeeTableX + 1, SOFA.coffeeTableY + SOFA.coffeeTableH, 2, 2);
  ctx.fillRect(SOFA.coffeeTableX + SOFA.coffeeTableW - 3, SOFA.coffeeTableY + SOFA.coffeeTableH, 2, 2);
}
