import {
  drawFloor, drawWalls, drawDeskRear, drawDeskMonitor, drawDeskFront,
  drawServerRack, drawServerRackLEDs,
  drawCableRuns, drawPngProps, drawDeskLampGlow, drawDeskLampBody, drawMonitorScreenContent,
  drawAuxDesk, drawSharedTable, drawRoundTable, drawSofa,
  drawPerpendicularShelf,
  // Phase 5b: warmth & polish
  drawRug, drawFloorLampGlow, drawFloorLamp,
  drawWallArtSmall,
  drawDeskPersonality, drawGroundShadow, drawMonitorAmbientGlow,
  SOFA_RUG, COLLAB_RUG, RUNNER_RUG, SOFA_FLOOR_LAMP, COLLAB_FLOOR_LAMP,
  WORKSTATIONS,
  SCENE_WIDTH, SCENE_HEIGHT, PALETTE, PROP_POSITIONS, LAYER,
  LAMP_CONFIG, MONITOR_FLICKER,
  AUX_DESKS,
  KITCHEN_FLOOR_LAMP, SHARED_TABLE_LAMP, AUX_DESK_LAMP,
} from './layout';
import type { Drawable } from './layout';
import { getColors } from './sprites';
import { getCircadianState, drawCircadianOverlay, drawSunbeams } from './circadian';
import type { CircadianState } from './circadian';
import {
  drawCoffeeMachine, drawFridge, drawCounter, drawSnackShelf,
  drawWindowFrame, drawWindowSkyFill, drawWindowGlassShine, drawWindowTheater, drawWindowCurtains, drawWindowHerbs,
  drawWingbackChair, drawSideTable, drawArcLamp, drawArcLampGlow, drawTV,
  drawGameConsole,
  COZY_POSITIONS,
} from './layout/cozy';
import { isPropActive, cleanupPropStates } from './propState';
import { updateCat, getCatDrawable } from './pet';
import { getAsset } from './assets';
import { extractToolHint } from './spriteStatus';
import type { AgentState } from '../../shared/types.js';
import type { RenderState } from './renderShared';
import { hashStr } from './renderShared';

let bgCache: HTMLCanvasElement | null = null;

/** Phase 15b: Determine desk glow color based on agent status/tool usage */
function getDeskGlowColor(agent: AgentState): { color: string; alpha: number } | null {
  if (agent.status === 'blocked') return { color: '#f43f5e', alpha: 0.08 };
  if (agent.status === 'waiting') return { color: '#d89040', alpha: 0.07 };
  if (agent.status === 'idle') return null;

  const hint = extractToolHint(agent.displayActivity, agent.identity);
  if (hint === 'read') return { color: '#639bff', alpha: 0.07 };
  if (hint === 'write') return { color: '#34d399', alpha: 0.07 };
  if (hint === 'active') {
    const colors = getColors(agent.identity);
    return { color: colors.screen, alpha: 0.04 };
  }
  return null;
}

/** Build the static background canvas (walls, floor, desks, furniture) */
export function ensureBgCache(): HTMLCanvasElement {
  if (bgCache) return bgCache;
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

  // Window (frame only — curtains + herbs moved to dynamic pass for Phase 15c sway)
  drawWindowFrame(c);

  // Reading nook
  drawWingbackChair(c);
  drawSideTable(c);
  drawArcLamp(c);

  // Phase 10b: Game console (plants now drawn as PNGs via drawPngProps)
  drawGameConsole(c);

  // Environmental clutter now drawn as PNGs via drawPngProps

  bgCache = bg;
  return bg;
}

/** Force cache rebuild (call if layout changes at runtime) */
export function invalidateBgCache() {
  bgCache = null;
}

/** Render dynamic background elements: circadian lighting, lamps, TV, fridge, coffee steam, cat, mug */
export function renderDynamicBackground(ctx: CanvasRenderingContext2D, animFrame: number): CircadianState {
  // ── Phase 10: Circadian lighting ──
  const circadian = getCircadianState();

  // Window sky + theater layers (dynamic — changes with time of day)
  drawWindowSkyFill(ctx, circadian.skyColor);
  drawWindowTheater(ctx, circadian, animFrame);

  // Phase 15d: Fireflies outside window (evening/night only)
  if (circadian.phaseName === 'evening' || circadian.phaseName === 'night') {
    const win = COZY_POSITIONS.window;
    ctx.save();
    const cx = win.x + 2, cy = win.y + 2, cw = win.w - 4, ch = win.h - 4;
    const crossY = win.y + win.h / 2;
    ctx.beginPath();
    ctx.rect(cx, cy, cw / 2 - 1, crossY - cy - 1);
    ctx.rect(cx + cw / 2 + 1, cy, cw / 2 - 1, crossY - cy - 1);
    ctx.rect(cx, crossY + 1, cw / 2 - 1, cy + ch - crossY - 1);
    ctx.rect(cx + cw / 2 + 1, crossY + 1, cw / 2 - 1, cy + ch - crossY - 1);
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const fx = win.x + 10 + Math.sin(animFrame * 0.01 + i * 2.1) * 5 + i * 12;
      const fy = win.y + 8 + Math.cos(animFrame * 0.008 + i * 1.7) * 4;
      const fAlpha = 0.2 + 0.4 * (0.5 + 0.5 * Math.sin(animFrame * 0.03 + i * 3));
      ctx.globalAlpha = fAlpha;
      ctx.fillStyle = '#f6d28a';
      ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
    }
    ctx.restore();
  }

  drawWindowGlassShine(ctx);

  // Phase 15c: Curtain sway (dynamic — removed from bgCache)
  const curtainSway = Math.sin(animFrame / 180 * Math.PI * 2);
  drawWindowCurtains(ctx, curtainSway);

  // Phase 15c: Plant foliage sway (dynamic — removed from bgCache)
  drawWindowHerbs(ctx, animFrame);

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

  // Phase 15c: Book page flip (overlay on PNG prop in bgCache)
  if ((animFrame % (280 + Math.floor(Math.sin(animFrame * 0.002) * 140))) < 20) {
    const book = COZY_POSITIONS.openBook;
    ctx.fillStyle = '#d0d0c8';
    ctx.fillRect(book.x, book.y, 3, 2);
  }

  // Phase 15c: Enhanced coffee steam (2-stage puff with wobble)
  if (isPropActive('coffee-machine')) {
    const cm = COZY_POSITIONS.coffeeMachine;
    for (let i = 0; i < 3; i++) {
      const phase = (animFrame * 0.08 + i * 2.5) % 8;
      if (phase > 6) continue;  // gap between puffs
      const progress = phase / 6;
      const sy = cm.y - 2 - progress * 4;
      const sx = cm.x + 5 + Math.sin(animFrame * 0.03 + i * 2) * (progress > 0.5 ? 1 : 0);
      const alpha = progress < 0.3 ? 0.4 : 0.4 * (1 - progress);
      ctx.save();
      ctx.globalAlpha = Math.max(0.02, alpha);
      ctx.fillStyle = '#e0e0e8';
      ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
      ctx.restore();
    }
  }

  // Prop state cleanup (every 60 frames)
  if (animFrame % 60 === 0) cleanupPropStates();

  // Update pixel cat (drawing via drawable queue in enqueueBackgroundDrawables)
  updateCat(circadian);

  // Wandering mug (changes position based on time)
  drawWanderingMug(ctx);

  return circadian;
}

/** Enqueue drawable-queue background items: server LEDs, water cooler steam, monitor content/glow */
export function enqueueBackgroundDrawables(
  drawables: Drawable[],
  state: RenderState,
  animFrame: number,
) {
  // Global activity scalar (0-1) drives ambient effects
  const activity = state.activityScalar ?? 0;
  const hasAttention = (state.attention?.length ?? 0) > 0;

  // Server rack LEDs — blink speed scales with activity
  const ledFrame = Math.floor(animFrame * (1 + activity * 3));
  drawables.push({
    sortY: PROP_POSITIONS.serverRack.y + PROP_POSITIONS.serverRack.h,
    layer: LAYER.DEFAULT,
    draw: (c) => {
      drawServerRackLEDs(c, PROP_POSITIONS.serverRack.x, PROP_POSITIONS.serverRack.y, ledFrame);

      // Phase 14c: All-clear LED — 1px green indicator when no attention items
      if (!hasAttention) {
        const rackX = PROP_POSITIONS.serverRack.x;
        const rackY = PROP_POSITIONS.serverRack.y;
        c.save();
        c.globalAlpha = 0.8;
        c.fillStyle = '#40c040';
        // Placed at left side of top slot (x+5, y+6), away from existing green/red LEDs at x+15/x+18
        c.fillRect(rackX + 5, rackY + 6, 1, 1);
        c.restore();
      }
    },
  });

  // Phase 14c: Activity x attention matrix — suppress coffee steam when attention items exist
  // Ambient: coffee steam particles (near water cooler, scales with activity)
  if (activity > 0.1 && !hasAttention) {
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

  // Pixel cat — via drawable queue for correct Y-sort occlusion
  drawables.push(getCatDrawable(animFrame));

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
    // Only show tool VFX when agent is actively working (not idle/waiting)
    const isWorking = wsAgent && (wsAgent.status === 'typing' || wsAgent.status === 'reading');
    const toolHint = isWorking ? extractToolHint(wsAgent.displayActivity, wsAgent.identity) : null;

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

    // Phase 15b: Tool-colored desk glow (light spill on desk surface below monitor)
    if (wsAgent) {
      const deskGlow = getDeskGlowColor(wsAgent);
      if (deskGlow) {
        const spillX = ws.deskX + ws.monitorOffsetX + 2;
        const spillY = ws.deskY + 6;
        // Typing flicker: oscillate alpha when typing
        const flickerAlpha = wsAgent.status === 'typing'
          ? 0.04 + 0.04 * Math.sin(animFrame * 0.8)
          : deskGlow.alpha;
        drawables.push({
          sortY: spillY,
          layer: LAYER.GLOW,
          draw: (c) => {
            c.save();
            c.globalAlpha = flickerAlpha;
            c.fillStyle = deskGlow.color;
            c.fillRect(spillX, spillY, 12, 5);
            c.restore();
          },
        });
      }
    }
  }
}

// ── Wandering mug — changes desk position every hour (now PNG) ──
function drawWanderingMug(ctx: CanvasRenderingContext2D) {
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
