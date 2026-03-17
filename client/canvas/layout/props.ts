// Prop/decoration draw functions

import { getAsset } from '../assets';
import { PALETTE, PROP_POSITIONS } from './constants';

// ── Props ──

/** Server rack — static body */
export function drawServerRack(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#12122a';
  ctx.fillRect(x, y, 24, 40);
  ctx.fillStyle = '#1a1a36';
  ctx.fillRect(x + 2, y + 2, 20, 36);
  ctx.fillStyle = '#0e0e22';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(x + 3, y + 4 + i * 9, 18, 7);
  }
  ctx.fillStyle = '#0a0a1a';
  ctx.fillRect(x + 4, y + 38, 16, 1);
}

/** Server rack LEDs — per-frame animated */
export function drawServerRackLEDs(ctx: CanvasRenderingContext2D, x: number, y: number, frame: number) {
  for (let i = 0; i < 4; i++) {
    const slotY = y + 6 + i * 9;
    const greenOn = ((frame + i * 7) % 60) < 50;
    ctx.fillStyle = greenOn ? '#34d399' : '#0d3d2a';
    ctx.fillRect(x + 18, slotY, 2, 2);
    const redOn = ((frame + i * 13) % 20) < 8;
    ctx.fillStyle = redOn ? '#f43f5e' : '#3d0d1a';
    ctx.fillRect(x + 15, slotY, 2, 2);
  }
}

/** Plant */
export function drawPlant(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#6b3a2a';
  ctx.fillRect(x + 2, y + 10, 8, 6);
  ctx.fillStyle = '#7d4830';
  ctx.fillRect(x + 1, y + 9, 10, 2);
  ctx.fillStyle = '#1a6a40';
  ctx.fillRect(x + 3, y + 4, 6, 6);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(x + 4, y + 2, 4, 4);
  ctx.fillRect(x + 1, y + 5, 3, 3);
  ctx.fillRect(x + 8, y + 6, 3, 3);
  ctx.fillStyle = '#6ee7b7';
  ctx.fillRect(x + 5, y + 3, 2, 1);
}

/** Water cooler */
export function drawWaterCooler(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x + 2, y + 8, 8, 12);
  ctx.save();
  ctx.fillStyle = PALETTE.wallTop;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(x + 3, y, 6, 9);
  ctx.restore();
  ctx.save();
  ctx.fillStyle = '#639bff';
  ctx.globalAlpha = 0.3;
  ctx.fillRect(x + 4, y + 1, 2, 6);
  ctx.restore();
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(x + 2, y + 10, 2, 2);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(x + 8, y + 10, 2, 2);
  ctx.fillStyle = '#261c10';
  ctx.fillRect(x + 2, y + 18, 2, 2);
  ctx.fillRect(x + 8, y + 18, 2, 2);
}

// ── Corkboard (relocated to collab area) ──

/** Corkboard with colored post-it notes */
export function drawCorkboard(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#b08050';
  ctx.fillRect(x, y, 32, 16);
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 32, 1);
  ctx.fillRect(x, y + 15, 32, 1);
  ctx.fillRect(x, y, 1, 16);
  ctx.fillRect(x + 31, y, 1, 16);
  // Post-its
  ctx.fillStyle = '#c0a0d0';
  ctx.fillRect(x + 4, y + 3, 3, 3);
  ctx.fillStyle = '#806090';
  ctx.fillRect(x + 5, y + 3, 1, 1);
  ctx.fillStyle = '#80c0a0';
  ctx.fillRect(x + 14, y + 5, 3, 3);
  ctx.fillStyle = '#407050';
  ctx.fillRect(x + 15, y + 5, 1, 1);
  ctx.fillStyle = '#e0c060';
  ctx.fillRect(x + 24, y + 4, 3, 3);
  ctx.fillStyle = '#907030';
  ctx.fillRect(x + 25, y + 4, 1, 1);
  ctx.fillStyle = '#d8d0c0';
  ctx.fillRect(x + 9, y + 10, 4, 3);
}

/** Small wall art replacement for old whiteboard position */
export function drawWallArtSmall(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 24, 14);
  ctx.fillStyle = '#d0c8b8';
  ctx.fillRect(x + 2, y + 2, 20, 10);
  ctx.fillStyle = '#8e4432';
  ctx.fillRect(x + 4, y + 4, 6, 3);
  ctx.fillStyle = '#5c6b50';
  ctx.fillRect(x + 12, y + 6, 8, 4);
  ctx.fillStyle = '#b08050';
  ctx.fillRect(x + 6, y + 8, 4, 2);
}

// ── Large potted plant/tree (collab area framing) ──

/** Tall potted plant/tree */
export function drawLargePottedPlant(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#6b3a2a';
  ctx.fillRect(x + 2, y + 20, 10, 8);
  ctx.fillStyle = '#7d4830';
  ctx.fillRect(x + 1, y + 19, 12, 2);
  ctx.fillStyle = '#5a3a20';
  ctx.fillRect(x + 5, y + 10, 4, 10);
  ctx.fillStyle = '#1a6a40';
  ctx.fillRect(x + 1, y + 2, 12, 10);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(x + 3, y, 8, 6);
  ctx.fillRect(x, y + 4, 14, 6);
  ctx.fillStyle = '#6ee7b7';
  ctx.fillRect(x + 4, y + 1, 2, 1);
  ctx.fillRect(x + 1, y + 6, 2, 1);
  ctx.fillRect(x + 11, y + 5, 2, 1);
}

// ── Floor book prop ──

/** Small book on floor — lived-in detail */
export function drawFloorBook(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y, 4, 3);
  ctx.fillStyle = '#d8c8a8';
  ctx.fillRect(x, y, 4, 1);
}

// ── Per-desk personality props ──

/** Subtle per-agent desk props — role hints */
export function drawDeskPersonality(ctx: CanvasRenderingContext2D, identity: string, deskX: number, deskY: number) {
  ctx.save();
  if (identity === 'claude') {
    ctx.fillStyle = '#d8c8a8';
    ctx.fillRect(deskX + 10, deskY + 1, 4, 3);
    ctx.fillStyle = '#c0b090';
    ctx.fillRect(deskX + 10, deskY + 3, 4, 1);
  } else if (identity === 'codex') {
    ctx.fillStyle = '#405050';
    ctx.fillRect(deskX + 32, deskY + 1, 3, 3);
    ctx.fillStyle = '#34d399';
    ctx.globalAlpha = 0.4;
    ctx.fillRect(deskX + 33, deskY + 2, 1, 1);
  } else if (identity === 'gemini') {
    // Sketch/reference card on desk surface
    ctx.fillStyle = '#e8dcc8';
    ctx.fillRect(deskX + 8, deskY + 1, 4, 3);
    ctx.fillStyle = '#f0b028';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(deskX + 8, deskY + 1, 4, 1);
    ctx.fillStyle = '#f43f5e';
    ctx.globalAlpha = 1;
    ctx.fillRect(deskX + 9, deskY + 1, 2, 1);
  }
  ctx.restore();
}

// ── PNG prop drawing (uses imported assets) ──

export function drawPngProps(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const drawIfLoaded = (key: string, x: number, y: number) => {
    const img = getAsset(key);
    if (img) {
      ctx.drawImage(img, Math.floor(x), Math.floor(y));
    }
  };

  drawIfLoaded('bookshelf',    PROP_POSITIONS.bookshelf.x,    PROP_POSITIONS.bookshelf.y);
  drawIfLoaded('painting',     PROP_POSITIONS.painting.x,     PROP_POSITIONS.painting.y);
  drawIfLoaded('clock',        PROP_POSITIONS.clock.x,        PROP_POSITIONS.clock.y);
  drawIfLoaded('bin',          PROP_POSITIONS.bin.x,          PROP_POSITIONS.bin.y);
  drawIfLoaded('largePlant',   PROP_POSITIONS.largePlant.x,   PROP_POSITIONS.largePlant.y);

  // Plants — all from Pixel Agents (JIK-A-4 Metro City, MIT), same art family
  drawIfLoaded('plant', 108, 62);           // kitchen-work boundary (round-leaf potted)
  drawIfLoaded('cactus', 320, 30);          // on back wall near Codex (moved from Gemini's desk)
  drawIfLoaded('plant2', 430, 160);         // reading nook (spiky potted)
  // Large plant flipped — left of shared table (not overlapping)
  const largePlantImg = getAsset('largePlant');
  if (largePlantImg) {
    ctx.save();
    ctx.translate(168 + largePlantImg.width, 190);
    ctx.scale(-1, 1);
    ctx.drawImage(largePlantImg, 0, 0);
    ctx.restore();
  }

  // Phase 12b: PNG decorations replacing procedural versions
  drawIfLoaded('waterCooler', PROP_POSITIONS.waterCooler.x, PROP_POSITIONS.waterCooler.y);
  drawIfLoaded('corkboard', 370, 14);
  drawIfLoaded('photoFrames', 250, 16);
  drawIfLoaded('shoes', 48, 242);
  drawIfLoaded('openBook', 220, 202);   // on shared table surface (was y:198, at edge)
  // removed: papers on Gemini's desk looked misplaced (floating above desk)
  drawIfLoaded('coffeeTable',  PROP_POSITIONS.coffeeTable.x,  PROP_POSITIONS.coffeeTable.y);
  drawIfLoaded('hangingPlant', PROP_POSITIONS.hangingPlant.x, PROP_POSITIONS.hangingPlant.y);

  ctx.restore();
}

// ── Ground shadow helper ──

/** 1px ground shadow for furniture grounding */
export function drawGroundShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.fillStyle = PALETTE.void;
  ctx.globalAlpha = 0.2;
  ctx.fillRect(x + 1, y + h, w, 1);
  ctx.fillRect(x + w, y + 1, 1, h);
  ctx.restore();
}

// ── Monitor screen content (dynamic) ──

/** Identity-tinted monitor ambient glow — larger halo around screen (Gemini R3) */
export function drawMonitorAmbientGlow(ctx: CanvasRenderingContext2D, deskX: number, deskY: number, identityColor: string, monitorOffsetX = 18, monitorOffsetY = -10) {
  const mx = deskX + monitorOffsetX + 6; // center of 12px monitor
  const my = deskY + monitorOffsetY + 5;  // center of 10px monitor
  ctx.save();
  ctx.fillStyle = identityColor;
  // Outer glow (large, very faint)
  ctx.globalAlpha = 0.03;
  ctx.fillRect(mx - 10, my - 6, 20, 16);
  // Mid glow
  ctx.globalAlpha = 0.05;
  ctx.fillRect(mx - 7, my - 4, 14, 12);
  // Inner glow (concentrated)
  ctx.globalAlpha = 0.08;
  ctx.fillRect(mx - 4, my - 2, 8, 8);
  ctx.restore();
}

/** Monitor screen content lines — drawn dynamically with alpha animation */
export function drawMonitorScreenContent(
  ctx: CanvasRenderingContext2D,
  deskX: number,
  deskY: number,
  accentColor: string,
  alpha: number,
  monitorOffsetX = 18,
  monitorOffsetY = -10,
  animFrame = 0,
  toolHint?: 'read' | 'write' | 'active' | null,
) {
  const mx = deskX + monitorOffsetX;
  const my = deskY + monitorOffsetY;
  const screenW = 10;  // monitor inner width
  const screenH = 8;   // monitor inner height

  ctx.save();
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = alpha;
  ctx.fillRect(mx + 2, my + 2, 6, 1);
  ctx.fillRect(mx + 2, my + 4, 8, 1);
  ctx.fillRect(mx + 2, my + 6, 4, 1);
  ctx.fillRect(mx + 2, my + 8, 7, 1);

  // Phase 12: Monitor scanlines (subtle CRT effect)
  ctx.fillStyle = '#000000';
  ctx.globalAlpha = 0.08;
  for (let row = 0; row < 8; row += 2) {
    ctx.fillRect(mx + 1, my + 1 + row, 10, 1);
  }

  ctx.restore();

  // Phase 13: Tool-specific monitor VFX
  if (toolHint === 'read') {
    // Blue scan beam — 2px tall gradient sweeping top->bottom
    const beamY = (animFrame % 20);
    if (beamY < screenH) {
      ctx.fillStyle = '#639bff';
      ctx.fillRect(mx + 1, my + 1 + beamY, screenW, 1);
      if (beamY + 1 < screenH) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.4;
        ctx.fillStyle = '#639bff';
        ctx.fillRect(mx + 1, my + 2 + beamY, screenW, 1);
        ctx.restore();
      }
    }
  } else if (toolHint === 'write') {
    // Green syntax scroll — colored lines scrolling upward
    const scrollColors = ['#34d399', '#b070d0', '#60a0ff'];
    for (let i = 0; i < 3; i++) {
      const lineY = ((animFrame / 3 | 0) + i * 3) % screenH;
      ctx.fillStyle = scrollColors[i];
      ctx.fillRect(mx + 1 + (i % 2), my + 1 + lineY, screenW - 2, 1);
    }
  } else if (toolHint === 'active') {
    // Generic activity — brighter + bouncing bar
    ctx.save();
    ctx.globalAlpha = alpha + 0.1;
    const barX = (animFrame % (screenW * 2));
    const actualX = barX < screenW ? barX : screenW * 2 - barX;
    ctx.fillStyle = accentColor;
    ctx.fillRect(mx + 1 + actualX, my + 1, 1, screenH);
    ctx.restore();
  }
}
