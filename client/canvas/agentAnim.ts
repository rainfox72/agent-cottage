// Per-agent animation state machine — client-side only, not persisted
// Driven from OfficeCanvas clock callback, consumed by drawAgent()

import type { AgentStatus } from '@shared/types';

export interface AgentAnimState {
  action: AgentStatus | 'walk';
  frameIndex: number;
  frameTimer: number;
  actionStartedAt: number;
}

const FRAME_CONFIG: Record<string, { frames: number; duration: number }> = {
  idle:    { frames: 6, duration: 250 },   // calm 1.5s cycle
  typing:  { frames: 4, duration: 100 },
  reading: { frames: 2, duration: 500 },
  walk:    { frames: 4, duration: 150 },
  waiting: { frames: 4, duration: 250 },
  blocked: { frames: 2, duration: 200 },
};

const animStates = new Map<string, AgentAnimState>();

export function getAnimState(agentId: string): AgentAnimState | undefined {
  return animStates.get(agentId);
}

export function tickAgentAnim(agentId: string, status: AgentStatus | 'walk', deltaMs: number): void {
  let state = animStates.get(agentId);
  const action = status as AgentAnimState['action'];

  if (!state || state.action !== action) {
    state = { action, frameIndex: 0, frameTimer: 0, actionStartedAt: Date.now() };
    animStates.set(agentId, state);
    return;
  }

  const config = FRAME_CONFIG[action] ?? FRAME_CONFIG.idle;
  state.frameTimer += deltaMs;

  if (state.frameTimer >= config.duration) {
    state.frameTimer -= config.duration;
    state.frameIndex = (state.frameIndex + 1) % config.frames;
  }
}

export function resetAgentAnims(): void {
  animStates.clear();
}
