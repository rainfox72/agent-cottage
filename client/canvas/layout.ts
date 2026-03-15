// Office layout — world-space pixel coordinates
// All positions are absolute pixels within the scene canvas (480×270)

import { getAsset } from './assets';

// ── Scene dimensions ──
export const SCENE_WIDTH = 480;
export const SCENE_HEIGHT = 270;

// ── Tile size for floor grid ──
export const TILE_SIZE = 16;

// ── Layer constants (for draw queue sorting) ──
export const LAYER = {
  SHADOW: -2,
  GLOW: -1,
  DEFAULT: 0,
  FOREGROUND: 10,
} as const;

// ── Room bounds ──
export const ROOM = {
  floorX: 10,
  floorY: 46,        // below back wall
  floorW: 464,       // near-full width
  floorH: 220,       // taller floor
  backWallX: 10,
  backWallY: 6,       // near scene top
  backWallW: 464,     // matches floor width
  backWallH: 40,      // wall depth
  leftWallX: 10,
  leftWallY: 6,       // matches wall top
  leftWallW: 16,
  leftWallH: 262,     // extends to near bottom
} as const;

// ── Workstation config (structured per Codex review) ──
export interface WorkstationConfig {
  id: string;
  deskX: number;
  deskY: number;
  deskW: number;
  deskH: number;
  agentX: number;
  agentY: number;
  chairX: number;
  chairY: number;
  monitorOffsetX: number;
  monitorOffsetY: number;
}

function makeWorkstation(id: string, deskX: number, deskY: number): WorkstationConfig {
  const deskW = 48;
  const deskH = 20;
  return {
    id,
    deskX, deskY, deskW, deskH,
    agentX: deskX + 20,           // agent center X (slightly left of desk center)
    agentY: deskY - 16,           // agent sits above desk
    chairX: deskX + 16,           // chair behind agent
    chairY: deskY - 6,            // chair back visible behind agent
    monitorOffsetX: 18,           // monitor X offset from deskX
    monitorOffsetY: -14,          // monitor Y offset from deskY (raised in 5b for visibility)
  };
}

export const WORKSTATIONS: Record<string, WorkstationConfig> = {
  claude: makeWorkstation('claude', 60, 82),     // left zone
  gemini: makeWorkstation('gemini', 170, 86),    // center, 4px stagger
  codex:  makeWorkstation('codex',  285, 82),    // right zone
};

// Legacy DeskLayout for backward compat with renderer
export interface DeskLayout {
  deskX: number;
  deskY: number;
  agentX: number;
  agentY: number;
}

// Derive DESK_POSITIONS from WORKSTATIONS for backward compat
export const DESK_POSITIONS: Record<string, DeskLayout> = Object.fromEntries(
  Object.entries(WORKSTATIONS).map(([id, ws]) => [
    id,
    { deskX: ws.deskX, deskY: ws.deskY, agentX: ws.agentX, agentY: ws.agentY },
  ])
);

// ── Auxiliary Desk Config ──
export interface AuxDeskConfig {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  facing: 'north' | 'south';
  monitorOffsetX: number;
  monitorOffsetY: number;
}

export const AUX_DESKS: AuxDeskConfig[] = [
  // Pair 1 (left cluster)
  { id: 'aux-1', x: 65,  y: 135, w: 38, h: 16, facing: 'north', monitorOffsetX: 14, monitorOffsetY: -8 },
  { id: 'aux-2', x: 65,  y: 159, w: 38, h: 16, facing: 'south', monitorOffsetX: 14, monitorOffsetY: -8 },
  // Pair 2 (right cluster)
  { id: 'aux-3', x: 230, y: 135, w: 38, h: 16, facing: 'north', monitorOffsetX: 14, monitorOffsetY: -8 },
  { id: 'aux-4', x: 230, y: 159, w: 38, h: 16, facing: 'south', monitorOffsetX: 14, monitorOffsetY: -8 },
];

// ── Shared Table ──
export const SHARED_TABLE = {
  x: 140, y: 200, w: 70, h: 24,
} as const;

// ── Round Table ──
export const ROUND_TABLE = {
  cx: 400, cy: 162, rx: 24, ry: 16,
} as const;

// ── Sofa ──
export const SOFA = {
  x: 32, y: 210, w: 36, h: 14,
  coffeeTableX: 38, coffeeTableY: 232, coffeeTableW: 24, coffeeTableH: 10,
} as const;

// ── Perpendicular Bookshelf ──
export const PERPENDICULAR_SHELF = {
  x: 350, y: 46, w: 12, h: 44,
} as const;

// ── Rug configs ──
export interface RugConfig {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  opacity: number;
  borderColor?: string;
  shape: 'rect' | 'ellipse';
}

export const SOFA_RUG: RugConfig = {
  x: 22, y: 205, w: 60, h: 42,
  color: '#8e4432', opacity: 0.15,
  shape: 'rect',
};

export const COLLAB_RUG: RugConfig = {
  x: 365, y: 145, w: 64, h: 48,
  color: '#5c6b50', opacity: 0.13,
  borderColor: '#d8c8a8',
  shape: 'ellipse',
};

// Central runner rug — connects desk zone to collab area (Gemini R4)
export const RUNNER_RUG: RugConfig = {
  x: 100, y: 110, w: 280, h: 20,
  color: '#3a322a', opacity: 0.10,
  shape: 'rect',
};

// ── Floor lamp configs ──
export interface FloorLampConfig {
  x: number;
  y: number;
  poleHeight: number;
  glowRadius: number;
  glowAlpha: number;
}

export const SOFA_FLOOR_LAMP: FloorLampConfig = {
  x: 20, y: 200, poleHeight: 16,
  glowRadius: 18, glowAlpha: 0.045,
};

export const COLLAB_FLOOR_LAMP: FloorLampConfig = {
  x: 360, y: 140, poleHeight: 14,
  glowRadius: 12, glowAlpha: 0.035,
};

// ── Prop positions ──
export interface PropLayout {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const PROP_POSITIONS = {
  serverRack:  { x: 440, y: 14,  w: 18, h: 32 },   // slightly narrower, tucked right
  whiteboard:  { x: 80,  y: 14,  w: 48, h: 20 },    // corkboard in 5b
  plant:       { x: 30,  y: 220, w: 12, h: 16 },    // break area
  waterCooler: { x: 30,  y: 190, w: 12, h: 20 },    // break area
  // PNG props
  bookshelf:   { x: 200, y: 14,  w: 32, h: 16 },    // back wall
  painting:    { x: 290, y: 16,  w: 20, h: 14 },    // back wall
  clock:       { x: 170, y: 12,  w: 8,  h: 16 },    // back wall
  bin:         { x: 140, y: 118, w: 16, h: 16 },     // near desks
  largePlant:  { x: 14,  y: 195, w: 14, h: 24 },    // near sofa
  coffeeTable: { x: 38,  y: 232, w: 24, h: 10 },    // in front of sofa
  hangingPlant:{ x: 14,  y: 70,  w: 10, h: 20 },    // left wall
  wallArt2:    { x: 350, y: 16,  w: 16, h: 12 },    // new wall art
} as const;

// ── Sub-agent positions (relative to parent desk) ──
const SUB_AGENT_OFFSETS = [
  { dx: -20, dy: 28 },
  { dx: 52,  dy: 28 },   // wider offset for wider desks
  { dx: -20, dy: 52 },
  { dx: 52,  dy: 52 },
];

export function getSubAgentPosition(parentDeskX: number, parentDeskY: number, childIndex: number) {
  const offset = SUB_AGENT_OFFSETS[childIndex % SUB_AGENT_OFFSETS.length];
  return {
    x: parentDeskX + offset.dx,
    y: parentDeskY + offset.dy,
  };
}

// ── Drawable interface for render queue ──
export interface Drawable {
  draw: (ctx: CanvasRenderingContext2D) => void;
  sortY: number;
  layer: number;
}

// ── Hit box ──
export interface HitBox {
  agentId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

// ── Palette colors ──
export const PALETTE = {
  void:         '#0c0c12',     // cool midnight void (Gemini R3: cool counter-point)
  floorDark:    '#3a2e20',     // darkened hardwood floor (L~18%, Gemini R3)
  floorLight:   '#443626',     // darkened hardwood alt (L~21%, Gemini R3)
  wallBase:     '#3a322a',     // cooler clay wall (L~20%, Gemini R3: slate shift)
  wallAlt:      '#342c24',     // cooler clay alt (L~17%, Gemini R3)
  wallTop:      '#6a5840',     // warm trim highlight (L~35%)
  wallDark:     '#2a2018',     // dark wood edge (L~13%)
  surfaceDark:  '#5a4228',     // dark wood furniture (L~26%)
  surface:      '#7a5c38',     // wood mid — desk surfaces (L~35%)
  surfaceLight: '#987448',     // warm wood highlight (L~44%)
  monitorGlow:  '#639bff',     // cool tech accent (fallback)
  shadow:       'rgba(15,20,40,0.4)',  // cool-tinted shadow (Gemini R3)
  redAlert:     '#f43f5e',
  skin:         '#d2a07c',
  white:        '#e0e0e8',
  lampGlow:     '#d89040',     // warm desk lamp light
  lampSoft:     '#b87028',     // lamp ambient/halo
} as const;

// ── Desk lamp configuration (per-station variation) ──
export const LAMP_CONFIG = {
  claude: { sizeScale: 1.2, glowRadius: 20, glowAlpha: 0.07 },  // strongest — orchestrator
  codex:  { sizeScale: 0.8, glowRadius: 12, glowAlpha: 0.04 },  // subtlest — relies on monitor glow
  gemini: { sizeScale: 1.0, glowRadius: 16, glowAlpha: 0.05 },  // moderate
} as const;

// ── Monitor flicker configuration (desynchronized per Gemini R1) ──
export const MONITOR_FLICKER = {
  claude: { speed: 0.07 },
  codex:  { speed: 0.08 },
  gemini: { speed: 0.09 },
} as const;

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
  ctx.fillStyle = PALETTE.wallTop;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(backWallX, backWallY + 20, backWallW, 1);
  ctx.globalAlpha = 1;

  // Baseboard (2px dark strip at wall bottom)
  ctx.fillStyle = PALETTE.wallDark;
  ctx.fillRect(backWallX, backWallY + backWallH - 2, backWallW, 2);

  // Wall texture noise — dithered aging (Gemini R4)
  ctx.fillStyle = PALETTE.wallDark;
  ctx.globalAlpha = 0.1;
  for (let wx = backWallX; wx < backWallX + backWallW; wx += 2) {
    for (let wy = backWallY + 4; wy < backWallY + backWallH - 2; wy += 3) {
      if (tileHash(wx, wy) % 5 === 0) {
        ctx.fillRect(wx, wy, 1, 1);
      }
    }
  }
  ctx.globalAlpha = 1;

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

  // Claude desk → server rack (L-shaped route)
  const claudeWs = WORKSTATIONS.claude;
  const rackX = PROP_POSITIONS.serverRack.x;
  // Horizontal from claude desk right edge to rack X
  ctx.fillRect(claudeWs.deskX + claudeWs.deskW, claudeWs.deskY + 10, rackX - (claudeWs.deskX + claudeWs.deskW), 1);
  // Vertical up to rack
  ctx.fillRect(rackX, PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h, 1, claudeWs.deskY + 10 - (PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h));

  // Codex desk → server rack (short horizontal)
  const codexWs = WORKSTATIONS.codex;
  ctx.fillRect(codexWs.deskX + codexWs.deskW, codexWs.deskY + 10, rackX - (codexWs.deskX + codexWs.deskW), 1);

  // Gemini desk → server rack (L-shaped)
  const geminiWs = WORKSTATIONS.gemini;
  ctx.fillRect(geminiWs.deskX + geminiWs.deskW, geminiWs.deskY + 10, rackX - (geminiWs.deskX + geminiWs.deskW), 1);
  ctx.fillRect(rackX + 12, PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h, 1, geminiWs.deskY + 10 - (PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h));
}

// ── Desk layers (wider desks: 48px) ──

/** Desk rear/top surface + items. */
export function drawDeskRear(ctx: CanvasRenderingContext2D, deskX: number, deskY: number, _accentColor: string, w = 48) {
  // Top surface
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(deskX, deskY, w, 4);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(deskX + 1, deskY, w - 2, 1);

  // Keyboard (10×3)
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
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(deskX + 32, deskY + 1, 2, 1);
  ctx.globalAlpha = 1;
}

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

/** Monitor on desk (taller: 12×10) */
export function drawDeskMonitor(ctx: CanvasRenderingContext2D, deskX: number, deskY: number, accentColor: string, monitorOffsetX = 18, monitorOffsetY = -10) {
  const mx = deskX + monitorOffsetX;
  const my = deskY + monitorOffsetY;

  // Monitor frame (12×10)
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(mx, my, 12, 10);

  // Screen glow
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(mx + 1, my + 1, 10, 8);
  ctx.globalAlpha = 1;

  // Screen content lines moved to drawMonitorScreenContent (dynamic queue)

  // Monitor stand
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(mx + 4, my + 10, 4, 2);

  // Accent LED
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.7;
  ctx.fillRect(mx + 5, my, 2, 1);
  ctx.globalAlpha = 1;
}

/** Desk front panel + legs */
export function drawDeskFront(ctx: CanvasRenderingContext2D, deskX: number, deskY: number, w = 48) {
  // Front panel
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(deskX, deskY + 4, w, 14);

  // Front panel highlight
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(deskX, deskY + 4, w, 1);

  // Legs (2×4 at bottom corners)
  ctx.fillStyle = '#261c10';
  ctx.fillRect(deskX + 1, deskY + 18, 2, 4);
  ctx.fillRect(deskX + w - 3, deskY + 18, 2, 4);
}

/** Desk chair (10×8, identity-tinted) — drawn in dynamic queue before agent */
export function drawChair(ctx: CanvasRenderingContext2D, x: number, y: number, accentColor: string) {
  // Chair back (10×4)
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.3;
  ctx.fillRect(x, y, 10, 4);
  ctx.globalAlpha = 1;

  // Chair back frame
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 10, 1);        // top
  ctx.fillRect(x, y, 1, 4);         // left
  ctx.fillRect(x + 9, y, 1, 4);     // right

  // Chair seat (10×3)
  ctx.fillStyle = PALETTE.surface;
  ctx.fillRect(x, y + 4, 10, 3);

  // Chair legs
  ctx.fillStyle = '#261c10';
  ctx.fillRect(x + 1, y + 7, 2, 1);
  ctx.fillRect(x + 7, y + 7, 2, 1);
}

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

/** Whiteboard on back wall */
export function drawWhiteboard(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y, 48, 20);
  ctx.fillStyle = '#c8c8d8';
  ctx.fillRect(x + 2, y + 2, 44, 16);
  ctx.fillStyle = '#6a5a40';
  ctx.globalAlpha = 0.5;
  ctx.fillRect(x + 5, y + 5, 16, 1);
  ctx.fillRect(x + 5, y + 8, 12, 1);
  ctx.fillRect(x + 5, y + 11, 20, 1);
  ctx.strokeStyle = '#1a9a60';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 30, y + 5, 8, 6);
  ctx.globalAlpha = 1;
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
  ctx.fillStyle = PALETTE.wallTop;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(x + 3, y, 6, 9);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#639bff';
  ctx.globalAlpha = 0.3;
  ctx.fillRect(x + 4, y + 1, 2, 6);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(x + 2, y + 10, 2, 2);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(x + 8, y + 10, 2, 2);
  ctx.fillStyle = '#261c10';
  ctx.fillRect(x + 2, y + 18, 2, 2);
  ctx.fillRect(x + 8, y + 18, 2, 2);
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
  drawIfLoaded('coffeeTable',  PROP_POSITIONS.coffeeTable.x,  PROP_POSITIONS.coffeeTable.y);
  drawIfLoaded('hangingPlant', PROP_POSITIONS.hangingPlant.x, PROP_POSITIONS.hangingPlant.y);

  ctx.restore();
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

  // Lamp base (4×2 warm metal, scaled)
  const bw = Math.round(4 * s);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(lx + 1, ly + Math.round(4 * s), bw, 2);

  // Lamp arm (1×4 angled)
  const ah = Math.round(4 * s);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(lx + 2, ly + Math.round(4 * s) - ah, 1, ah);

  // Lamp shade (6×3, scaled)
  const sw = Math.round(6 * s);
  const sh = Math.round(3 * s);
  ctx.fillStyle = PALETTE.lampSoft;
  ctx.fillRect(lx + 2 - Math.floor(sw / 2), ly, sw, sh);

  // Light source (2×1 bright)
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.fillRect(lx + 2 - 1, ly + sh, 2, 1);
}

// ── Auxiliary furniture draw functions ──

/** Auxiliary desk — smaller (38×16), with small monitor */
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

  // Small monitor (10×7)
  const mx = x + desk.monitorOffsetX;
  const my = y + desk.monitorOffsetY;
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(mx, my, 10, 7);
  ctx.fillStyle = PALETTE.monitorGlow;
  ctx.globalAlpha = 0.2;
  ctx.fillRect(mx + 1, my + 1, 8, 5);
  ctx.globalAlpha = 1;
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

// ── Monitor screen content (dynamic) ──

/** Monitor screen content lines — drawn dynamically with alpha animation */
export function drawMonitorScreenContent(
  ctx: CanvasRenderingContext2D,
  deskX: number,
  deskY: number,
  accentColor: string,
  alpha: number,
  monitorOffsetX = 18,
  monitorOffsetY = -10,
) {
  const mx = deskX + monitorOffsetX;
  const my = deskY + monitorOffsetY;

  ctx.save();
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = alpha;
  ctx.fillRect(mx + 2, my + 2, 6, 1);
  ctx.fillRect(mx + 2, my + 4, 8, 1);
  ctx.fillRect(mx + 2, my + 6, 4, 1);
  ctx.fillRect(mx + 2, my + 8, 7, 1);
  ctx.restore();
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
  const { x, y, glowRadius: r, glowAlpha } = lamp;
  ctx.save();
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.globalAlpha = glowAlpha;
  ctx.fillRect(x - r, y - r / 2, r * 2 + 2, r * 2);
  ctx.globalAlpha = glowAlpha * 0.6;
  const mr = Math.round(r * 0.6);
  ctx.fillRect(x - mr, y - mr / 2, mr * 2 + 2, mr * 2);
  ctx.globalAlpha = glowAlpha * 0.3;
  const ir = Math.round(r * 0.3);
  ctx.fillRect(x - ir, y - ir / 2, ir * 2 + 2, ir * 2);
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
    ctx.fillStyle = '#e8dcc8';
    ctx.fillRect(deskX + 8, deskY - 18, 4, 6);
    ctx.fillStyle = '#f0b028';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(deskX + 8, deskY - 18, 4, 1);
    ctx.fillStyle = '#f43f5e';
    ctx.globalAlpha = 1;
    ctx.fillRect(deskX + 9, deskY - 19, 2, 1);
  }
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
