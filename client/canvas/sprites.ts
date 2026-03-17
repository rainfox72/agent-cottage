import type { AgentStatus, AgentIdentity } from '@shared/types';
import { PALETTE } from './layout';
import type { AgentAnimState } from './agentAnim';

// ── Phase 12: Idle breathing frame offsets ──
const IDLE_DY = [0, 0, 0, 1, -1, 0];

function getIdleDy(status: AgentStatus, frame: number, animState?: AgentAnimState): number {
  if (animState && animState.action === 'idle') {
    return IDLE_DY[animState.frameIndex % 6] ?? 0;
  }
  // Fallback to sine-based for backwards compatibility
  if (status === 'idle') return Math.round(Math.sin(frame * 0.06) * 1);
  if (status === 'typing') return Math.round(Math.sin(frame * 0.15) * 0.5);
  return 0;
}

// ── Phase 12: Selective outline (key edges only) ──
function drawSelectiveOutline(ctx: CanvasRenderingContext2D, x: number, y: number, dy: number, shadowColor: string) {
  px(ctx, x + 6, y + dy, 4, 1, shadowColor);       // head top
  px(ctx, x + 3, y + 7 + dy, 1, 1, shadowColor);   // left shoulder
  px(ctx, x + 4, y + 13 + dy, 1, 2, shadowColor);  // left leg edge
  px(ctx, x + 11, y + 13 + dy, 1, 2, shadowColor); // right leg edge
}

export interface SpriteColors {
  body: string;
  bodyLight: string;
  screen: string;
  accent: string;
  shadow: string;
}

const IDENTITY_COLORS: Record<string, SpriteColors> = {
  claude: {
    body: '#9050a8',
    bodyLight: '#b070d0',
    screen: '#d0a0f0',
    accent: '#e0c0ff',
    shadow: '#603878',
  },
  codex: {
    body: '#1a9a60',
    bodyLight: '#34d399',
    screen: '#6ee7b7',
    accent: '#a7f3d0',
    shadow: '#0d6b40',
  },
  gemini: {
    body: '#c89020',
    bodyLight: '#f0b028',
    screen: '#ffd060',
    accent: '#ffe898',
    shadow: '#906810',
  },
};

export function getColors(identity: AgentIdentity): SpriteColors {
  return IDENTITY_COLORS[identity] || IDENTITY_COLORS.claude;
}

export function getSubAgentColors(identity: AgentIdentity): SpriteColors {
  const base = getColors(identity);
  return {
    body: base.bodyLight,
    bodyLight: base.accent,
    screen: base.accent,
    accent: '#ffffff',
    shadow: base.body,
  };
}

// ── Helper: draw a single pixel at scale ──
function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// ── 16×16 Agent Sprites with distinct silhouettes ──

/** Claude (The Orchestrator) — Rounded, friendly, center pulse stripe */
function drawClaudeSprite(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number, animState?: AgentAnimState) {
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

  // Status indicators
  drawStatusEffect(ctx, x, y, dy, colors, status, frame, animState);
}

/** Codex (The Builder) — Squat, solid, horizontal visor */
function drawCodexSprite(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number, animState?: AgentAnimState) {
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

  // Status indicators
  drawStatusEffect(ctx, x, y, dy, colors, status, frame, animState);
}

/** Gemini (The Creative) — Sleek, tapered, satellite dots */
function drawGeminiSprite(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number, animState?: AgentAnimState) {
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

  // Status indicators
  drawStatusEffect(ctx, x, y, dy, colors, status, frame, animState);
}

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

/** Status-dependent visual effects (shared across primary agents) */
function drawStatusEffect(ctx: CanvasRenderingContext2D, x: number, y: number, dy: number, colors: SpriteColors, status: AgentStatus, frame: number, animState?: AgentAnimState) {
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
    // Phase 12: Reading with head-tilt variation
    const readFrame = animState?.frameIndex ?? 0;
    const headShift = readFrame % 2 === 1 ? 1 : 0;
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

// ── North-facing variants ──

/** Primary agent facing north (back view) — simplified, no identity distinction */
function drawPrimaryAgentNorth(ctx: CanvasRenderingContext2D, x: number, y: number, colors: SpriteColors, status: AgentStatus, frame: number) {
  let bobY = 0;
  if (status === 'idle') bobY = Math.round(Math.sin(frame * 0.06) * 1);
  else if (status === 'typing') bobY = Math.round(Math.sin(frame * 0.15) * 0.5);
  const dy = bobY;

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
  facing: 'north' | 'south' = 'south',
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
    // North-facing: identity-neutral, no accessories (deliberate Phase 12 simplification)
    drawPrimaryAgentNorth(ctx, rx, ry, colors, status, animFrame);
  } else if (identity === 'codex') {
    drawCodexSprite(ctx, rx, ry, colors, status, animFrame, animState);
  } else if (identity === 'gemini') {
    drawGeminiSprite(ctx, rx, ry, colors, status, animFrame, animState);
  } else {
    drawClaudeSprite(ctx, rx, ry, colors, status, animFrame, animState);
  }

  ctx.restore();
}

// Draw speech bubble for displayActivity
export function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  text: string,
  colors: SpriteColors,
) {
  ctx.save();
  ctx.font = '5px monospace';

  const maxWidth = 70;
  const displayText = text.length > 14 ? text.slice(0, 12) + '..' : text;
  const metrics = ctx.measureText(displayText);
  const textWidth = Math.min(metrics.width, maxWidth);

  const padX = 3;
  const padY = 2;
  const bw = textWidth + padX * 2;
  const bh = 7 + padY * 2;
  const bx = Math.round(x - bw / 2);
  const by = Math.round(y - bh - 6);

  // Bubble background with pixel-art corners
  ctx.fillStyle = 'rgba(16, 14, 10, 0.92)';
  ctx.fillRect(bx + 1, by, bw - 2, bh);
  ctx.fillRect(bx, by + 1, bw, bh - 2);

  // Bubble border
  ctx.fillStyle = colors.bodyLight;
  // Top/bottom edges
  ctx.fillRect(bx + 1, by, bw - 2, 1);
  ctx.fillRect(bx + 1, by + bh - 1, bw - 2, 1);
  // Left/right edges
  ctx.fillRect(bx, by + 1, 1, bh - 2);
  ctx.fillRect(bx + bw - 1, by + 1, 1, bh - 2);

  // Tail (2px wide)
  ctx.fillStyle = 'rgba(16, 14, 10, 0.92)';
  ctx.fillRect(Math.round(x) - 1, by + bh, 2, 2);
  ctx.fillStyle = colors.bodyLight;
  ctx.fillRect(Math.round(x) - 2, by + bh, 1, 2);
  ctx.fillRect(Math.round(x) + 1, by + bh, 1, 2);

  // Text
  ctx.fillStyle = colors.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayText, Math.round(x), by + bh / 2);

  ctx.restore();
}

// ── Phase 12: Emote Icon System ──

const EMOTE_ICONS: Record<string, number[][]> = {
  thinking: [[0,0,0,0,0],[0,0,0,0,0],[1,0,1,0,1],[0,0,0,0,0],[0,0,0,0,0]],
  done:     [[0,0,0,0,0],[0,0,0,0,1],[0,0,0,1,0],[1,0,1,0,0],[0,1,0,0,0]],
  error:    [[1,0,0,0,1],[0,1,0,1,0],[0,0,1,0,0],[0,1,0,1,0],[1,0,0,0,1]],
  working:  [[0,1,0,1,0],[1,1,1,1,1],[0,1,0,1,0],[1,1,1,1,1],[0,1,0,1,0]],
  search:   [[0,1,1,0,0],[1,0,0,1,0],[1,0,0,1,0],[0,1,1,0,0],[0,0,0,1,1]],
};

function drawEmoteIcon(ctx: CanvasRenderingContext2D, x: number, y: number, icon: number[][], color: string) {
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      if (icon[row][col]) {
        ctx.fillStyle = color;
        ctx.fillRect(x + col, y + row, 1, 1);
      }
    }
  }
}

export function drawEmoteBubble(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  emoteId: string,
  colors: SpriteColors,
) {
  const icon = EMOTE_ICONS[emoteId];
  if (!icon) return;

  const bw = 9, bh = 9;
  const bx = Math.round(x - bw / 2);
  const by = Math.round(y - bh - 6);

  ctx.save();
  // Bubble bg
  ctx.fillStyle = 'rgba(16, 14, 10, 0.92)';
  ctx.fillRect(bx + 1, by, bw - 2, bh);
  ctx.fillRect(bx, by + 1, bw, bh - 2);

  // Border
  ctx.fillStyle = colors.bodyLight;
  ctx.fillRect(bx + 1, by, bw - 2, 1);
  ctx.fillRect(bx + 1, by + bh - 1, bw - 2, 1);
  ctx.fillRect(bx, by + 1, 1, bh - 2);
  ctx.fillRect(bx + bw - 1, by + 1, 1, bh - 2);

  // Tail with border
  ctx.fillStyle = 'rgba(16, 14, 10, 0.92)';
  ctx.fillRect(Math.round(x) - 1, by + bh, 2, 2);
  ctx.fillStyle = colors.bodyLight;
  ctx.fillRect(Math.round(x) - 2, by + bh, 1, 2);
  ctx.fillRect(Math.round(x) + 1, by + bh, 1, 2);

  // Icon
  drawEmoteIcon(ctx, bx + 2, by + 2, icon, colors.accent);
  ctx.restore();
}

/** Map agent status to emote ID. Returns null if text bubble should be used. */
export function getEmoteForActivity(status: AgentStatus, displayActivity?: string): string | null {
  // Text wins for specific displayActivity (refinement #2)
  if (displayActivity && displayActivity.startsWith('Using ')) return null;
  if (status === 'blocked') return 'error';
  if (status === 'waiting') return 'thinking';
  if (status === 'typing' && !displayActivity) return 'working';
  if (status === 'reading' && !displayActivity) return 'search';
  return null;
}

// ── Laptop sprites ──

/** Laptop sprite for table/round seats — drawn on table surface (8×5) */
export function drawLaptop(ctx: CanvasRenderingContext2D, x: number, y: number, screenColor: string) {
  ctx.save();
  // Base
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 8, 5);
  // Screen
  ctx.fillStyle = screenColor;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(x + 1, y + 1, 6, 3);
  ctx.globalAlpha = 1;
  // Hinge line
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y, 8, 1);
  ctx.restore();
}

/** Smaller laptop for sofa — on agent's lap (7×4) */
export function drawLaptopOnLap(ctx: CanvasRenderingContext2D, x: number, y: number, screenColor: string) {
  ctx.save();
  // Base
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 7, 4);
  // Screen
  ctx.fillStyle = screenColor;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(x + 1, y + 1, 5, 2);
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ── Sleep "zzz" animation (pixel-art, no fillText) ──

/** Draw a pixel-art "z" character at given position and size */
function drawPixelZ(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  // Horizontal top bar
  ctx.fillRect(x, y, size, 1);
  // Diagonal (step pattern)
  for (let i = 1; i < size; i++) {
    ctx.fillRect(x + size - 1 - i, y + i, 1, 1);
  }
  // Horizontal bottom bar
  ctx.fillRect(x, y + size - 1, size, 1);
}

/**
 * "zzz" sleep animation for idle agents on sofa.
 * 4-frame cycle, three z's floating upward at staggered positions.
 * Uses fillRect pixel patterns — consistent with pixel-art pipeline.
 */
export function drawSleepZzz(ctx: CanvasRenderingContext2D, x: number, y: number, animFrame: number) {
  ctx.save();
  ctx.fillStyle = PALETTE.white;
  const parentAlpha = ctx.globalAlpha; // preserve caller's compositing alpha

  // 4-frame cycle: each z bobs up/down independently
  const cycle = animFrame % 120;

  // z1: smallest, closest to head
  const z1Alpha = 0.4 + 0.2 * Math.sin(cycle * 0.08);
  const z1Y = y - 2 - Math.round(Math.sin(cycle * 0.06) * 1.5);
  ctx.globalAlpha = z1Alpha * parentAlpha;
  drawPixelZ(ctx, x + 2, z1Y, 3);

  // z2: medium, higher and offset right
  const z2Alpha = 0.5 + 0.1 * Math.sin(cycle * 0.07 + 1);
  const z2Y = y - 6 - Math.round(Math.sin(cycle * 0.05 + 0.5) * 2);
  ctx.globalAlpha = z2Alpha * parentAlpha;
  drawPixelZ(ctx, x + 5, z2Y, 4);

  // z3: largest, highest
  const z3Alpha = 0.3 + 0.3 * Math.sin(cycle * 0.05 + 2);
  const z3Y = y - 11 - Math.round(Math.sin(cycle * 0.04 + 1) * 2);
  ctx.globalAlpha = z3Alpha * parentAlpha;
  drawPixelZ(ctx, x + 8, z3Y, 5);

  ctx.restore();
}

// Draw dashed line between parent and child
export function drawParentLink(
  ctx: CanvasRenderingContext2D,
  px: number, py: number,
  cx: number, cy: number,
  colors: SpriteColors,
  animFrame: number = 0,
) {
  ctx.save();
  ctx.setLineDash([2, 2]);
  ctx.lineDashOffset = -(animFrame * 0.5);  // Phase 12: marching ants
  ctx.strokeStyle = colors.bodyLight;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(cx, cy);
  ctx.stroke();
  ctx.restore();
}
