import type { AgentStatus, AgentIdentity } from '@shared/types';
import type { Facing } from './facing';
import type { AgentAnimState } from './agentAnim';
import { px } from './spriteColors';
import type { SpriteColors } from './spriteColors';
import { getIdleDy, drawStatusEffect } from './spriteStatus';
import { drawClaudeSprite, drawCodexSprite, drawGeminiSprite } from './spriteIdentity';

// Re-export everything from sub-modules for external consumers
export type { SpriteColors } from './spriteColors';
export { getColors, getSubAgentColors } from './spriteColors';
export { drawSpeechBubble, drawEmoteBubble, getEmoteForActivity, drawLaptop, drawLaptopOnLap, drawSleepZzz, drawParentLink } from './spriteUI';

/** Sub-agent sprite (10×10) — simplified child/drone look */
function drawSubAgentSprite(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number) {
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

// ── North-facing variants ──

/** Primary agent facing north (back view) — with minimal accessory hints */
function drawPrimaryAgentNorth(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number, identity?: string, animState?: AgentAnimState) {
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

/** Sub-agent facing north (back view) */
function drawSubAgentSpriteNorth(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number) {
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

// ── Public drawing API ──

export function drawAgent(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  colors: SpriteColors,
  isPrimary: boolean,
  status: AgentStatus,
  animFrame: number,
  identity?: AgentIdentity,
  facing: Facing = 'south',
  animState?: AgentAnimState,
) {
  ctx.save();

  if (!isPrimary) {
    if (facing === 'north') {
      drawSubAgentSpriteNorth(ctx, Math.round(x), Math.round(y), colors, status, animFrame);
    } else {
      drawSubAgentSprite(ctx, Math.round(x), Math.round(y), colors, status, animFrame);
    }
    ctx.restore();
    return;
  }

  const rx = Math.round(x);
  const ry = Math.round(y);

  if (facing === 'north') {
    // North-facing: minimal accessory hints for identity continuity
    drawPrimaryAgentNorth(ctx, rx, ry, colors, status, animFrame, identity, animState);
  } else {
    // South-facing: draw identity sprite then status effects separately
    if (identity === 'codex') {
      drawCodexSprite(ctx, rx, ry, colors, status, animFrame, animState);
    } else if (identity === 'gemini') {
      drawGeminiSprite(ctx, rx, ry, colors, status, animFrame, animState);
    } else {
      drawClaudeSprite(ctx, rx, ry, colors, status, animFrame, animState);
    }
    // Status effects now called separately (was inside identity sprites)
    const dy = getIdleDy(status, animFrame, animState);
    drawStatusEffect(ctx, rx, ry, dy, colors, status, animFrame, animState);
  }

  ctx.restore();
}
