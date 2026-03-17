import type { AgentStatus } from '@shared/types';
import type { AgentAnimState } from './agentAnim';
import type { Facing } from './facing';
import { px } from './spriteColors';
import type { SpriteColors } from './spriteColors';
import { getIdleDy, drawSelectiveOutline } from './spriteStatus';

// ── 16×16 Agent Sprites with distinct silhouettes ──

/** Claude (The Orchestrator) — Rounded, friendly, center pulse stripe */
export function drawClaudeSprite(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number, animState?: AgentAnimState) {
  const dy = getIdleDy(status, frame, animState);

  // Head: 6×5 rounded block at top-center
  px(ctx, x + 6, y + 1 + dy, 4, 1, colors.body);
  px(ctx, x + 5, y + 2 + dy, 6, 4, colors.body);

  // Face / eyes
  px(ctx, x + 6, y + 3 + dy, 4, 2, colors.screen);
  const blink = frame % 120 < 3;
  if (!blink) {
    px(ctx, x + 6, y + 3 + dy, 1, 1, '#e0e0e8');
    px(ctx, x + 9, y + 3 + dy, 1, 1, '#e0e0e8');
  }

  // Body: 10×8 with shoulder bulge
  px(ctx, x + 4, y + 6 + dy, 8, 1, colors.body);
  px(ctx, x + 3, y + 7 + dy, 10, 6, colors.body);

  // Center pulse stripe (distinguishing feature)
  px(ctx, x + 7, y + 7 + dy, 2, 5, colors.bodyLight);
  px(ctx, x + 3, y + 7 + dy, 1, 1, colors.bodyLight);

  // Legs
  px(ctx, x + 5, y + 13 + dy, 2, 2, colors.shadow);
  px(ctx, x + 9, y + 13 + dy, 2, 2, colors.shadow);

  // Phase 12: Selective outline
  drawSelectiveOutline(ctx, x, y, dy, colors.shadow);

  // Phase 12: Floating halo sparkle (suppress when blocked/waiting — hourglass at y-4 collides)
  if (status !== 'blocked' && status !== 'waiting') {
    const haloFrame = Math.floor(frame / 30) % 3;
    if (haloFrame === 0) {
      px(ctx, x + 7, y - 3 + dy, 2, 1, colors.accent);
    } else if (haloFrame === 1) {
      px(ctx, x + 6, y - 4 + dy, 1, 1, colors.accent);
      px(ctx, x + 9, y - 4 + dy, 1, 1, colors.accent);
    } else {
      px(ctx, x + 7, y - 3 + dy, 2, 1, colors.accent);
      px(ctx, x + 5, y - 3 + dy, 1, 1, colors.screen);
      px(ctx, x + 10, y - 3 + dy, 1, 1, colors.screen);
    }
  }
}

/** Codex (The Builder) — Squat, solid, horizontal visor */
export function drawCodexSprite(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number, animState?: AgentAnimState) {
  const dy = getIdleDy(status, frame, animState);

  // Head: integrated wider shape, 10×5
  px(ctx, x + 3, y + 2 + dy, 10, 5, colors.body);

  // Horizontal visor (distinguishing feature)
  px(ctx, x + 4, y + 4 + dy, 8, 2, colors.screen);
  px(ctx, x + 5, y + 4 + dy, 6, 1, colors.accent);

  // Phase 12: Pulsing visor accent (suppress when blocked)
  if (status !== 'blocked') {
    const visorPulse = 0.5 + 0.5 * Math.sin(frame * 0.1);
    ctx.save();
    ctx.globalAlpha = visorPulse;
    px(ctx, x + 4, y + 4 + dy, 1, 1, colors.accent);
    px(ctx, x + 11, y + 4 + dy, 1, 1, colors.accent);
    ctx.restore();
  }

  // Body: 12×6 wide base
  px(ctx, x + 2, y + 7 + dy, 12, 6, colors.body);

  // Shoulder bolts
  px(ctx, x + 2, y + 7 + dy, 2, 2, colors.bodyLight);
  px(ctx, x + 12, y + 7 + dy, 2, 2, colors.bodyLight);

  // Legs (wider stance)
  px(ctx, x + 4, y + 13 + dy, 3, 2, colors.shadow);
  px(ctx, x + 9, y + 13 + dy, 3, 2, colors.shadow);

  // Phase 12: Selective outline
  drawSelectiveOutline(ctx, x, y, dy, colors.shadow);
}

/** Gemini (The Creative) — Sleek, tapered, satellite dots */
export function drawGeminiSprite(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number, animState?: AgentAnimState) {
  const dy = getIdleDy(status, frame, animState);

  // Head: 6×6 with diamond feel
  px(ctx, x + 6, y + 0 + dy, 4, 1, colors.body);
  px(ctx, x + 5, y + 1 + dy, 6, 5, colors.body);
  px(ctx, x + 6, y + 1 + dy, 4, 1, colors.bodyLight);

  // Eyes
  const blink = frame % 100 < 3;
  if (!blink) {
    px(ctx, x + 6, y + 3 + dy, 1, 1, '#e0e0e8');
    px(ctx, x + 9, y + 3 + dy, 1, 1, '#e0e0e8');
  }

  // Body: narrower 6×7 pillar
  px(ctx, x + 5, y + 6 + dy, 6, 7, colors.body);
  px(ctx, x + 6, y + 6 + dy, 4, 1, colors.bodyLight);

  // Phase 12: Dithered scarf at neck level
  const scarfPattern = [colors.bodyLight, colors.body, colors.bodyLight, colors.body, colors.bodyLight, colors.body];
  for (let i = 0; i < 6; i++) {
    px(ctx, x + 5 + i, y + 6 + dy, 1, 1, scarfPattern[i]);
  }

  // Satellite dots (distinguishing feature) — float beside body
  const satBob = Math.round(Math.sin(frame * 0.08) * 1);
  px(ctx, x + 2, y + 8 + dy + satBob, 2, 2, colors.screen);
  px(ctx, x + 12, y + 8 + dy - satBob, 2, 2, colors.screen);

  // Legs (narrow)
  px(ctx, x + 6, y + 13 + dy, 2, 2, colors.shadow);
  px(ctx, x + 8, y + 13 + dy, 2, 2, colors.shadow);

  // Phase 12: Selective outline
  drawSelectiveOutline(ctx, x, y, dy, colors.shadow);
}

// ── East/West identity overlays (drawn in world-space, after mirror restore) ──

/** Per-identity accessory overlay for E/W facing agents */
export function drawIdentityOverlayEW(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  colors: SpriteColors,
  identity: string | undefined,
  facing: Facing,
  frame: number,
  status: AgentStatus,
) {
  if (!identity) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const isEast = facing === 'east';

  if (identity === 'claude') {
    // Halo — symmetric, same both directions
    if (status !== 'blocked' && status !== 'waiting') {
      const haloFrame = Math.floor(frame / 30) % 3;
      const hx = rx + 5; // head center for 10px wide body
      if (haloFrame === 0) {
        px(ctx, hx - 1, ry - 2, 2, 1, colors.accent);
      } else if (haloFrame === 1) {
        px(ctx, hx - 2, ry - 3, 1, 1, colors.accent);
        px(ctx, hx + 1, ry - 3, 1, 1, colors.accent);
      } else {
        px(ctx, hx - 1, ry - 2, 2, 1, colors.accent);
        px(ctx, hx - 3, ry - 2, 1, 1, colors.screen);
        px(ctx, hx + 2, ry - 2, 1, 1, colors.screen);
      }
    }
  } else if (identity === 'codex') {
    // Visor on face side — flips with direction
    if (status !== 'blocked') {
      const visorPulse = 0.5 + 0.5 * Math.sin(frame * 0.1);
      const visorX = isEast ? rx + 7 : rx + 2;  // face side: right for east, left for west
      ctx.save();
      ctx.globalAlpha = visorPulse;
      px(ctx, visorX, ry + 3, 1, 2, colors.accent);
      ctx.restore();
    }
  } else if (identity === 'gemini') {
    // Scarf trails behind — east faces right so scarf trails left, and vice versa
    const scarfStart = isEast ? rx + 1 : rx + 8;
    const dir = isEast ? -1 : 1;
    const scarfPattern = [colors.bodyLight, colors.body, colors.bodyLight, colors.body];
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.globalAlpha = 1 - i * 0.2;
      px(ctx, scarfStart + dir * i, ry + 6, 1, 1, scarfPattern[i % 4]);
      ctx.restore();
    }
  }
}
