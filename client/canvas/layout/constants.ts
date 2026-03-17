// Office layout — world-space pixel coordinates
// All positions are absolute pixels within the scene canvas (480x270)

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

export function makeWorkstation(id: string, deskX: number, deskY: number): WorkstationConfig {
  const deskW = 48;
  const deskH = 20;
  return {
    id,
    deskX, deskY, deskW, deskH,
    agentX: deskX + 20,           // agent center X (center of desk)
    agentY: deskY - 16,           // agent sits above desk
    chairX: deskX + 16,           // chair behind agent
    chairY: deskY - 6,            // chair back visible behind agent
    monitorOffsetX: 28,           // monitor X offset from deskX (slightly right of center, peeking beside agent)
    monitorOffsetY: -14,          // monitor Y offset from deskY (raised in 5b for visibility)
  };
}

export const WORKSTATIONS: Record<string, WorkstationConfig> = {
  claude: makeWorkstation('claude', 120, 82),    // Phase 10b: shifted right for kitchen zone clearance (was x:60)
  gemini: makeWorkstation('gemini', 230, 86),    // center, 4px stagger (was x:170)
  codex:  makeWorkstation('codex',  340, 82),    // right zone (was x:285)
};

// ── Auxiliary Desk Config ──
import type { ArrivalFacing } from '../facing';

export interface AuxDeskConfig {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  facing: ArrivalFacing;
  monitorOffsetX: number;
  monitorOffsetY: number;
}

export const AUX_DESKS: AuxDeskConfig[] = [
  // Pair 1 (left cluster — shifted right for kitchen zone, was x:65)
  { id: 'aux-1', x: 125, y: 135, w: 38, h: 16, facing: 'north', monitorOffsetX: 14, monitorOffsetY: -8 },
  { id: 'aux-2', x: 125, y: 159, w: 38, h: 16, facing: 'south', monitorOffsetX: 14, monitorOffsetY: -8 },
  // Pair 2 (right cluster — shifted right proportionally, was x:230)
  { id: 'aux-3', x: 290, y: 135, w: 38, h: 16, facing: 'north', monitorOffsetX: 14, monitorOffsetY: -8 },
  { id: 'aux-4', x: 290, y: 159, w: 38, h: 16, facing: 'south', monitorOffsetX: 14, monitorOffsetY: -8 },
];

// ── Shared Table ──
export const SHARED_TABLE = {
  x: 200, y: 200, w: 70, h: 24,     // Phase 10b: shifted right with desks (was x:140)
} as const;

// ── Round Table ──
export const ROUND_TABLE = {
  cx: 400, cy: 162, rx: 24, ry: 16,
} as const;

// ── Sofa ──
export const SOFA = {
  x: 28, y: 208, w: 52, h: 16,       // Phase 10b: enlarged sofa (was 36×14)
  coffeeTableX: 36, coffeeTableY: 232, coffeeTableW: 28, coffeeTableH: 10,
} as const;

// ── Perpendicular Bookshelf ──
export const PERPENDICULAR_SHELF = {
  x: 410, y: 46, w: 12, h: 44,    // Phase 10b fix: moved right (was x:350, overlapped Codex desk at x:340)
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
  x: 18, y: 200, w: 72, h: 50,     // Phase 10b: enlarged for bigger sofa + TV zone
  color: '#8e4432', opacity: 0.15,
  shape: 'rect',
};

export const COLLAB_RUG: RugConfig = {
  x: 415, y: 145, w: 50, h: 48,
  color: '#5c6b50', opacity: 0.08,   // reduced from 0.13, removed bright border
  shape: 'ellipse',
};

// Central runner rug — connects desk zone to collab area (Gemini R4)
export const RUNNER_RUG: RugConfig = {
  x: 110, y: 110, w: 280, h: 20,   // Phase 10b: shifted right with desks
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
  x: 420, y: 140, poleHeight: 14,
  glowRadius: 16, glowAlpha: 0.045,  // increased from 12/0.035 so glow is visible
};

// Phase 12b: Additional floor lamps for warmer atmosphere
export const KITCHEN_FLOOR_LAMP: FloorLampConfig = {
  x: 96, y: 58, poleHeight: 12,
  glowRadius: 14, glowAlpha: 0.035,
};

export const SHARED_TABLE_LAMP: FloorLampConfig = {
  x: 275, y: 170, poleHeight: 14,   // moved higher (was y:192), same height as aux lamp
  glowRadius: 14, glowAlpha: 0.035,
};

export const AUX_DESK_LAMP: FloorLampConfig = {
  x: 112, y: 168, poleHeight: 14,   // moved lower (was y:150)
  glowRadius: 14, glowAlpha: 0.035,
};

// ── Prop positions ──
export const PROP_POSITIONS = {
  serverRack:  { x: 440, y: 14,  w: 18, h: 32 },   // slightly narrower, tucked right
  whiteboard:  { x: 80,  y: 14,  w: 48, h: 20 },    // corkboard in 5b
  plant:       { x: 30,  y: 220, w: 12, h: 16 },    // break area
  waterCooler: { x: 74,  y: 26, w: 12, h: 20 },     // against back wall (was y:48, overlapped with bin)
  // PNG props
  bookshelf:   { x: 200, y: 14,  w: 32, h: 16 },    // back wall
  painting:    { x: 290, y: 10,  w: 20, h: 14 },    // back wall (moved up from y:16)
  clock:       { x: 120, y: 12,  w: 8,  h: 16 },    // back wall (relocated Phase 10: was x:170, now between kitchen + window)
  bin:         { x: 16, y: 48, w: 12, h: 14 },      // top-left corner (was x:80 y:58, overlapped water cooler)
  largePlant:  { x: 14,  y: 140, w: 14, h: 24 },    // Phase 10b fix: moved up from y:195 (was overlapping sofa area)
  coffeeTable: { x: 38,  y: 232, w: 24, h: 10 },    // in front of sofa
  hangingPlant:{ x: 14,  y: 70,  w: 10, h: 20 },    // left wall
  wallArt2:    { x: 310, y: 16,  w: 16, h: 12 },    // Phase 10b fix: shifted left (shelf moved from x:350 to x:410)
} as const;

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
