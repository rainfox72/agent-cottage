import type { AgentProjection, AgentState } from '@shared/types';
import { drawFloor, drawDesk, DESK_POSITIONS, getSubAgentPosition, TILE_SIZE } from './layout';
import type { HitBox } from './layout';
import { drawAgent, drawRoleBadge, drawSpeechBubble, drawParentLink, getColors, getSubAgentColors } from './sprites';

export interface RenderState {
  agents: AgentProjection;
  selectedAgentId: string | null;
}

export class OfficeRenderer {
  private hitBoxes: HitBox[] = [];

  render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderState, animFrame: number) {
    ctx.clearRect(0, 0, width, height);
    this.hitBoxes = [];

    // Floor tiles
    drawFloor(ctx, width, height);

    // Draw desks for known positions
    for (const [agentId, pos] of Object.entries(DESK_POSITIONS)) {
      const agent = state.agents.active[agentId];
      const colors = getColors(agentId);
      drawDesk(ctx, pos.deskX, pos.deskY, colors.bodyLight);

      // Draw chair indicator if agent is present
      if (agent) {
        ctx.fillStyle = colors.shadow;
        ctx.globalAlpha = 0.3;
        ctx.fillRect(pos.agentX * TILE_SIZE + 4, (pos.agentY + 1) * TILE_SIZE - 4, TILE_SIZE - 8, 6);
        ctx.globalAlpha = 1;
      }
    }

    // Collect agent positions for parent-child links
    const agentPositions: Record<string, { x: number; y: number }> = {};

    // Draw primary agents at their desk positions
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'primary') {
        const pos = DESK_POSITIONS[agent.id];
        if (!pos) continue;

        const ax = pos.agentX * TILE_SIZE + TILE_SIZE / 2;
        const ay = pos.agentY * TILE_SIZE;
        agentPositions[agent.id] = { x: ax, y: ay };

        const colors = getColors(agent.identity);

        // Selection highlight
        if (state.selectedAgentId === agent.id) {
          ctx.strokeStyle = colors.bodyLight;
          ctx.lineWidth = 2;
          ctx.strokeRect(
            ax - 16, ay - 4,
            32, 40,
          );
          ctx.fillStyle = colors.bodyLight;
          ctx.globalAlpha = 0.05;
          ctx.fillRect(ax - 16, ay - 4, 32, 40);
          ctx.globalAlpha = 1;
        }

        drawAgent(ctx, ax - 12, ay, colors, true, agent.status, animFrame + hashStr(agent.id));

        // Role badge
        if (agent.currentRole) {
          drawRoleBadge(ctx, ax, ay, agent.currentRole, colors);
        }

        // Speech bubble
        if (agent.displayActivity) {
          const bubbleY = agent.currentRole ? ay - 28 : ay;
          drawSpeechBubble(ctx, ax, bubbleY, agent.displayActivity, colors);
        }

        // Name label
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = colors.bodyLight;
        ctx.textAlign = 'center';
        ctx.fillText(agent.name, ax, ay + 40);

        // Hit box
        this.hitBoxes.push({
          agentId: agent.id,
          x: ax - 16,
          y: ay - 4,
          width: 32,
          height: 44,
        });
      }
    }

    // Draw sub-agents
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'sub' && agent.parentId) {
        const parentPos = agentPositions[agent.parentId];
        if (!parentPos) continue;

        const parent = state.agents.active[agent.parentId];
        const parentDeskPos = parent ? DESK_POSITIONS[parent.id] : null;
        const childIndex = parent ? parent.childIds.indexOf(agent.id) : 0;

        let subPos;
        if (parentDeskPos) {
          subPos = getSubAgentPosition(parentDeskPos.agentX, parentDeskPos.agentY, childIndex);
        } else {
          subPos = { x: parentPos.x + 60, y: parentPos.y + 60 };
        }

        agentPositions[agent.id] = subPos;

        const colors = getSubAgentColors(agent.identity);

        // Parent-child link
        drawParentLink(ctx, parentPos.x, parentPos.y + 20, subPos.x + 8, subPos.y + 8, getColors(agent.identity));

        // Selection highlight
        if (state.selectedAgentId === agent.id) {
          ctx.strokeStyle = colors.bodyLight;
          ctx.lineWidth = 1;
          ctx.strokeRect(subPos.x - 4, subPos.y - 4, 24, 28);
        }

        drawAgent(ctx, subPos.x, subPos.y, colors, false, agent.status, animFrame + hashStr(agent.id));

        // Speech bubble for sub-agent
        if (agent.displayActivity) {
          drawSpeechBubble(ctx, subPos.x + 8, subPos.y, agent.displayActivity, colors);
        }

        // Name label
        ctx.font = '8px "JetBrains Mono", monospace';
        ctx.fillStyle = colors.bodyLight;
        ctx.textAlign = 'center';
        ctx.fillText(agent.name, subPos.x + 8, subPos.y + 24);

        // Hit box
        this.hitBoxes.push({
          agentId: agent.id,
          x: subPos.x - 4,
          y: subPos.y - 4,
          width: 24,
          height: 28,
        });
      }
    }
  }

  hitTest(x: number, y: number): string | null {
    // Check in reverse order (top-most first)
    for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
      const box = this.hitBoxes[i];
      if (x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height) {
        return box.agentId;
      }
    }
    return null;
  }
}

// Simple string hash for varied animation offsets
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 1000;
}
