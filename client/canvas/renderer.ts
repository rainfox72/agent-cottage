import type { AgentProjection, AgentState } from '@shared/types';
import type { TransitionAgent } from '../store/state';
import {
  drawFloor, drawWalls, drawDeskRear, drawDeskMonitor, drawDeskFront,
  drawServerRack, drawServerRackLEDs, drawWhiteboard, drawPlant, drawWaterCooler,
  drawCableRuns, drawChair, drawPngProps, drawDeskLampGlow, drawDeskLampBody, drawMonitorScreenContent,
  drawAuxDesk, drawSharedTable, drawRoundTable, drawSofa, drawSofaCoffeeTable,
  drawPerpendicularShelf,
  DESK_POSITIONS, WORKSTATIONS, getSubAgentPosition,
  SCENE_WIDTH, SCENE_HEIGHT, ROOM, PALETTE, PROP_POSITIONS, LAYER,
  LAMP_CONFIG, MONITOR_FLICKER,
  AUX_DESKS, SHARED_TABLE, ROUND_TABLE, SOFA, PERPENDICULAR_SHELF,
} from './layout';
import type { HitBox, Drawable } from './layout';
import { drawAgent, drawSpeechBubble, drawParentLink, getColors, getSubAgentColors } from './sprites';

export interface RenderState {
  agents: AgentProjection;
  selectedAgentId: string | null;
  transitionAgents: Record<string, TransitionAgent>;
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

export class OfficeRenderer {
  private hitBoxes: HitBox[] = [];
  private bgCache: HTMLCanvasElement | null = null;
  private _agentLabels: AgentLabelInfo[] = [];

  /** Render (or re-render) the static background: void, walls, floor */
  private ensureBgCache(): HTMLCanvasElement {
    if (this.bgCache) return this.bgCache;
    const bg = document.createElement('canvas');
    bg.width = SCENE_WIDTH;
    bg.height = SCENE_HEIGHT;
    const c = bg.getContext('2d')!;

    // Void fill
    c.fillStyle = PALETTE.void;
    c.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);

    // Walls
    drawWalls(c);

    // Floor tiles
    drawFloor(c);

    // Cable runs (subtle floor detail, drawn before desks)
    drawCableRuns(c);

    // Static props (non-animated parts)
    drawWhiteboard(c, PROP_POSITIONS.whiteboard.x, PROP_POSITIONS.whiteboard.y);
    drawServerRack(c, PROP_POSITIONS.serverRack.x, PROP_POSITIONS.serverRack.y);
    drawPlant(c, PROP_POSITIONS.plant.x, PROP_POSITIONS.plant.y);
    drawWaterCooler(c, PROP_POSITIONS.waterCooler.x, PROP_POSITIONS.waterCooler.y);

    // PNG props (bookshelf, painting, clock, bin, plants, etc.)
    drawPngProps(c);

    // Desk lamp glow (drawn before desks so glow is behind furniture)
    for (const [agentId, ws] of Object.entries(WORKSTATIONS)) {
      const lampCfg = LAMP_CONFIG[agentId as keyof typeof LAMP_CONFIG];
      if (lampCfg) {
        drawDeskLampGlow(c, ws.deskX, ws.deskY, lampCfg);
      }
    }

    // Static desk parts (rear surfaces + monitors — they don't move)
    for (const [agentId, ws] of Object.entries(WORKSTATIONS)) {
      const colors = getColors(agentId);
      // Desk shadow (deskW + 4px bleed)
      c.fillStyle = PALETTE.shadow;
      c.fillRect(ws.deskX - 2, ws.deskY + 18, ws.deskW + 4, 4);
      // Desk rear/top
      drawDeskRear(c, ws.deskX, ws.deskY, colors.bodyLight, ws.deskW);
      // Monitor
      drawDeskMonitor(c, ws.deskX, ws.deskY, colors.bodyLight, ws.monitorOffsetX, ws.monitorOffsetY);
      // Desk front panel
      drawDeskFront(c, ws.deskX, ws.deskY, ws.deskW);
      // Lamp body (on top of desk surface)
      const lampCfg = LAMP_CONFIG[agentId as keyof typeof LAMP_CONFIG];
      if (lampCfg) {
        drawDeskLampBody(c, ws.deskX, ws.deskY, lampCfg);
      }
    }

    // Auxiliary desks
    for (const desk of AUX_DESKS) {
      c.fillStyle = PALETTE.shadow;
      c.fillRect(desk.x - 1, desk.y + desk.h, desk.w + 2, 3);
      drawAuxDesk(c, desk);
    }

    // Shared table (static base — front edge is foreground overlay)
    drawSharedTable(c);

    // Round table (static base — front rim is foreground overlay)
    drawRoundTable(c);

    // Sofa + coffee table
    drawSofa(c);
    drawSofaCoffeeTable(c);

    // Perpendicular bookshelf divider
    drawPerpendicularShelf(c);

    this.bgCache = bg;
    return bg;
  }

  /** Force cache rebuild (call if layout changes at runtime) */
  invalidateBgCache() {
    this.bgCache = null;
  }

  /** Get current agent label positions (scene-space, updated each render) */
  get agentLabels(): AgentLabelInfo[] {
    return this._agentLabels;
  }

  /** Last computed agent positions (scene-space), for snapshotting into transitions */
  private _lastAgentPositions: Record<string, { x: number; y: number }> = {};
  get lastAgentPositions() { return this._lastAgentPositions; }

  render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderState, animFrame: number) {
    // Blit cached static background
    const bg = this.ensureBgCache();
    ctx.drawImage(bg, 0, 0);
    this.hitBoxes = [];
    this._agentLabels = [];

    // ── Build render queue ──
    const drawables: Drawable[] = [];

    // Collect agent positions for parent-child links
    const agentPositions: Record<string, { x: number; y: number }> = {};

    // Pre-compute positions
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'primary') {
        const pos = DESK_POSITIONS[agent.id];
        if (!pos) continue;
        agentPositions[agent.id] = { x: pos.agentX, y: pos.agentY };
      }
    }
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'sub' && agent.parentId) {
        const parent = state.agents.active[agent.parentId];
        const parentDeskPos = parent ? DESK_POSITIONS[parent.id] : null;
        const parentPos = agentPositions[agent.parentId];
        if (!parentPos) continue;
        const childIndex = Math.max(0, parent ? parent.childIds.indexOf(agent.id) : 0);
        if (parentDeskPos) {
          agentPositions[agent.id] = getSubAgentPosition(parentDeskPos.deskX, parentDeskPos.deskY, childIndex);
        } else {
          agentPositions[agent.id] = { x: parentPos.x + 30, y: parentPos.y + 30 };
        }
      }
    }

    // Server rack LEDs (dynamic — blinking per frame)
    drawables.push({
      sortY: PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h,
      layer: LAYER.DEFAULT,
      draw: (c) => {
        drawServerRackLEDs(c, PROP_POSITIONS.serverRack.x, PROP_POSITIONS.serverRack.y, animFrame);
      },
    });

    // Monitor screen content (dynamic — subtle alpha flicker per frame)
    for (const [agentId, ws] of Object.entries(WORKSTATIONS)) {
      const colors = getColors(agentId);
      const flickerCfg = MONITOR_FLICKER[agentId as keyof typeof MONITOR_FLICKER];
      const speed = flickerCfg?.speed ?? 0.08;
      const offset = hashStr(agentId);
      const alpha = 0.4 + Math.sin((animFrame + offset) * speed) * 0.03;

      drawables.push({
        sortY: ws.deskY + ws.monitorOffsetY + 10,
        layer: LAYER.DEFAULT,
        draw: (c) => {
          drawMonitorScreenContent(c, ws.deskX, ws.deskY, colors.bodyLight, alpha, ws.monitorOffsetX, ws.monitorOffsetY);
        },
      });
    }

    // Add primary agent drawables
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'primary') {
        const ws = WORKSTATIONS[agent.id];
        if (!ws) continue;

        const ax = ws.agentX;
        const ay = ws.agentY;
        const colors = getColors(agent.identity);
        const frame = animFrame + hashStr(agent.id);

        // Compute transition alpha
        const transition = state.transitionAgents[agent.id];
        const transAlpha = getTransitionAlpha(transition);

        // Selection glow (soft radial under agent)
        if (state.selectedAgentId === agent.id) {
          drawables.push({
            sortY: ay + 16,
            layer: LAYER.SHADOW,
            draw: (c) => {
              c.save();
              c.globalAlpha = 0.15 * transAlpha;
              c.fillStyle = colors.bodyLight;
              c.fillRect(ax - 14, ay + 13, 28, 8);
              c.globalAlpha = 0.08 * transAlpha;
              c.fillRect(ax - 16, ay + 11, 32, 12);
              c.restore();
            },
          });
        }

        // Chair (drawn behind agent, before desk front)
        drawables.push({
          sortY: ay + 16,
          layer: LAYER.SHADOW,
          draw: (c) => {
            c.save();
            c.globalAlpha = transAlpha;
            drawChair(c, ws.chairX, ws.chairY, colors.bodyLight);
            c.restore();
          },
        });

        // Agent shadow
        drawables.push({
          sortY: ay + 16,
          layer: LAYER.GLOW,
          draw: (c) => {
            c.save();
            c.globalAlpha = 0.35 * transAlpha;
            c.fillStyle = '#000';
            c.fillRect(ax - 6, ay + 16, 12, 3);
            c.restore();
          },
        });

        // Agent sprite
        drawables.push({
          sortY: ay + 16,
          layer: LAYER.DEFAULT,
          draw: (c) => {
            c.save();
            c.globalAlpha = transAlpha;
            drawAgent(c, ax - 8, ay, colors, true, agent.status, frame, agent.identity);
            c.restore();
          },
        });

        // Speech bubble (foreground layer so it's never occluded)
        if (agent.displayActivity) {
          drawables.push({
            sortY: ay - 4,
            layer: LAYER.FOREGROUND,
            draw: (c) => {
              c.save();
              c.globalAlpha = transAlpha;
              drawSpeechBubble(c, ax, ay - 4, agent.displayActivity!, colors);
              c.restore();
            },
          });
        }

        // Hit box (wider for 48px desk workstation)
        this.hitBoxes.push({
          agentId: agent.id,
          x: ax - 12,
          y: ay - 2,
          width: 24,
          height: 26,
        });

        // Label info for HTML overlay
        this._agentLabels.push({
          agentId: agent.id,
          name: agent.name,
          identity: agent.identity,
          currentRole: agent.currentRole,
          kind: agent.kind,
          sceneX: ax,
          sceneY: ay,
        });
      }
    }

    // Add sub-agent drawables
    for (const agent of Object.values(state.agents.active)) {
      if (agent.kind === 'sub' && agent.parentId) {
        const subPos = agentPositions[agent.id];
        const parentPos = agentPositions[agent.parentId];
        if (!subPos || !parentPos) continue;

        const colors = getSubAgentColors(agent.identity);
        const frame = animFrame + hashStr(agent.id);

        const transition = state.transitionAgents[agent.id];
        const transAlpha = getTransitionAlpha(transition);

        // Parent-child link (drawn behind everything at this Y)
        drawables.push({
          sortY: Math.min(parentPos.y, subPos.y),
          layer: LAYER.GLOW,
          draw: (c) => {
            c.save();
            c.globalAlpha = 0.4 * transAlpha;
            drawParentLink(c, parentPos.x, parentPos.y + 12, subPos.x + 5, subPos.y + 5, getColors(agent.identity));
            c.restore();
          },
        });

        // Sub-agent shadow
        drawables.push({
          sortY: subPos.y + 10,
          layer: LAYER.GLOW,
          draw: (c) => {
            c.save();
            c.globalAlpha = 0.35 * transAlpha;
            c.fillStyle = '#000';
            c.fillRect(subPos.x, subPos.y + 10, 10, 2);
            c.restore();
          },
        });

        // Selection glow for sub-agent
        if (state.selectedAgentId === agent.id) {
          drawables.push({
            sortY: subPos.y + 10,
            layer: LAYER.SHADOW,
            draw: (c) => {
              c.save();
              c.globalAlpha = 0.15 * transAlpha;
              c.fillStyle = colors.bodyLight;
              c.fillRect(subPos.x - 3, subPos.y + 8, 16, 5);
              c.restore();
            },
          });
        }

        // Sub-agent sprite
        drawables.push({
          sortY: subPos.y + 10,
          layer: LAYER.DEFAULT,
          draw: (c) => {
            c.save();
            c.globalAlpha = transAlpha;
            drawAgent(c, subPos.x, subPos.y, colors, false, agent.status, frame, agent.identity);
            c.restore();
          },
        });

        // Sub-agent speech bubble (foreground layer)
        if (agent.displayActivity) {
          drawables.push({
            sortY: subPos.y - 2,
            layer: LAYER.FOREGROUND,
            draw: (c) => {
              c.save();
              c.globalAlpha = transAlpha;
              drawSpeechBubble(c, subPos.x + 5, subPos.y - 2, agent.displayActivity!, colors);
              c.restore();
            },
          });
        }

        this.hitBoxes.push({
          agentId: agent.id,
          x: subPos.x - 2,
          y: subPos.y - 2,
          width: 14,
          height: 18,
        });

        // Label info for HTML overlay
        this._agentLabels.push({
          agentId: agent.id,
          name: agent.name,
          identity: agent.identity,
          currentRole: agent.currentRole,
          kind: agent.kind,
          sceneX: subPos.x + 5,
          sceneY: subPos.y,
        });
      }
    }

    // Snapshot positions for archive transitions
    this._lastAgentPositions = { ...agentPositions };

    // ── Render fading-out archive transitions ──
    for (const [agentId, transition] of Object.entries(state.transitionAgents || {})) {
      if (transition.type !== 'archive') continue;
      // Only render if agent is no longer in active list
      if (state.agents.active[agentId]) continue;

      const agent = transition.agentSnapshot;
      const alpha = getTransitionAlpha(transition);
      if (alpha <= 0) continue;

      const colors = agent.kind === 'primary' ? getColors(agent.identity) : getSubAgentColors(agent.identity);
      const frame = animFrame + hashStr(agentId);

      if (agent.kind === 'primary') {
        const pos = DESK_POSITIONS[agent.id];
        if (!pos) continue;
        drawables.push({
          sortY: pos.agentY + 16,
          layer: LAYER.DEFAULT,
          draw: (c) => {
            c.save();
            c.globalAlpha = alpha;
            drawAgent(c, pos.agentX - 8, pos.agentY, colors, true, agent.status, frame, agent.identity);
            c.restore();
          },
        });
      } else if (agent.parentId) {
        // Use snapshotted renderPos if available, fall back to computing from parent
        const subPos = transition.renderPos
          || agentPositions[agentId]
          || (() => {
            const parentPos = agentPositions[agent.parentId!];
            if (!parentPos) return null;
            const parent = state.agents.active[agent.parentId!];
            const childIndex = Math.max(0, parent ? parent.childIds.indexOf(agentId) : 0);
            const parentDeskPos = parent ? DESK_POSITIONS[parent.id] : null;
            return parentDeskPos
              ? getSubAgentPosition(parentDeskPos.deskX, parentDeskPos.deskY, childIndex)
              : { x: parentPos.x + 30, y: parentPos.y + 30 };
          })();
        if (!subPos) continue;
        drawables.push({
          sortY: subPos.y + 10,
          layer: LAYER.DEFAULT,
          draw: (c) => {
            c.save();
            c.globalAlpha = alpha;
            drawAgent(c, subPos.x, subPos.y, colors, false, agent.status, frame, agent.identity);
            c.restore();
          },
        });
      }
    }

    // ── Sort and draw ──
    drawables.sort((a, b) => a.sortY - b.sortY || a.layer - b.layer);
    for (const d of drawables) {
      d.draw(ctx);
    }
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

const TRANSITION_DURATION = 500;

function getTransitionAlpha(transition: TransitionAgent | undefined): number {
  if (!transition) return 1;
  const elapsed = Date.now() - transition.startTime;
  const progress = Math.min(elapsed / TRANSITION_DURATION, 1);
  if (transition.type === 'spawn') return progress; // 0 → 1
  return 1 - progress; // 1 → 0
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 1000;
}
