import type { Drawable } from './layout';
import {
  drawSharedTableFront, drawRoundTableFront, drawSofaFront,
  PALETTE, LAYER,
  SHARED_TABLE, ROUND_TABLE, SOFA,
  WORKSTATIONS, SCENE_WIDTH, SCENE_HEIGHT,
} from './layout';
import type { RenderState } from './renderShared';
import type { AgentRenderPosition } from './seats';
import type { AttentionItem } from '@shared/attention';
import { getCatEyeGlint } from './pet';
import { getCircadianState } from './circadian';

/** Maximum alpha for any operational overlay — keeps circadian dominant */
const MAX_OPS_OVERLAY_ALPHA = 0.08;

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

  // ── Phase 14c: Desk operational indicators ──
  drawDeskIndicators(drawables, state, animFrame);

  // ── Phase 14c: Attention-severity ambient overlay ──
  drawOpsOverlay(drawables, state, animFrame);

  // Phase 15d: Cat eye glint (night only)
  const circadianState = getCircadianState();
  const glint = getCatEyeGlint(animFrame, circadianState.isNight);
  if (glint) {
    drawables.push({
      sortY: glint.y,
      layer: LAYER.DEFAULT,
      draw: (c) => {
        c.save();
        c.globalAlpha = 0.5;
        c.fillStyle = '#f2e6a2';
        c.fillRect(glint.x, glint.y, 2, 1);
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

// ── Phase 14c: Helpers ──

const PRIMARY_IDENTITIES = ['claude', 'codex', 'gemini'] as const;
const AMBER_INDICATOR = '#d89040';
const PAPER_COLOR = PALETTE.surfaceLight || '#e0e0d8';

/** Get the highest severity among attention items for a given agent identity */
function getHighestSeverity(items: AttentionItem[]): 'critical' | 'warning' | 'info' | null {
  if (items.length === 0) return null;
  if (items.some(i => i.severity === 'critical')) return 'critical';
  if (items.some(i => i.severity === 'warning')) return 'warning';
  return 'info';
}

/** Find attention items for an agent by identity (agentId on items may match identity) */
function getAttentionForAgent(attention: AttentionItem[], agentId: string): AttentionItem[] {
  return attention.filter(i => i.agentId === agentId);
}

// ── Task 14: Desk Operational Indicators ──

/** Draw per-agent desk cues: warning/critical indicators, pending paper stacks, completed task stacks */
function drawDeskIndicators(
  drawables: Drawable[],
  state: RenderState,
  animFrame: number,
) {
  const attention = state.attention || [];
  const tasks = state.tasks?.tasks || {};

  for (const identity of PRIMARY_IDENTITIES) {
    const ws = WORKSTATIONS[identity];
    if (!ws) continue;

    const agentItems = getAttentionForAgent(attention, identity);
    const severity = getHighestSeverity(agentItems);
    const deskSurfaceY = ws.deskY + 1; // desk top surface
    const deskRightX = ws.deskX + ws.deskW - 4; // near right edge of desk

    // Warning/critical amber indicator on desk edge
    if (severity === 'warning' || severity === 'critical') {
      const indicatorX = deskRightX;
      const indicatorY = deskSurfaceY;
      drawables.push({
        sortY: ws.deskY + ws.deskH,
        layer: LAYER.DEFAULT,
        draw: (c) => {
          // Critical: blink at max 2Hz (toggle every 30 frames at ~60fps mapped to animFrame)
          if (severity === 'critical') {
            const visible = Math.floor(animFrame / 30) % 2 === 0;
            if (!visible) return;
          }
          c.save();
          c.globalAlpha = 0.6;
          c.fillStyle = AMBER_INDICATOR;
          c.fillRect(indicatorX, indicatorY, 2, 1);
          c.restore();
        },
      });
    }

    // Pending tasks while idle (>5min): paper rectangles on desk
    const agent = Object.values(state.agents.active).find(a => a.identity === identity);
    const isIdle = agent && agent.status === 'idle';
    const pendingTasks = Object.values(tasks).filter(
      t => t.assigneeId === identity && (t.status === 'pending' || t.status === 'in_progress')
    );

    if (isIdle && pendingTasks.length > 0) {
      const paperCount = Math.min(2, pendingTasks.length);
      const paperX = ws.deskX + 4;
      const paperY = deskSurfaceY;
      drawables.push({
        sortY: ws.deskY + ws.deskH,
        layer: LAYER.DEFAULT,
        draw: (c) => {
          c.save();
          for (let i = 0; i < paperCount; i++) {
            // Paper rectangle
            c.globalAlpha = 0.7;
            c.fillStyle = PAPER_COLOR;
            c.fillRect(paperX + i * 2, paperY - i, 3, 1);
            // 1px shadow bottom edge
            c.globalAlpha = 0.3;
            c.fillStyle = PALETTE.shadow;
            c.fillRect(paperX + i * 2, paperY - i + 1, 3, 1);
          }
          c.restore();
        },
      });
    }

    // Completed tasks this session: small stack on desk corner
    const completedTasks = Object.values(tasks).filter(
      t => t.assigneeId === identity && t.status === 'done'
    );

    if (completedTasks.length > 0) {
      const stackHeight = Math.min(4, completedTasks.length); // max 4px height
      const stackX = ws.deskX + ws.deskW - 8;
      const stackY = deskSurfaceY;
      drawables.push({
        sortY: ws.deskY + ws.deskH,
        layer: LAYER.DEFAULT,
        draw: (c) => {
          c.save();
          c.globalAlpha = 0.5;
          c.fillStyle = '#e0e0d8';
          c.fillRect(stackX, stackY - stackHeight + 1, 2, stackHeight);
          c.restore();
        },
      });
    }
  }
}

// ── Task 15: Attention-Severity Ambient Overlay ──

const SEVERITY_COLORS = {
  warning: { r: 216, g: 144, b: 64 },  // warm amber
  critical: { r: 100, g: 140, b: 180 }, // cool desaturated
} as const;

/** Draw desk-local severity tints and optional room-wide secondary tint */
function drawOpsOverlay(
  drawables: Drawable[],
  state: RenderState,
  animFrame: number,
) {
  const attention = state.attention || [];
  if (attention.length === 0) return;

  let agentsWithSeverity = 0;
  let highestRoomSeverity: 'warning' | 'critical' | null = null;

  for (const identity of PRIMARY_IDENTITIES) {
    const ws = WORKSTATIONS[identity];
    if (!ws) continue;

    const agentItems = getAttentionForAgent(attention, identity);
    const severity = getHighestSeverity(agentItems);
    if (severity !== 'warning' && severity !== 'critical') continue;

    agentsWithSeverity++;
    if (severity === 'critical') highestRoomSeverity = 'critical';
    else if (!highestRoomSeverity) highestRoomSeverity = 'warning';

    // Desk-local tint: ~48x20px area centered on desk
    const tintColor = SEVERITY_COLORS[severity];
    const tintAlpha = 0.06; // within MAX_OPS_OVERLAY_ALPHA budget
    const tintX = ws.deskX - 2;
    const tintY = ws.deskY - 2;
    const tintW = Math.min(48, ws.deskW + 4);
    const tintH = 20;

    drawables.push({
      sortY: ws.deskY - 1,
      layer: LAYER.GLOW,
      draw: (c) => {
        c.save();
        c.globalAlpha = tintAlpha;
        c.fillStyle = `rgb(${tintColor.r},${tintColor.g},${tintColor.b})`;
        c.fillRect(tintX, tintY, tintW, tintH);
        c.restore();
      },
    });
  }

  // Room-wide secondary tint: only when >=2 agents have warning/critical
  if (agentsWithSeverity >= 2 && highestRoomSeverity) {
    const roomColor = SEVERITY_COLORS[highestRoomSeverity];
    const roomAlpha = 0.03; // very subtle, well under MAX_OPS_OVERLAY_ALPHA

    drawables.push({
      sortY: 0,
      layer: LAYER.GLOW,
      draw: (c) => {
        c.save();
        c.globalAlpha = roomAlpha;
        c.fillStyle = `rgb(${roomColor.r},${roomColor.g},${roomColor.b})`;
        c.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);
        c.restore();
      },
    });
  }
}
