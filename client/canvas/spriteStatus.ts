import type { AgentStatus } from '@shared/types';
import type { AgentAnimState } from './agentAnim';
import { px } from './spriteColors';
import type { SpriteColors } from './spriteColors';

// ── Phase 12: Idle breathing frame offsets ──
const IDLE_DY = [0, 0, 0, 1, -1, 0];

export function getIdleDy(status: AgentStatus, frame: number, animState?: AgentAnimState): number {
  if (animState && animState.action === 'idle') {
    return IDLE_DY[animState.frameIndex % 6] ?? 0;
  }
  // Fallback to sine-based for backwards compatibility
  if (status === 'idle') return Math.round(Math.sin(frame * 0.06) * 1);
  if (status === 'typing') return Math.round(Math.sin(frame * 0.15) * 0.5);
  return 0;
}

// ── Phase 12: Selective outline (key edges only) ──
export function drawSelectiveOutline(ctx: CanvasRenderingContext2D, x: number, y: number, dy: number, shadowColor: string) {
  px(ctx, x + 6, y + dy, 4, 1, shadowColor);       // head top
  px(ctx, x + 3, y + 7 + dy, 1, 1, shadowColor);   // left shoulder
  px(ctx, x + 4, y + 13 + dy, 1, 2, shadowColor);  // left leg edge
  px(ctx, x + 11, y + 13 + dy, 1, 2, shadowColor); // right leg edge
}

/** Status-dependent visual effects (shared across primary agents) */
export function drawStatusEffect(ctx: CanvasRenderingContext2D, x: number, y: number, dy: number, colors: SpriteColors, status: AgentStatus, frame: number, animState?: AgentAnimState) {
  if (status === 'typing') {
    // Phase 12: 4-frame typing with alternating hands
    const fi = animState?.frameIndex ?? (Math.floor(frame * 0.2) % 2);
    const typingFrames = [
      { lx: x + 3, ly: y + 12 + dy, rx: x + 11, ry: y + 12 + dy },
      { lx: x + 2, ly: y + 11 + dy, rx: x + 11, ry: y + 12 + dy },
      { lx: x + 3, ly: y + 12 + dy, rx: x + 12, ry: y + 11 + dy },
      { lx: x + 3, ly: y + 11 + dy, rx: x + 11, ry: y + 11 + dy },
    ];
    const tf = typingFrames[fi % 4] ?? typingFrames[0];
    px(ctx, tf.lx, tf.ly, 2, 1, fi % 2 ? colors.accent : colors.bodyLight);
    px(ctx, tf.rx, tf.ry, 2, 1, fi % 2 ? colors.bodyLight : colors.accent);
    drawGearIcon(ctx, x + 14, y - 1 + dy, colors.accent, frame);
  } else if (status === 'reading') {
    // Phase 12.5: Reading with head-tilt — head shifts +1px right on frame 1
    const readFrame = animState?.frameIndex ?? 0;
    const headShift = readFrame % 2 === 1 ? 1 : 0;
    // Redraw eye highlight shifted to simulate scanning motion
    if (headShift) {
      px(ctx, x + 7, y + 3 + dy, 1, 1, '#e0e0e8');  // right-shifted eye glint
    }
    // Document with page-turn highlight
    px(ctx, x + 13 + headShift, y + 7 + dy, 3, 4, readFrame % 2 ? '#d0d0d8' : '#e0e0e8');
    px(ctx, x + 14 + headShift, y + 8 + dy, 1, 1, colors.body);
    px(ctx, x + 14 + headShift, y + 9 + dy, 1, 1, colors.body);
    drawMagnifierIcon(ctx, x + 14, y - 1 + dy, colors.accent);
  } else if (status === 'blocked') {
    // Red flash on body
    const blinkOn = Math.floor(frame * 0.1) % 2;
    if (blinkOn) {
      px(ctx, x + 5, y + 8 + dy, 6, 2, '#f43f5e');
    }
    // 5×5 warning icon above-right
    drawWarningIcon(ctx, x + 14, y - 1 + dy, frame);
  } else if (status === 'waiting') {
    // 5×5 hourglass micro-icon above head
    drawHourglassIcon(ctx, x + 7, y - 4 + dy, colors.accent, frame);
  }
}

// ── 5×5 Status Micro-Icons ──

/** Gear icon (5×5) — spinning animation for typing/working */
function drawGearIcon(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, frame: number) {
  const phase = Math.floor(frame * 0.1) % 2;
  if (phase === 0) {
    // Gear shape A
    px(ctx, x + 1, y, 3, 1, color);     // top
    px(ctx, x, y + 1, 1, 3, color);     // left
    px(ctx, x + 4, y + 1, 1, 3, color); // right
    px(ctx, x + 1, y + 4, 3, 1, color); // bottom
    px(ctx, x + 1, y + 1, 3, 3, color); // center
  } else {
    // Gear shape B (rotated teeth)
    px(ctx, x + 2, y, 1, 1, color);     // top tooth
    px(ctx, x, y + 2, 1, 1, color);     // left tooth
    px(ctx, x + 4, y + 2, 1, 1, color); // right tooth
    px(ctx, x + 2, y + 4, 1, 1, color); // bottom tooth
    px(ctx, x + 1, y + 1, 3, 3, color); // center
  }
  // Center hole
  px(ctx, x + 2, y + 2, 1, 1, '#0c0a06');
}

/** Magnifier icon (5×5) — for reading status */
function drawMagnifierIcon(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  // Lens circle (3×3)
  px(ctx, x + 1, y, 2, 1, color);
  px(ctx, x, y + 1, 1, 2, color);
  px(ctx, x + 3, y + 1, 1, 2, color);
  px(ctx, x + 1, y + 3, 2, 1, color);
  // Handle
  px(ctx, x + 3, y + 3, 1, 1, color);
  px(ctx, x + 4, y + 4, 1, 1, color);
  // Lens highlight
  px(ctx, x + 1, y + 1, 1, 1, '#e0e0e8');
}

/** Warning icon (5×5) — blinking triangle for blocked */
function drawWarningIcon(ctx: CanvasRenderingContext2D, x: number, y: number, frame: number) {
  const on = Math.floor(frame * 0.12) % 2;
  const c = on ? '#f43f5e' : '#7a1f2f';
  // Triangle
  px(ctx, x + 2, y, 1, 1, c);
  px(ctx, x + 1, y + 1, 3, 1, c);
  px(ctx, x + 1, y + 2, 3, 1, c);
  px(ctx, x, y + 3, 5, 1, c);
  px(ctx, x, y + 4, 5, 1, c);
  // Exclamation
  if (on) {
    px(ctx, x + 2, y + 1, 1, 2, '#e0e0e8');
    px(ctx, x + 2, y + 4, 1, 1, '#e0e0e8');
  }
}

/** Extract tool hint from displayActivity for monitor VFX.
 * Claude gets tool-specific hints (read/write). Codex/Gemini get generic 'active'.
 * This is NOT tool-specific truth for Codex/Gemini — just "doing something". */
export function extractToolHint(
  displayActivity: string | undefined,
  identity: string,
): 'read' | 'write' | 'active' | null {
  if (!displayActivity) return null;
  // Only Claude has reliable tool data from hooks
  if (identity === 'claude') {
    if (displayActivity.startsWith('Using Read') || displayActivity.startsWith('Using Grep') || displayActivity.startsWith('Using Glob')) {
      return 'read';
    }
    if (displayActivity.startsWith('Using Write') || displayActivity.startsWith('Using Edit') || displayActivity.startsWith('Using Bash')) {
      return 'write';
    }
    // Claude: no match = no VFX (don't show generic bar for stale/unknown activity)
    return null;
  }
  // Codex/Gemini only: generic activity fallback
  return 'active';
}

/** Hourglass icon (5×5) — animated sand for waiting */
function drawHourglassIcon(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, frame: number) {
  const phase = Math.floor(frame * 0.05) % 4;
  // Frame top/bottom
  px(ctx, x, y, 5, 1, color);
  px(ctx, x, y + 4, 5, 1, color);
  // Glass walls
  px(ctx, x, y + 1, 1, 1, color);
  px(ctx, x + 4, y + 1, 1, 1, color);
  px(ctx, x, y + 3, 1, 1, color);
  px(ctx, x + 4, y + 3, 1, 1, color);
  // Neck
  px(ctx, x + 2, y + 2, 1, 1, color);
  // Sand (animated)
  const sandColor = '#fcd34d';
  if (phase < 2) {
    // Sand in top
    px(ctx, x + 1, y + 1, 3, 1, sandColor);
    // Sand grain falling
    if (phase === 1) px(ctx, x + 2, y + 3, 1, 1, sandColor);
  } else {
    // Sand in bottom
    px(ctx, x + 1, y + 3, 3, 1, sandColor);
    // Sand grain falling
    if (phase === 2) px(ctx, x + 2, y + 1, 1, 1, sandColor);
  }
}
