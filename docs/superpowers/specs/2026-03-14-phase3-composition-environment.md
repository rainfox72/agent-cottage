# Phase 3: Composition & Environment

## Goal

Push Agent Office from "good pixel-office prototype" to "polished, well-composed, lived-in pixel workspace."

This phase focuses on **scene quality** — composition, room depth, workstation identity, environmental detail, and spatial balance. No new features; only visual and spatial improvements to the existing office.

## Current State Analysis

### What works
- Room reads as bounded space (back wall + left wall + floor tiles)
- Cohesive dark-blue palette with identity-colored accents
- 3 distinct agent sprites (Claude/Codex/Gemini) with unique silhouettes
- Props exist: server rack, whiteboard, plant, water cooler
- HTML overlay labels render at native resolution
- Event/task/workflow systems are solid

### Key weaknesses (ranked by impact)
1. **Back wall too thin** — 16px strip, no depth. Reads as a line, not a wall.
2. **Workstations too small** — 32×16px desks are colored rectangles, not readable workstations.
3. **Poor spatial composition** — 3 agents clustered in upper-left, huge empty floor.
4. **Bare walls** — Only a whiteboard. No paintings, shelves, clock, windows.
5. **Label dominance** — Name+role badges are large relative to 16px sprites.
6. **Sparse environment** — 4 props total. Room feels empty.

### Scene dimensions
- Scene canvas: 480×270 px
- Room floor: 380×200 px (starts at 50,51)
- Back wall: 380×16 px (starts at 50,35)
- Left wall: 16×216 px (starts at 50,35)
- Tile size: 16×16 px
- Desks: 32×16 px each
- Agent sprites: 16×16 px (primary), 10×10 px (sub)

## Design Review History

### Gemini Round 1 (Art Direction) — APPROVED
- **Room topology**: 2-wall L-shape with implied right edge (floor-to-void gradient, no hard right wall)
- **Must-do**: Wall baseboard (2px `#1e2d5a`) + dado rail (1px at 20px height), workstation "islands" (64×48 unit with floor shadow), Z-depth desk staggering
- **Should-do**: Cable runs (1px `#1a1c2c`), break zone grouping, wall prop height alignment, agent-chair bob sync
- **Nice-to-have**: Window with light leak on back wall
- **Concerns**: Label overlap with taller workstations, contrast of dark props on dark walls, PNG aliasing

### Gemini Round 2 (Confirmation) — APPROVED
All 6 points passed. Implementation tips: use `Math.floor()` for pixel alignment, dithering for monitor glow, chair Z-order: chair back → agent → desk front.

### Codex Round 1 (Engineering) — REVISE
4 required changes incorporated below:
1. Asset loading must invalidate bg cache on image load
2. Separate static bg cache vs dynamic draw queue responsibilities
3. Label-state plumbing needed in OfficeCanvas for hover/selection overlay logic
4. Workstation geometry as structured config objects

## Asset Strategy

**Mixed approach:**
- **Procedural** for agent-specific items (desks, monitors, chairs) — allows identity color customization
- **PNG assets** adapted from Pixel Agents reference for generic furniture (bookshelf, paintings, clock, hanging plant)
- Attribution tracked in `assets/ATTRIBUTION.md`
- **Critical**: All PNG drawing must use `imageSmoothingEnabled = false` and pixel-aligned coordinates (`Math.floor()`)

## Room Topology Decision

**2-wall L-shape with implied right edge** (per Gemini recommendation)
- Keep back wall + left wall (current)
- Add subtle floor-to-void gradient on right edge to imply continuation
- Avoids claustrophobia at 480×270 scale while still feeling like a defined interior
- Right side stays open — breathable composition

## Rendering Architecture Notes

### Static bg cache vs dynamic draw queue (per Codex review)

**Static background cache** (drawn once, redrawn only on `invalidateBgCache()`):
- Walls (back wall, left wall, baseboard, dado rail)
- Floor tiles
- Floor shadows under workstations (fixed position)
- Cable runs (1px floor lines)
- Wall-mounted props (whiteboard, bookshelf, painting, clock, window)
- Floor-standing props that agents never overlap (break area furniture)
- Right-edge gradient

**Dynamic draw queue** (sorted per frame by `sortY` + `layer`):
- Agent sprites
- Desk chairs (overlap-sensitive — chair back must draw before agent)
- Speech bubbles (layer 10)
- Selection glows
- Agent shadows
- Parent-child links
- Server rack LEDs (animated)

**Layer constants** (replace ad-hoc numbers):
```typescript
const LAYER = {
  SHADOW: -2,
  GLOW: -1,
  DEFAULT: 0,
  FOREGROUND: 10,
} as const;
```

## Implementation Plan

### Step 0: Asset Pipeline Infrastructure

**Priority: CRITICAL — prerequisite for Steps 3-4 (per Codex review)**

Create the PNG asset loading system before any steps that use imported assets.

Files:
- `client/assets/furniture/` — directory for imported PNGs
- `client/canvas/assets.ts` — asset preloader module
- `assets/ATTRIBUTION.md` — provenance tracking

`assets.ts` design:
```typescript
// Preload all furniture PNGs
const ASSET_URLS = {
  bookshelf: new URL('../assets/furniture/DOUBLE_BOOKSHELF.png', import.meta.url).href,
  painting: new URL('../assets/furniture/SMALL_PAINTING.png', import.meta.url).href,
  // ... etc
};

const images: Record<string, HTMLImageElement> = {};
let loadedCount = 0;
let onAllLoaded: (() => void) | null = null;

export function preloadAssets(onReady: () => void) {
  onAllLoaded = onReady;
  for (const [key, url] of Object.entries(ASSET_URLS)) {
    const img = new Image();
    img.onload = () => {
      loadedCount++;
      if (loadedCount >= Object.keys(ASSET_URLS).length) {
        onAllLoaded?.();
      }
    };
    img.src = url;
    images[key] = img;
  }
}

export function getAsset(key: string): HTMLImageElement | null {
  const img = images[key];
  return img?.complete ? img : null;
}
```

Integration with renderer:
- `OfficeCanvas` calls `preloadAssets(() => renderer.invalidateBgCache())` on mount
- `ensureBgCache()` uses `getAsset()` — if null, skips that prop (will appear after load + cache rebuild)
- `sceneCtx.imageSmoothingEnabled = false` must be set before asset draws in the bg cache builder

### Step 1: Expand Back Wall & Add Depth Detail

**Priority: CRITICAL — single biggest visual impact**

Expand back wall from 16px to 40px. Add architectural detail per Gemini art direction.

Changes to `layout.ts`:
- `ROOM.backWallH`: 16 → 40
- `ROOM.backWallY`: 10 (was 35) — wall top near scene top edge
- `ROOM.floorY`: 50 (was 51) — floor starts just below wall bottom
- `ROOM.floorH`: adjust to fill to scene bottom

Wall detail in `drawWalls()`:
- **Baseboard**: 2px strip at wall bottom in `#1e2d5a` (darker than wall base)
- **Dado rail**: 1px highlight at 20px from wall top in `#3b5dc9` (wall top color)
- **Subtle texture**: alternate between `#29366f` and `#283460` every 32px for panel effect
- **Wall top highlight**: keep existing 3px `#3b5dc9` strip

Right-edge gradient:
- After floor drawing, add a 16px-wide gradient from floor color to void color on the right edge
- Creates "implied wall" without hard boundary

### Step 2: Workstation Config Refactor + Layout Recomposition

**Priority: HIGH — combined because layout and desk size are interdependent**

**Workstation config structure** (per Codex review — structured objects, not scattered constants):
```typescript
export interface WorkstationConfig {
  id: string;
  // Desk geometry
  deskX: number;
  deskY: number;
  deskW: number;  // 48 (was 32)
  deskH: number;  // 20 (was 16)
  // Agent position (center, top of sprite)
  agentX: number;
  agentY: number;
  // Chair position
  chairX: number;
  chairY: number;
  // Monitor offset from desk
  monitorOffsetX: number;
  monitorOffsetY: number;
}
```

Compute dependent values (agent position, chair position, monitor offset) from desk anchor rather than hardcoding separately.

New desk dimensions:
- Desk surface: 48×4 px (was 32×4)
- Desk front panel: 48×14 px (was 32×12)
- Each workstation zone: ~64×48 px (desk + chair + monitor + shadow)

Spatial layout (staggered depth per Gemini):
- **Claude**: left area, Y=row1 (closer to back wall)
- **Codex**: right area, Y=row1 (same depth as Claude)
- **Gemini**: center, Y=row2 (further forward, creating depth stagger)
- This forces the viewer's eye to travel "into" the scene

Zone designations:
- **Work area**: center/upper floor — 3 staggered desks
- **Break area**: lower-left near water cooler — group with plant, add coffee table
- **Infrastructure**: back-right — server rack stays

Workstation components (per agent):
- Wider desk (48px) with surface items (keyboard, mug, stacked papers)
- Taller monitor (12×10, was 12×8) with identity-colored screen glow
- **Desk chair** behind agent: 10×8 procedural sprite, identity-tinted seat
- **Floor shadow** under workstation: drawn in static bg cache (grounding the unit)
- Desk accessories: pen holder (2×3), paper stack (4×2) — 1-2 per desk for variety

Chair Z-order (per Gemini):
- Chair back: drawn BEFORE agent sprite (agent sits "in" the station)
- Chair in dynamic draw queue (overlap-sensitive with agent)
- `sortY` = agent's sortY, `layer` = LAYER.SHADOW (-2) so it draws before agent

All position migration in one atomic pass: ROOM, DESK_POSITIONS, PROP_POSITIONS, SUB_AGENT_OFFSETS, hit boxes, label offsets.

### Step 3: Wall Dressing

**Priority: MEDIUM — adds character to the now-40px-tall wall**

**Requires Step 0** (asset pipeline) for PNG props.

Wall-mounted items (all part of static background cache):

1. **Whiteboard** — already exists, reposition to align with new wall height
2. **Bookshelf** — adapt Pixel Agents DOUBLE_BOOKSHELF PNG, place on back wall right of whiteboard
   - Align top with whiteboard top (consistent height line per Gemini)
3. **Wall painting** — adapt Pixel Agents SMALL_PAINTING or LARGE_PAINTING, place between workstations
4. **Clock** — adapt Pixel Agents CLOCK PNG, place on back wall above break area
5. **Window** (nice-to-have) — 24×32 procedural window on back wall with subtle `#3b5dc9` glow on floor tiles beneath

Placement rule: wall items sit on or above the dado rail, never below baseboard.

Props use accent highlights for contrast against dark `#29366f` wall (per Gemini concern).

### Step 4: Ambient Floor Props & Cable Runs

**Priority: MEDIUM — makes room feel inhabited**

**Requires Step 0** (asset pipeline) for PNG props.

**Static bg cache items** (no overlap with agents):

Floor props:
1. **Bin/trash can** — adapt Pixel Agents BIN PNG, place near one desk
2. **Large plant** — adapt Pixel Agents LARGE_PLANT PNG, place in break area
3. **Coffee table** — adapt Pixel Agents COFFEE_TABLE PNG, place in break area near water cooler

Cable runs (procedural):
- 1px lines in `#1a1c2c` on floor connecting desks to server rack
- Route along "aisle" paths, L-shaped bends
- Drawn as part of floor layer in bg cache (below everything)

Break zone composition:
- Group: water cooler + large plant + coffee table in lower-left area
- Creates a "conversation corner" narrative micro-scene

### Step 5: Label & Bubble Refinement

**Priority: MEDIUM — reduces visual noise**

**Label-state plumbing** (per Codex review):
- `OfficeCanvas` already subscribes to `setHoveredAgent` via `handleMouseMove`
- Need to pass `hoveredAgentId` and `selectedAgentId` to the overlay rendering logic
- Add these to the label render: `const hoveredAgentId = useOfficeStore(s => s.hoveredAgentId)` and `const selectedAgentId = useOfficeStore(s => s.selectedAgentId)`
- Use these to control role badge visibility and label opacity

Visual changes:
- Reduce label font size by ~20% (scale factor in OfficeCanvas.tsx)
- Lower default label opacity to 0.7
- Full opacity when agent is hovered or selected
- Role badge: show only when agent is selected or hovered (reduces permanent visual weight)
- Offset labels to avoid covering agent's "face" (top 4px of sprite) — adjust Y offset
- When speech bubble is active, hide the role badge (bubble already conveys activity)

### Step 6: Implied Right Edge & Scene Framing

**Priority: LOWER — final spatial polish**

- Right-edge floor gradient (implemented in Step 1)
- Subtle shadow/darkening at floor edges near walls (vignette effect)
- Adjust SCENE bounds if needed to reduce void above wall
- Ensure room fills at least 85% of scene canvas area

## PNG Asset Import Pipeline

### Assets to Import
| Asset | Source File | Approx Size | Placement |
|-------|-----------|-------------|-----------|
| Double Bookshelf | `DOUBLE_BOOKSHELF.png` | 32×16 | Back wall |
| Small Painting | `SMALL_PAINTING.png` | 16×16 | Back wall |
| Clock | `CLOCK.png` | 8×16 | Back wall |
| Bin | `BIN.png` | 16×16 | Near desk |
| Large Plant | `LARGE_PLANT.png` | 32×48 | Break area |
| Coffee Table | `COFFEE_TABLE.png` | 32×16 | Break area |
| Hanging Plant | `HANGING_PLANT.png` | 16×32 | Left wall |

### Integration approach
1. Copy selected PNGs to `client/assets/furniture/`
2. Create `client/canvas/assets.ts` with preloader (see Step 0)
3. `preloadAssets()` called on mount, invalidates bg cache when all loaded
4. Draw using `ctx.drawImage(img, x, y)` with `imageSmoothingEnabled = false`
5. If asset not yet loaded, skip in bg cache — will appear after next invalidation
6. Create `assets/ATTRIBUTION.md` documenting provenance

## What Is NOT In Scope

- New features (no new event types, no new agent behaviors)
- Character sprite redesign (sprites are finalized)
- UI panel redesign (panels work fine)
- Mobile/responsive layout
- Sound effects or music
- Isometric perspective change
- Agent walking/pathfinding animation

## Risks & Tradeoffs

1. **Position shifts break existing layout** — All Y coordinates shift when back wall grows. Mitigation: update all positions in one atomic pass, test immediately.
2. **PNG async loading** — Background cache may build before PNGs load. Mitigation: `invalidateBgCache()` on load complete; skip unloaded assets gracefully.
3. **Over-decoration** — Adding too many props can make the room feel cluttered. Mitigation: add incrementally, screenshot after each addition, evaluate.
4. **Label overlap** — Taller workstations mean labels may cover wall props. Mitigation: offset labels, reduce opacity, hide role badge by default.
5. **Contrast on dark palette** — Wall props need enough contrast against `#29366f` wall. Mitigation: use accent highlights on all wall items.

## Verification

After implementation:
1. Room reads as a real bounded workspace with wall depth, not a flat floor
2. Each agent's workstation is clearly identifiable as a "station" (desk + chair + monitor)
3. Spatial composition has intentional depth stagger — no large dead zones
4. Back wall has character: baseboard, dado rail, bookshelf, painting, clock
5. Break area reads as a distinct zone (water cooler + plant + coffee table)
6. Cable runs connect workstations to infrastructure
7. Labels complement the art at reduced opacity, role badge on hover/selection only
8. Right edge fades naturally without hard boundary
9. All existing functionality (click, hover, transitions, events) still works
10. PNG assets render pixel-perfect at all zoom levels
11. Asset loading gracefully handles async — no missing props after initial load
