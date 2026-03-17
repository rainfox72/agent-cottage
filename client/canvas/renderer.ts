import type { AgentLabelInfo } from './renderShared';
export type { RenderState, AgentLabelInfo } from './renderShared';
import type { RenderState } from './renderShared';
import type { HitBox, Drawable } from './layout';
import { enqueuePrimaryAgents, enqueueSubAgents, enqueueArchiveTransitions } from './renderAgents';
import { enqueueOverlays } from './renderOverlays';
import { renderEffects } from './renderEffects';
import { ensureBgCache, invalidateBgCache, renderDynamicBackground, enqueueBackgroundDrawables } from './renderBackground';
import { getAgentRenderPosition } from './seats';
import type { AgentRenderPosition } from './seats';

export class OfficeRenderer {
  private hitBoxes: HitBox[] = [];
  private _agentLabels: AgentLabelInfo[] = [];

  /** Force cache rebuild (call if layout changes at runtime) */
  invalidateBgCache() {
    invalidateBgCache();
  }

  /** Get current agent label positions (scene-space, updated each render) */
  get agentLabels(): AgentLabelInfo[] {
    return this._agentLabels;
  }

  /** Last computed agent positions (scene-space), for snapshotting into transitions */
  private _lastAgentPositions: Record<string, { x: number; y: number; facing?: import('./facing').Facing }> = {};
  get lastAgentPositions() { return this._lastAgentPositions; }

  render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderState, animFrame: number) {
    // Blit cached static background
    const bg = ensureBgCache();
    ctx.drawImage(bg, 0, 0);
    this.hitBoxes = [];
    this._agentLabels = [];

    // Dynamic background: circadian, lamps, TV, fridge, coffee steam, cat, mug
    renderDynamicBackground(ctx, animFrame);

    // ── Build render queue ──
    const drawables: Drawable[] = [];

    // Pre-compute all agent positions using seat registry
    const agentPositions: Record<string, AgentRenderPosition> = {};

    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'primary') {
        agentPositions[agent.id] = getAgentRenderPosition(agent.id, 'primary', agent.status);
      }
    }
    // Sub-agents (seats assigned in store on spawn, NOT here in render)
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'sub') {
        agentPositions[agent.id] = getAgentRenderPosition(agent.id, 'sub', agent.status);
      }
    }

    // Background drawables: server LEDs, water cooler steam, monitor content/glow
    enqueueBackgroundDrawables(drawables, state, animFrame);

    // Add primary agent drawables
    enqueuePrimaryAgents(drawables, this.hitBoxes, this._agentLabels, state, animFrame, agentPositions);

    // Add sub-agent drawables
    enqueueSubAgents(drawables, this.hitBoxes, this._agentLabels, state, animFrame, agentPositions);

    // Snapshot positions for archive transitions (include facing for E/W preservation)
    this._lastAgentPositions = {};
    for (const [id, pos] of Object.entries(agentPositions)) {
      this._lastAgentPositions[id] = { x: pos.x, y: pos.y, facing: pos.facing };
    }

    // ── Render fading-out archive transitions ──
    enqueueArchiveTransitions(drawables, state, animFrame, agentPositions);

    // ── Overlays: huddle zones, handoff arcs, furniture foreground ──
    enqueueOverlays(drawables, state, animFrame, agentPositions);

    // ── Sort and draw (with error boundary per drawable) ──
    // Stable sort: agents at same Y sort by layer, then insertion order
    drawables.sort((a, b) => a.sortY - b.sortY || a.layer - b.layer);
    for (const d of drawables) {
      try {
        d.draw(ctx);
      } catch (err) {
        // One bad drawable must not kill the entire render loop
        console.warn('[render] Drawable error:', err);
      }
    }

    // ── Post-sort effects: particles + dust motes ──
    renderEffects(ctx, animFrame);
  }

  hitTest(x: number, y: number): string | null {
    for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
      const box = this.hitBoxes[i];
      if (x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height) {
        return box.agentId;
      }
    }
    return null;
  }
}
