# Phase 4: Warmth & Polish — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Shift Agent Office from cool-blue cyber-office to warm creative studio with evening-study atmosphere, while preserving cool tech glow as contrast.

**Architecture:** Palette-first approach — update all color tokens (PALETTE, IDENTITY_COLORS, CSS variables) atomically in Task 1, then expand room bounds and reposition elements in Task 2. Tasks 3-6 build on the warm foundation with materials, ambient light, monitor flicker, and label refinement. No new features; visual/atmospheric changes only.

**Tech Stack:** TypeScript, Canvas 2D, CSS custom properties, React (label overlay)

**Spec:** `docs/superpowers/specs/2026-03-15-phase4-warmth-polish.md`

---

## Chunk 1: Palette & Room Foundation

### Task 1: Palette Warm Shift (Step 0)

Update all color tokens across three files atomically: PALETTE in layout.ts, IDENTITY_COLORS in sprites.ts, CSS variables in styles.css. Also audit and fix all hardcoded color values.

**Files:**
- Modify: `client/canvas/layout.ts` (PALETTE object + hardcoded colors throughout)
- Modify: `client/canvas/sprites.ts` (Claude IDENTITY_COLORS)
- Modify: `client/styles.css` (CSS custom properties)
- Modify: `client/canvas/OfficeCanvas.tsx` (display canvas fill color)

- [ ] **Step 1: Update PALETTE tokens in layout.ts**

In `client/canvas/layout.ts`, replace the PALETTE object (lines 145-161):

```typescript
export const PALETTE = {
  void:         '#16130f',     // warm black (was #1a1c2c)
  floorDark:    '#24201a',     // warm brown (was #202040)
  floorLight:   '#2e2820',     // warm brown (was #262650)
  wallBase:     '#3a3028',     // warm clay (was #29366f)
  wallAlt:      '#342c22',     // warm clay alt (was #283460)
  wallTop:      '#5a4a38',     // warm trim (was #3b5dc9)
  wallDark:     '#1e1810',     // dark wood edge (was #1e2d5a)
  surfaceDark:  '#1e1812',     // dark wood (was #1a1a2e)
  surface:      '#3a2e20',     // wood mid (was #24243e)
  surfaceLight: '#5a4830',     // warm wood light (was #333355)
  monitorGlow:  '#639bff',     // unchanged — cool tech accent
  shadow:       'rgba(0,0,0,0.35)',
  redAlert:     '#f43f5e',
  skin:         '#d2a07c',
  white:        '#e0e0e8',
  lampGlow:     '#d89040',     // NEW — warm desk lamp light
  lampSoft:     '#b87028',     // NEW — lamp ambient/halo
} as const;
```

- [ ] **Step 2: Fix hardcoded colors in layout.ts draw functions**

In `drawDeskRear` (line 293-294): keyboard colors
```typescript
// Old: '#16162a' and '#2a2a4a'
// New: warm-neutral equivalents
ctx.fillStyle = '#16140e';   // dark warm keyboard base
ctx.fillRect(deskX + 18, deskY + 1, 10, 3);
ctx.fillStyle = '#2a2418';   // warm key highlight
ctx.fillRect(deskX + 19, deskY + 1, 8, 1);
```

In `drawDeskRear` (line 313): pen tip color
```typescript
// Old: '#7c6ff7' (Claude blue)
// New: neutral warm accent
ctx.fillStyle = '#c08040';   // warm pen tip
```

In `drawDeskFront` (line 363): leg color
```typescript
// Old: '#14142a'
// New:
ctx.fillStyle = '#14100a';   // very dark warm wood legs
```

In `drawChair` (line 387): chair leg color
```typescript
// Old: '#14142a'
// New:
ctx.fillStyle = '#14100a';
```

In `drawCableRuns` (line 262): cable color
```typescript
// Old: '#1a1c2c' hardcoded
// New: use PALETTE token
ctx.fillStyle = PALETTE.void;
```

In `drawWhiteboard` (line 427): whiteboard text color
```typescript
// Old: '#5b52d4' (Claude blue)
// New: neutral warm marker
ctx.fillStyle = '#6a5a40';   // warm marker color
```

In `drawDeskRear` (lines 305-308): paper stack — slight blue tint → warm-neutral
```typescript
// Old: '#d0d0e0' and '#b0b0c0'
ctx.fillStyle = '#d8d0c0';   // warm paper
ctx.fillRect(deskX + 2, deskY + 1, 4, 2);
ctx.fillStyle = '#b8b0a0';   // warm paper shadow
ctx.fillRect(deskX + 3, deskY + 2, 3, 1);
```

In `drawWaterCooler` (lines 458, 462, 468, 470): warm shift + keep water cool
```typescript
// Line 458: '#3b5dc9' → '#5a4a38' (warm frame, not water)
ctx.fillStyle = '#5a4a38';
// Line 462: '#639bff' at 0.3 → keep as-is (it's water, should look cool/blue)
// Line 468: '#3b5dc9' → '#38bdf8' (cool water tap, intentionally blue)
ctx.fillStyle = '#38bdf8';
// Line 470: '#14142a' (cooler legs) → '#14100a' (warm dark, matches desk/chair legs)
ctx.fillStyle = '#14100a';
```

In `drawFloor` right-edge gradient (line 200): hardcoded RGBA
```typescript
// Old: `rgba(26, 28, 44, ${alpha})`
// New: use void-derived warm tone
ctx.fillStyle = `rgba(22, 19, 15, ${alpha})`;   // matches PALETTE.void (#16130f)
```

In `drawFloor` bottom-edge vignette (line 209): same fix
```typescript
ctx.fillStyle = `rgba(22, 19, 15, ${alpha})`;
```

In `drawServerRack`: keep existing cool dark colors (#12122a, #1a1a36, #0e0e22, #0a0a1a) — server rack stays cool per spec.

In `drawDeskMonitor` (line 323): monitor frame
```typescript
// '#0a0a1a' → '#0a0a12' (very slightly warmer black, barely visible change)
```

In `sprites.ts` `drawGearIcon` (line 248): center hole color
```typescript
// Old: '#0c0c1a'
// New: '#0c0a06' (warm dark)
```

- [ ] **Step 3: Update Claude IDENTITY_COLORS in sprites.ts**

In `client/canvas/sprites.ts`, update the `claude` entry in IDENTITY_COLORS (lines 12-18):

```typescript
claude: {
  body: '#6a2040',        // wine body (was #5b52d4)
  bodyLight: '#8c2848',   // burgundy (was #7c6ff7)
  screen: '#b85070',      // rose screen (was #a59bff)
  accent: '#d88898',      // light rose (was #c4beff)
  shadow: '#5c1a30',      // dark wine (was #3a3490)
},
```

- [ ] **Step 4: Update CSS variables in styles.css**

In `client/styles.css`, update `:root` variables (lines 4-39):

```css
:root {
  /* Base palette — warm shift */
  --bg-deep: #0a0806;
  --bg-panel: #100e0a;
  --bg-surface: #181410;
  --bg-elevated: #201c16;
  --bg-hover: #2a2620;

  --border-dim: #2a2418;
  --border-glow: #3a3428;

  --text-primary: #d8d0c8;
  --text-secondary: #a09888;
  --text-muted: #605848;

  /* Agent identity colors — Claude warm shift */
  --claude-primary: #8c2848;
  --claude-glow: #b85070;
  --claude-dim: #5c1a30;
  --claude-bg: rgba(140, 40, 72, 0.08);

  /* Codex + Gemini unchanged */
  --codex-primary: #34d399;
  --codex-glow: #6ee7b7;
  --codex-dim: #1a7a50;
  --codex-bg: rgba(52, 211, 153, 0.08);

  --gemini-primary: #fbbf24;
  --gemini-glow: #fcd34d;
  --gemini-dim: #92700e;
  --gemini-bg: rgba(251, 191, 36, 0.08);

  /* Status colors — fix typing to not match Claude */
  --status-idle: #605848;
  --status-typing: #6888cc;
  --status-reading: #38bdf8;
  --status-waiting: #fbbf24;
  --status-blocked: #f43f5e;

  --task-pending: #605848;
  --task-in-progress: #38bdf8;
  --task-done: #34d399;
  --task-blocked: #f43f5e;
  /* ... rest unchanged ... */
}
```

- [ ] **Step 5: Fix hardcoded RGBA values in styles.css**

Line 263: `.sim-btn.primary:hover` box-shadow
```css
/* Old: rgba(124, 111, 247, 0.2) */
box-shadow: 0 0 12px rgba(140, 40, 72, 0.2);
```

Line 381: `.status-badge.idle` background
```css
/* Old: rgba(85, 85, 119, 0.2) */
background: rgba(96, 88, 72, 0.2);
color: var(--status-idle);
```

Line 383: `.status-badge.typing` background
```css
/* Old: rgba(124, 111, 247, 0.15) */
background: rgba(104, 136, 204, 0.15);
color: var(--status-typing);
```

Line 446: `.task-item.highlighted` box-shadow
```css
/* Old: rgba(124, 111, 247, 0.1) */
box-shadow: inset 0 0 0 1px rgba(140, 40, 72, 0.1);
```

Line 650: `.overlay-role.claude` background
```css
/* Old: rgba(91, 82, 212, 0.5) */
background: rgba(106, 32, 64, 0.5);
```

Line 652: `.overlay-role.claude` border
```css
/* Old: rgba(124, 111, 247, 0.3) */
border: 1px solid rgba(140, 40, 72, 0.3);
```

- [ ] **Step 6: Update display canvas fill in OfficeCanvas.tsx**

In `client/canvas/OfficeCanvas.tsx` line 166:
```typescript
// Old: '#0a0a14'
displayCtx.fillStyle = '#0a0806';   // matches --bg-deep
```

- [ ] **Step 7: Visual verification**

Run: `npm run dev`

Open browser and verify:
- Room surfaces read as warm brown/clay, not blue
- Claude sprite is wine/burgundy, not indigo
- Codex and Gemini colors unchanged
- Monitor screens still glow cool blue
- Server rack stays dark/cool
- UI panels (right side) feel warm, not blue
- No remaining blue-tinted surfaces in the room
- Text is readable against warm backgrounds
- Material separation: floor vs wall vs furniture all distinct

- [ ] **Step 8: Commit**

```bash
git add client/canvas/layout.ts client/canvas/sprites.ts client/styles.css client/canvas/OfficeCanvas.tsx
git commit -m "feat(phase4): warm palette shift — room surfaces, Claude identity, CSS panels"
```

---

### Task 2: Room Expansion & Repositioning (Step 1)

Expand room bounds to fill ~96% of canvas. Reposition all workstations, props, and cable runs.

**Files:**
- Modify: `client/canvas/layout.ts` (ROOM, WORKSTATIONS, PROP_POSITIONS, SUB_AGENT_OFFSETS, drawCableRuns)

- [ ] **Step 1: Update ROOM bounds**

In `client/canvas/layout.ts`, replace ROOM object (lines 22-35):

```typescript
export const ROOM = {
  floorX: 10,
  floorY: 46,        // below back wall
  floorW: 464,       // near-full width
  floorH: 220,       // taller floor
  backWallX: 10,
  backWallY: 6,       // near scene top (flexible: 4-8px)
  backWallW: 464,     // matches floor width
  backWallH: 40,      // wall depth
  leftWallX: 10,
  leftWallY: 6,       // matches wall top
  leftWallW: 16,      // unchanged
  leftWallH: 262,     // extends to near bottom
} as const;
```

- [ ] **Step 2: Reposition WORKSTATIONS**

Update makeWorkstation calls to spread into wider floor:

```typescript
export const WORKSTATIONS: Record<string, WorkstationConfig> = {
  claude: makeWorkstation('claude', 90, 110),    // left zone (was 100)
  codex:  makeWorkstation('codex',  320, 110),   // right zone (was 270)
  gemini: makeWorkstation('gemini', 200, 170),   // center, row2 (was 180)
};
```

- [ ] **Step 3: Reposition PROP_POSITIONS**

Adjust all prop coordinates for expanded room:

```typescript
export const PROP_POSITIONS = {
  serverRack:  { x: 420, y: 14,  w: 24, h: 40 },   // back-right corner (shifted right)
  whiteboard:  { x: 100, y: 14,  w: 48, h: 24 },    // back wall, left area
  plant:       { x: 30,  y: 220, w: 12, h: 16 },    // break area (shifted left)
  waterCooler: { x: 30,  y: 190, w: 12, h: 20 },    // break area, grouped
  // PNG props
  bookshelf:   { x: 210, y: 14,  w: 32, h: 16 },    // back wall, center
  painting:    { x: 310, y: 18,  w: 16, h: 16 },    // back wall, right of center
  clock:       { x: 170, y: 12,  w: 8,  h: 16 },    // back wall, above gemini
  bin:         { x: 140, y: 118, w: 16, h: 16 },     // near claude's desk
  largePlant:  { x: 36,  y: 205, w: 32, h: 48 },    // break area
  coffeeTable: { x: 50,  y: 228, w: 32, h: 16 },    // break area
  hangingPlant:{ x: 14,  y: 60,  w: 16, h: 32 },    // left wall (was x:54 — must track leftWallX)
} as const;
```

- [ ] **Step 4: Verify sub-agent offsets**

Review `SUB_AGENT_OFFSETS` — the current offsets (`dx: -20, 52`) are relative to parent desk. With desks now farther apart (claude at 90, codex at 320, gap=230 vs previous 170), sub-agents have more room. Current offsets should still work. Verify visually.

- [ ] **Step 5: Update drawCableRuns for new positions**

Cable runs compute coordinates from WORKSTATIONS and PROP_POSITIONS dynamically, so they auto-adjust. Verify visually that cables still connect desks to server rack without going off-screen.

- [ ] **Step 6: Invalidate bg cache**

The bg cache is lazily built on first render. Since ROOM/WORKSTATIONS/PROP_POSITIONS are compile-time constants (imported at module load), the bg cache will use the new values automatically on next page load. No runtime invalidation needed.

- [ ] **Step 7: Visual verification**

Run: `npm run dev`

Verify:
- Room fills ~96% of canvas (thin void margins)
- Back wall starts near top of scene
- Workstations are spread across the wider floor with breathing room
- All props are visible and correctly positioned (hangingPlant on left wall, serverRack in back-right)
- Cable runs connect desks to server rack correctly
- Sub-agents appear in reasonable positions near parents
- No elements floating in void or overlapping badly

- [ ] **Step 8: Commit**

```bash
git add client/canvas/layout.ts
git commit -m "feat(phase4): room expansion to ~96% canvas fill with repositioned elements"
```

---

### Task 3: Codex Code Review — Steps 0-1

**REVIEW CHECKPOINT.** Send completed palette + room expansion code to Codex for engineering review before proceeding.

- [ ] **Step 1: Dispatch Codex review**

Use the codex-agent skill to review the changes in `client/canvas/layout.ts`, `client/canvas/sprites.ts`, `client/styles.css`, and `client/canvas/OfficeCanvas.tsx`. Ask Codex to check:
- Any remaining hardcoded blue values missed in the audit
- Material separation: are floor/wall/furniture colors visually distinct enough?
- Room expansion: any elements that could go off-canvas or overlap?
- CSS variable consistency: any CSS rules still referencing old blue values?

- [ ] **Step 2: Address Codex feedback**

Fix any issues found. Commit fixes.

---

## Chunk 2: Materials, Lamp & Ambient Life

### Task 4: Warm Wood Materials (Step 2)

Most material changes are already handled by the PALETTE token updates in Task 1. This task handles the remaining specific furniture adjustments.

**Files:**
- Modify: `client/canvas/layout.ts` (drawDeskFront, drawChair, drawWhiteboard)

- [ ] **Step 1: Verify desk surfaces use PALETTE tokens**

`drawDeskRear` uses `PALETTE.surface` (desk top) and `PALETTE.surfaceLight` (highlight) — these are now warm wood. `drawDeskFront` uses `PALETTE.surfaceDark` (front panel) and `PALETTE.surfaceLight` (highlight) — these are now warm wood. Verify: no changes needed if tokens are properly used.

- [ ] **Step 2: Update desk leg color**

Already done in Task 1 Step 2 (`#14142a` → `#14100a`). Verify.

- [ ] **Step 3: Update chair frame to warm wood**

`drawChair` already uses `PALETTE.surfaceDark` for frame and `PALETTE.surface` for seat — both now warm. Chair legs already updated in Task 1. Identity-tinted seat back stays. Verify visually.

- [ ] **Step 4: Verify whiteboard frame**

`drawWhiteboard` uses `PALETTE.surfaceLight` for frame — now warm wood (#5a4830). Content area `#c8c8d8` stays light. Marker text updated in Task 1 to `#6a5a40`. Green marker `#1a9a60` stays — it's a marker color, not furniture. Verify.

- [ ] **Step 5: Verify server rack stays cool**

`drawServerRack` uses hardcoded cool colors `#12122a`, `#1a1a36`, `#0e0e22`, `#0a0a1a` — intentionally cool per spec. No changes. Verify contrast against warm room.

- [ ] **Step 6: Commit**

```bash
git add client/canvas/layout.ts
git commit -m "feat(phase4): verify warm wood materials on furniture"
```

---

### Task 5: Desk Lamp with Warm Glow (Step 3)

Add procedural desk lamp per workstation with warm glow. Static in bg cache.

**Files:**
- Modify: `client/canvas/layout.ts` (new draw functions + lamp constants)
- Modify: `client/canvas/renderer.ts` (call lamp draw in ensureBgCache)

- [ ] **Step 1: Add lamp configuration constants in layout.ts**

Add after PALETTE definition:

```typescript
// ── Desk lamp configuration (per-station variation) ──
export const LAMP_CONFIG = {
  claude: { sizeScale: 1.2, glowRadius: 20, glowAlpha: 0.07 },  // strongest — orchestrator
  codex:  { sizeScale: 0.8, glowRadius: 12, glowAlpha: 0.04 },  // subtlest — relies on monitor glow
  gemini: { sizeScale: 1.0, glowRadius: 16, glowAlpha: 0.05 },  // moderate
} as const;
```

- [ ] **Step 2: Add drawDeskLamp function in layout.ts**

Add new function:

```typescript
/** Desk lamp with warm glow — static, drawn in bg cache */
export function drawDeskLamp(
  ctx: CanvasRenderingContext2D,
  deskX: number,
  deskY: number,
  config: { sizeScale: number; glowRadius: number; glowAlpha: number },
) {
  // Lamp position: opposite side from monitor (monitor at deskX+18, lamp at deskX+40)
  const lx = deskX + 40;
  const ly = deskY - 2;  // sits on desk surface
  const s = config.sizeScale;

  // Glow (drawn first, behind lamp body)
  const r = config.glowRadius;
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.globalAlpha = config.glowAlpha;
  ctx.fillRect(lx - r, ly - r + 4, r * 2 + 6, r * 2);
  ctx.globalAlpha = config.glowAlpha * 0.5;
  ctx.fillRect(lx - r * 0.6, ly - r * 0.6 + 4, r * 1.2 + 6, r * 1.2);
  ctx.globalAlpha = config.glowAlpha * 0.25;
  ctx.fillRect(lx - r * 0.3, ly - r * 0.3 + 4, r * 0.6 + 6, r * 0.6);
  ctx.globalAlpha = 1;

  // Lamp base (4×2 warm metal, scaled)
  const bw = Math.round(4 * s);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(lx + 1, ly + Math.round(4 * s), bw, 2);

  // Lamp arm (1×4 angled)
  const ah = Math.round(4 * s);
  ctx.fillStyle = PALETTE.surfaceLight;
  ctx.fillRect(lx + 2, ly + Math.round(4 * s) - ah, 1, ah);

  // Lamp shade (6×3, scaled)
  const sw = Math.round(6 * s);
  const sh = Math.round(3 * s);
  ctx.fillStyle = PALETTE.lampSoft;
  ctx.fillRect(lx + 2 - Math.floor(sw / 2), ly, sw, sh);

  // Light source (2×1 bright)
  ctx.fillStyle = PALETTE.lampGlow;
  ctx.fillRect(lx + 2 - 1, ly + sh, 2, 1);
}
```

- [ ] **Step 3: Call drawDeskLamp in renderer.ts ensureBgCache**

In `client/canvas/renderer.ts`, import `drawDeskLamp` and `LAMP_CONFIG`:

```typescript
import {
  drawFloor, drawWalls, drawDeskRear, drawDeskMonitor, drawDeskFront,
  drawServerRack, drawServerRackLEDs, drawWhiteboard, drawPlant, drawWaterCooler,
  drawCableRuns, drawChair, drawPngProps, drawDeskLamp, LAMP_CONFIG,
  DESK_POSITIONS, WORKSTATIONS, getSubAgentPosition,
  SCENE_WIDTH, SCENE_HEIGHT, ROOM, PALETTE, PROP_POSITIONS, LAYER,
} from './layout';
```

In `ensureBgCache`, after drawing cable runs and before drawing desk rear surfaces, add lamp glow:

```typescript
// Desk lamp glow (drawn before desks so glow is behind furniture)
for (const [agentId, ws] of Object.entries(WORKSTATIONS)) {
  const lampCfg = LAMP_CONFIG[agentId as keyof typeof LAMP_CONFIG];
  if (lampCfg) {
    drawDeskLamp(c, ws.deskX, ws.deskY, lampCfg);
  }
}
```

- [ ] **Step 4: Visual verification**

Run: `npm run dev`

Verify:
- Each workstation has a warm lamp glow on the desk
- Claude's lamp is the most prominent (larger, brighter glow)
- Codex's lamp is subtle (smaller, dimmer)
- Gemini's lamp is moderate
- Lamp glow color is warm orange (#d89040), visually distinct from Gemini gold
- Lamp body sits on desk surface, opposite side from monitor
- Glow doesn't overpower the scene or bleed into weird areas

- [ ] **Step 5: Commit**

```bash
git add client/canvas/layout.ts client/canvas/renderer.ts
git commit -m "feat(phase4): desk lamp with varied warm glow per workstation"
```

---

### Task 6: Monitor Screen Flicker (Step 4)

Move monitor screen content from bg cache to dynamic draw queue with subtle alpha animation.

**Files:**
- Modify: `client/canvas/layout.ts` (split drawDeskMonitor, add drawMonitorScreenContent)
- Modify: `client/canvas/renderer.ts` (add dynamic monitor content drawables)

- [ ] **Step 1: Split drawDeskMonitor — remove screen content lines**

In `client/canvas/layout.ts`, modify `drawDeskMonitor` to only draw the frame + stand + LED. Remove the screen content lines (lines 332-339):

```typescript
/** Monitor on desk — frame + stand only (screen content drawn dynamically) */
export function drawDeskMonitor(ctx: CanvasRenderingContext2D, deskX: number, deskY: number, accentColor: string, monitorOffsetX = 18, monitorOffsetY = -10) {
  const mx = deskX + monitorOffsetX;
  const my = deskY + monitorOffsetY;

  // Monitor frame (12×10)
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(mx, my, 12, 10);

  // Screen glow (background tint)
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(mx + 1, my + 1, 10, 8);
  ctx.globalAlpha = 1;

  // NOTE: Screen content lines moved to drawMonitorScreenContent (dynamic queue)

  // Monitor stand
  ctx.fillStyle = PALETTE.surfaceDark;
  ctx.fillRect(mx + 4, my + 10, 4, 2);

  // Accent LED
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.7;
  ctx.fillRect(mx + 5, my, 2, 1);
  ctx.globalAlpha = 1;
}
```

- [ ] **Step 2: Add drawMonitorScreenContent function**

Add new exported function in layout.ts:

```typescript
/** Monitor screen content lines — drawn dynamically with alpha animation */
export function drawMonitorScreenContent(
  ctx: CanvasRenderingContext2D,
  deskX: number,
  deskY: number,
  accentColor: string,
  alpha: number,
  monitorOffsetX = 18,
  monitorOffsetY = -10,
) {
  const mx = deskX + monitorOffsetX;
  const my = deskY + monitorOffsetY;

  ctx.fillStyle = accentColor;
  ctx.globalAlpha = alpha;
  // All 4 lines in a single draw call group
  ctx.fillRect(mx + 2, my + 2, 6, 1);
  ctx.fillRect(mx + 2, my + 4, 8, 1);
  ctx.fillRect(mx + 2, my + 6, 4, 1);
  ctx.fillRect(mx + 2, my + 8, 7, 1);
  ctx.globalAlpha = 1;
}
```

- [ ] **Step 3: Add monitor flicker speed constants**

Add in layout.ts near LAMP_CONFIG:

```typescript
// ── Monitor flicker configuration (desynchronized per Gemini R1) ──
export const MONITOR_FLICKER = {
  claude: { speed: 0.07 },
  codex:  { speed: 0.08 },
  gemini: { speed: 0.09 },
} as const;
```

- [ ] **Step 4: Add dynamic monitor content drawables in renderer.ts**

Import `drawMonitorScreenContent` and `MONITOR_FLICKER`:

```typescript
import {
  // ... existing imports ...
  drawDeskLamp, LAMP_CONFIG, drawMonitorScreenContent, MONITOR_FLICKER,
  // ...
} from './layout';
```

In the `render` method, after building the drawables list (after the server rack LEDs section, around line 142), add monitor screen content drawables:

```typescript
// Monitor screen content (dynamic — subtle alpha flicker per frame)
for (const [agentId, ws] of Object.entries(WORKSTATIONS)) {
  const colors = getColors(agentId);
  const flickerCfg = MONITOR_FLICKER[agentId as keyof typeof MONITOR_FLICKER];
  const speed = flickerCfg?.speed ?? 0.08;
  const offset = hashStr(agentId);
  const alpha = 0.4 + Math.sin((animFrame + offset) * speed) * 0.03;

  drawables.push({
    sortY: ws.deskY + ws.monitorOffsetY + 10,   // at monitor base
    layer: LAYER.DEFAULT,
    draw: (c) => {
      drawMonitorScreenContent(c, ws.deskX, ws.deskY, colors.bodyLight, alpha, ws.monitorOffsetX, ws.monitorOffsetY);
    },
  });
}
```

- [ ] **Step 5: Visual verification**

Run: `npm run dev`

Verify:
- Monitor screens still show colored content lines
- Very subtle alpha variation visible if you watch closely (±0.03 amplitude)
- The three monitors flicker at slightly different speeds and phases — they never sync
- Effect feels like gentle screen refresh, not strobe or flash
- Performance: no frame drops (only 3 extra drawables)

- [ ] **Step 6: Commit**

```bash
git add client/canvas/layout.ts client/canvas/renderer.ts
git commit -m "feat(phase4): subtle desynchronized monitor screen flicker"
```

---

### Task 7: Codex Code Review — Steps 2-3

**REVIEW CHECKPOINT.** Send materials + lamp + flicker code to Codex for review.

- [ ] **Step 1: Dispatch Codex review**

Focus areas:
- Lamp draw order (glow behind furniture?)
- Monitor content alpha animation correctness
- Any globalAlpha state leaks (missing restore)
- Bg cache invalidation: does lamp affect it correctly?

- [ ] **Step 2: Address Codex feedback**

Fix any issues. Commit fixes.

---

## Chunk 3: Label Polish & Final Review

### Task 8: Label & Interaction Polish (Step 5)

Refine label opacity, behavior, and selection glow.

**Files:**
- Modify: `client/canvas/OfficeCanvas.tsx` (label opacity, font size, speech bubble hiding)
- Modify: `client/canvas/renderer.ts` (selection glow uses identity color)

- [ ] **Step 1: Lower default label opacity in OfficeCanvas.tsx**

In `client/canvas/OfficeCanvas.tsx`, update the overlay label rendering (line 212):

```typescript
// Old: opacity: isHighlighted ? 1 : 0.7,
opacity: isHighlighted ? 1 : 0.5,
```

- [ ] **Step 2: Reduce default label font size**

In `client/canvas/OfficeCanvas.tsx`, update font size (line 210):

```typescript
// Old: fontSize: isPrimary ? `${Math.max(8, transform.scale * 4.5)}px` : `${Math.max(6, transform.scale * 3.5)}px`,
// New: ~15% smaller
fontSize: isPrimary ? `${Math.max(7, transform.scale * 3.8)}px` : `${Math.max(5, transform.scale * 3.0)}px`,
```

- [ ] **Step 3: Hide name label when speech bubble is active**

In `client/canvas/OfficeCanvas.tsx`, the label rendering needs to check if the agent has an active displayActivity. Access agent state from the store:

```typescript
// At the top of the component, add:
const agents = useOfficeStore(s => s.agents);

// In the label map, add visibility check:
{labels.map((label) => {
  // Hide label when speech bubble is active
  const agent = agents.active[label.agentId];
  const hasBubble = agent?.displayActivity;
  if (hasBubble && !isHighlighted) return null;   // hide when bubble shown (unless hovered/selected)

  // ... rest of label rendering
})}
```

- [ ] **Step 4: Selection glow uses identity color (already done)**

In `renderer.ts`, the selection glow already uses `colors.bodyLight` (line 167-171). With the Claude identity color update, Claude selection will now glow burgundy (#8c2848). Codex = green, Gemini = gold. This is already correct.

Verify the glow radius. Current: `fillRect(ax - 12, ay + 14, 24, 6)` inner, `fillRect(ax - 14, ay + 12, 28, 10)` outer. Spec says "slightly larger radius." Update:

```typescript
// Slightly larger glow radius for visibility against warm floor
c.globalAlpha = 0.15 * transAlpha;
c.fillStyle = colors.bodyLight;
c.fillRect(ax - 14, ay + 13, 28, 8);    // was (ax-12, ay+14, 24, 6)
c.globalAlpha = 0.08 * transAlpha;
c.fillRect(ax - 16, ay + 11, 32, 12);   // was (ax-14, ay+12, 28, 10)
```

- [ ] **Step 5: Visual verification**

Run: `npm run dev`

Verify:
- Labels at 0.5 opacity are visible but less dominant
- Labels pop to 1.0 on hover/select
- Label font is noticeably smaller but still readable
- When agent has speech bubble active, name label hides (unless hovered)
- Selection glow uses correct identity color (burgundy for Claude, green for Codex, gold for Gemini)
- Selection glow is visible against warm brown floor

- [ ] **Step 6: Commit**

```bash
git add client/canvas/OfficeCanvas.tsx client/canvas/renderer.ts
git commit -m "feat(phase4): label polish — lower opacity, smaller font, hide on bubble, identity glow"
```

---

### Task 9: Final Codex Code Review

**REVIEW CHECKPOINT.** Final review of all Phase 4 changes.

- [ ] **Step 1: Dispatch Codex review**

Full scope review of all files changed in Phase 4:
- `client/canvas/layout.ts`
- `client/canvas/sprites.ts`
- `client/canvas/renderer.ts`
- `client/canvas/OfficeCanvas.tsx`
- `client/styles.css`

Focus: overall consistency, missed color values, performance, accessibility (text contrast against warm backgrounds).

- [ ] **Step 2: Address Codex feedback**

Fix issues. Commit.

---

### Task 10: Screenshot & Changelog

- [ ] **Step 1: Take validation screenshot**

Save screenshot to `Screenshot/` folder per user preference.

- [ ] **Step 2: Update CHANGELOG.md**

Add Phase 4 entry documenting the warm palette shift, room expansion, desk lamps, monitor flicker, and label polish.

- [ ] **Step 3: Final commit**

```bash
git add CHANGELOG.md
git commit -m "docs: Phase 4 changelog entry"
```
