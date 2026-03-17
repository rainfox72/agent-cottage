import { px } from './spriteColors';
import type { SpriteColors } from './spriteColors';
import { getIdleDy } from './spriteStatus';
import type { AgentAnimState } from './agentAnim';
import type { AgentStatus } from '@shared/types';

// ── North-facing variants (moved from sprites.ts) ──

/** Primary agent facing north (back view) — with minimal accessory hints */
export function drawPrimaryAgentNorth(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number, identity?: string, animState?: AgentAnimState) {
  const dy = getIdleDy(status, frame, animState);

  // Head (back of head — solid color, no face)
  px(ctx, x + 5, y + 1 + dy, 6, 5, colors.body);
  px(ctx, x + 6, y + 1 + dy, 4, 1, colors.bodyLight);

  // Body
  px(ctx, x + 4, y + 6 + dy, 8, 1, colors.body);
  px(ctx, x + 3, y + 7 + dy, 10, 6, colors.body);

  // Back detail (subtle vertical line)
  px(ctx, x + 7, y + 7 + dy, 2, 5, colors.shadow);

  // Legs
  px(ctx, x + 5, y + 13 + dy, 2, 2, colors.shadow);
  px(ctx, x + 9, y + 13 + dy, 2, 2, colors.shadow);

  // Status indicators (typing hands still visible from behind)
  if (status === 'typing') {
    const handFrame = Math.floor(frame * 0.2) % 2;
    px(ctx, x + 3, y + 12 + dy, 2, 1, handFrame ? colors.accent : colors.bodyLight);
    px(ctx, x + 11, y + 12 + dy, 2, 1, handFrame ? colors.bodyLight : colors.accent);
  }

  // Phase 12.5: Minimal north-facing accessory hints (maintain identity from behind)
  if (identity === 'claude') {
    // Halo top edge visible above head
    px(ctx, x + 7, y - 1 + dy, 2, 1, colors.accent);
  } else if (identity === 'codex') {
    // Visor band visible from behind (wraps around head)
    const visorPulse = 0.5 + 0.5 * Math.sin(frame * 0.1);
    ctx.save(); ctx.globalAlpha = visorPulse;
    px(ctx, x + 5, y + 2 + dy, 6, 1, colors.accent);
    ctx.restore();
  } else if (identity === 'gemini') {
    // Scarf tail visible at back of neck
    px(ctx, x + 6, y + 6 + dy, 4, 1, colors.bodyLight);
  }
}

/** Sub-agent sprite (10×10) — simplified child/drone look */
export function drawSubAgentSprite(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number) {
  let bobY = 0;
  if (status === 'idle') bobY = Math.round(Math.sin(frame * 0.07) * 1);

  const dy = bobY;

  // Head: 6×4 square
  px(ctx, x + 2, y + 1 + dy, 6, 4, colors.body);

  // Eyes
  const blink = frame % 90 < 3;
  if (!blink) {
    px(ctx, x + 3, y + 2 + dy, 1, 1, '#e0e0e8');
    px(ctx, x + 6, y + 2 + dy, 1, 1, '#e0e0e8');
  }

  // Body: 4×4 narrow base (no shoulders = reads as drone)
  px(ctx, x + 3, y + 5 + dy, 4, 4, colors.body);

  // Status dot
  if (status === 'typing') {
    const on = Math.floor(frame * 0.2) % 2;
    px(ctx, x + 4, y + 6 + dy, 2, 1, on ? colors.accent : colors.bodyLight);
  } else if (status === 'blocked') {
    const on = Math.floor(frame * 0.1) % 2;
    if (on) px(ctx, x + 3, y + 5 + dy, 4, 1, '#f43f5e');
  }
}

/** Sub-agent facing north (back view) */
export function drawSubAgentSpriteNorth(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number) {
  let bobY = 0;
  if (status === 'idle') bobY = Math.round(Math.sin(frame * 0.07) * 1);
  const dy = bobY;

  // Head (back)
  px(ctx, x + 2, y + 1 + dy, 6, 4, colors.body);

  // Body (back)
  px(ctx, x + 3, y + 5 + dy, 4, 4, colors.body);

  // Back stripe
  px(ctx, x + 4, y + 5 + dy, 2, 3, colors.bodyLight);

  // Status dot
  if (status === 'typing') {
    const on = Math.floor(frame * 0.2) % 2;
    px(ctx, x + 4, y + 6 + dy, 2, 1, on ? colors.accent : colors.bodyLight);
  }
}

// ── East/West facing ──

/** East-facing primary agent — 10×16px side profile */
export function drawPrimaryEast(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  colors: SpriteColors,
  status: AgentStatus,
  frame: number,
  mirror: boolean,  // true = west-facing
  animState?: AgentAnimState,
) {
  const rx = Math.round(x);
  const ry = Math.round(y);

  ctx.save();
  if (mirror) {
    ctx.translate(rx + 10, ry);
    ctx.scale(-1, 1);
  } else {
    ctx.translate(rx, ry);
  }
  // Draw relative to 0,0 inside the transform
  // East-facing = looking RIGHT: face/eye on HIGH x side, back on LOW x
  const lx = 0, ly = 0;

  // Head 5×5 — face on right side
  px(ctx, lx + 3, ly + 1, 5, 5, colors.body);      // head block
  px(ctx, lx + 7, ly + 0, 2, 1, colors.body);       // ear (back of head, high x)
  // Face side — screen color on right edge
  px(ctx, lx + 7, ly + 2, 1, 3, colors.screen);
  // Eye at x+6 (forehead depth from right — Gemini rec)
  const blink = frame % 120 < 3;
  if (!blink) {
    px(ctx, lx + 6, ly + 3, 1, 1, '#e0e0e8');
  }

  // Neck transition
  px(ctx, lx + 3, ly + 6, 4, 1, colors.body);

  // Body 6×6
  px(ctx, lx + 2, ly + 7, 6, 6, colors.body);
  // Arm highlight (front/right side)
  px(ctx, lx + 7, ly + 7, 1, 5, colors.bodyLight);

  // Legs — 4-frame walk animation driven by agentAnim
  const walkFi = (animState?.action === 'walk') ? (animState.frameIndex % 4) : 0;
  const legFrames = [
    { lleg: lx + 3, rleg: lx + 6 },  // 0: contact
    { lleg: lx + 2, rleg: lx + 6 },  // 1: left forward
    { lleg: lx + 3, rleg: lx + 6 },  // 2: contact
    { lleg: lx + 3, rleg: lx + 7 },  // 3: right forward
  ];
  const lf = legFrames[walkFi] ?? legFrames[0];
  px(ctx, lf.lleg, ly + 13, 2, 2, colors.shadow);
  px(ctx, lf.rleg, ly + 13, 2, 2, colors.shadow);

  // Selective outline — shadow on BACK edge (left side for east = back)
  px(ctx, lx + 2, ly + 1, 1, 1, colors.shadow);    // head back top
  px(ctx, lx + 2, ly + 7, 1, 6, colors.shadow);     // body back edge

  ctx.restore();
  // ← mirror ends here; overlays drawn in world-space by identity overlay functions
}
