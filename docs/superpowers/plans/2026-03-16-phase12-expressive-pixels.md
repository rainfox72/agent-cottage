# Phase 12: Expressive Pixels — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade procedural sprites with richer animations, identity accessories, emote icons, and environment polish — all via fillRect, no sprite sheets.

**Architecture:** New `agentAnim.ts` module stores per-agent animation state in a client-side Map, driven from the OfficeCanvas clock callback. Sprite functions gain an optional `animState` parameter with sine-based fallback for backwards compatibility. Environment polish (scanlines, grain, dust) is additive to existing render pipeline.

**Tech Stack:** TypeScript, Canvas 2D, Vitest

**Spec:** `docs/PHASE_12.md`

**Dependency graph:**
```
Task 1 (agentAnim.ts) → Task 2 (wire into sprites + renderer) → Task 3 (idle breathing)
                                                                 → Task 4 (typing animation)
                                                                 → Task 5 (reading pose)
Task 6 (accessories) — independent of 3-5, depends on 2
Task 7 (emote icons + bubble) — independent
Task 8 (environment: scanlines, grain, dust, shimmer, particles, marching ants) — independent
Task 9 (visual tuning pass)
```

Tasks 6, 7, 8 are independent of each other. Task 9 is final.

---

## Chunk 1: Animation State Machine + Sprite Integration

### Task 1: Create agentAnim.ts

**Files:**
- Create: `client/canvas/agentAnim.ts`

- [ ] **Step 1: Create the animation state module**

```typescript
// client/canvas/agentAnim.ts
import type { AgentStatus } from '@shared/types';

export interface AgentAnimState {
  action: AgentStatus | 'walk';
  frameIndex: number;
  frameTimer: number;
  actionStartedAt: number;
}

const FRAME_CONFIG: Record<string, { frames: number; duration: number }> = {
  idle:    { frames: 6, duration: 250 },
  typing:  { frames: 4, duration: 100 },
  reading: { frames: 2, duration: 500 },
  walk:    { frames: 4, duration: 150 },
  waiting: { frames: 4, duration: 250 },
  blocked: { frames: 2, duration: 200 },
};

const animStates = new Map<string, AgentAnimState>();

export function getAnimState(agentId: string): AgentAnimState | undefined {
  return animStates.get(agentId);
}

export function tickAgentAnim(agentId: string, status: AgentStatus, deltaMs: number): void {
  let state = animStates.get(agentId);
  const action = status as AgentAnimState['action'];

  if (!state || state.action !== action) {
    state = { action, frameIndex: 0, frameTimer: 0, actionStartedAt: Date.now() };
    animStates.set(agentId, state);
    return;
  }

  const config = FRAME_CONFIG[action] ?? FRAME_CONFIG.idle;
  state.frameTimer += deltaMs;

  if (state.frameTimer >= config.duration) {
    state.frameTimer -= config.duration;
    state.frameIndex = (state.frameIndex + 1) % config.frames;
  }
}

export function resetAgentAnims(): void {
  animStates.clear();
}
```

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add client/canvas/agentAnim.ts
git commit -m "feat(12a): agent animation state machine — per-agent Map with frame timing"
```

---

### Task 2: Wire AnimState into drawAgent + OfficeCanvas

**Files:**
- Modify: `client/canvas/sprites.ts` (drawAgent signature)
- Modify: `client/canvas/OfficeCanvas.tsx` (tick driver)
- Modify: `client/canvas/renderer.ts` (pass animState to drawAgent)

- [ ] **Step 1: Add animState parameter to drawAgent**

In `sprites.ts`, update `drawAgent()` signature to accept optional `animState`:

```typescript
import type { AgentAnimState } from './agentAnim';

export function drawAgent(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  colors: SpriteColors,
  isPrimary: boolean,
  status: AgentStatus,
  animFrame: number,
  identity?: AgentIdentity,
  facing: 'north' | 'south' = 'south',
  animState?: AgentAnimState,    // NEW — optional, falls back to sine-based
) {
```

Pass `animState` through to each identity sprite function. Each sprite function checks `if (animState)` to use `frameIndex`, else falls back to existing `Math.sin(frame * k)`.

- [ ] **Step 2: Drive animation ticks in OfficeCanvas**

In `OfficeCanvas.tsx`, import `tickAgentAnim` and call it per primary agent in the clock callback:

```typescript
import { tickAgentAnim } from './agentAnim';

// In clock.start callback, after tickMovement:
for (const agent of Object.values(store.agents.active)) {
  if (agent.kind === 'primary') {
    tickAgentAnim(agent.id, agent.status, 33); // ~33ms at 30fps
  }
}
```

- [ ] **Step 3: Pass animState in renderer**

In `renderer.ts`, import `getAnimState` and pass it when calling `drawAgent`:

```typescript
import { getAnimState } from './agentAnim';

// In agent drawable:
const animState = getAnimState(agentId);
drawAgent(ctx, ax - 8, ay, colors, true, agent.status, frame, agent.identity, pos.facing, animState);
```

- [ ] **Step 4: Run type check + tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All pass (no behavior change yet — animState is optional)

- [ ] **Step 5: Commit**

```bash
git add client/canvas/sprites.ts client/canvas/OfficeCanvas.tsx client/canvas/renderer.ts
git commit -m "feat(12a): wire AnimState into drawAgent + clock callback"
```

---

### Task 3: 6-Frame Idle Breathing

**Files:**
- Modify: `client/canvas/sprites.ts` (all 3 identity sprite functions)

- [ ] **Step 1: Add idle frame logic to drawClaudeSprite**

Replace the sine-based bobY with discrete frames when animState is present:

```typescript
function drawClaudeSprite(ctx, x, y, colors, status, frame, animState?) {
  const IDLE_DY = [0, 0, 0, 1, -1, 0];
  let dy = 0;
  if (animState && animState.action === 'idle') {
    dy = IDLE_DY[animState.frameIndex % 6] ?? 0;
  } else if (status === 'idle') {
    dy = Math.round(Math.sin(frame * 0.06) * 1); // fallback
  } else if (status === 'typing') {
    dy = Math.round(Math.sin(frame * 0.15) * 0.5);
  }
  // ... rest of sprite drawing using dy ...
```

- [ ] **Step 2: Apply same pattern to drawCodexSprite and drawGeminiSprite**

Same IDLE_DY logic, same fallback pattern.

- [ ] **Step 3: Run type check + tests**

Run: `npx tsc --noEmit && npx vitest run`

- [ ] **Step 4: Commit**

```bash
git add client/canvas/sprites.ts
git commit -m "feat(12a): 6-frame idle breathing — calm 1.5s cycle with head lag"
```

---

### Task 4: 4-Frame Typing + Task 5: Reading Pose

**Files:**
- Modify: `client/canvas/sprites.ts` (drawStatusEffect)

- [ ] **Step 1: Upgrade typing in drawStatusEffect**

When `animState` is provided and action is `typing`, use 4-frame hand positions:

```typescript
if (status === 'typing') {
  const fi = animState?.frameIndex ?? (Math.floor(frame * 0.2) % 2);
  const typingFrames = [
    { lx: x+3, ly: y+12+dy, rx: x+11, ry: y+12+dy },  // frame 0: rest
    { lx: x+2, ly: y+11+dy, rx: x+11, ry: y+12+dy },  // frame 1: left up
    { lx: x+3, ly: y+12+dy, rx: x+12, ry: y+11+dy },  // frame 2: right up
    { lx: x+3, ly: y+11+dy, rx: x+11, ry: y+11+dy },  // frame 3: both up
  ];
  const tf = typingFrames[fi % 4] ?? typingFrames[0];
  px(ctx, tf.lx, tf.ly, 2, 1, fi % 2 ? colors.accent : colors.bodyLight);
  px(ctx, tf.rx, tf.ry, 2, 1, fi % 2 ? colors.bodyLight : colors.accent);
  drawGearIcon(ctx, x + 14, y - 1 + dy, colors.accent, frame);
}
```

- [ ] **Step 2: Add reading head tilt**

When `animState` is provided and action is `reading`, shift head +1px right on frame 1:

```typescript
if (status === 'reading') {
  const readFrame = animState?.frameIndex ?? 0;
  const headShift = readFrame % 2 === 1 ? 1 : 0;
  // Document sprite with page-turn highlight
  px(ctx, x + 13 + headShift, y + 7 + dy, 3, 4, readFrame % 2 ? '#d0d0d8' : '#e0e0e8');
  // ... existing reading indicators ...
}
```

- [ ] **Step 3: Commit**

```bash
git add client/canvas/sprites.ts
git commit -m "feat(12a): 4-frame typing hands + reading head tilt"
```

---

## Chunk 2: Identity Accessories + Emotes

### Task 6: Identity Accessories + Selective Outline

**Files:**
- Modify: `client/canvas/sprites.ts`

- [ ] **Step 1: Add Claude halo**

In `drawClaudeSprite`, after body drawing, before `drawStatusEffect`:

```typescript
// Halo at y-3 (clears hourglass icon)
if (status !== 'blocked') {
  const haloFrame = Math.floor(frame / 30) % 3;
  if (haloFrame === 0) {
    px(ctx, x + 7, y - 3 + dy, 2, 1, colors.accent);
  } else if (haloFrame === 1) {
    px(ctx, x + 6, y - 4 + dy, 1, 1, colors.accent);
    px(ctx, x + 9, y - 4 + dy, 1, 1, colors.accent);
  } else {
    px(ctx, x + 7, y - 3 + dy, 2, 1, colors.accent);
    px(ctx, x + 5, y - 3 + dy, 1, 1, colors.screen);
    px(ctx, x + 10, y - 3 + dy, 1, 1, colors.screen);
  }
}
```

- [ ] **Step 2: Add Codex visor pulse**

In `drawCodexSprite`, after visor drawing:

```typescript
if (status !== 'blocked') {
  const visorPulse = 0.5 + 0.5 * Math.sin(frame * 0.1);
  ctx.save();
  ctx.globalAlpha = visorPulse;
  px(ctx, x + 4, y + 4 + dy, 1, 1, colors.accent);
  px(ctx, x + 11, y + 4 + dy, 1, 1, colors.accent);
  ctx.restore();
}
```

- [ ] **Step 3: Add Gemini scarf**

In `drawGeminiSprite`, after body drawing:

```typescript
const scarfPattern = [colors.bodyLight, colors.body, colors.bodyLight, colors.body, colors.bodyLight, colors.body];
for (let i = 0; i < 6; i++) {
  px(ctx, x + 5 + i, y + 6 + dy, 1, 1, scarfPattern[i]);
}
```

- [ ] **Step 4: Add selective outlining to all 3 sprites**

At the end of each identity function, add key-edge shadow pixels:

```typescript
px(ctx, x + 6, y + dy, 4, 1, colors.shadow);       // head top
px(ctx, x + 3, y + 7 + dy, 1, 1, colors.shadow);   // left shoulder
px(ctx, x + 4, y + 13 + dy, 1, 2, colors.shadow);  // left leg edge
px(ctx, x + 11, y + 13 + dy, 1, 2, colors.shadow); // right leg edge
```

- [ ] **Step 5: Commit**

```bash
git add client/canvas/sprites.ts
git commit -m "feat(12b): identity accessories — halo, visor pulse, scarf, selective outline"
```

---

### Task 7: Emote Icon System

**Files:**
- Modify: `client/canvas/sprites.ts` (add icons + drawEmoteBubble)
- Modify: `client/canvas/renderer.ts` (emote routing logic)

- [ ] **Step 1: Add emote icons and drawEmoteBubble to sprites.ts**

Add `EMOTE_ICONS` map, `drawEmoteIcon()`, and `drawEmoteBubble()` as specified in 12c.9-12c.10. Include the `working` gear icon pattern.

- [ ] **Step 2: Add getEmoteForActivity and routing in renderer.ts**

In the speech bubble section of the primary agent drawable, add emote routing:

```typescript
function getEmoteForActivity(status: AgentStatus, displayActivity?: string): string | null {
  // Text wins for specific displayActivity (refinement #2)
  if (displayActivity && displayActivity.startsWith('Using ')) return null;
  if (status === 'blocked') return 'error';
  if (status === 'waiting') return 'thinking';
  if (status === 'typing' && !displayActivity) return 'working';
  if (status === 'reading' && !displayActivity) return 'search';
  return null;
}

// In bubble rendering:
const emote = getEmoteForActivity(agent.status, agent.displayActivity);
if (emote) {
  drawEmoteBubble(ctx, ax, ay - 4, emote, colors);
} else if (agent.displayActivity) {
  drawSpeechBubble(ctx, ax, ay - 4, agent.displayActivity, colors);
}
```

- [ ] **Step 3: Run type check + tests**

Run: `npx tsc --noEmit && npx vitest run`

- [ ] **Step 4: Commit**

```bash
git add client/canvas/sprites.ts client/canvas/renderer.ts
git commit -m "feat(12c): emote icon system — 5×5 pixel icons with text fallback"
```

---

## Chunk 3: Environment Polish

### Task 8: All Environment Enhancements

**Files:**
- Modify: `client/canvas/layout/props.ts` (scanlines)
- Modify: `client/canvas/layout/furniture.ts` (wood grain)
- Modify: `client/canvas/renderer.ts` (dust motes, shimmer)
- Modify: `client/canvas/particles.ts` (MAX_EFFECTS)
- Modify: `client/canvas/sprites.ts` (marching ants on drawParentLink)

- [ ] **Step 1: Monitor scanlines**

In `drawMonitorScreenContent()` in `layout/props.ts`, after existing content lines:

```typescript
ctx.save();
for (let row = 0; row < screenH; row += 2) {
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#000000';
  ctx.fillRect(mx + 1, my + 1 + row, screenW, 1);
}
ctx.restore();
```

- [ ] **Step 2: Wood grain dithering**

In `drawDeskRear()` in `layout/furniture.ts`, after desk surface draw:

```typescript
ctx.fillStyle = PALETTE.surfaceDark;
for (let gx = 0; gx < w; gx += 3) {
  if ((gx + deskX) % 7 < 2) {
    ctx.fillRect(deskX + gx, deskY + 1, 1, 1);
  }
}
ctx.fillRect(deskX + Math.floor(w * 0.6), deskY + 2, 2, 2);
```

- [ ] **Step 3: Ambient dust motes**

In `renderer.ts`, add module-level dust mote array and per-frame update/draw in `render()`:

```typescript
const DUST_COUNT = 4;
const dustMotes = Array.from({ length: DUST_COUNT }, (_, i) => ({
  x: 50 + i * 110, y: 80 + (i % 2) * 60,
  vx: 0.02 + i * 0.005, vy: -0.01 - i * 0.003,
  alpha: 0.06 + i * 0.02,
}));
```

Draw after agents, before particles. Wrap at `ROOM.backWallY` (not floorY).

- [ ] **Step 4: Working agent shimmer**

In the agent drawable section of renderer, after `drawAgent()`:

```typescript
if ((agent.status === 'typing' || agent.status === 'reading') && !isOnSofa) {
  const shimmerX = (animFrame % 30) - 5;
  if (shimmerX >= 0 && shimmerX < 16) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ax - 8 + shimmerX, ay, 1, 16);
    ctx.restore();
  }
}
```

- [ ] **Step 5: Raise MAX_CONCURRENT_EFFECTS**

In `particles.ts` line 18: `const MAX_CONCURRENT_EFFECTS = 6;`

- [ ] **Step 6: Marching ants on parent links**

Update `drawParentLink` signature in `sprites.ts`:

```typescript
export function drawParentLink(
  ctx: CanvasRenderingContext2D,
  px: number, py: number, cx: number, cy: number,
  colors: SpriteColors,
  animFrame: number = 0,  // NEW — default 0 for backwards compat
) {
  ctx.save();
  ctx.setLineDash([2, 2]);
  ctx.lineDashOffset = -(animFrame * 0.5);
  // ... rest unchanged ...
```

Update call sites in renderer.ts to pass `animFrame`.

- [ ] **Step 7: Run type check + full tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All 88 tests pass

- [ ] **Step 8: Commit**

```bash
git add client/canvas/layout/props.ts client/canvas/layout/furniture.ts \
  client/canvas/renderer.ts client/canvas/particles.ts client/canvas/sprites.ts
git commit -m "feat(12d): environment polish — scanlines, grain, dust, shimmer, marching ants"
```

---

## Chunk 4: Verification + Tuning

### Task 9: Visual Verification + Tuning Pass

- [ ] **Step 1: Run full test suite**

Run: `npx vitest run`
Expected: All tests pass

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Restart server and visual verification**

Start dev server, open http://localhost:5173, verify:
- [ ] Claude halo sparkles above head (3-phase, at y-3)
- [ ] Codex visor edges pulse (not when blocked)
- [ ] Gemini scarf dither visible at neck
- [ ] Selective outline on head top + leg edges (all 3 agents)
- [ ] Idle breathing subtle — "noticed only after a few seconds"
- [ ] Typing hands alternate in 4 frames
- [ ] Reading head shifts slightly right
- [ ] Emote icons show for broad status (blocked→✕, waiting→...)
- [ ] Text bubble preserved when displayActivity is specific ("Using Read...")
- [ ] Monitor scanlines visible but subtle
- [ ] Wood grain knots on desk surfaces
- [ ] 4 dust motes drift slowly — near-invisible
- [ ] Shimmer sweeps across working agents — very faint
- [ ] Parent links have animated dashes

- [ ] **Step 4: Tuning pass** (adjust values if needed)

- Idle breathing: if too fast, increase `duration` from 250 to 300-350
- Shimmer: if competing with selection, reduce alpha from 0.08 to 0.05
- Dust motes: if noticeable, reduce count from 4 to 2-3 or lower alpha
- Scanlines: if too CRT-heavy, reduce alpha from 0.08 to 0.05

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "milestone: Phase 12 — Expressive Pixels complete"
```
