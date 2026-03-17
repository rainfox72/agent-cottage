import type { AgentStatus, AgentIdentity } from '@shared/types';
import type { Facing } from './facing';
import type { AgentAnimState } from './agentAnim';
import type { SpriteColors } from './spriteColors';
import { getIdleDy, drawStatusEffect } from './spriteStatus';
import { drawClaudeSprite, drawCodexSprite, drawGeminiSprite, drawIdentityOverlayEW } from './spriteIdentity';
import { drawPrimaryEast, drawPrimaryAgentNorth, drawSubAgentSprite, drawSubAgentSpriteNorth } from './spriteBody';

// Re-export everything from sub-modules for external consumers
export type { SpriteColors } from './spriteColors';
export { getColors, getSubAgentColors } from './spriteColors';
export { drawSpeechBubble, drawEmoteBubble, getEmoteForActivity, drawLaptop, drawLaptopOnLap, drawSleepZzz, drawParentLink } from './spriteUI';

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
    // Sub-agents retain south-facing during E/W walks (too small for side profiles)
    const subFacing = (facing === 'east' || facing === 'west') ? 'south' : facing;
    if (subFacing === 'north') {
      drawSubAgentSpriteNorth(ctx, Math.round(x), Math.round(y), colors, status, animFrame);
    } else {
      drawSubAgentSprite(ctx, Math.round(x), Math.round(y), colors, status, animFrame);
    }
    ctx.restore();
    return;
  }

  const rx = Math.round(x);
  const ry = Math.round(y);

  switch (facing) {
    case 'east':
    case 'west':
      drawPrimaryEast(ctx, rx, ry, colors, status, animFrame, facing === 'west', animState);
      drawIdentityOverlayEW(ctx, rx, ry, colors, identity, facing, animFrame, status);
      // Walking suppresses idle bob (dy=0)
      drawStatusEffect(ctx, rx, ry, 0, colors, status, animFrame, animState);
      break;
    case 'north':
      drawPrimaryAgentNorth(ctx, rx, ry, colors, status, animFrame, identity, animState);
      break;
    case 'south':
    default:
      // South-facing: existing identity-specific sprites
      if (identity === 'codex') {
        drawCodexSprite(ctx, rx, ry, colors, status, animFrame, animState);
      } else if (identity === 'gemini') {
        drawGeminiSprite(ctx, rx, ry, colors, status, animFrame, animState);
      } else {
        drawClaudeSprite(ctx, rx, ry, colors, status, animFrame, animState);
      }
      const dy = getIdleDy(status, animFrame, animState);
      drawStatusEffect(ctx, rx, ry, dy, colors, status, animFrame, animState);
      break;
  }

  ctx.restore();
}
