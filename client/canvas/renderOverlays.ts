import type { Drawable } from './layout';
import {
  drawSharedTableFront, drawRoundTableFront, drawSofaFront,
  PALETTE, LAYER,
  SHARED_TABLE, ROUND_TABLE, SOFA,
} from './layout';
import type { RenderState } from './renderShared';
import type { AgentRenderPosition } from './seats';

/** Enqueue collaborative huddle zones, handoff arcs, and furniture foreground overlays */
export function enqueueOverlays(
  drawables: Drawable[],
  state: RenderState,
  animFrame: number,
  agentPositions: Record<string, AgentRenderPosition>,
) {
  // ── Collaborative huddle zones ──
  // Draw workflow zone halos for agents sharing the same workflowId
  const workflowGroups = new Map<string, Array<{ x: number; y: number; identity: string }>>();
  for (const agent of Object.values(state.agents.active)) {
    if (agent.workflowId && agentPositions[agent.id]) {
      const pos = agentPositions[agent.id];
      if (!workflowGroups.has(agent.workflowId)) {
        workflowGroups.set(agent.workflowId, []);
      }
      workflowGroups.get(agent.workflowId)!.push({ x: pos.x, y: pos.y, identity: agent.identity });
    }
  }
  for (const [, members] of workflowGroups) {
    if (members.length < 2) continue;
    // Compute bounding center and radius
    const cx = members.reduce((s, m) => s + m.x, 0) / members.length;
    const cy = members.reduce((s, m) => s + m.y, 0) / members.length;
    const maxDist = Math.max(30, ...members.map(m => Math.hypot(m.x - cx, m.y - cy)));
    const sortY = cy;
    const breath = 0.02 + 0.01 * Math.sin(animFrame * 0.03); // very subtle breathing
    const dashOffset = animFrame * 0.3; // slow marching ants
    drawables.push({
      sortY,
      layer: LAYER.GLOW,
      draw: (c) => {
        c.save();
        // Subtle dashed outline instead of filled ellipse
        c.globalAlpha = breath * 3; // outline is thinner so needs slightly more alpha
        c.strokeStyle = PALETTE.shadow;
        c.lineWidth = 1;
        c.setLineDash([3, 3]);
        c.lineDashOffset = dashOffset;
        c.beginPath();
        c.ellipse(cx + 5, cy + 8, maxDist + 15, maxDist * 0.6 + 10, 0, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      },
    });
  }

  // ── Handoff arc animations ──
  const HANDOFF_DURATION_MS = 500;
  for (const handoff of (state.handoffTransitions || [])) {
    const fromPos = agentPositions[handoff.fromAgentId];
    const toPos = agentPositions[handoff.toAgentId];
    if (!fromPos || !toPos) continue;
    const elapsed = Date.now() - handoff.startTime;
    if (elapsed > HANDOFF_DURATION_MS) continue;
    const t = elapsed / HANDOFF_DURATION_MS;
    const alpha = 1 - t;
    // Simple arc: lerp x, parabolic y
    const px = fromPos.x + (toPos.x - fromPos.x) * t;
    const py = fromPos.y + (toPos.y - fromPos.y) * t - Math.sin(t * Math.PI) * 30;
    drawables.push({
      sortY: py,
      layer: LAYER.FOREGROUND,
      draw: (c) => {
        c.save();
        c.globalAlpha = alpha * 0.9;
        c.fillStyle = '#e0e0e8';
        c.fillRect(Math.round(px), Math.round(py), 2, 2);
        c.restore();
      },
    });
  }

  // ── Furniture foreground overlays (occlusion) ──
  drawables.push({
    sortY: SHARED_TABLE.y + SHARED_TABLE.h,
    layer: LAYER.FOREGROUND,
    draw: (c) => drawSharedTableFront(c),
  });
  drawables.push({
    sortY: ROUND_TABLE.cy + ROUND_TABLE.ry,
    layer: LAYER.FOREGROUND,
    draw: (c) => drawRoundTableFront(c),
  });
  drawables.push({
    sortY: SOFA.y + SOFA.h,
    layer: LAYER.FOREGROUND,
    draw: (c) => drawSofaFront(c),
  });
}
