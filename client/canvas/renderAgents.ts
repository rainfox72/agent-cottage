import type { AgentState } from '@shared/types';
import type { HitBox, Drawable } from './layout';
import { WORKSTATIONS, PALETTE, LAYER, SOFA } from './layout';
import { drawAgent, drawSpeechBubble, drawEmoteBubble, getEmoteForActivity, drawParentLink, getColors, getSubAgentColors, drawLaptop, drawLaptopOnLap, drawSleepZzz } from './sprites';
import { drawChair } from './layout';
import { getAnimState } from './agentAnim';
import { extractToolHint } from './spriteStatus';
import { getSeatForAgent, isWorking } from './seats';
import type { AgentRenderPosition } from './seats';
import type { Facing } from './facing';
import type { RenderState, AgentLabelInfo } from './renderShared';
import { getTransitionAlpha, hashStr } from './renderShared';

const STALE_THRESHOLD_MS = 10 * 60 * 1000; // 10 minutes — sub-agent considered stale

function isStaleAgent(agent: AgentState): boolean {
  if (agent.kind !== 'sub') return false;
  return agent.lastEventAt > 0 && (Date.now() - agent.lastEventAt) > STALE_THRESHOLD_MS;
}

/** Draw a 5x5 "broken signal" icon for stale agents */
function drawStaleIcon(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = PALETTE.shadow;
  // Two diagonal slash marks
  ctx.fillRect(x, y + 4, 1, 1);
  ctx.fillRect(x + 1, y + 3, 1, 1);
  ctx.fillRect(x + 2, y + 2, 1, 1);
  ctx.fillRect(x + 3, y + 1, 1, 1);
  ctx.fillRect(x + 4, y, 1, 1);
}

/** Enqueue primary agent drawables (sprites, shadows, selection glow, heartbeat, sofa effects) */
export function enqueuePrimaryAgents(
  drawables: Drawable[],
  hitBoxes: HitBox[],
  labels: AgentLabelInfo[],
  state: RenderState,
  animFrame: number,
  agentPositions: Record<string, AgentRenderPosition>,
) {
  for (const agent of Object.values(state.agents.active)) {
    if (agent.kind === 'primary') {
      const pos = agentPositions[agent.id];
      if (!pos) continue;

      const ax = pos.x;
      const ay = pos.y;
      const ws = WORKSTATIONS[agent.id]; // desk position (doesn't move)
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

      // Chair (always at desk, not at sofa)
      if (ws && pos.seatType === 'desk') {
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
      }

      // Agent shadow (soft)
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

      // Agent contact shadow — 1px opaque line at feet (Gemini R4)
      drawables.push({
        sortY: ay + 16,
        layer: LAYER.GLOW,
        draw: (c) => {
          c.save();
          c.globalAlpha = 0.7 * transAlpha;
          c.fillStyle = PALETTE.void;
          c.fillRect(ax - 3, ay + 16, 6, 1);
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
          const agentAnimState = getAnimState(agent.id);
          drawAgent(c, ax - 8, ay, colors, true, agent.status, frame, agent.identity, pos.facing, agentAnimState);
          c.restore();

          // Phase 12.5: Heartbeat glow — subtle identity-color pulse on working agents
          if ((agent.status === 'typing' || agent.status === 'reading') && pos.seatType !== 'sofa') {
            const pulse = 0.06 + 0.06 * Math.sin(animFrame * 0.08);
            c.save();
            c.globalAlpha = pulse;
            c.fillStyle = colors.screen;
            c.fillRect(ax - 1, ay + 4, 2, 2);
            c.restore();
          }

          // Phase 15b: Faint face/chest reflection from monitor
          if (agent.status === 'typing' || agent.status === 'reading') {
            const hint = extractToolHint(agent.displayActivity, agent.identity);
            const reflColor = hint === 'read' ? '#639bff'
              : hint === 'write' ? '#34d399'
              : colors.screen;
            c.save();
            c.globalAlpha = 0.05;
            c.fillStyle = reflColor;
            c.fillRect(ax - 2, ay + 8, 2, 1);
            c.restore();
          }
        },
      });

      // Speech bubble OR emote icon (emote replaces text for generic status)
      // Suppress if agent is on sofa (visually idle — Phase 10b fix)
      const isOnSofa = pos.seatType === 'sofa';
      if (!isOnSofa) {
        const emoteId = getEmoteForActivity(agent.status, agent.displayActivity);
        if (emoteId) {
          // Emote icon — used for generic status (no specific displayActivity)
          drawables.push({
            sortY: ay - 6,
            layer: LAYER.FOREGROUND,
            draw: (c) => {
              c.save();
              c.globalAlpha = transAlpha * 0.9;
              drawEmoteBubble(c, ax, ay - 4, emoteId, colors);
              c.restore();
            },
          });
        } else if (agent.displayActivity) {
          // Text bubble — used for specific tool/activity descriptions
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
      } else if (agent.status === 'blocked') {
        // Amber "!" bubble for blocked agents (even without displayActivity)
        drawables.push({
          sortY: ay - 4,
          layer: LAYER.FOREGROUND,
          draw: (c) => {
            c.save();
            c.globalAlpha = transAlpha;
            const blink = Math.floor(animFrame * 0.08) % 2;
            drawSpeechBubble(c, ax, ay - 4, blink ? '!' : '!!', { ...colors, body: '#d89040', bodyLight: '#f0b028' });
            c.restore();
          },
        });
      }

      // Hit box uses actual render position
      hitBoxes.push({
        agentId: agent.id,
        x: ax - 12,
        y: ay - 2,
        width: 24,
        height: 26,
      });

      // Label info for HTML overlay
      labels.push({
        agentId: agent.id,
        name: agent.name,
        identity: agent.identity,
        currentRole: agent.currentRole,
        kind: agent.kind,
        sceneX: ax,
        sceneY: ay,
      });

      // Phase 5b: "zzz" animation for idle agents on sofa
      if (agent.status === 'idle' && pos.seatType === 'sofa') {
        drawables.push({
          sortY: ay - 10,
          layer: LAYER.FOREGROUND,
          draw: (c) => {
            c.save();
            c.globalAlpha = 0.6 * transAlpha;
            drawSleepZzz(c, ax, ay, animFrame + hashStr(agent.id));
            c.restore();
          },
        });
      }

      // Phase 5b: Sofa cushion tint for idle primary agents (clamped to sofa body)
      if (agent.status === 'idle' && pos.seatType === 'sofa') {
        const cushionColor = colors.bodyLight;
        drawables.push({
          sortY: SOFA.y + SOFA.h - 1,
          layer: LAYER.GLOW,
          draw: (c) => {
            c.save();
            c.globalAlpha = 0.08 * transAlpha;
            c.fillStyle = cushionColor;
            // Clamp tint within sofa body bounds (SOFA.y to SOFA.y+SOFA.h)
            const tintY = Math.max(ay + 8, SOFA.y);
            const tintH = Math.min(4, SOFA.y + SOFA.h - tintY);
            c.fillRect(ax - 6, tintY, 12, tintH);
            c.restore();
          },
        });
      }
    }
  }
}

/** Enqueue sub-agent drawables (sprites, shadows, laptops, links, bubbles) */
export function enqueueSubAgents(
  drawables: Drawable[],
  hitBoxes: HitBox[],
  labels: AgentLabelInfo[],
  state: RenderState,
  animFrame: number,
  agentPositions: Record<string, AgentRenderPosition>,
) {
  for (const agent of Object.values(state.agents.active)) {
    if (agent.kind === 'sub' && agent.parentId) {
      const renderPos = agentPositions[agent.id];
      const parentRenderPos = agentPositions[agent.parentId];
      if (!renderPos || !parentRenderPos) continue;

      const subPos = { x: renderPos.x, y: renderPos.y };
      const parentPos = { x: parentRenderPos.x, y: parentRenderPos.y };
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
          drawParentLink(c, parentPos.x, parentPos.y + 12, subPos.x + 5, subPos.y + 5, getColors(agent.identity), animFrame);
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

      // Sub-agent sprite (dimmed if stale)
      const stale = isStaleAgent(agent);
      const staleAlpha = stale ? 0.4 : 1;
      drawables.push({
        sortY: subPos.y + 10,
        layer: LAYER.DEFAULT,
        draw: (c) => {
          c.save();
          c.globalAlpha = transAlpha * staleAlpha;
          drawAgent(c, subPos.x, subPos.y, colors, false, agent.status, frame, agent.identity, renderPos.facing);
          // Stale indicator: broken signal icon above sprite
          if (stale) {
            c.globalAlpha = transAlpha * 0.7;
            drawStaleIcon(c, subPos.x + 1, subPos.y - 6);
          }
          c.restore();
        },
      });

      // Laptop prop based on seat type
      const seat = getSeatForAgent(agent.id);
      if (seat) {
        const screenColor = getColors(agent.identity).screen;
        if (seat.type === 'table' || seat.type === 'round') {
          // Laptop on table surface
          const laptopX = subPos.x + (renderPos.facing === 'south' ? -2 : 2);
          const laptopY = renderPos.facing === 'south' ? subPos.y + 12 : subPos.y - 6;
          drawables.push({
            sortY: laptopY,
            layer: LAYER.DEFAULT,
            draw: (c) => {
              c.save();
              c.globalAlpha = transAlpha;
              drawLaptop(c, laptopX, laptopY, screenColor);
              c.restore();
            },
          });
        } else if (seat.type === 'sofa' && isWorking(agent.status)) {
          // Laptop on lap (sub-agent overflow on sofa, working)
          drawables.push({
            sortY: subPos.y + 8,
            layer: LAYER.DEFAULT,
            draw: (c) => {
              c.save();
              c.globalAlpha = transAlpha;
              drawLaptopOnLap(c, subPos.x + 1, subPos.y + 8, screenColor);
              c.restore();
            },
          });
        }
        // aux seats use desk monitor — no extra laptop
      }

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

      hitBoxes.push({
        agentId: agent.id,
        x: subPos.x - 2,
        y: subPos.y - 2,
        width: 14,
        height: 18,
      });

      // Label info for HTML overlay
      labels.push({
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
}

/** Enqueue fading-out archive transition sprites */
export function enqueueArchiveTransitions(
  drawables: Drawable[],
  state: RenderState,
  animFrame: number,
  agentPositions: Record<string, AgentRenderPosition>,
) {
  for (const [agentId, transition] of Object.entries(state.transitionAgents || {})) {
    if (transition.type !== 'archive') continue;
    if (state.agents.active[agentId]) continue;

    const agent = transition.agentSnapshot;
    const alpha = getTransitionAlpha(transition);
    if (alpha <= 0) continue;

    const colors = agent.kind === 'primary' ? getColors(agent.identity) : getSubAgentColors(agent.identity);
    const frame = animFrame + hashStr(agentId);

    // Use snapshotted renderPos, or fall back to seat/desk position
    const renderPos = transition.renderPos
      || (agentPositions[agentId] ? { x: agentPositions[agentId].x, y: agentPositions[agentId].y } : null);

    if (!renderPos) continue;

    const archiveFacing = (renderPos as { facing?: Facing }).facing ?? 'south';

    if (agent.kind === 'primary') {
      drawables.push({
        sortY: renderPos.y + 16,
        layer: LAYER.DEFAULT,
        draw: (c) => {
          c.save();
          c.globalAlpha = alpha;
          drawAgent(c, renderPos.x - 8, renderPos.y, colors, true, agent.status, frame, agent.identity, archiveFacing);
          c.restore();
        },
      });
    } else {
      drawables.push({
        sortY: renderPos.y + 10,
        layer: LAYER.DEFAULT,
        draw: (c) => {
          c.save();
          c.globalAlpha = alpha;
          drawAgent(c, renderPos.x, renderPos.y, colors, false, agent.status, frame, agent.identity, archiveFacing);
          c.restore();
        },
      });
    }
  }
}
