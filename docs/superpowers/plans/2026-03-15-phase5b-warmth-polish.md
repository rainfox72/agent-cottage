# Phase 5b: Warmth & Polish Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Agent Office from a functionally believable studio into an emotionally warm, lived-in home studio with distinct zone identities, warmth props, ambient animation, and grounded furniture.

**Architecture:** All changes are Canvas 2D drawing additions to the existing bg cache + drawable queue pipeline. New draw functions go in `layout.ts`, new animation sprites in `sprites.ts`, wiring in `renderer.ts`. No server, store, WebSocket, or seat registry changes.

**Tech Stack:** TypeScript, Canvas 2D API, Vite + React 19 (existing)

---

## File Structure

| File | Responsibility | Changes |
|------|---------------|---------|
| `client/canvas/layout.ts` | Furniture configs, draw functions, palette | Add: rug configs, floor lamp configs, `drawRug()`, `drawFloorLamp()`, `drawFloorLampGlow()`, `drawPlanterDivider()`, `drawCorkboard()`, `drawWallArtSmall()`, `drawLargePottedPlant()`, `drawFloorBook()`, `drawDeskPersonality()`, `drawGroundShadow()`. Update: `PROP_POSITIONS`. |
| `client/canvas/renderer.ts` | Bg cache assembly, drawable queue | Add: rug/glow/lamp calls in `ensureBgCache()`, sofa cushion tints + "zzz" + clock hand in render queue. Update: imports. |
| `client/canvas/sprites.ts` | Agent sprites, animation | Add: `drawSleepZzz()`. |

---

## Chunk 1: Sofa Nook + Collaboration Area (Passes 1–2)

### Task 1: Add sofa nook rug

**Files:**
- Modify: `client/canvas/layout.ts` (add rug config + draw function)
- Modify: `client/canvas/renderer.ts` (wire into bg cache)

- [ ] **Step 1: Add rug config and drawRug function to layout.ts**

Add after the `PERPENDICULAR_SHELF` constant (around line 129):

```typescript
// ── Rug configs ──
export interface RugConfig {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  opacity: number;
  borderColor?: string;  // optional cream border
  shape: 'rect' | 'ellipse';
}

export const SOFA_RUG: RugConfig = {
  x: 22, y: 205, w: 60, h: 42,
  color: '#8e4432', opacity: 0.15,
  shape: 'rect',
};

export const COLLAB_RUG: RugConfig = {
  x: 365, y: 145, w: 64, h: 48,
  color: '#5c6b50', opacity: 0.13,
  borderColor: '#d8c8a8',
  shape: 'ellipse',
};
```

Add the `drawRug` function after the `drawSofaCoffeeTable` function (around line 763):

```typescript
// ── Rug drawing ──

/** Draw a rug with irregular edges and optional fringe/border */
export function drawRug(ctx: CanvasRenderingContext2D, rug: RugConfig) {
  const { x, y, w, h, color, opacity, borderColor, shape } = rug;

  ctx.save();

  if (shape === 'ellipse') {
    // Elliptical rug with cream border
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;

    if (borderColor) {
      // Border: slightly larger ellipse
      ctx.fillStyle = borderColor;
      ctx.globalAlpha = opacity * 1.5;
      fillPixelEllipse(ctx, cx, cy, rx + 1, ry + 1);
    }

    // Fill
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;
    fillPixelEllipse(ctx, cx, cy, rx, ry);

    // Edge dither: randomly skip pixels on the perimeter
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity * 0.5;
    for (let angle = 0; angle < Math.PI * 2; angle += 0.15) {
      const ex = Math.round(cx + Math.cos(angle) * (rx - 1));
      const ey = Math.round(cy + Math.sin(angle) * (ry - 1));
      if (tileHash(ex, ey) % 3 === 0) {
        ctx.fillRect(ex, ey, 1, 1);
      }
    }
  } else {
    // Rectangular rug with rounded corners and fringe
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;

    // Main body (inset 2px from edges for rounded corners)
    ctx.fillRect(x + 2, y, w - 4, h);
    ctx.fillRect(x, y + 2, w, h - 4);
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);

    // Edge dither: soften the corners
    ctx.globalAlpha = opacity * 0.4;
    ctx.fillRect(x + 1, y, 1, 1);
    ctx.fillRect(x + w - 2, y, 1, 1);
    ctx.fillRect(x + 1, y + h - 1, 1, 1);
    ctx.fillRect(x + w - 2, y + h - 1, 1, 1);

    // Fringe on short edges (1px alternating dots)
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity * 0.3;
    for (let fx = x + 4; fx < x + w - 4; fx += 2) {
      ctx.fillRect(fx, y - 1, 1, 1);           // top fringe
      ctx.fillRect(fx + 1, y + h, 1, 1);       // bottom fringe
    }
  }

  ctx.restore();
}

/** Fill a pixel-art ellipse using horizontal scanlines */
function fillPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number,
  rx: number, ry: number,
) {
  for (let dy = -ry; dy <= ry; dy++) {
    const halfW = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry)));
    if (halfW > 0) {
      ctx.fillRect(Math.round(cx - halfW), Math.round(cy + dy), halfW * 2, 1);
    }
  }
}
```

Note: `tileHash` already exists in layout.ts (line 224). It will be used for edge dithering.

- [ ] **Step 2: Wire sofa rug into bg cache**

In `renderer.ts`, in `ensureBgCache()`, add the rug drawing **after** `drawFloor(c)` and `drawCableRuns(c)` but **before** any furniture. Insert around line 63 (after cable runs, before static props):

```typescript
// Zone rugs (after floor, before furniture)
drawRug(c, SOFA_RUG);
```

Add to the import statement at the top of renderer.ts:

```typescript
import {
  // ... existing imports ...
  drawRug, SOFA_RUG, COLLAB_RUG,
} from './layout';
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Visual check — reload browser**

Open http://localhost:5173, start demo simulation. Verify:
- Terracotta rug visible under/around sofa area
- Rug has rounded corners and fringe, not a flat rectangle
- Rug doesn't obscure floor pattern (15% opacity)
- No rendering artifacts

- [ ] **Step 5: Commit**

```bash
git add client/canvas/layout.ts client/canvas/renderer.ts
git commit -m "feat(phase5b): add sofa nook terracotta rug with irregular edges"
```

---

### Task 2: Add sofa nook floor lamp

**Files:**
- Modify: `client/canvas/layout.ts` (add floor lamp config + draw functions)
- Modify: `client/canvas/renderer.ts` (wire glow + body into bg cache)

- [ ] **Step 1: Add floor lamp config and draw functions to layout.ts**

Add after the rug configs:

```typescript
// ── Floor lamp configs ──
export interface FloorLampConfig {
  x: number;
  y: number;
  poleHeight: number;
  glowRadius: number;
  glowAlpha: number;
}

export const SOFA_FLOOR_LAMP: FloorLampConfig = {
  x: 20, y: 200, poleHeight: 16,
  glowRadius: 18, glowAlpha: 0.045,
};

export const COLLAB_FLOOR_LAMP: FloorLampConfig = {
  x: 360, y: 140, poleHeight: 14,
  glowRadius: 12, glowAlpha: 0.035,
};
```

Add draw functions after `drawRug`:

```typescript
// ── Floor lamp drawing ──

/** Floor lamp warm glow — drawn before furniture in bg cache */
export function drawFloorLampGlow(ctx: CanvasRenderingContext2D, lamp: FloorLampConfig) {
  const { x, y, glowRadius: r, glowAlpha } = lamp;
  ctx.save();
  // Outer glow
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.globalAlpha = glowAlpha;
  ctx.fillRect(x - r, y - r / 2, r * 2 + 2, r * 2);
  // Mid glow
  ctx.globalAlpha = glowAlpha * 0.6;
  const mr = Math.round(r * 0.6);
  ctx.fillRect(x - mr, y - mr / 2, mr * 2 + 2, mr * 2);
  // Inner glow
  ctx.globalAlpha = glowAlpha * 0.3;
  const ir = Math.round(r * 0.3);
  ctx.fillRect(x - ir, y - ir / 2, ir * 2 + 2, ir * 2);
  ctx.restore();
}

/** Floor lamp body — thin pole + shade */
export function drawFloorLamp(ctx: CanvasRenderingContext2D, lamp: FloorLampConfig) {
  const { x, y, poleHeight } = lamp;
  // Pole (2px wide)
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y - poleHeight, 2, poleHeight);
  // Base (4px wide)
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x - 1, y, 4, 2);
  // Shade (6×3)
  ctx.fillStyle = PALETTE.lampSoft;
  ctx.fillRect(x - 2, y - poleHeight - 3, 6, 3);
  // Light source dot
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.fillRect(x, y - poleHeight, 2, 1);
}
```

- [ ] **Step 2: Wire floor lamp into bg cache**

In `renderer.ts` `ensureBgCache()`, add glow **after rugs, before desk lamp glows** (around line 73):

```typescript
// Floor lamp glows (after rugs, before furniture)
drawFloorLampGlow(c, SOFA_FLOOR_LAMP);
```

Add body **after sofa + coffee table** (around line 115):

```typescript
// Floor lamps (body drawn at furniture layer)
drawFloorLamp(c, SOFA_FLOOR_LAMP);
```

Update imports:

```typescript
import {
  // ... existing imports ...
  drawFloorLampGlow, drawFloorLamp, SOFA_FLOOR_LAMP, COLLAB_FLOOR_LAMP,
} from './layout';
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Visual check**

Verify:
- Warm glow pool visible on floor near sofa area
- Glow is subtle (alpha ~0.045), not a spotlight
- Lamp body visible as thin pole + shade between large plant and sofa
- No globalAlpha leaks

- [ ] **Step 5: Commit**

```bash
git add client/canvas/layout.ts client/canvas/renderer.ts
git commit -m "feat(phase5b): add sofa nook floor lamp with warm glow pool"
```

---

### Task 3: Add planter divider

**Files:**
- Modify: `client/canvas/layout.ts` (add draw function)
- Modify: `client/canvas/renderer.ts` (wire into bg cache)

- [ ] **Step 1: Add drawPlanterDivider to layout.ts**

Add after floor lamp functions:

```typescript
// ── Planter divider ──

/** Planter box divider — separates sofa nook from work zone */
export function drawPlanterDivider(ctx: CanvasRenderingContext2D, x: number, y: number) {
  // Terracotta pot base (16×6)
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y + 6, 16, 6);
  ctx.fillStyle = '#8e5a3a';  // terracotta accent
  ctx.fillRect(x + 1, y + 6, 14, 1);
  // Foliage cluster (14×8)
  ctx.fillStyle = '#4a6e4a';
  ctx.fillRect(x + 1, y, 14, 7);
  ctx.fillStyle = '#5a8a5a';
  ctx.fillRect(x + 3, y - 2, 10, 4);
  ctx.fillRect(x + 5, y - 3, 6, 2);
  // Leaf highlights
  ctx.fillStyle = '#6aaa6a';
  ctx.fillRect(x + 4, y, 2, 1);
  ctx.fillRect(x + 10, y + 1, 2, 1);
}
```

- [ ] **Step 2: Wire into bg cache**

In `renderer.ts` `ensureBgCache()`, add after sofa floor lamp body:

```typescript
// Planter divider (sofa nook boundary)
drawPlanterDivider(c, 80, 210);
```

Update imports to include `drawPlanterDivider`.

- [ ] **Step 3: Verify TypeScript compiles + visual check**

Run: `npx tsc --noEmit`
Verify: planter visible at x=80, y=210 between sofa nook and work area above.

- [ ] **Step 4: Commit**

```bash
git add client/canvas/layout.ts client/canvas/renderer.ts
git commit -m "feat(phase5b): add planter divider at sofa nook boundary"
```

---

### Task 4: Add "zzz" animation for idle agents on sofa

**Files:**
- Modify: `client/canvas/sprites.ts` (add drawSleepZzz)
- Modify: `client/canvas/renderer.ts` (wire into render queue for sofa-idle agents)

- [ ] **Step 1: Add drawSleepZzz to sprites.ts**

Add after `drawLaptopOnLap` (end of file):

```typescript
// ── Sleep "zzz" animation ──

/** Floating "zzz" for idle agents on sofa — 4-frame pixel-art cycle */
export function drawSleepZzz(ctx: CanvasRenderingContext2D, x: number, y: number, frame: number) {
  ctx.save();
  ctx.fillStyle = PALETTE.white;

  // 4-phase cycle: each z appears in sequence, bobs upward
  const phase = Math.floor(frame / 20) % 4;
  const baseY = y - 6;

  // z1 — smallest (3×3 pixel z), closest to head
  if (phase >= 1) {
    const z1y = baseY - Math.round(Math.sin((frame % 20) * 0.15) * 1);
    ctx.globalAlpha = 0.4;
    // 3×3 pixel "z"
    ctx.fillRect(x + 6, z1y, 3, 1);      // top bar
    ctx.fillRect(x + 7, z1y + 1, 1, 1);  // diagonal
    ctx.fillRect(x + 6, z1y + 2, 3, 1);  // bottom bar
  }

  // z2 — medium (3×3 pixel z, offset right and up)
  if (phase >= 2) {
    const z2y = baseY - 5 - Math.round(Math.sin((frame % 20) * 0.12) * 1);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x + 9, z2y, 3, 1);
    ctx.fillRect(x + 10, z2y + 1, 1, 1);
    ctx.fillRect(x + 9, z2y + 2, 3, 1);
  }

  // z3 — largest (4×4 pixel Z), floating highest
  if (phase >= 3) {
    const z3y = baseY - 10 - Math.round(Math.sin((frame % 20) * 0.1) * 1);
    ctx.globalAlpha = 0.6;
    // 4×4 pixel "Z"
    ctx.fillRect(x + 7, z3y, 4, 1);       // top bar
    ctx.fillRect(x + 9, z3y + 1, 1, 1);   // upper diagonal
    ctx.fillRect(x + 8, z3y + 2, 1, 1);   // lower diagonal
    ctx.fillRect(x + 7, z3y + 3, 4, 1);   // bottom bar
  }

  ctx.restore();
}
```

- [ ] **Step 2: Wire "zzz" into renderer for sofa-idle agents**

In `renderer.ts`, inside the primary agent drawable loop (after the speech bubble block, around line 273), add:

```typescript
// "zzz" for idle agents on sofa
if (agent.status === 'idle' && pos.seatType === 'sofa') {
  drawables.push({
    sortY: ay - 8,
    layer: LAYER.FOREGROUND,
    draw: (c) => {
      c.save();
      c.globalAlpha = transAlpha;
      drawSleepZzz(c, ax - 8, ay, frame);
      c.restore();
    },
  });
}
```

Update imports to include `drawSleepZzz`.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Visual check**

Start demo, wait for agents to go idle. Idle agents on sofa should show floating "zzz" above their head. The z's should appear in sequence and gently bob.

- [ ] **Step 5: Commit**

```bash
git add client/canvas/sprites.ts client/canvas/renderer.ts
git commit -m "feat(phase5b): add zzz sleep animation for idle agents on sofa"
```

---

### Task 5: Add sofa cushion tints

**Files:**
- Modify: `client/canvas/renderer.ts` (add per-frame cushion tint drawable)

- [ ] **Step 1: Add cushion tint drawable**

In `renderer.ts`, inside the primary agent drawable loop, after the "zzz" block just added, add:

```typescript
// Sofa cushion tint (subtle identity color when idle on sofa)
if (pos.seatType === 'sofa') {
  const seat = getSeatForAgent(agent.id);
  if (seat) {
    drawables.push({
      sortY: seat.y - 1,
      layer: LAYER.GLOW,
      draw: (c) => {
        c.save();
        c.fillStyle = colors.body;
        c.globalAlpha = 0.08 * transAlpha;
        // Cushion area: between sofa armrests
        const cushionX = seat.x - 6;
        const cushionY = SOFA.y;
        c.fillRect(cushionX, cushionY, 12, SOFA.h);
        c.restore();
      },
    });
  }
}
```

`SOFA` is already imported in renderer.ts.

- [ ] **Step 2: Verify TypeScript compiles + visual check**

Run: `npx tsc --noEmit`
Verify: When idle primary sits on sofa, subtle color tint appears on the cushion beneath them. Tint is masked to cushion area only.

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderer.ts
git commit -m "feat(phase5b): add sofa cushion identity tints for idle agents"
```

---

### Task 6: Add collaboration area rug

**Files:**
- Modify: `client/canvas/renderer.ts` (wire collab rug into bg cache)

- [ ] **Step 1: Wire collab rug into bg cache**

In `renderer.ts` `ensureBgCache()`, add right after `drawRug(c, SOFA_RUG)`:

```typescript
drawRug(c, COLLAB_RUG);
```

`COLLAB_RUG` was already imported in Task 1.

- [ ] **Step 2: Verify + visual check**

Run: `npx tsc --noEmit`
Verify: Sage green elliptical rug visible under round table area, with cream border lifting it off dark floor.

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderer.ts
git commit -m "feat(phase5b): add collaboration area sage rug with cream border"
```

---

### Task 7: Relocate corkboard + replace old whiteboard

**Files:**
- Modify: `client/canvas/layout.ts` (add drawCorkboard, drawWallArtSmall)
- Modify: `client/canvas/renderer.ts` (replace whiteboard call with corkboard + wall art)

- [ ] **Step 1: Add drawCorkboard and drawWallArtSmall to layout.ts**

Add after `drawPlanterDivider`:

```typescript
// ── Corkboard (relocated to collab area) ──

/** Corkboard with colored post-it notes */
export function drawCorkboard(ctx: CanvasRenderingContext2D, x: number, y: number) {
  // Cork surface (32×16)
  ctx.fillStyle = '#b08050';
  ctx.fillRect(x, y, 32, 16);
  // Frame
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 32, 1);
  ctx.fillRect(x, y + 15, 32, 1);
  ctx.fillRect(x, y, 1, 16);
  ctx.fillRect(x + 31, y, 1, 16);
  // Post-it notes (3×3 each)
  // Lavender (Claude-adjacent)
  ctx.fillStyle = '#c0a0d0';
  ctx.fillRect(x + 4, y + 3, 3, 3);
  ctx.fillStyle = '#806090';
  ctx.fillRect(x + 5, y + 3, 1, 1);  // pin
  // Green (Codex-adjacent)
  ctx.fillStyle = '#80c0a0';
  ctx.fillRect(x + 14, y + 5, 3, 3);
  ctx.fillStyle = '#407050';
  ctx.fillRect(x + 15, y + 5, 1, 1);  // pin
  // Gold (Gemini-adjacent)
  ctx.fillStyle = '#e0c060';
  ctx.fillRect(x + 24, y + 4, 3, 3);
  ctx.fillStyle = '#907030';
  ctx.fillRect(x + 25, y + 4, 1, 1);  // pin
  // Extra note
  ctx.fillStyle = '#d8d0c0';
  ctx.fillRect(x + 9, y + 10, 4, 3);
}

/** Small wall art replacement for old whiteboard position */
export function drawWallArtSmall(ctx: CanvasRenderingContext2D, x: number, y: number) {
  // Frame (24×14)
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(x, y, 24, 14);
  // Canvas
  ctx.fillStyle = '#d0c8b8';
  ctx.fillRect(x + 2, y + 2, 20, 10);
  // Abstract art strokes
  ctx.fillStyle = '#8e4432';
  ctx.fillRect(x + 4, y + 4, 6, 3);
  ctx.fillStyle = '#5c6b50';
  ctx.fillRect(x + 12, y + 6, 8, 4);
  ctx.fillStyle = '#b08050';
  ctx.fillRect(x + 6, y + 8, 4, 2);
}
```

- [ ] **Step 2: Replace whiteboard with corkboard + wall art in renderer**

In `renderer.ts` `ensureBgCache()`, replace the whiteboard call (line 65):

```typescript
// Old:
// drawWhiteboard(c, PROP_POSITIONS.whiteboard.x, PROP_POSITIONS.whiteboard.y);

// New:
drawCorkboard(c, 370, 14);         // relocated to collab area
drawWallArtSmall(c, 80, 14);       // replaces old whiteboard position
```

Update imports: add `drawCorkboard, drawWallArtSmall`, remove `drawWhiteboard`.

- [ ] **Step 3: Verify TypeScript compiles + visual check**

Run: `npx tsc --noEmit`
Verify:
- Corkboard visible at x=370 on back wall with colored post-its
- Small wall art at x=80 where whiteboard was
- No gap on back wall

- [ ] **Step 4: Commit**

```bash
git add client/canvas/layout.ts client/canvas/renderer.ts
git commit -m "feat(phase5b): relocate corkboard to collab area, replace whiteboard with wall art"
```

---

### Task 8: Add collaboration area floor lamp + large plant + floor book

**Files:**
- Modify: `client/canvas/layout.ts` (add drawLargePottedPlant, drawFloorBook)
- Modify: `client/canvas/renderer.ts` (wire into bg cache)

- [ ] **Step 1: Add draw functions to layout.ts**

Add after `drawWallArtSmall`:

```typescript
// ── Large potted plant/tree (collab area framing) ──

/** Tall potted plant/tree — fills dead zone near perpendicular shelf */
export function drawLargePottedPlant(ctx: CanvasRenderingContext2D, x: number, y: number) {
  // Pot (10×8)
  ctx.fillStyle = '#6b3a2a';
  ctx.fillRect(x + 2, y + 20, 10, 8);
  ctx.fillStyle = '#7d4830';
  ctx.fillRect(x + 1, y + 19, 12, 2);
  // Trunk
  ctx.fillStyle = '#5a3a20';
  ctx.fillRect(x + 5, y + 10, 4, 10);
  // Foliage canopy (14×14)
  ctx.fillStyle = '#1a6a40';
  ctx.fillRect(x + 1, y + 2, 12, 10);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(x + 3, y, 8, 6);
  ctx.fillRect(x, y + 4, 14, 6);
  // Leaf highlights
  ctx.fillStyle = '#6ee7b7';
  ctx.fillRect(x + 4, y + 1, 2, 1);
  ctx.fillRect(x + 1, y + 6, 2, 1);
  ctx.fillRect(x + 11, y + 5, 2, 1);
}

// ── Floor book prop ──

/** Small book on floor — lived-in detail */
export function drawFloorBook(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(x, y, 4, 3);
  ctx.fillStyle = '#d8c8a8';
  ctx.fillRect(x, y, 4, 1);  // page edge
}
```

- [ ] **Step 2: Wire into bg cache**

In `renderer.ts` `ensureBgCache()`:

After the collab rug line, add glow for the collab floor lamp:
```typescript
drawFloorLampGlow(c, COLLAB_FLOOR_LAMP);
```

After the perpendicular shelf (around line 118), add:
```typescript
// Collab area props
drawFloorLamp(c, COLLAB_FLOOR_LAMP);
drawLargePottedPlant(c, 360, 90);
drawFloorBook(c, 430, 180);
```

Update imports to include `drawLargePottedPlant, drawFloorBook`.

- [ ] **Step 3: Verify TypeScript compiles + visual check**

Run: `npx tsc --noEmit`
Verify:
- Collab floor lamp visible between perpendicular shelf and round table
- Warm glow pool on floor near round table area (subtler than sofa lamp)
- Large potted plant at x=360, y=90 fills the dead zone
- Small book on floor near round table

- [ ] **Step 4: Commit**

```bash
git add client/canvas/layout.ts client/canvas/renderer.ts
git commit -m "feat(phase5b): add collab area floor lamp, large plant, and floor book"
```

---

### Codex Review Checkpoint 1

After Tasks 1–8, send to Codex for review:

- [ ] **Review scope:** All Pass 1 (sofa nook) and Pass 2 (collaboration area) changes
- [ ] **Review focus:** (1) globalAlpha state leaks in new draw functions, (2) bg cache insertion order correctness, (3) rug edge rendering quality, (4) lamp glow parameters — too strong or too weak, (5) code cleanliness — are helper functions extracted properly

---

## Chunk 2: Primary Desks + Ambient Polish (Passes 3–4)

### Task 9: Fix monitor visibility

**Files:**
- Modify: `client/canvas/layout.ts` (adjust monitor position)

- [ ] **Step 1: Evaluate monitor-agent overlap**

Current state: Agent at `deskX + 20, deskY - 16`. Monitor at `deskX + 18, deskY - 10`. The agent's 16px body overlaps the 10px-tall monitor.

Fix: Shift monitor Y offset upward by 4px so the top of the monitor peeks above the agent's head:

In `makeWorkstation()` (layout.ts line 52-65), change:

```typescript
monitorOffsetY: -10,  // current
```

to:

```typescript
monitorOffsetY: -14,  // raised 4px — peeks above agent head
```

- [ ] **Step 2: Verify TypeScript compiles + visual check**

Run: `npx tsc --noEmit`
Verify: Monitor screen glow is now visible above seated agents. Monitor stand still connects to desk surface. Adjust offset if needed.

- [ ] **Step 3: Commit**

```bash
git add client/canvas/layout.ts
git commit -m "fix(phase5b): raise monitor position so screen peeks above seated agents"
```

---

### Task 10: Add per-desk personality props

**Files:**
- Modify: `client/canvas/layout.ts` (add drawDeskPersonality)
- Modify: `client/canvas/renderer.ts` (wire into bg cache)

- [ ] **Step 1: Add drawDeskPersonality to layout.ts**

Add after `drawFloorBook`:

```typescript
// ── Per-desk personality props ──

/** Subtle per-agent desk props — role hints */
export function drawDeskPersonality(ctx: CanvasRenderingContext2D, identity: string, deskX: number, deskY: number) {
  ctx.save();
  if (identity === 'claude') {
    // Notebook/paper stack beside keyboard (planning)
    ctx.fillStyle = '#d8c8a8';
    ctx.fillRect(deskX + 10, deskY + 1, 4, 3);
    ctx.fillStyle = '#c0b090';
    ctx.fillRect(deskX + 10, deskY + 3, 4, 1);
  } else if (identity === 'codex') {
    // Small tech device on desk edge (builder)
    ctx.fillStyle = '#405050';
    ctx.fillRect(deskX + 32, deskY + 1, 3, 3);
    ctx.fillStyle = '#34d399';
    ctx.globalAlpha = 0.4;
    ctx.fillRect(deskX + 33, deskY + 2, 1, 1);  // LED dot
  } else if (identity === 'gemini') {
    // Sketch/reference card pinned to wall above desk (creative)
    ctx.fillStyle = '#e8dcc8';
    ctx.fillRect(deskX + 8, deskY - 18, 4, 6);
    ctx.fillStyle = '#f0b028';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(deskX + 8, deskY - 18, 4, 1);  // gold edge
    // Pin
    ctx.fillStyle = '#f43f5e';
    ctx.globalAlpha = 1;
    ctx.fillRect(deskX + 9, deskY - 19, 2, 1);
  }
  ctx.restore();
}
```

- [ ] **Step 2: Wire into bg cache**

In `renderer.ts` `ensureBgCache()`, inside the workstation loop (around line 82-98), add after `drawDeskLampBody`:

```typescript
// Per-desk personality props
drawDeskPersonality(c, agentId, ws.deskX, ws.deskY);
```

Update imports to include `drawDeskPersonality`.

- [ ] **Step 3: Verify TypeScript compiles + visual check**

Run: `npx tsc --noEmit`
Verify:
- Claude's desk has a notebook beside keyboard
- Codex's desk has a small tech device with green LED
- Gemini's desk has a sketch card pinned above

- [ ] **Step 4: Commit**

```bash
git add client/canvas/layout.ts client/canvas/renderer.ts
git commit -m "feat(phase5b): add subtle per-desk personality props"
```

---

### Task 11: Add furniture ground shadow pass

**Files:**
- Modify: `client/canvas/layout.ts` (add drawGroundShadow helper)
- Modify: `client/canvas/renderer.ts` (add shadow calls in bg cache)

- [ ] **Step 1: Add drawGroundShadow helper to layout.ts**

Add after `drawDeskPersonality`:

```typescript
// ── Ground shadow helper ──

/** 1px ground shadow for furniture grounding — drawn below and right */
export function drawGroundShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.fillStyle = PALETTE.void;
  ctx.globalAlpha = 0.2;
  // Bottom edge
  ctx.fillRect(x + 1, y + h, w, 1);
  // Right edge
  ctx.fillRect(x + w, y + 1, 1, h);
  ctx.restore();
}
```

- [ ] **Step 2: Add shadows to new Phase 5b furniture in bg cache**

**Note:** This step modifies code added in Tasks 2, 3, and 8 — inserting a `drawGroundShadow` call before each furniture body draw call. This is a refactoring pass over previously committed code.

In `renderer.ts` `ensureBgCache()`, add shadow calls before each new furniture piece:

```typescript
// Before planter divider:
drawGroundShadow(c, 80, 210, 16, 12);
drawPlanterDivider(c, 80, 210);

// Before sofa floor lamp body:
drawGroundShadow(c, SOFA_FLOOR_LAMP.x - 1, SOFA_FLOOR_LAMP.y, 4, 2);
drawFloorLamp(c, SOFA_FLOOR_LAMP);

// Before collab floor lamp body:
drawGroundShadow(c, COLLAB_FLOOR_LAMP.x - 1, COLLAB_FLOOR_LAMP.y, 4, 2);
drawFloorLamp(c, COLLAB_FLOOR_LAMP);

// Before large potted plant:
drawGroundShadow(c, 360, 90 + 20, 14, 8);
drawLargePottedPlant(c, 360, 90);
```

Note: Rugs are floor-level objects and do NOT get ground shadows — only standing furniture does.

Update imports to include `drawGroundShadow`.

- [ ] **Step 3: Verify TypeScript compiles + visual check**

Run: `npx tsc --noEmit`
Verify: New furniture pieces have subtle 1px shadow on bottom-right edges. Test one piece first — if it looks too heavy, reduce alpha to 0.15.

- [ ] **Step 4: Commit**

```bash
git add client/canvas/layout.ts client/canvas/renderer.ts
git commit -m "feat(phase5b): add 1px ground shadows for furniture grounding"
```

---

### Task 12: Add clock hand animation

**Files:**
- Modify: `client/canvas/renderer.ts` (add clock hand drawable to render queue)

- [ ] **Step 1: Add clock hand to render queue**

In `renderer.ts` `render()`, after the server rack LEDs drawable (around line 170), add:

```typescript
// Clock hand animation (slow tick)
drawables.push({
  sortY: PROP_POSITIONS.clock.y + PROP_POSITIONS.clock.h,
  layer: LAYER.DEFAULT,
  draw: (c) => {
    const clockX = PROP_POSITIONS.clock.x + PROP_POSITIONS.clock.w / 2;
    const clockY = PROP_POSITIONS.clock.y + PROP_POSITIONS.clock.h / 2;
    const angle = ((animFrame / 30) % 12) * (Math.PI / 6);  // 12 positions
    const handLen = 3;
    const endX = clockX + Math.sin(angle) * handLen;
    const endY = clockY - Math.cos(angle) * handLen;

    c.save();
    c.strokeStyle = PALETTE.surfaceLight;
    c.globalAlpha = 0.7;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(Math.round(clockX), Math.round(clockY));
    c.lineTo(Math.round(endX), Math.round(endY));
    c.stroke();
    c.restore();
  },
});
```

- [ ] **Step 2: Verify TypeScript compiles + visual check**

Run: `npx tsc --noEmit`
Verify: Clock on back wall has a slowly rotating hand. Length ~3px, doesn't overlap clock rim.

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderer.ts
git commit -m "feat(phase5b): add clock hand animation"
```

---

### Task 13: Final verification + cleanup

**Files:**
- All modified files

- [ ] **Step 1: Full TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 2: Full visual verification**

Start demo simulation (`POST /api/simulate/start`). Verify all 10 spec verification items:

1. Demo simulation runs — all agents spawn, occupy seats, transition correctly
2. Sofa nook reads as cozy break corner with rug, lamp warmth, plant boundary
3. Collab area reads as planning hub with corkboard, rug, lamp, framing plant
4. Each primary desk has a subtle personality hint
5. Idle agents on sofa show "zzz" animation
6. Floor lamp glow pools are visible but restrained
7. Furniture feels grounded (shadow pass)
8. Clock hand ticks slowly
9. No rendering artifacts, no globalAlpha leaks
10. Monitors visible above seated agents

- [ ] **Step 3: Take screenshot**

Save to `Screenshot/phase5b-warmth-polish.png` for comparison with Phase 5a.

- [ ] **Step 4: Commit any cleanup**

```bash
git add -A
git commit -m "feat(phase5b): final verification and cleanup"
```

---

### Codex Review Checkpoint 2

After Tasks 9–13, send to Codex for final review:

- [ ] **Review scope:** All Pass 3 (primary desks) and Pass 4 (ambient polish) changes
- [ ] **Review focus:** (1) monitor position change — does it break anything, (2) desk personality props — globalAlpha leaks in codex/gemini branches, (3) ground shadow helper — consistent usage, (4) clock animation — performance impact of per-frame stroke, (5) overall code quality — are draw functions properly isolated
