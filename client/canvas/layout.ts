// Office layout — desk positions and furniture

export const TILE_SIZE = 32;
export const OFFICE_WIDTH = 20;  // tiles
export const OFFICE_HEIGHT = 14; // tiles

export interface DeskPosition {
  x: number;  // pixel x
  y: number;  // pixel y
  agentId?: string;
}

// Fixed desk positions for primary agents
export const DESK_POSITIONS: Record<string, { deskX: number; deskY: number; agentX: number; agentY: number }> = {
  claude: { deskX: 3, deskY: 4, agentX: 4, agentY: 3 },
  codex: { deskX: 10, deskY: 4, agentX: 11, agentY: 3 },
  gemini: { deskX: 17, deskY: 4, agentX: 18, agentY: 3 },
};

// Sub-agent positions relative to parent — offset to right and down
export function getSubAgentPosition(parentTileX: number, parentTileY: number, childIndex: number) {
  const offsets = [
    { dx: -2, dy: 2 },
    { dx: 2, dy: 2 },
    { dx: -2, dy: 4 },
    { dx: 2, dy: 4 },
  ];
  const offset = offsets[childIndex % offsets.length];
  return {
    x: (parentTileX + offset.dx) * TILE_SIZE,
    y: (parentTileY + offset.dy) * TILE_SIZE,
  };
}

export function drawFloor(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const tilesX = Math.ceil(width / TILE_SIZE);
  const tilesY = Math.ceil(height / TILE_SIZE);

  for (let y = 0; y < tilesY; y++) {
    for (let x = 0; x < tilesX; x++) {
      const isEven = (x + y) % 2 === 0;
      ctx.fillStyle = isEven ? '#0e0e1e' : '#101025';
      ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }
  }

  // Grid lines
  ctx.strokeStyle = 'rgba(30, 30, 60, 0.5)';
  ctx.lineWidth = 0.5;
  for (let x = 0; x <= tilesX; x++) {
    ctx.beginPath();
    ctx.moveTo(x * TILE_SIZE + 0.5, 0);
    ctx.lineTo(x * TILE_SIZE + 0.5, height);
    ctx.stroke();
  }
  for (let y = 0; y <= tilesY; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * TILE_SIZE + 0.5);
    ctx.lineTo(width, y * TILE_SIZE + 0.5);
    ctx.stroke();
  }
}

export function drawDesk(ctx: CanvasRenderingContext2D, tileX: number, tileY: number, accentColor: string) {
  const x = tileX * TILE_SIZE;
  const y = tileY * TILE_SIZE;

  // Desk surface (2x1 tiles)
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(x, y, TILE_SIZE * 2, TILE_SIZE);

  // Desk top edge
  ctx.fillStyle = '#24243e';
  ctx.fillRect(x, y, TILE_SIZE * 2, 3);

  // Monitor
  ctx.fillStyle = '#0a0a1a';
  ctx.fillRect(x + 8, y + 4, 20, 14);
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.15;
  ctx.fillRect(x + 9, y + 5, 18, 12);
  ctx.globalAlpha = 1;

  // Monitor stand
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(x + 16, y + 18, 4, 4);

  // Small accent light
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.6;
  ctx.fillRect(x + TILE_SIZE * 2 - 4, y + 4, 2, 2);
  ctx.globalAlpha = 1;
}

export interface HitBox {
  agentId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
