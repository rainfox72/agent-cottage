# Phase 12: Expressive Pixels

**Status:** Complete (v0.12.0) — Phase 12.5 cleanup applied
**Predecessor:** Phase 11 (Inspector & Identity, v0.11.0)
**Direction:** Procedural visual expressiveness — better animations, identity accessories, emotes, environment polish
**Research:** [VISUAL_RESEARCH.md](./VISUAL_RESEARCH.md)

---

## Vision

Make every pixel count. Phase 12 upgrades our procedural `fillRect` sprite system with richer animations, identity-defining accessories, pixel-perfect emote icons, and ambient environment polish. No sprite sheets — we enhance our existing style until it sings.

**Guiding principles:**
- Procedural stays procedural — all improvements via `fillRect` calls in Canvas 2D
- Identity through silhouette — each agent recognizable by accessory, not just color
- Animations serve meaning — idle breathing isn't decoration, it's proof of life
- Environment details reward attention — dust motes, scanlines, wood grain are felt, not announced

**Constraint:** No PNG sprite sheets, no asset loading for characters. Furniture stays procedural.

---

## Priority Order

```
Phase 12a — Agent Animation State Machine                  [M]
  1.  Per-agent AnimState (client-side Map)                  [S]
  2.  6-frame idle breathing                                 [S]
  3.  4-frame typing animation (alternating hands)           [S]
  4.  Reading pose variation (head tilt)                     [S]

Phase 12b — Identity Accessories                           [S-M]
  5.  Claude: floating halo sparkle                          [S]
  6.  Codex: pulsing visor accent pixels                     [S]
  7.  Gemini: dithered neck scarf                            [S]
  8.  Selective outlining (shadow color, key edges only)     [S]

Phase 12c — Emote Icon System                              [S]
  9.  5×5 pixel-perfect emote icons (fillRect patterns)      [S]
  10. Emote bubble renderer (replaces text for status)       [S]
  11. Activity→emote mapping                                 [S]

Phase 12d — Environment Polish                             [S-M]
  12. Monitor scanlines                                      [S]
  13. Wood grain dithering on desks                          [S]
  14. Ambient dust motes                                     [M]
  15. Working agent shimmer (fillRect band)                  [S]
  16. Raise MAX_CONCURRENT_EFFECTS (3→6)                     [S]
  17. Marching ants on parent links                          [S]
```

---

## Phase 12a: Agent Animation State Machine

### 12a.1 — Per-Agent AnimState

Store per-agent animation state in a client-side `Map`, NOT in `shared/types.ts` (per Codex: animation is client-derived, not server projection).

**New file:** `client/canvas/agentAnim.ts`

```typescript
export interface AgentAnimState {
  action: 'idle' | 'typing' | 'reading' | 'waiting' | 'blocked' | 'walk';
  frameIndex: number;        // current frame within action cycle
  frameTimer: number;        // ms since last frame advance
  actionStartedAt: number;   // for transition timing
}
```

**Storage:** Module-level `Map<string, AgentAnimState>` in `agentAnim.ts`.

**Drive:** In `OfficeCanvas.tsx` clock callback, each tick:
1. For each active agent, compare `agent.status` to `animState.action`
2. If changed → reset `frameIndex = 0`, `actionStartedAt = now`
3. Advance `frameTimer += deltaMs`
4. When `frameTimer >= frameDuration` → advance `frameIndex`, reset timer

**Frame rates per action:**
| Action | Frames | Frame duration | FPS |
|--------|--------|---------------|-----|
| idle   | 6      | 250ms         | ~4  |  <!-- refinement #1: slowed from 166ms for calmer feel -->
| typing | 4      | 100ms         | 10  |
| reading | 2     | 500ms         | 2   |
| walk   | 4      | 150ms         | ~7  |
| waiting | 4     | 250ms         | 4   |
| blocked | 2     | 200ms         | 5   |

**Pass to drawAgent:** Add `animState?: AgentAnimState` parameter to `drawAgent()`. Each identity sprite function uses `animState.frameIndex` instead of computing `Math.sin(frame * k)`.

**Fallback when animState is absent (review fix #1):** If `animState` is undefined (e.g., from existing call sites, archive transitions, or sub-agents), each sprite function MUST fall back to the current sine-based `bobY = Math.sin(frame * k)` path. The new `idleFrames[frameIndex]` logic only activates when `animState` is provided. This dual-path preserves backwards compatibility for all existing `drawAgent()` call sites.

### 12a.2 — 6-Frame Idle Breathing

Replace current sine-based bobY with discrete 6-frame cycle:

```
Frame 0-2: Rest position (dy=0)
Frame 3:   Torso expands — body height +1px (draw extra bottom row)
Frame 4:   Head lifts — head y shifts -1px (lagged response)
Frame 5:   Return to rest (dy=0)
```

**In each identity sprite function:**
```typescript
const idleFrames = [0, 0, 0, 1, -1, 0]; // dy offsets per frame
const dy = action === 'idle' ? (idleFrames[frameIndex % 6] ?? 0) : 0;
```

Frame 3 (expansion): add 1px to torso bottom. Frame 4 (head lift): shift head up 1px. Ping-pong optional for smoother feel.

**Tuning note (refinement #1):** Breathing must read as quiet life, not a noticeable loop. Full cycle = 6 frames × 250ms = 1.5s. If this still feels too fast after implementation, slow to 300-350ms/frame (1.8-2.1s cycle). The goal is "noticed only if you watch for a few seconds" — never bouncy or distracting.

### 12a.3 — 4-Frame Typing Animation

Replace current 2-frame hand oscillation with richer alternation:

```
Frame 0: Left hand at (x+3, y+12), right at (x+11, y+12) — both rest
Frame 1: Left hand rises to (x+2, y+11), right stays
Frame 2: Left returns, right rises to (x+12, y+11)
Frame 3: Left at (x+3, y+11), right at (x+11, y+11) — both raised simultaneously (review fix #4: right hand stays at x+11, not x+3)
```

**Colors:** Alternating `colors.accent` and `colors.bodyLight` for left/right hands to show motion.

### 12a.4 — Reading Pose Variation

2-frame cycle at slow speed (500ms/frame):
```
Frame 0: Normal head position
Frame 1: Head shifts +1px right (x offset) — "scanning" motion
```

Also: the document/page sprite beside the agent (already at `x+13, y+7`) gains a "page turn" highlight — the top 1px shifts color from `#e0e0e8` to `#d0d0d8` on frame 1.

---

## Phase 12b: Identity Accessories

Added to each identity sprite function's end, before `drawStatusEffect()`. All procedural `fillRect`.

### 12b.5 — Claude: Floating Halo Sparkle

```typescript
// In drawClaudeSprite, after body drawing:
// Halo at y-3 (review fix #2: raised from y-1 to clear hourglass icon at y-4..y)
const haloFrame = Math.floor(frame / 30) % 3;
if (haloFrame === 0) {
  px(ctx, x + 7, y - 3 + dy, 2, 1, colors.accent);           // centered bar
} else if (haloFrame === 1) {
  px(ctx, x + 6, y - 4 + dy, 1, 1, colors.accent);           // left sparkle
  px(ctx, x + 9, y - 4 + dy, 1, 1, colors.accent);           // right sparkle
} else {
  px(ctx, x + 7, y - 3 + dy, 2, 1, colors.accent);           // centered bar (repeat)
  px(ctx, x + 5, y - 3 + dy, 1, 1, colors.screen);           // faint outer
  px(ctx, x + 10, y - 3 + dy, 1, 1, colors.screen);
}
```

Reads as a floating halo that sparkles between centered bar and diamond points. Positioned at y-3/y-4 to avoid collision with hourglass icon (y-4 to y).

### 12b.6 — Codex: Pulsing Visor Accent

```typescript
// In drawCodexSprite, after visor drawing:
const visorPulse = 0.5 + 0.5 * Math.sin(frame * 0.1);
ctx.save();
ctx.globalAlpha = visorPulse;
px(ctx, x + 4, y + 4 + dy, 1, 1, colors.accent);             // left edge glow
px(ctx, x + 11, y + 4 + dy, 1, 1, colors.accent);            // right edge glow
ctx.restore();
```

Subtle pulse on the visor's edge pixels — reads as a "scanning" indicator.

**Note (review fix #3):** Accessories use raw `frame` counter for continuous sine-based effects (alpha pulse, sparkle timing). This is intentional — accessories are ambient visual flair, not action-driven poses. Only body/limb movement (idle breathing, typing hands) uses `animState.frameIndex`. Accessory pulse should be suppressed when `status === 'blocked'` (visor pulsing while blocked reads wrong).

### 12b.7 — Gemini: Dithered Scarf

```typescript
// In drawGeminiSprite, after body drawing:
const scarfPattern = [colors.bodyLight, colors.body, colors.bodyLight, colors.body, colors.bodyLight, colors.body];
for (let i = 0; i < 6; i++) {
  px(ctx, x + 5 + i, y + 6 + dy, 1, 1, scarfPattern[i]);
}
```

A 6px dithered stripe at neck level — warm accent that distinguishes Gemini's silhouette.

### 12b.8 — Selective Outlining

NOT a full outline (too noisy at 16px). Only key edges get 1px of `colors.shadow`:

```typescript
// Head top
px(ctx, x + 6, y + dy, 4, 1, colors.shadow);
// Shoulder line (left side only)
px(ctx, x + 3, y + 7 + dy, 1, 1, colors.shadow);
// Outer leg edges
px(ctx, x + 4, y + 13 + dy, 1, 2, colors.shadow);
px(ctx, x + 11, y + 13 + dy, 1, 2, colors.shadow);
```

Applied to all three primary sprites in their respective draw functions.

**North-facing sprites (review fix #11, refinement #4):** Accessories are applied to south-facing sprites only. This is a **deliberate Phase 12 simplification**, not an accidental limitation. `drawPrimaryAgentNorth` remains identity-neutral until Phase 13 (which adds branched north sprites + horizontal flip). When an agent faces north, their accessory temporarily disappears — acceptable because north-facing is brief (walking past, working at aux desk) and identity is still conveyed by color.

---

## Phase 12c: Emote Icon System

### 12c.9 — 5×5 Pixel-Perfect Emote Icons

All drawn with `fillRect(x, y, 1, 1)`. Add to `sprites.ts`:

```typescript
const EMOTE_ICONS: Record<string, number[][]> = {
  thinking: [
    [0,0,0,0,0],
    [0,0,0,0,0],
    [1,0,1,0,1],  // three dots
    [0,0,0,0,0],
    [0,0,0,0,0],
  ],
  done: [
    [0,0,0,0,0],
    [0,0,0,0,1],
    [0,0,0,1,0],
    [1,0,1,0,0],  // checkmark
    [0,1,0,0,0],
  ],
  error: [
    [1,0,0,0,1],
    [0,1,0,1,0],
    [0,0,1,0,0],  // X mark
    [0,1,0,1,0],
    [1,0,0,0,1],
  ],
  tool: [
    [0,1,1,1,0],
    [1,0,0,0,1],
    [1,1,0,1,1],  // wrench
    [0,1,1,0,0],
    [0,0,1,1,0],
  ],
  search: [
    [0,1,1,0,0],
    [1,0,0,1,0],
    [1,0,0,1,0],  // magnifier
    [0,1,1,0,0],
    [0,0,0,1,1],
  ],
};

function drawEmoteIcon(ctx: CanvasRenderingContext2D, x: number, y: number, icon: number[][], color: string) {
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      if (icon[row][col]) {
        ctx.fillStyle = color;
        ctx.fillRect(x + col, y + row, 1, 1);
      }
    }
  }
}
```

### 12c.10 — Emote Bubble Renderer

New function `drawEmoteBubble()` — uses fixed 9×9 bubble (5×5 icon + 2px padding) instead of variable-width text bubble:

```typescript
export function drawEmoteBubble(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  emoteId: string,
  colors: SpriteColors,
) {
  const icon = EMOTE_ICONS[emoteId];
  if (!icon) return;

  const bw = 9, bh = 9;
  const bx = Math.round(x - bw / 2);
  const by = Math.round(y - bh - 6);

  // Bubble bg (same style as existing)
  ctx.fillStyle = 'rgba(16, 14, 10, 0.92)';
  ctx.fillRect(bx + 1, by, bw - 2, bh);
  ctx.fillRect(bx, by + 1, bw, bh - 2);

  // Border
  ctx.fillStyle = colors.bodyLight;
  ctx.fillRect(bx + 1, by, bw - 2, 1);
  ctx.fillRect(bx + 1, by + bh - 1, bw - 2, 1);
  ctx.fillRect(bx, by + 1, 1, bh - 2);
  ctx.fillRect(bx + bw - 1, by + 1, 1, bh - 2);

  // Tail (review fix #5: add border pixels matching existing speech bubble style)
  ctx.fillStyle = 'rgba(16, 14, 10, 0.92)';
  ctx.fillRect(Math.round(x) - 1, by + bh, 2, 2);
  ctx.fillStyle = colors.bodyLight;
  ctx.fillRect(Math.round(x) - 2, by + bh, 1, 2);
  ctx.fillRect(Math.round(x) + 1, by + bh, 1, 2);

  // Icon
  drawEmoteIcon(ctx, bx + 2, by + 2, icon, colors.accent);
}
```

### 12c.11 — Activity→Emote Mapping

In the renderer, when deciding whether to show text bubble or emote bubble:

```typescript
// review fix #12: typing→'tool' renamed to match existing gear icon semantics
const EMOTE_ICONS: Record<string, number[][]> = {
  // ... add 'working' icon using the gear pattern from drawGearIcon:
  working: [
    [0,1,0,1,0],
    [1,1,1,1,1],
    [0,1,0,1,0],  // gear shape
    [1,1,1,1,1],
    [0,1,0,1,0],
  ],
  // ... existing icons ...
};

function getEmoteForActivity(status: AgentStatus, displayActivity?: string): string | null {
  if (status === 'blocked') return 'error';
  if (status === 'waiting') return 'thinking';
  if (status === 'typing') return 'working';   // gear icon, not wrench
  if (status === 'reading') return 'search';
  return null;
}
```

If `getEmoteForActivity` returns a value → use `drawEmoteBubble`. Otherwise fall back to text `drawSpeechBubble` for custom `displayActivity` text.

**Behavior:** Emote icon shows for 3s after status change, then fades. If agent has a custom `displayActivity` string that's specific (e.g., "Using Read..."), prefer the text bubble to show the tool name.

**Text fallback rule (refinement #2):** Text bubbles always win when `displayActivity` contains meaningful, specific information (tool names, task descriptions). Emote icons are for broad status states only (blocked, waiting, generic typing/reading). The app must not become more charming but less understandable. When in doubt, show text.

---

## Phase 12d: Environment Polish

### 12d.12 — Monitor Scanlines

In `drawMonitorScreenContent()` (`layout/props.ts`), add alternating alpha lines:

```typescript
// After drawing content lines, overlay scanlines
ctx.save();
for (let row = 0; row < screenH; row += 2) {
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#000000';
  ctx.fillRect(mx + 1, my + 1 + row, screenW, 1);
}
ctx.restore();
```

Applied to desk monitors, aux desk monitors, and TV screen.

### 12d.13 — Wood Grain Dithering

In `drawDeskRear()` (`layout/furniture.ts`), add sparse grain pattern:

```typescript
// After drawing desk surface, add grain
ctx.fillStyle = PALETTE.surfaceDark;
for (let gx = 0; gx < w; gx += 3) {
  if ((gx + deskX) % 7 < 2) {
    ctx.fillRect(deskX + gx, deskY + 1, 1, 1);
  }
}
// Knot (one per desk)
ctx.fillRect(deskX + Math.floor(w * 0.6), deskY + 2, 2, 2);
```

Goes in bgCache — zero per-frame cost. Apply to all desk surfaces, shared table, side table.

### 12d.14 — Ambient Dust Motes

New ambient particle layer in `renderer.ts` (NOT in `particles.ts` — those are short-lived effects).

**Subtlety note (refinement #6):** Dust motes must improve atmosphere without becoming visual clutter. The goal is "noticed only if you look" — never attention-grabbing. Starting alpha 0.06-0.12 is intentionally near-invisible. If they feel noticeable during normal use, reduce count from 4 to 2-3 and lower alpha.

```typescript
// 4 permanent floating dust motes
const DUST_COUNT = 4;
const dustMotes = Array.from({ length: DUST_COUNT }, (_, i) => ({
  x: 50 + i * 110,
  y: 80 + (i % 2) * 60,
  vx: 0.02 + i * 0.005,
  vy: -0.01 - i * 0.003,
  alpha: 0.06 + i * 0.02,
}));

// Per frame: update positions, draw as 1px white rects
for (const mote of dustMotes) {
  mote.x += mote.vx;
  mote.y += mote.vy + Math.sin(animFrame * 0.02 + mote.x) * 0.02;
  if (mote.x > SCENE_WIDTH) mote.x = 0;
  if (mote.y < ROOM.backWallY) mote.y = ROOM.floorY + ROOM.floorH - 10;  // review fix #7: wrap at wall top, not floor edge
  ctx.save();
  ctx.globalAlpha = mote.alpha;
  ctx.fillStyle = '#e0e0e8';
  ctx.fillRect(Math.round(mote.x), Math.round(mote.y), 1, 1);
  ctx.restore();
}
```

### 12d.15 — Working Agent Shimmer

For agents with `status === 'typing'` or `status === 'reading'`, draw a 1px bright vertical line sweeping across the sprite bounds. Pure `fillRect`, no `globalCompositeOperation`.

**Restraint note (refinement #5):** Shimmer must stay very faint — secondary to real workflow/state indicators. It should feel like a subtle "processing" hint, never flashy or gamey. Alpha 0.08 is the starting point; reduce to 0.05 if it competes with selection glow or status icons during tuning. The shimmer must use a clearly different visual language from the selection highlight (which uses identity color glow, not a white sweep).

```typescript
// In agent drawable, after drawAgent():
if (status === 'typing' || status === 'reading') {
  const shimmerX = (animFrame % 30) - 5; // sweep 0..24 across 16px sprite width
  if (shimmerX >= 0 && shimmerX < 16) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ax - 8 + shimmerX, ay, 1, 16);
    ctx.restore();
  }
}
```

### 12d.16 — Raise MAX_CONCURRENT_EFFECTS

```typescript
// particles.ts line 18
const MAX_CONCURRENT_EFFECTS = 6;  // was 3
```

1-line change. Safe at our resolution per Codex assessment.

### 12d.17 — Marching Ants on Parent Links

In `drawParentLink()`, animate the dash offset:

```typescript
// Add animFrame as optional last parameter with default 0 (review fix #10)
export function drawParentLink(ctx, px, py, cx, cy, colors, animFrame: number = 0) {
  // ... existing code ...
  ctx.lineDashOffset = -(animFrame * 0.5);
}
```

Signature change: `animFrame: number = 0` defaults to static dash for backwards compatibility. Update call sites in renderer.ts to pass `animFrame`.

---

## Non-Goals (Phase 12 Exclusions)

| Feature | Why excluded |
|---------|-------------|
| **Sprite sheets / PNG characters** | Constraint: stay procedural |
| **Full 4-direction sprites** | Too many fillRect calls; horizontal flip is Phase 13 |
| **Complex transition animations** | Keep transitions simple: 120-180ms, no interpolation |
| **Agent "needs" system** | Visual only, no gameplay mechanics |
| **globalCompositeOperation effects** | Per Codex: expensive, causes pixel blur. Use fillRect-only shimmer. |
| **Coffee drinking animation** | Stretch goal; defer to Phase 13 visual polish |

---

## Architecture Notes

### New Files
| File | Purpose |
|------|---------|
| `client/canvas/agentAnim.ts` | Per-agent animation state machine (Map + tick logic) |

### Modified Files
| File | Change |
|------|--------|
| `client/canvas/sprites.ts` | AnimState param, 6-frame idle, 4-frame typing, accessories, selective outline, emote icons + bubble |
| `client/canvas/renderer.ts` | Pass animState to drawAgent, emote→text fallback logic, dust motes, shimmer |
| `client/canvas/OfficeCanvas.tsx` | Drive agentAnim tick in clock callback |
| `client/canvas/layout/props.ts` | Monitor scanlines in drawMonitorScreenContent |
| `client/canvas/layout/furniture.ts` | Wood grain dithering in drawDeskRear |
| `client/canvas/particles.ts` | MAX_CONCURRENT_EFFECTS 3→6 |

### Non-Regression & Readability (refinement #3)

**Hard rules — visuals must not reduce workflow/status readability:**
- Accessories must not hide or overlap state icons (gear, hourglass, warning triangle)
- Shimmer must not be confused with selection highlight or hover glow — different visual language
- Environment polish (dust, scanlines, grain) must not overpower agents — agents are always the visual foreground
- Emote icons must not replace meaningful text when `displayActivity` is specific
- All existing sprite rendering must continue to work (accessories are additive)
- Speech bubble text fallback preserved when no emote matches
- Animation state is client-only ephemeral — no persistence, no server impact
- Dust motes and shimmer must not interfere with agent click hit-testing

---

## Testing Plan

### Animation Tests
- AnimState advances frameIndex at correct rate per action
- Status change resets frameIndex to 0
- 6-frame idle breathing cycles without visual glitch
- Typing hands alternate correctly across 4 frames

### Visual Verification (manual)
- Claude halo sparkles above head (3-phase cycle)
- Codex visor edges pulse with alpha
- Gemini scarf dither visible at neck level
- Selective outline visible on head top + leg edges
- Emote icons render correctly (5×5 grid)
- Monitor scanlines subtle but visible
- Wood grain knots visible on desk surfaces
- Dust motes drift slowly without accumulating
- Shimmer sweeps across working agents
- Parent links have animated dashes

### Visual Tuning Pass (refinement #7)

After implementation, expect a dedicated tuning pass to adjust:
- **Idle breathing timing** — 250ms/frame baseline, may slow to 300-350ms if too noticeable
- **Shimmer alpha** — 0.08 baseline, may reduce to 0.05 if it competes with state indicators
- **Dust mote alpha/count** — 4 motes at 0.06-0.12 baseline, may reduce to 2-3 motes at lower alpha
- **Scanline visibility** — 0.08 alpha baseline, may adjust if monitors look too CRT-heavy
- **Halo/visor/scarf prominence** — accessories should be visible but not dominant
- **Emote vs text bubble threshold** — fine-tune which `displayActivity` strings trigger text vs icon

This tuning pass is a normal part of visual work, not a sign of problems. Budget 30-60 minutes after initial implementation.
