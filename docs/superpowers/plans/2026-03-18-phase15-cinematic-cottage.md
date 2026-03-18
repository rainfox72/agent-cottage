# Phase 15: The Cinematic Cottage — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the 480x270 canvas feel cinematic — a cozy cottage in the woods. Window theater, desk glow drama, soft microdrama, night creatures.

**Architecture:** All changes are visual rendering additions to existing files. No server changes, no new types, no new modules. The rendering pipeline stays: bgCache → dynamic background → drawable queue (Y-sorted) → effects. Key refactors: split `drawWindowSky()` for theater layer insertion, extend `CircadianState` with `transitionProgress`, move curtains/herbs from bgCache to dynamic pass.

**Tech Stack:** TypeScript, Canvas 2D (`fillRect` only), existing circadian/rendering systems

**Spec:** `docs/superpowers/specs/2026-03-18-phase15-cinematic-cottage.md`

---

## File Structure

### Modified Files
| File | Responsibility |
|------|---------------|
| `client/canvas/circadian.ts` | Add `transitionProgress` to `CircadianState` |
| `client/canvas/layout/cozy.ts` | Split `drawWindowSky()` → `drawWindowSkyFill()` + `drawWindowGlassShine()`. Add `drawWindowTheater()` (clouds, treeline, stars, birds). Modify `drawWindowCurtains()` + `drawWindowHerbs()` to accept sway offset params |
| `client/canvas/renderBackground.ts` | Wire theater into dynamic pass, desk glow into drawable queue, curtain/herb sway, book flip overlay. Remove curtains/herbs from bgCache |
| `client/canvas/renderAgents.ts` | Agent face/chest reflection after sprite draw |
| `client/canvas/renderEffects.ts` | Enhanced coffee steam |
| `client/canvas/pet.ts` | Cat eye glint state for night phases |

---

## Phase 15a: Window Theater

### Task 1: Extend CircadianState with transitionProgress

**Files:**
- Modify: `client/canvas/circadian.ts`

- [ ] **Step 1: Add `transitionProgress` to CircadianState interface**

In `circadian.ts`, add to the `CircadianState` interface:
```typescript
transitionProgress: number;  // 0.0 = start of current phase, 1.0 = fully transitioned to next
```

- [ ] **Step 2: Compute and return transitionProgress**

In `getCircadianState()`, the variable `t` (line 73) already holds exactly this value (0 = fully current phase, 1 = fully next phase). Add `transitionProgress: t` to the return object.

- [ ] **Step 3: Verify typecheck**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: Commit**

```bash
git add client/canvas/circadian.ts
git commit -m "feat(15a): extend CircadianState with transitionProgress for smooth theater transitions"
```

---

### Task 2: Split drawWindowSky and create Window Theater

**Files:**
- Modify: `client/canvas/layout/cozy.ts`
- Modify: `client/canvas/renderBackground.ts`

This is the largest task. Read both files carefully before editing.

- [ ] **Step 1: Split drawWindowSky in cozy.ts**

Replace `drawWindowSky()` with two functions:

```typescript
/** Sky color fill only — Phase 15 theater layers go between this and glass shine */
export function drawWindowSkyFill(ctx: CanvasRenderingContext2D, skyColor: string) {
  const { x, y, w, h } = COZY_POSITIONS.window;
  ctx.fillStyle = skyColor;
  ctx.fillRect(x + 2, y + 2, w / 2 - 3, h / 2 - 3);
  ctx.fillRect(x + w / 2 + 1, y + 2, w / 2 - 3, h / 2 - 3);
  ctx.fillRect(x + 2, y + h / 2 + 1, w / 2 - 3, h / 2 - 3);
  ctx.fillRect(x + w / 2 + 1, y + h / 2 + 1, w / 2 - 3, h / 2 - 3);
}

/** Glass shine — drawn AFTER theater layers, BEFORE curtains */
export function drawWindowGlassShine(ctx: CanvasRenderingContext2D) {
  const { x, y } = COZY_POSITIONS.window;
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 4, y + 3, 8, 1);
  ctx.fillRect(x + 5, y + 4, 6, 1);
  ctx.restore();
}
```

**Delete the old `drawWindowSky()` function entirely** from `cozy.ts` and remove it from the export. The new `drawWindowSkyFill()` + `drawWindowGlassShine()` replace it completely. The old function's night stars (lines 171-176) are replaced by the new 15a.4 starfield in `drawWindowTheater()`.

- [ ] **Step 2: Create drawWindowTheater in cozy.ts**

Add the main theater function that draws clouds, treeline, stars, birds, and golden rim:

```typescript
import type { CircadianState } from '../circadian';

// ── Window Theater State (module-level) ──
interface Cloud {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
}

interface Star {
  x: number;
  y: number;
  twinklePeriod: number;
}

interface Bird {
  x: number;
  y: number;
  speed: number;
  startFrame: number;
}

const CLOUDS: Cloud[] = [
  { x: 5, y: 4, w: 10, h: 2, speed: 0.03 },
  { x: 25, y: 7, w: 8, h: 2, speed: 0.04 },
  { x: 40, y: 3, w: 6, h: 2, speed: 0.05 },
];

const STARS: Star[] = [
  { x: 6, y: 4, twinklePeriod: 120 },
  { x: 15, y: 6, twinklePeriod: 90 },
  { x: 28, y: 3, twinklePeriod: 150 },
  { x: 35, y: 5, twinklePeriod: 110 },
  { x: 42, y: 4, twinklePeriod: 180 },
  { x: 10, y: 8, twinklePeriod: 100 },
];

// Treeline: array of [xOffset, height] pairs defining crown shapes within window
const TREELINE_CROWNS: Array<{ x: number; w: number; h: number }> = [
  { x: 2, w: 8, h: 6 },
  { x: 9, w: 10, h: 8 },
  { x: 18, w: 7, h: 5 },
  { x: 24, w: 12, h: 9 },
  { x: 35, w: 9, h: 7 },
  { x: 43, w: 7, h: 5 },
];

// Distant cottage light position (in treeline)
const COTTAGE_LIGHT = { x: 30, y: 0 };  // y relative to treeline base

let activeBird: Bird | null = null;
let nextBirdFrame = 300;

const CLOUD_COLORS: Record<string, string> = {
  dawn: '#d8b8c0', day: '#e8e4dc', golden: '#e8c890',
  evening: '#8070a0', night: '#8070a0',
};

const TREE_COLORS: Record<string, string> = {
  dawn: '#3a4a5a', day: '#2a5a3a', golden: '#8a6a3a',
  evening: '#2a3a4a', night: '#1a2a1a',
};

export function drawWindowTheater(
  ctx: CanvasRenderingContext2D,
  circadian: CircadianState,
  animFrame: number,
) {
  const win = COZY_POSITIONS.window;
  const cx = win.x + 2;     // content area start
  const cy = win.y + 2;
  const cw = win.w - 4;     // content area width
  const ch = win.h - 4;     // content area height
  const crossY = win.y + win.h / 2;  // cross bar Y

  // Save and clip to window panes (avoid drawing outside frame)
  ctx.save();
  ctx.beginPath();
  // Four panes (inside frame, inside cross bars)
  ctx.rect(cx, cy, cw / 2 - 1, crossY - cy - 1);
  ctx.rect(cx + cw / 2 + 1, cy, cw / 2 - 1, crossY - cy - 1);
  ctx.rect(cx, crossY + 1, cw / 2 - 1, cy + ch - crossY - 1);
  ctx.rect(cx + cw / 2 + 1, crossY + 1, cw / 2 - 1, cy + ch - crossY - 1);
  ctx.clip();

  const phase = circadian.phaseName;
  const isNightish = phase === 'night' || (phase === 'evening' && circadian.transitionProgress > 0.5);

  // ── Treeline silhouette ──
  const treeColor = TREE_COLORS[phase] || TREE_COLORS.day;
  const treeBaseY = cy + ch - 2;  // bottom of content area
  ctx.fillStyle = treeColor;
  for (const crown of TREELINE_CROWNS) {
    ctx.fillRect(cx + crown.x, treeBaseY - crown.h, crown.w, crown.h);
  }

  // ── Golden-hour rim lighting (signature moment) ──
  if (phase === 'golden') {
    ctx.fillStyle = '#ffb854';
    for (const crown of TREELINE_CROWNS) {
      ctx.fillRect(cx + crown.x, treeBaseY - crown.h, crown.w, 1);
    }
    // Warm wash above treeline
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = '#ffb854';
    ctx.fillRect(cx, cy, cw, treeBaseY - cy - 10);
    ctx.restore();
  }

  // ── Cloud bands (not visible at night) ──
  if (!isNightish) {
    const cloudColor = CLOUD_COLORS[phase] || CLOUD_COLORS.day;
    ctx.fillStyle = cloudColor;
    for (const cloud of CLOUDS) {
      const driftX = (cloud.x + animFrame * cloud.speed) % (cw + cloud.w);
      const drawX = cx + driftX - cloud.w;
      if (drawX + cloud.w > cx && drawX < cx + cw) {
        ctx.fillRect(Math.round(drawX), cy + cloud.y, cloud.w, cloud.h);
      }
    }
  }

  // ── Night starfield ──
  if (isNightish) {
    const starAlphaBase = phase === 'night' ? 1.0 : circadian.transitionProgress;
    for (const star of STARS) {
      const twinkle = 0.2 + 0.6 * (0.5 + 0.5 * Math.sin(animFrame / star.twinklePeriod * Math.PI * 2));
      ctx.save();
      ctx.globalAlpha = twinkle * starAlphaBase;
      ctx.fillStyle = '#e8e4e0';
      ctx.fillRect(cx + star.x, cy + star.y, 1, 1);
      ctx.restore();
    }

    // Distant cottage light
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(cx + COTTAGE_LIGHT.x, treeBaseY - 3, 1, 1);
    ctx.restore();
  }

  // ── Sparse daytime birds ──
  if (phase === 'day' || phase === 'golden') {
    if (!activeBird && animFrame >= nextBirdFrame) {
      activeBird = { x: -2, y: cy + 3 + Math.random() * 6, speed: 0.15 + Math.random() * 0.1, startFrame: animFrame };
    }
    if (activeBird) {
      const birdX = cx + activeBird.x + (animFrame - activeBird.startFrame) * activeBird.speed;
      if (birdX > cx + cw + 2) {
        activeBird = null;
        nextBirdFrame = animFrame + 300 + Math.floor(Math.random() * 300);
      } else if (birdX >= cx) {
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(Math.round(birdX), Math.round(activeBird.y), 1, 1);
      }
    }
  }

  ctx.restore();  // unclip
}
```

- [ ] **Step 3: Wire into renderBackground.ts dynamic pass**

In `renderBackground.ts`, update imports:
- Replace `drawWindowSky` import with `drawWindowSkyFill, drawWindowGlassShine, drawWindowTheater`

In `renderDynamicBackground()`, replace the `drawWindowSky(ctx, ...)` call with:
```typescript
drawWindowSkyFill(ctx, circadian.skyColor);
drawWindowTheater(ctx, circadian, animFrame);
drawWindowGlassShine(ctx);
```

- [ ] **Step 4: Verify typecheck + tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors, all 186 tests pass

- [ ] **Step 5: Verify visually in browser**

Open `http://localhost:5173`. Check each circadian phase:
- Day: green treeline, cream clouds drifting slowly
- Golden: amber rim on tree crowns (signature moment)
- Night: starfield twinkling, distant cottage light

- [ ] **Step 6: Commit**

```bash
git add client/canvas/layout/cozy.ts client/canvas/renderBackground.ts
git commit -m "feat(15a): window theater — forest treeline, clouds, starfield, golden-hour rim, birds"
```

---

## Phase 15b: Desk Glow Drama

### Task 3: Tool-Colored Desk Glow + Typing Flicker

**Files:**
- Modify: `client/canvas/renderBackground.ts`

- [ ] **Step 1: Add desk glow function and enqueue as drawable**

In `renderBackground.ts`, add a helper function and call it from `enqueueBackgroundDrawables()`:

```typescript
function getDeskGlowColor(agent: AgentState): { color: string; alpha: number } | null {
  if (agent.status === 'blocked') return { color: '#f43f5e', alpha: 0.08 };
  if (agent.status === 'waiting') return { color: '#d89040', alpha: 0.07 };
  if (agent.status === 'idle') return null;
  const hint = extractToolHint(agent.displayActivity, agent.identity);
  if (hint === 'read') return { color: '#639bff', alpha: 0.07 };
  if (hint === 'write') return { color: '#34d399', alpha: 0.07 };
  if (hint === 'active') {
    const colors = getColors(agent.identity);
    return { color: colors.body, alpha: 0.04 };
  }
  return null;
}
```

In `enqueueBackgroundDrawables()`, after the monitor content/glow section, add desk glow drawables for each workstation:

```typescript
// Phase 15b: Desk glow drama
for (const [agentId, ws] of Object.entries(WORKSTATIONS)) {
  const wsAgentId = Object.keys(state.agents.active).find(
    id => state.agents.active[id]?.identity === agentId
  );
  const wsAgent = wsAgentId ? state.agents.active[wsAgentId] : undefined;
  if (!wsAgent) continue;

  const glow = getDeskGlowColor(wsAgent);
  if (!glow) continue;

  const spillX = ws.deskX + ws.monitorOffsetX + 2;
  const spillY = ws.deskY + 6;  // below monitor, on desk surface
  const isTyping = wsAgent.status === 'typing';

  drawables.push({
    sortY: spillY,
    layer: LAYER.GLOW,
    draw: (c) => {
      c.save();
      // Typing flicker: oscillate alpha between 0.04 and 0.08
      const alpha = isTyping
        ? 0.04 + 0.04 * (0.5 + 0.5 * Math.sin(animFrame * 0.8))
        : glow.alpha;
      c.globalAlpha = alpha;
      c.fillStyle = glow.color;
      c.fillRect(spillX, spillY, 12, 5);
      c.restore();
    },
  });
}
```

You'll need to import `AgentState` from `../../shared/types.js` if not already imported.

- [ ] **Step 2: Verify typecheck + visual check**

Run: `npx tsc --noEmit`

Open browser, check:
- Agent reading → blue glow on desk
- Agent writing → green glow
- Agent idle → no glow
- Typing → glow pulses subtly

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderBackground.ts
git commit -m "feat(15b): desk glow drama — tool-colored light spill with typing flicker"
```

---

### Task 4: Agent Face/Chest Reflection

**Files:**
- Modify: `client/canvas/renderAgents.ts`

- [ ] **Step 1: Add reflection after agent sprite draw**

Read `renderAgents.ts`. Find `enqueuePrimaryAgents()`. After the `drawAgent()` call for each primary agent, add a faint reflection rect:

```typescript
// Phase 15b: Faint face/chest reflection from monitor
if (agent.status === 'typing' || agent.status === 'reading') {
  const hint = extractToolHint(agent.displayActivity, agent.identity);
  const reflColor = hint === 'read' ? '#639bff'
    : hint === 'write' ? '#34d399'
    : colors.screen;
  // 2x1px highlight on chest area at alpha 0.05
  c.save();
  c.globalAlpha = 0.05;
  c.fillStyle = reflColor;
  c.fillRect(ax - 2, ay + 8, 2, 1);
  c.restore();
}
```

Import `extractToolHint` from `../spriteStatus` if not already imported. Use the agent's render position variables `ax` and `ay` already available in the drawable closure (NOT `renderX`/`renderY` — those don't exist). The sprite is drawn at `ax - 8` for the left edge, so the reflection at chest level is approximately `ax - 2, ay + 8`.

- [ ] **Step 2: Verify typecheck + visual check**

Run: `npx tsc --noEmit`

Check in browser: very faint highlight on working agents' chests. Should be barely visible.

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderAgents.ts
git commit -m "feat(15b): agent face/chest reflection — faint monitor light on working agents"
```

---

## Phase 15c: Soft Microdrama

### Task 5: Curtain Sway + Plant Sway

**Files:**
- Modify: `client/canvas/layout/cozy.ts`
- Modify: `client/canvas/renderBackground.ts`

- [ ] **Step 1: Add sway offset parameter to curtain and herb functions**

In `cozy.ts`, modify `drawWindowCurtains` to accept an offset:

```typescript
export function drawWindowCurtains(ctx: CanvasRenderingContext2D, swayOffset: number = 0) {
  const { x, y, w, h } = COZY_POSITIONS.window;
  const curtainColor = '#d8c8a8';
  const foldColor = '#c8b898';

  // Left curtain (sway with offset)
  const leftSway = Math.round(swayOffset);
  ctx.fillStyle = curtainColor;
  ctx.fillRect(x - 4 + leftSway, y, 6, h + 3);
  ctx.fillStyle = foldColor;
  ctx.fillRect(x - 2 + leftSway, y + 2, 1, h - 1);
  ctx.fillRect(x + leftSway, y + 3, 1, h - 2);

  // Right curtain (opposite phase)
  const rightSway = Math.round(-swayOffset * 0.8);
  ctx.fillStyle = curtainColor;
  ctx.fillRect(x + w - 2 + rightSway, y, 6, h + 3);
  ctx.fillStyle = foldColor;
  ctx.fillRect(x + w + rightSway, y + 2, 1, h - 1);
  ctx.fillRect(x + w + 2 + rightSway, y + 3, 1, h - 2);
}
```

Modify `drawWindowHerbs` to accept a sway frame:

```typescript
export function drawWindowHerbs(ctx: CanvasRenderingContext2D, animFrame: number = 0) {
  const { x, y, h } = COZY_POSITIONS.window;
  const sillY = y + h + 1;
  const potColor = '#5c6b50';
  const leafColor = '#6b8a50';
  const potPositions = [x + 8, x + 22, x + 36];

  for (let i = 0; i < potPositions.length; i++) {
    const px = potPositions[i];
    // Pot stays fixed
    ctx.fillStyle = potColor;
    ctx.fillRect(px, sillY, 5, 3);
    // Leaves sway (1px vertical bob, different phase per pot)
    const leafSway = Math.round(Math.sin(animFrame / (200 + i * 40) * Math.PI * 2) * 0.5);
    ctx.fillStyle = leafColor;
    ctx.fillRect(px + 1, sillY - 2 + leafSway, 1, 2);
    ctx.fillRect(px + 3, sillY - 3 + leafSway, 1, 3);
    ctx.fillRect(px + 2, sillY - 1 + leafSway, 1, 1);
  }
}
```

- [ ] **Step 2: Remove curtains and herbs from bgCache**

In `renderBackground.ts` `ensureBgCache()`, find and REMOVE these two lines (around line 173-174):
```
drawWindowCurtains(c);
drawWindowHerbs(c);
```

- [ ] **Step 3: Draw curtains and herbs in dynamic pass**

In `renderDynamicBackground()`, AFTER `drawWindowGlassShine(ctx)` (from Task 2), add:

```typescript
// Phase 15c: Curtain sway (dynamic — removed from bgCache)
const curtainSway = Math.sin(animFrame / 180 * Math.PI * 2);
drawWindowCurtains(ctx, curtainSway);

// Phase 15c: Plant foliage sway (dynamic — removed from bgCache)
drawWindowHerbs(ctx, animFrame);
```

Update imports to include `drawWindowHerbs`.

- [ ] **Step 4: Verify no double-drawing**

Run: `npx tsc --noEmit`

Open browser — curtains should sway ±1px slowly (6 second cycle). Herbs bob subtly. No ghost/double curtains.

- [ ] **Step 5: Commit**

```bash
git add client/canvas/layout/cozy.ts client/canvas/renderBackground.ts
git commit -m "feat(15c): curtain sway + plant foliage bob — moved from bgCache to dynamic pass"
```

---

### Task 6: Book Page Flip + Enhanced Coffee Steam

**Files:**
- Modify: `client/canvas/renderBackground.ts`

- [ ] **Step 1: Add book page flip overlay**

In `renderDynamicBackground()`, add after the curtain/herb code:

```typescript
// Phase 15c: Book page flip overlay (random timing, on top of PNG prop in bgCache)
const bookFlipActive = Math.floor(animFrame / (240 + Math.floor(Math.sin(animFrame * 0.001) * 180))) % 2 === 0;
if (bookFlipActive && (animFrame % 420) < 30) {
  const book = COZY_POSITIONS.openBook;
  ctx.fillStyle = '#d0d0c8';
  ctx.fillRect(book.x, book.y, 3, 2);
}
```

- [ ] **Step 2: Enhance coffee steam**

In `renderDynamicBackground()`, find the existing coffee machine steam code (around line 233-243). Replace with 2-stage puff:

```typescript
if (isPropActive('coffee-machine')) {
  const cm = COZY_POSITIONS.coffeeMachine;
  for (let i = 0; i < 3; i++) {
    const phase = (animFrame * 0.08 + i * 2.5) % 8;
    if (phase > 6) continue;  // gap between puffs
    const progress = phase / 6;  // 0-1 within puff lifecycle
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
```

- [ ] **Step 3: Verify typecheck + visual check**

Run: `npx tsc --noEmit`

Check: book occasionally flashes a page turn. Steam rises in 2-stage puffs with horizontal wobble.

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderBackground.ts
git commit -m "feat(15c): book page flip overlay + enhanced 2-stage coffee steam puffs"
```

---

## Phase 15d: Night Shift Creatures (Stretch Goal)

### Task 7: Fireflies + Cat Eye Glint

**Files:**
- Modify: `client/canvas/renderBackground.ts`
- Modify: `client/canvas/pet.ts`
- Modify: `client/canvas/renderAgents.ts` (or `renderOverlays.ts`)

- [ ] **Step 1: Add fireflies in renderDynamicBackground (NOT drawable queue)**

Fireflies must render BEHIND curtains and glass shine. The only correct location is in `renderDynamicBackground()` in `renderBackground.ts`, between `drawWindowTheater()` and `drawWindowGlassShine()` — using the same window clip rect. They are NOT enqueued as drawables (the drawable queue renders after the dynamic pass, which would place them ON TOP of curtains).

In `renderDynamicBackground()`, after `drawWindowTheater(ctx, circadian, animFrame)` and BEFORE `drawWindowGlassShine(ctx)`, add:

```typescript
// Phase 15d: Fireflies outside window (evening/night only)
if (circadian.phaseName === 'evening' || circadian.phaseName === 'night') {
  const win = COZY_POSITIONS.window;
  ctx.save();
  // Clip to window panes (same clip as theater)
  ctx.beginPath();
  const cx = win.x + 2, cy = win.y + 2, cw = win.w - 4, ch = win.h - 4;
  const crossY = win.y + win.h / 2;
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
```

- [ ] **Step 2: Add cat eye glint**

In `pet.ts`, read the file to find the cat's render state. The cat position is stored in a module-private `cat` variable. Add glint logic inside `pet.ts` where it has direct access to `cat.x`/`cat.y`:

```typescript
let lastGlintFrame = 0;
let glintActive = false;
let glintEndFrame = 0;

export function getCatEyeGlint(animFrame: number, isNight: boolean): { x: number; y: number } | null {
  if (!isNight) return null;
  // Direct access to module-private cat state (this function is IN pet.ts)
  if (!cat) return null;

  if (glintActive) {
    if (animFrame > glintEndFrame) {
      glintActive = false;
      lastGlintFrame = animFrame;
    }
    return { x: cat.x + 2, y: cat.y };
  }

  // Random trigger: 300-600 frames between glints
  if (animFrame - lastGlintFrame > 300 + Math.floor(Math.sin(animFrame * 0.001) * 300)) {
    glintActive = true;
    glintEndFrame = animFrame + 12;  // 10-15 frames
    return { x: cat.x + 2, y: cat.y };
  }
  return null;
}
```

Then in `renderOverlays.ts`, draw the glint if returned (import `getCatEyeGlint` from `../pet`):

```typescript
// Phase 15d: Cat eye glint
const glint = getCatEyeGlint(animFrame, circadian.isNight);
if (glint) {
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#f2e6a2';
  ctx.fillRect(glint.x, glint.y, 2, 1);
  ctx.restore();
}
```

- [ ] **Step 3: Verify typecheck + visual check**

Run: `npx tsc --noEmit`

Set system clock to evening/night (or use a test override). Check:
- Fireflies visible through window glass only, slow drift
- Cat eye glint rare and surprising

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderBackground.ts client/canvas/pet.ts client/canvas/renderOverlays.ts
git commit -m "feat(15d): night shift creatures — fireflies outside window + cat eye glint"
```

---

## Task 8: Final Validation + Version Bump

- [ ] **Step 1: Full typecheck**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 2: Full test suite**

Run: `npx vitest run`
Expected: All 186 tests pass (no new tests — Phase 15 is purely visual)

- [ ] **Step 3: Visual verification**

Open `http://localhost:5173`. Verify at each circadian phase:
- **Day:** green forest treeline, cream clouds drifting, occasional bird, green desk glow on reading agents, curtains swaying
- **Golden:** AMBER RIM on tree crowns (signature moment), warm sky wash, green/blue desk glows
- **Evening:** darkening treeline, first stars, curtains still swaying
- **Night:** twinkling starfield, distant cottage light, fireflies through window, occasional cat eye glint
- **All phases:** book page flips occasionally, coffee steam in 2-stage puffs, herb pots bob
- **Attention items:** Phase 14 desk indicators still work alongside desk glow

- [ ] **Step 4: Update CHANGELOG.md**

Add Phase 15 entry.

- [ ] **Step 5: Bump version**

Update `package.json` version to `"0.15.0"`.

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "chore: bump to v0.15.0 — Phase 15 The Cinematic Cottage complete"
```
