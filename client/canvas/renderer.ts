import { RenderState, AgentLabelInfo, hashStr } from './renderShared';
export type { RenderState, AgentLabelInfo } from './renderShared';
import {
  drawFloor, drawWalls, drawDeskRear, drawDeskMonitor, drawDeskFront,
  drawServerRack, drawServerRackLEDs,
  drawCableRuns, drawPngProps, drawDeskLampGlow, drawDeskLampBody, drawMonitorScreenContent,
  drawAuxDesk, drawSharedTable, drawRoundTable, drawSofa,
  drawPerpendicularShelf, drawSharedTableFront, drawRoundTableFront, drawSofaFront,
  // Phase 5b: warmth & polish
  drawRug, drawFloorLampGlow, drawFloorLamp,
  drawWallArtSmall,
  drawDeskPersonality, drawGroundShadow, drawMonitorAmbientGlow,
  SOFA_RUG, COLLAB_RUG, RUNNER_RUG, SOFA_FLOOR_LAMP, COLLAB_FLOOR_LAMP,
  WORKSTATIONS,
  SCENE_WIDTH, SCENE_HEIGHT, ROOM, PALETTE, PROP_POSITIONS, LAYER,
  LAMP_CONFIG, MONITOR_FLICKER,
  AUX_DESKS, SHARED_TABLE, ROUND_TABLE, SOFA, PERPENDICULAR_SHELF,
  KITCHEN_FLOOR_LAMP, SHARED_TABLE_LAMP, AUX_DESK_LAMP,
} from './layout';
import type { HitBox, Drawable } from './layout';
import { getColors } from './sprites';
import { enqueuePrimaryAgents, enqueueSubAgents, enqueueArchiveTransitions } from './renderAgents';
import { renderEffects } from './renderEffects';
import { getCircadianState, drawCircadianOverlay, drawSunbeams } from './circadian';
import {
  drawCoffeeMachine, drawFridge, drawCounter, drawSnackShelf,
  drawWindowFrame, drawWindowSky, drawWindowCurtains, drawWindowHerbs,
  drawWingbackChair, drawSideTable, drawArcLamp, drawArcLampGlow, drawTV,
  drawGameConsole,
  COZY_POSITIONS,
} from './layout/cozy';
import { isPropActive, cleanupPropStates } from './propState';
import { updateCat, drawCat } from './pet';
import { getAsset } from './assets';
import { getAgentRenderPosition } from './seats';
import { extractToolHint } from './spriteStatus';
import type { AgentRenderPosition } from './seats';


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

    // Phase 5b: Zone rugs (after floor, before furniture)
    drawRug(c, SOFA_RUG);
    drawRug(c, COLLAB_RUG);
    drawRug(c, RUNNER_RUG);  // central runner connecting desk zone to collab (Gemini R4)

    // Phase 5b: Floor lamp glow pools — MOVED to dynamic draw for circadian scaling (Phase 10)
    // drawFloorLampGlow now called per-frame in render() with lampMultiplier

    // Phase 5b: Ground shadows for standing furniture (drawn BEFORE furniture — Codex review fix)
    // Server rack (actual sprite is 24×40, PROP_POSITIONS.w/h are hit-test bounds)
    drawGroundShadow(c, PROP_POSITIONS.serverRack.x, PROP_POSITIONS.serverRack.y, 24, 40);
    // Water cooler
    drawGroundShadow(c, PROP_POSITIONS.waterCooler.x, PROP_POSITIONS.waterCooler.y,
      PROP_POSITIONS.waterCooler.w, PROP_POSITIONS.waterCooler.h);
    // Floor lamps
    drawGroundShadow(c, SOFA_FLOOR_LAMP.x - 1, SOFA_FLOOR_LAMP.y, 4, 2);
    drawGroundShadow(c, COLLAB_FLOOR_LAMP.x - 1, COLLAB_FLOOR_LAMP.y, 4, 2);
    drawGroundShadow(c, KITCHEN_FLOOR_LAMP.x - 1, KITCHEN_FLOOR_LAMP.y, 4, 2);
    drawGroundShadow(c, SHARED_TABLE_LAMP.x - 1, SHARED_TABLE_LAMP.y, 4, 2);
    drawGroundShadow(c, AUX_DESK_LAMP.x - 1, AUX_DESK_LAMP.y, 4, 2);
    // Planter divider
    drawGroundShadow(c, 80, 216, 16, 6);

    // Static props (non-animated parts)
    // Phase 5b: Replace whiteboard with wall art + relocated corkboard
    drawWallArtSmall(c, PROP_POSITIONS.whiteboard.x, PROP_POSITIONS.whiteboard.y);
    // Corkboard now drawn as PNG via drawPngProps
    drawServerRack(c, PROP_POSITIONS.serverRack.x, PROP_POSITIONS.serverRack.y);
    // removed: procedural drawPlant (replaced by PNG fern)
    // Water cooler now drawn as PNG via drawPngProps

    // PNG props (bookshelf, painting, clock, bin, plants, etc.)
    drawPngProps(c);

    // Phase 13: Monitor ambient glow MOVED to per-frame render() for dynamic toolHint color shifting

    // Desk lamp glow — MOVED to dynamic draw for circadian scaling (Phase 10)
    // drawDeskLampGlow now called per-frame in render() with lampMultiplier

    // Static desk parts (rear surfaces + monitors — they don't move)
    for (const [agentId, ws] of Object.entries(WORKSTATIONS)) {
      const colors = getColors(agentId);
      // Desk shadow (deskW + 4px bleed)
      c.fillStyle = PALETTE.shadow;
      c.fillRect(ws.deskX - 2, ws.deskY + 18, ws.deskW + 4, 4);
      // Desk rear/top
      drawDeskRear(c, ws.deskX, ws.deskY, ws.deskW);
      // Monitor
      drawDeskMonitor(c, ws.deskX, ws.deskY, colors.bodyLight, ws.monitorOffsetX, ws.monitorOffsetY);
      // Desk front panel
      drawDeskFront(c, ws.deskX, ws.deskY, ws.deskW);
      // Lamp body (on top of desk surface)
      const lampCfg = LAMP_CONFIG[agentId as keyof typeof LAMP_CONFIG];
      if (lampCfg) {
        drawDeskLampBody(c, ws.deskX, ws.deskY, lampCfg);
      }
      // Phase 5b: Per-desk personality props
      drawDeskPersonality(c, agentId, ws.deskX, ws.deskY);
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

    // Sofa (coffee table now drawn as PNG via drawPngProps)
    drawSofa(c);

    // Phase 5b + 12b: Floor lamp bodies (furniture layer)
    drawFloorLamp(c, SOFA_FLOOR_LAMP);
    drawFloorLamp(c, COLLAB_FLOOR_LAMP);
    drawFloorLamp(c, KITCHEN_FLOOR_LAMP);
    drawFloorLamp(c, SHARED_TABLE_LAMP);
    drawFloorLamp(c, AUX_DESK_LAMP);

    // Phase 5b: Planter divider (sofa nook boundary)
    // removed: planter divider was overlapping sofa/table area

    // Perpendicular bookshelf divider
    drawPerpendicularShelf(c);

    // Phase 5b: Collaboration area props
    // removed: procedural large potted plant (replaced by PNG plants)
    // removed: procedural floor book at far right (was mystery item)

    // ── Phase 10: Cozy furniture (static parts) ──

    // Ground shadows BEFORE furniture (consistent with existing pattern — Codex review)
    drawGroundShadow(c, COZY_POSITIONS.wingbackChair.x, COZY_POSITIONS.wingbackChair.y,
      COZY_POSITIONS.wingbackChair.w, COZY_POSITIONS.wingbackChair.h);
    drawGroundShadow(c, COZY_POSITIONS.sideTable.x, COZY_POSITIONS.sideTable.y,
      COZY_POSITIONS.sideTable.w, COZY_POSITIONS.sideTable.h);
    // Fridge + counter base shadows (Gemini: prevent "floaty" feeling)
    drawGroundShadow(c, COZY_POSITIONS.fridge.x, COZY_POSITIONS.fridge.y,
      COZY_POSITIONS.fridge.w, COZY_POSITIONS.fridge.h);
    drawGroundShadow(c, COZY_POSITIONS.counter.x, COZY_POSITIONS.counter.y,
      COZY_POSITIONS.counter.w, COZY_POSITIONS.counter.h);

    // Kitchenette
    drawCounter(c);
    drawSnackShelf(c);
    drawCoffeeMachine(c);
    drawFridge(c);  // default closed state in bgCache

    // Window (frame, curtains, herbs — sky is dynamic)
    drawWindowFrame(c);
    drawWindowCurtains(c);
    drawWindowHerbs(c);

    // Reading nook
    drawWingbackChair(c);
    drawSideTable(c);
    drawArcLamp(c);

    // Phase 10b: Game console (plants now drawn as PNGs via drawPngProps)
    drawGameConsole(c);

    // Environmental clutter now drawn as PNGs via drawPngProps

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
  private _lastAgentPositions: Record<string, { x: number; y: number; facing?: import('./facing').Facing }> = {};
  get lastAgentPositions() { return this._lastAgentPositions; }

  render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderState, animFrame: number) {
    // Blit cached static background
    const bg = this.ensureBgCache();
    ctx.drawImage(bg, 0, 0);
    this.hitBoxes = [];
    this._agentLabels = [];

    // ── Phase 10: Circadian lighting ──
    const circadian = getCircadianState();

    // Window sky (dynamic — changes with time of day)
    drawWindowSky(ctx, circadian.skyColor, circadian.isNight);

    // Circadian tint overlay (after bg, before dynamic elements)
    drawCircadianOverlay(ctx, SCENE_WIDTH, SCENE_HEIGHT, circadian);

    // Sunbeam light strips (morning/golden hour)
    drawSunbeams(ctx, COZY_POSITIONS.window.x, COZY_POSITIONS.window.y + COZY_POSITIONS.window.h + 3, circadian);

    // Dynamic lamp glows (moved from bgCache for circadian scaling)
    drawFloorLampGlow(ctx, { ...SOFA_FLOOR_LAMP, glowAlpha: SOFA_FLOOR_LAMP.glowAlpha * circadian.lampMultiplier });
    drawFloorLampGlow(ctx, { ...COLLAB_FLOOR_LAMP, glowAlpha: COLLAB_FLOOR_LAMP.glowAlpha * circadian.lampMultiplier });
    drawFloorLampGlow(ctx, { ...KITCHEN_FLOOR_LAMP, glowAlpha: KITCHEN_FLOOR_LAMP.glowAlpha * circadian.lampMultiplier });
    drawFloorLampGlow(ctx, { ...SHARED_TABLE_LAMP, glowAlpha: SHARED_TABLE_LAMP.glowAlpha * circadian.lampMultiplier });
    drawFloorLampGlow(ctx, { ...AUX_DESK_LAMP, glowAlpha: AUX_DESK_LAMP.glowAlpha * circadian.lampMultiplier });
    for (const [agentId, ws] of Object.entries(WORKSTATIONS)) {
      const lampCfg = LAMP_CONFIG[agentId as keyof typeof LAMP_CONFIG];
      if (lampCfg) {
        drawDeskLampGlow(ctx, ws.deskX, ws.deskY, { ...lampCfg, glowAlpha: lampCfg.glowAlpha * circadian.lampMultiplier });
      }
    }
    // Arc lamp glow (reading nook)
    drawArcLampGlow(ctx, circadian.lampMultiplier);

    // TV (dynamic flicker)
    drawTV(ctx, animFrame);

    // Fridge open state (if active)
    if (isPropActive('fridge')) {
      drawFridge(ctx, true);
    }

    // Coffee machine steam (if active)
    if (isPropActive('coffee-machine')) {
      const cm = COZY_POSITIONS.coffeeMachine;
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#e0e0e8';
      // 3 tiny steam pixels rising
      const steamOffset = (animFrame % 20) * 0.5;
      ctx.fillRect(cm.x + 5, cm.y - 2 - steamOffset, 1, 1);
      ctx.fillRect(cm.x + 4, cm.y - 4 - steamOffset, 1, 1);
      ctx.fillRect(cm.x + 6, cm.y - 6 - steamOffset, 1, 1);
      ctx.restore();
    }

    // Prop state cleanup (every 60 frames)
    if (animFrame % 60 === 0) cleanupPropStates();

    // Update and draw pixel cat
    updateCat(circadian);
    drawCat(ctx, animFrame);

    // Wandering mug (changes position based on time)
    this.drawWanderingMug(ctx);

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

    // Global activity scalar (0-1) drives ambient effects
    const activity = state.activityScalar ?? 0;
    // Server rack LEDs — blink speed scales with activity
    const ledFrame = Math.floor(animFrame * (1 + activity * 3));
    drawables.push({
      sortY: PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h,
      layer: LAYER.DEFAULT,
      draw: (c) => {
        drawServerRackLEDs(c, PROP_POSITIONS.serverRack.x, PROP_POSITIONS.serverRack.y, ledFrame);
      },
    });

    // Ambient: coffee steam particles (near water cooler, scales with activity)
    if (activity > 0.1) {
      const wcX = PROP_POSITIONS.waterCooler.x;
      const wcY = PROP_POSITIONS.waterCooler.y;
      const steamCount = Math.min(3, Math.floor(activity * 4));
      for (let i = 0; i < steamCount; i++) {
        const phase = animFrame * 0.04 + i * 2.1;
        const sx = wcX + 4 + Math.sin(phase) * 2;
        const sy = wcY - 4 - ((animFrame * 0.3 + i * 8) % 12);
        const steamAlpha = 0.15 * activity * (1 - ((animFrame * 0.3 + i * 8) % 12) / 12);
        drawables.push({
          sortY: wcY - 10,
          layer: LAYER.GLOW,
          draw: (c) => {
            c.save();
            c.globalAlpha = Math.max(0, steamAlpha);
            c.fillStyle = '#d8d0c8';
            c.fillRect(Math.round(sx), Math.round(sy), 1, 1);
            c.restore();
          },
        });
      }
    }

    // Clock hand animation removed (hand extended outside clock outline at this scale)

    // Monitor screen content (dynamic — subtle alpha flicker per frame)
    // Phase 13: Tool-specific VFX + dynamic ambient glow
    for (const [agentId, ws] of Object.entries(WORKSTATIONS)) {
      const colors = getColors(agentId);
      const flickerCfg = MONITOR_FLICKER[agentId as keyof typeof MONITOR_FLICKER];
      const speed = flickerCfg?.speed ?? 0.08;
      const offset = hashStr(agentId);
      const alpha = 0.4 + Math.sin((animFrame + offset) * speed) * 0.03;

      // Find agent assigned to this workstation by identity
      const wsAgentId = Object.keys(state.agents.active).find(
        id => state.agents.active[id]?.identity === agentId
      );
      const wsAgent = wsAgentId ? state.agents.active[wsAgentId] : undefined;
      const toolHint = wsAgent ? extractToolHint(wsAgent.displayActivity, wsAgent.identity) : null;

      // Dynamic ambient glow — color shifts based on toolHint
      const glowColor = toolHint === 'read' ? '#639bff'
        : toolHint === 'write' ? '#34d399'
        : colors.screen;
      const glowAlpha = (toolHint === 'read' || toolHint === 'write') ? 0.03 : undefined;

      drawables.push({
        sortY: ws.deskY + ws.monitorOffsetY,
        layer: LAYER.GLOW,
        draw: (c) => {
          if (glowAlpha !== undefined) {
            // Tool-specific glow with custom alpha
            const mx = ws.deskX + ws.monitorOffsetX + 6;
            const my = ws.deskY + ws.monitorOffsetY + 5;
            c.save();
            c.fillStyle = glowColor;
            c.globalAlpha = glowAlpha;
            c.fillRect(mx - 10, my - 6, 20, 16);
            c.globalAlpha = glowAlpha * 1.6;
            c.fillRect(mx - 7, my - 4, 14, 12);
            c.globalAlpha = glowAlpha * 2.6;
            c.fillRect(mx - 4, my - 2, 8, 8);
            c.restore();
          } else {
            drawMonitorAmbientGlow(c, ws.deskX, ws.deskY, glowColor, ws.monitorOffsetX, ws.monitorOffsetY);
          }
        },
      });

      drawables.push({
        sortY: ws.deskY + ws.monitorOffsetY + 10,
        layer: LAYER.DEFAULT,
        draw: (c) => {
          drawMonitorScreenContent(c, ws.deskX, ws.deskY, colors.bodyLight, alpha, ws.monitorOffsetX, ws.monitorOffsetY, animFrame, toolHint);
        },
      });
    }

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

  // ── Wandering mug — changes desk position every hour (now PNG) ──
  private drawWanderingMug(ctx: CanvasRenderingContext2D) {
    const mugPositions = [
      { x: 150, y: 78 },    // Claude desk
      { x: 260, y: 82 },    // Gemini desk
      { x: 370, y: 78 },    // Codex desk
      { x: 230, y: 202 },   // Shared table (on surface, not edge)
      { x: 410, y: 201 },   // Side table
      { x: 48, y: 34 },     // Kitchen counter
    ];
    const hour = new Date().getHours();
    const pos = mugPositions[hour % mugPositions.length];

    const mugImg = getAsset('mug');
    if (mugImg) {
      ctx.drawImage(mugImg, pos.x, pos.y);
    } else {
      // Fallback procedural mug
      ctx.fillStyle = '#d8c0a0';
      ctx.fillRect(pos.x, pos.y, 3, 3);
      ctx.fillRect(pos.x + 3, pos.y + 1, 1, 1);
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

