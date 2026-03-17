import { drawParticles } from './particles';
import { SCENE_WIDTH, ROOM } from './layout';

// Phase 12: Ambient dust motes (subtle, near-invisible)
const dustMotes = Array.from({ length: 4 }, (_, i) => ({
  x: 50 + i * 110,
  y: 80 + (i % 2) * 60,
  vx: 0.02 + i * 0.005,
  vy: -0.01 - i * 0.003,
  alpha: 0.06 + i * 0.02,
}));

/** Render post-sort effects: particles and ambient dust motes */
export function renderEffects(ctx: CanvasRenderingContext2D, animFrame: number) {
  // ── Particle effects (after agents, before UI overlays) ──
  drawParticles(ctx);

  // Phase 12: Ambient dust motes (very subtle floating pixels)
  for (const mote of dustMotes) {
    mote.x += mote.vx;
    mote.y += mote.vy + Math.sin(animFrame * 0.02 + mote.x) * 0.02;
    if (mote.x > SCENE_WIDTH) mote.x = 0;
    if (mote.y < ROOM.backWallY) mote.y = ROOM.floorY + ROOM.floorH - 10;
    ctx.save();
    ctx.globalAlpha = mote.alpha;
    ctx.fillStyle = '#e0e0e8';
    ctx.fillRect(Math.round(mote.x), Math.round(mote.y), 1, 1);
    ctx.restore();
  }
}
