import type { AgentProjection, TaskProjection } from '@shared/types';
import type { AttentionItem } from '@shared/attention';
import type { TransitionAgent } from '../store/state';

export interface RenderState {
  agents: AgentProjection;
  selectedAgentId: string | null;
  transitionAgents: Record<string, TransitionAgent>;
  handoffTransitions?: Array<{ fromAgentId: string; toAgentId: string; startTime: number }>;
  /** Global activity level 0-1 driving ambient effects (event frequency) */
  activityScalar?: number;
  /** Attention items from the issue evaluator */
  attention?: AttentionItem[];
  /** Task projections for desk indicator cues */
  tasks?: TaskProjection;
}

/** Screen-space label position info exposed for HTML overlay */
export interface AgentLabelInfo {
  agentId: string;
  name: string;
  identity: string;
  currentRole?: string;
  kind: string;
  /** Scene-space X (center of agent) */
  sceneX: number;
  /** Scene-space Y (top of agent) */
  sceneY: number;
}

const TRANSITION_DURATION = 500;

export function getTransitionAlpha(transition: TransitionAgent | undefined): number {
  if (!transition) return 1;
  const elapsed = Date.now() - transition.startTime;
  const progress = Math.min(elapsed / TRANSITION_DURATION, 1);
  if (transition.type === 'spawn') return progress; // 0 → 1
  return 1 - progress; // 1 → 0
}

export function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 1000;
}
