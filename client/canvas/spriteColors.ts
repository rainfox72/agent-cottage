import type { AgentIdentity } from '@shared/types';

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
export function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
