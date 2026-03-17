// Room environment draw functions

import {
  PALETTE,
  ROOM,
  TILE_SIZE,
  WORKSTATIONS,
  PROP_POSITIONS,
  type RugConfig,
  type FloorLampConfig,
} from './constants';

// ── Floor drawing ──

function tileHash(x: number, y: number): number {
  let h = x * 374761393 + y * 668265263;
  h = (h ^ (h >> 13)) * 1274126177;
  return (h ^ (h >> 16)) & 0xff;
}

export function drawFloor(ctx: CanvasRenderingContext2D) {
  const { floorX, floorY, floorW, floorH } = ROOM;
  const tilesX = Math.ceil(floorW / TILE_SIZE);
  const tilesY = Math.ceil(floorH / TILE_SIZE);

  for (let y = 0; y < tilesY; y++) {
    for (let x = 0; x < tilesX; x++) {
      const isEven = (x + y) % 2 === 0;
      ctx.fillStyle = isEven ? PALETTE.floorDark : PALETTE.floorLight;
      const tx = floorX + x * TILE_SIZE;
      const ty = floorY + y * TILE_SIZE;
      ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);

      const h = tileHash(x, y);
      if (h < 20) {
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.fillRect(tx + (h % 12) + 2, ty + ((h >> 4) % 12) + 2, 2, 2);
      } else if (h > 235) {
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.fillRect(tx + (h % 12) + 2, ty + ((h >> 4) % 12) + 2, 2, 1);
      }
    }
  }

  // Right-edge gradient (implied wall — floor fades to void)
  const gradientWidth = 16;
  const rightEdge = floorX + floorW;
  for (let i = 0; i < gradientWidth; i++) {
    const alpha = (i / gradientWidth) * 0.6;
    ctx.fillStyle = `rgba(26, 22, 16, ${alpha})`;
    ctx.fillRect(rightEdge - gradientWidth + i, floorY, 1, floorH);
  }

  // Bottom-edge vignette (floor fades toward camera)
  const bottomVignette = 12;
  const bottomEdge = floorY + floorH;
  for (let i = 0; i < bottomVignette; i++) {
    const alpha = (i / bottomVignette) * 0.4;
    ctx.fillStyle = `rgba(26, 22, 16, ${alpha})`;
    ctx.fillRect(floorX, bottomEdge - bottomVignette + i, floorW, 1);
  }

  // Wall-adjacent shadow (light darkening near back wall and left wall)
  // Ambient occlusion: wall-floor shadow gradient (Gemini R3: deeper, wider)
  for (let i = 0; i < 12; i++) {
    const alpha = (1 - i / 12) * 0.25;
    ctx.fillStyle = `rgba(10, 12, 20, ${alpha})`;  // cool-tinted shadow
    ctx.fillRect(floorX, floorY + i, floorW, 1);      // back wall shadow
    ctx.fillRect(floorX + i, floorY, 1, floorH);       // left wall shadow
  }
}

// ── Wall drawing ──

export function drawWalls(ctx: CanvasRenderingContext2D) {
  const { backWallX, backWallY, backWallW, backWallH } = ROOM;

  // Back wall — with panel texture alternation
  for (let px = 0; px < backWallW; px++) {
    const panelIndex = Math.floor(px / 32);
    ctx.fillStyle = panelIndex % 2 === 0 ? PALETTE.wallBase : PALETTE.wallAlt;
    ctx.fillRect(backWallX + px, backWallY, 1, backWallH);
  }

  // Wall top highlight (3px)
  ctx.fillStyle = PALETTE.wallTop;
  ctx.fillRect(backWallX, backWallY, backWallW, 3);

  // Dado rail (1px highlight at 20px from wall top)
  ctx.save();
  ctx.fillStyle = PALETTE.wallTop;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(backWallX, backWallY + 20, backWallW, 1);
  ctx.restore();

  // Baseboard (2px dark strip at wall bottom)
  ctx.fillStyle = PALETTE.wallDark;
  ctx.fillRect(backWallX, backWallY + backWallH - 2, backWallW, 2);

  // Wall texture noise — dithered aging (Gemini R4)
  ctx.save();
  ctx.fillStyle = PALETTE.wallDark;
  ctx.globalAlpha = 0.1;
  for (let wx = backWallX; wx < backWallX + backWallW; wx += 2) {
    for (let wy = backWallY + 4; wy < backWallY + backWallH - 2; wy += 3) {
      if (tileHash(wx, wy) % 5 === 0) {
        ctx.fillRect(wx, wy, 1, 1);
      }
    }
  }
  ctx.restore();

  // Left wall
  ctx.fillStyle = PALETTE.wallBase;
  ctx.fillRect(ROOM.leftWallX, ROOM.leftWallY, ROOM.leftWallW, ROOM.leftWallH);
  // Left wall highlight
  ctx.fillStyle = PALETTE.wallTop;
  ctx.fillRect(ROOM.leftWallX, ROOM.leftWallY, 3, ROOM.leftWallH);
  // Left wall inner edge
  ctx.fillStyle = PALETTE.wallDark;
  ctx.fillRect(ROOM.leftWallX + ROOM.leftWallW - 2, ROOM.leftWallY + backWallH, 2, ROOM.leftWallH - backWallH);
}

// ── Cable runs (floor detail) ──

export function drawCableRuns(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = PALETTE.void;  // very subtle on dark floor

  // Claude desk -> server rack (L-shaped route)
  const claudeWs = WORKSTATIONS.claude;
  const rackX = PROP_POSITIONS.serverRack.x;
  // Horizontal from claude desk right edge to rack X
  ctx.fillRect(claudeWs.deskX + claudeWs.deskW, claudeWs.deskY + 10, rackX - (claudeWs.deskX + claudeWs.deskW), 1);
  // Vertical up to rack
  ctx.fillRect(rackX, PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h, 1, claudeWs.deskY + 10 - (PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h));

  // Codex desk -> server rack (short horizontal)
  const codexWs = WORKSTATIONS.codex;
  ctx.fillRect(codexWs.deskX + codexWs.deskW, codexWs.deskY + 10, rackX - (codexWs.deskX + codexWs.deskW), 1);

  // Gemini desk -> server rack (L-shaped)
  const geminiWs = WORKSTATIONS.gemini;
  ctx.fillRect(geminiWs.deskX + geminiWs.deskW, geminiWs.deskY + 10, rackX - (geminiWs.deskX + geminiWs.deskW), 1);
  ctx.fillRect(rackX + 12, PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h, 1, geminiWs.deskY + 10 - (PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h));
}

// ── Rug drawing ──

/** Fill a pixel-art ellipse using horizontal scanlines */
function fillPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number,
  rx: number, ry: number,
) {
  for (let dy = -ry; dy <= ry; dy++) {
    const halfW = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry)));
    if (halfW > 0) {
      ctx.fillRect(Math.round(cx - halfW), Math.round(cy + dy), halfW * 2, 1);
    }
  }
}

/** Draw a rug with irregular edges and optional fringe/border */
export function drawRug(ctx: CanvasRenderingContext2D, rug: RugConfig) {
  const { x, y, w, h, color, opacity, borderColor, shape } = rug;

  ctx.save();

  if (shape === 'ellipse') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;

    if (borderColor) {
      ctx.fillStyle = borderColor;
      ctx.globalAlpha = opacity * 1.5;
      fillPixelEllipse(ctx, cx, cy, rx + 1, ry + 1);
    }

    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;
    fillPixelEllipse(ctx, cx, cy, rx, ry);

    // Edge dither
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity * 0.5;
    for (let angle = 0; angle < Math.PI * 2; angle += 0.15) {
      const ex = Math.round(cx + Math.cos(angle) * (rx - 1));
      const ey = Math.round(cy + Math.sin(angle) * (ry - 1));
      if (tileHash(ex, ey) % 3 === 0) {
        ctx.fillRect(ex, ey, 1, 1);
      }
    }
  } else {
    // Rectangular rug with rounded corners and fringe
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;

    // Main body (inset 2px for rounded corners)
    ctx.fillRect(x + 2, y, w - 4, h);
    ctx.fillRect(x, y + 2, w, h - 4);
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);

    // Corner dither
    ctx.globalAlpha = opacity * 0.4;
    ctx.fillRect(x + 1, y, 1, 1);
    ctx.fillRect(x + w - 2, y, 1, 1);
    ctx.fillRect(x + 1, y + h - 1, 1, 1);
    ctx.fillRect(x + w - 2, y + h - 1, 1, 1);

    // Fringe on short edges
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity * 0.3;
    for (let fx = x + 4; fx < x + w - 4; fx += 2) {
      ctx.fillRect(fx, y - 1, 1, 1);
      ctx.fillRect(fx + 1, y + h, 1, 1);
    }
  }

  ctx.restore();
}

// ── Floor lamp drawing ──

/** Floor lamp warm glow — drawn before furniture in bg cache */
export function drawFloorLampGlow(ctx: CanvasRenderingContext2D, lamp: FloorLampConfig) {
  const { x, glowRadius: r, glowAlpha, poleHeight } = lamp;
  // Glow centered above the bulb (shifted up from pole top for visible warmth)
  const bulbY = lamp.y - poleHeight - 4;  // extra 4px above bulb tip
  const bigR = Math.round(r * 1.4);       // 40% larger radius
  ctx.save();
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.globalAlpha = glowAlpha;
  ctx.fillRect(x - bigR, bulbY - bigR / 2, bigR * 2 + 2, bigR * 2);
  ctx.globalAlpha = glowAlpha * 0.6;
  const mr = Math.round(bigR * 0.6);
  ctx.fillRect(x - mr, bulbY - mr / 2, mr * 2 + 2, mr * 2);
  ctx.globalAlpha = glowAlpha * 0.3;
  const ir = Math.round(bigR * 0.3);
  ctx.fillRect(x - ir, bulbY - ir / 2, ir * 2 + 2, ir * 2);
  ctx.restore();
}

/** Floor lamp body — thin pole + shade */
export function drawFloorLamp(ctx: CanvasRenderingContext2D, lamp: FloorLampConfig) {
  const { x, y, poleHeight } = lamp;
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y - poleHeight, 2, poleHeight);
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x - 1, y, 4, 2);
  ctx.fillStyle = PALETTE.lampSoft;
  ctx.fillRect(x - 2, y - poleHeight - 3, 6, 3);
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.fillRect(x, y - poleHeight, 2, 1);
}

// ── Desk lamp with warm glow ──

/** Desk lamp glow — drawn before desks so glow is behind furniture */
export function drawDeskLampGlow(
  ctx: CanvasRenderingContext2D,
  deskX: number,
  deskY: number,
  config: { sizeScale: number; glowRadius: number; glowAlpha: number },
) {
  const lx = deskX + 40;
  const ly = deskY - 2;
  const r = config.glowRadius;

  ctx.save();
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.globalAlpha = config.glowAlpha;
  ctx.fillRect(lx - r, ly - r + 4, r * 2 + 6, r * 2);
  ctx.globalAlpha = config.glowAlpha * 0.5;
  ctx.fillRect(lx - r * 0.6, ly - r * 0.6 + 4, r * 1.2 + 6, r * 1.2);
  ctx.globalAlpha = config.glowAlpha * 0.25;
  ctx.fillRect(lx - r * 0.3, ly - r * 0.3 + 4, r * 0.6 + 6, r * 0.6);
  ctx.restore();
}

/** Desk lamp body — drawn after desks so lamp sits on top of desk surface */
export function drawDeskLampBody(
  ctx: CanvasRenderingContext2D,
  deskX: number,
  deskY: number,
  config: { sizeScale: number; glowRadius: number; glowAlpha: number },
) {
  const lx = deskX + 40;
  const ly = deskY - 2;
  const s = config.sizeScale;

  // Lamp base (4x2 warm metal, scaled)
  const bw = Math.round(4 * s);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(lx + 1, ly + Math.round(4 * s), bw, 2);

  // Lamp arm (1x4 angled)
  const ah = Math.round(4 * s);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(lx + 2, ly + Math.round(4 * s) - ah, 1, ah);

  // Lamp shade (6x3, scaled)
  const sw = Math.round(6 * s);
  const sh = Math.round(3 * s);
  ctx.fillStyle = PALETTE.lampSoft;
  ctx.fillRect(lx + 2 - Math.floor(sw / 2), ly, sw, sh);

  // Light source (2x1 bright)
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.fillRect(lx + 2 - 1, ly + sh, 2, 1);
}

// ── Planter divider ──

/** Planter box divider — separates sofa nook from work zone */
export function drawPlanterDivider(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y + 6, 16, 6);
  ctx.fillStyle = '#8e5a3a';
  ctx.fillRect(x + 1, y + 6, 14, 1);
  ctx.fillStyle = '#4a6e4a';
  ctx.fillRect(x + 1, y, 14, 7);
  ctx.fillStyle = '#5a8a5a';
  ctx.fillRect(x + 3, y - 2, 10, 4);
  ctx.fillRect(x + 5, y - 3, 6, 2);
  ctx.fillStyle = '#6aaa6a';
  ctx.fillRect(x + 4, y, 2, 1);
  ctx.fillRect(x + 10, y + 1, 2, 1);
}
