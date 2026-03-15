import type { AgentStatus, AgentIdentity } from '@shared/types';

export interface SpriteColors {
  body: string;
  bodyLight: string;
  screen: string;
  accent: string;
  shadow: string;
}

const IDENTITY_COLORS: Record<string, SpriteColors> = {
  claude: {
    body: '#5b52d4',
    bodyLight: '#7c6ff7',
    screen: '#a59bff',
    accent: '#c4beff',
    shadow: '#3a3490',
  },
  codex: {
    body: '#1a9a60',
    bodyLight: '#34d399',
    screen: '#6ee7b7',
    accent: '#a7f3d0',
    shadow: '#0d6b40',
  },
  gemini: {
    body: '#b8860b',
    bodyLight: '#fbbf24',
    screen: '#fcd34d',
    accent: '#fde68a',
    shadow: '#8b6508',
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

// Draw a pixel-art agent sprite
export function drawAgent(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  colors: SpriteColors,
  isPrimary: boolean,
  status: AgentStatus,
  animFrame: number,
) {
  const s = isPrimary ? 3 : 2; // pixel scale
  const w = isPrimary ? 8 : 6;  // width in pixels
  const h = isPrimary ? 11 : 8;  // height in pixels

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Idle bobble animation
  let bobY = 0;
  if (status === 'idle') {
    bobY = Math.sin(animFrame * 0.05) * s;
  } else if (status === 'typing') {
    bobY = Math.sin(animFrame * 0.15) * (s * 0.5);
  }

  const px = (px: number, py: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(px * s, py * s + bobY, w * s, h * s);
  };

  // Shadow
  px(1, h, w - 2, 1, 'rgba(0,0,0,0.3)');

  // Body
  px(2, 0, w - 4, 1, colors.body);          // top head
  px(1, 1, w - 2, 1, colors.body);          // head sides
  px(0, 2, w, h - 4, colors.body);          // torso

  // Face / Screen area
  px(2, 2, w - 4, 2, colors.screen);        // face/screen

  // Eyes (blink on certain frames)
  const blink = animFrame % 120 < 3;
  if (!blink) {
    px(2, 2, 1, 1, colors.shadow);           // left eye
    px(w - 3, 2, 1, 1, colors.shadow);       // right eye
  }

  // Status indicator on body
  if (status === 'typing') {
    // Typing hands animation
    const handFrame = Math.floor(animFrame * 0.2) % 2;
    px(1, h - 3, 1, 1, handFrame ? colors.accent : colors.bodyLight);
    px(w - 2, h - 3, 1, 1, handFrame ? colors.bodyLight : colors.accent);
  } else if (status === 'reading') {
    // Small "page" in front
    px(w - 1, 3, 1, 2, colors.accent);
  } else if (status === 'blocked') {
    // Red warning on screen
    const blinkOn = Math.floor(animFrame * 0.1) % 2;
    if (blinkOn) {
      px(2, 3, w - 4, 1, '#f43f5e');
    }
  } else if (status === 'waiting') {
    // Clock animation
    const clockFrame = Math.floor(animFrame * 0.05) % 4;
    const offsets = [[1, 0], [1, 1], [0, 1], [0, 0]];
    px(3 + offsets[clockFrame][0], 3 + offsets[clockFrame][1], 1, 1, colors.accent);
  }

  // Legs
  px(2, h - 2, 1, 2, colors.shadow);
  px(w - 3, h - 2, 1, 2, colors.shadow);

  // Highlight edge
  px(0, 2, 1, 1, colors.bodyLight);

  ctx.restore();
}

// Draw role badge above agent
export function drawRoleBadge(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  role: string,
  colors: SpriteColors,
) {
  ctx.save();
  ctx.font = '9px "JetBrains Mono", monospace';
  const metrics = ctx.measureText(role);
  const padX = 4;
  const padY = 2;
  const bw = metrics.width + padX * 2;
  const bh = 12 + padY * 2;
  const bx = Math.round(x - bw / 2);
  const by = Math.round(y - bh - 4);

  ctx.fillStyle = colors.shadow;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(bx, by, bw, bh);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = colors.body;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

  ctx.fillStyle = colors.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(role, Math.round(x), by + bh / 2);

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
  ctx.font = '10px "JetBrains Mono", monospace';

  const maxWidth = 140;
  const displayText = text.length > 22 ? text.slice(0, 20) + '...' : text;
  const metrics = ctx.measureText(displayText);
  const textWidth = Math.min(metrics.width, maxWidth);

  const padX = 6;
  const padY = 4;
  const bw = textWidth + padX * 2;
  const bh = 14 + padY * 2;
  const bx = Math.round(x - bw / 2);
  const by = Math.round(y - bh - 8);

  // Bubble background
  ctx.fillStyle = 'rgba(12, 12, 26, 0.92)';
  ctx.fillRect(bx, by, bw, bh);

  // Bubble border
  ctx.strokeStyle = colors.bodyLight;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

  // Tail
  ctx.fillStyle = 'rgba(12, 12, 26, 0.92)';
  ctx.fillRect(Math.round(x) - 2, by + bh, 4, 3);
  ctx.fillStyle = colors.bodyLight;
  ctx.fillRect(Math.round(x) - 3, by + bh, 1, 3);
  ctx.fillRect(Math.round(x) + 2, by + bh, 1, 3);

  // Text
  ctx.fillStyle = colors.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayText, Math.round(x), by + bh / 2);

  ctx.restore();
}

// Draw dashed line between parent and child
export function drawParentLink(
  ctx: CanvasRenderingContext2D,
  px: number, py: number,
  cx: number, cy: number,
  colors: SpriteColors,
) {
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = colors.bodyLight;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(cx, cy);
  ctx.stroke();
  ctx.restore();
}
