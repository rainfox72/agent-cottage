# Phase 10: Hearth & Hardware

**Status:** Planning
**Predecessor:** Phase 9 (The Living Office, v0.9.0)
**Direction:** Aesthetic-first — warmth, charm, environmental storytelling
**Concept:** [PHASE_10_CONCEPT.md](./PHASE_10_CONCEPT.md)

---

## Vision

Make Agent Office a place you want to *watch*, not just use. Every pixel should feel intentional — warm lamp light, gentle coffee steam, a forgotten mug on a desk, the blue glow of a late-night coding session. The AI agents aren't just tools; they're roommates with good taste.

**Guiding principles:**
- Lived-in, not decorated — the space looks used, not staged
- Warmth over brightness — every light source feels intentional
- Moments, not mechanics — interactions are feelings, not features
- Time passes here — the room has a circadian heartbeat
- Details reward attention — small discoveries, not announcements

**Non-goals:** No operator features, no infrastructure, no layout editor, no canvas expansion.

---

## Priority Order

```
Phase 10c — Circadian Glow (cheapest, highest impact)      [S]
  1.  Time-of-day tint overlay                               [S]
  2.  Window sky color changes                               [S]
  3.  Lamp intensity scaling by time                         [S]

Phase 10a — The Hearth: New Furniture & Zones               [M]
  4.  Kitchenette corner (coffee machine, fridge, counter)   [S]
  5.  Sunbeam window with curtains + herb pots               [M]
  6.  Reading nook (wingback chair, side table, arc lamp)    [S]
  7.  TV near sofa area                                      [S]
  8.  Update collision grid, POIs, and seats                 [S]

Phase 10b — Little Moments: Agent-Prop Interactions         [M]
  9.  Prop state system (open/closed, steam on/off)          [S]
  10. Coffee making interaction (steam particles)            [S]
  11. Fridge opening interaction (light spill)               [S]
  12. Window watching (long contemplative dwell)             [S]

Phase 10d — Soul Details                                    [S]
  13. Environmental clutter (mugs, books, shoes, frames)     [S]
  14. Wandering mug (changes desk each hour)                 [S]
  15. Pet pixel cat (static sunbeam/lamp positions)          [S]
```

---

## Phase 10c: Circadian Glow

The single highest-impact, lowest-cost change. Syncs room atmosphere to user's local clock.

### 10c.1 — Time-of-Day Tint Overlay

**Approach:** After blitting `bgCache` and before drawing dynamic elements, apply a full-screen semi-transparent color overlay. No bgCache rebuild needed.

```typescript
interface CircadianPhase {
  name: string;
  startHour: number;
  tintColor: string;
  tintAlpha: number;
}

const PHASES: CircadianPhase[] = [
  { name: 'dawn',      startHour: 6,  tintColor: '#ffb854', tintAlpha: 0.12 },
  { name: 'day',       startHour: 9,  tintColor: '#ffffff', tintAlpha: 0.03 },
  { name: 'golden',    startHour: 15.5, tintColor: '#ff7043', tintAlpha: 0.15 },  // Gemini: start at 15:30 to avoid sudden orange
  { name: 'evening',   startHour: 19, tintColor: '#4a4e69', tintAlpha: 0.20 },
  { name: 'night',     startHour: 22, tintColor: '#1a1a2e', tintAlpha: 0.28 },  // Gemini: cap at 0.28, let lamp scaling create contrast
];
```

- Smooth transition: lerp between phases over 30 minutes at boundaries
- Apply as single `ctx.fillStyle = tintColor; ctx.globalAlpha = tintAlpha; ctx.fillRect(0, 0, W, H);`
- Window gets a special light strip: morning = warm amber rays on floor, evening = cool blue

### 10c.2 — Window Sky Color

The sunbeam window (10a.5) also functions as a circadian anchor:
- Dawn/morning: bright warm sky (`#87ceeb` → `#ffd699`)
- Day: bright blue sky (`#87ceeb`)
- Evening: deep blue/purple (`#2d2b55`)
- Night: dark, 1-2 twinkling pixel "stars"

### 10c.3 — Lamp Intensity Scaling

Existing desk lamps, floor lamps, and the new arc lamp should intensify at dusk:
- Day: existing alpha values (baseline)
- Evening: `glowAlpha * 1.5`
- Night: `glowAlpha * 2.0`

Server rack LEDs become more prominent at night (already activity-driven; add a night multiplier).

**bgCache impact (per Codex review):** Lamp glows and floor lamp glow pools are currently baked into `bgCache`. Since their intensity now varies by time of day, they must move to the **dynamic draw queue**. Specifically:
- Move `drawDeskLampGlow`, `drawFloorLampGlow` out of `ensureBgCache()` into the per-frame render path
- Keep static lamp *bodies* (poles, shades) in bgCache — only the glow circles become dynamic
- Window sky, sunbeam strips, and TV glow are all dynamic (never in bgCache)
- This is a small renderer change — the glow functions already exist, just need to be called per-frame with a time-based multiplier instead of once at cache build

---

## Phase 10a: The Hearth — New Zones & Furniture

All new zones fit within the existing 480×270 canvas. Key strategy: use underutilized back-wall space and the gap between round table and right wall.

### 10a.4 — Kitchenette Corner

**Location:** Back wall, left side. Replace/condense the corkboard area.
- Position: `x: 30, y: 14` to `x: 78, y: 46` (back wall niche)

**Props:**
- **Coffee machine** (12×14px): Dark body, carafe, red power LED, small steam vent
  - Color: `#2a2018` body, `#8a6040` carafe, `#f43f5e` LED
  - Position: `x: 34, y: 24`
- **Mini-fridge** (14×22px): Cream/mint body with handle and door line
  - Color: `#d8d0c0` body, `#c0b8a8` door line, `#8a7860` handle
  - Position: `x: 52, y: 20`
- **Counter surface** (drawn as part of wall shelf): `x: 30, y: 38, w: 48, h: 4`
- **Snack shelf** (floating above): 3-4 tiny colorful boxes
  - Position: `x: 34, y: 14, w: 30, h: 6`

### 10a.5 — Sunbeam Window

**Location:** Center back wall, above desk zone. This is the emotional center of the circadian system.
- Position: `x: 140, y: 8, w: 52, h: 28`
- **Note:** This overlaps the existing clock at `x:170, y:12`. Relocate clock to `x: 120, y: 12` (between kitchenette and window). Per Gemini review.

**Drawing:**
- White/cream frame (`#e0e0e8`) — 2px border
- Glass pane — sky color (circadian-driven, see 10c.2)
- Curtains — soft beige (`#d8c8a8`), 6px wide on each side, fabric folds (2 vertical lines)
- Windowsill — 1px shelf with 3 tiny herb pots (`#5c6b50` pots, `#6b8a50` leaves)
- Sunbeam: morning = 2-3 angled amber strips (`#ffb854`, alpha 0.08) on the floor below

### 10a.6 — Reading Nook

**Location:** Right side, below the perpendicular bookshelf, replacing some round-table area.
- Wingback chair: `x: 380, y: 195, w: 22, h: 24`
  - Color: dusty teal (`#3e5d5e`) or warm burgundy (`#6e3830`)
- Side table: `x: 406, y: 205, w: 12, h: 10`
  - Stacked book (3×4px) + tea cup (3×3px) on surface
- Arc floor lamp: `x: 375, y: 185`, curved pole bending over chair
  - Glow pool: warm `#d89040`, radius 14, alpha 0.04 (intensifies at night)

### 10a.7 — TV Near Sofa

**Location:** On the wall above/left of the sofa area.
- TV frame: `x: 22, y: 175, w: 24, h: 14`
  - Dark frame (`#0a0a12`), screen content flickering (reuse monitor flicker pattern)
  - At night: TV glow spills onto sofa area (cool blue, alpha 0.06)

### 10a.8 — Update Collision Grid, POIs, Seats

After adding new furniture:
- Add collision rects for: coffee machine, fridge, counter, window (wall space), wingback chair, side table, TV
- Add new EnrichedPOIs with per-prop metadata: coffee machine (3s, north, steam), fridge (2s, north, light), window (8-15s, north), reading nook (15-30s, south), TV area (10-20s, south)
- Reading nook chair is a **POI only**, not a new seat type (per Codex: adding seat types requires idle reconciliation changes — defer)

---

## Phase 10b: Little Moments — Agent-Prop Interactions

Extend `idleLife.ts` and `movement.ts` to support **prop-specific dwell behavior**.

### POI Metadata Extension (Codex blocker fix)

The current POI type (`MovementDestination`) lacks prop identity, per-POI dwell times, and facing overrides. Extend:

```typescript
// In movement.ts — extend POI definition
interface EnrichedPOI extends MovementDestination {
  id: string;                    // e.g., 'coffee-machine', 'fridge', 'window'
  dwellMin: number;              // ms — min dwell time at this POI
  dwellMax: number;              // ms — max dwell time
  facingOverride?: Facing;       // e.g., 'north' for window/kitchen
  onDwellStart?: string;         // prop state action id
  onDwellEnd?: string;           // prop state cleanup id
}
```

- `idleLife.ts` reads `dwellMin/dwellMax` per POI instead of global constants
- `facingOverride` replaces the hardcoded 'south' in `getPoiPositionOverride`
- `onDwellStart/End` triggers prop state changes

### 10b.9 — Prop State System

Lightweight mutable prop visual state:

```typescript
interface PropVisualState {
  state: 'default' | 'active';
  activeUntil: number;           // timestamp when state reverts to default
}
```

- Stored in `Map<string, PropVisualState>` — keyed by prop id
- Renderer checks prop state when drawing — if active, draws alternate visual
- **Cleanup:** On each frame, delete entries where `Date.now() > activeUntil` (prevents stale map growth, per Codex warning)
- Active entries are auto-created when agent dwell triggers `onDwellStart`, removed on `onDwellEnd` or timer expiry

### 10b.10 — Coffee Making

When an agent dwells at the coffee machine POI:
- Set coffee machine prop state to `active` for 3s
- Draw: 3-4 tiny white steam particles rising from machine (reuse particle system)
- After dwell: a small mug sprite appears on the counter for 30s

### 10b.11 — Fridge Opening

When an agent dwells at the fridge POI:
- Set fridge prop state to `active` for 2s
- Draw: fridge door "open" — white/cream rectangle offset to the right + warm light spill on floor (4×6px, `#ffe8c0`, alpha 0.3)
- Reverts to closed after agent walks away

### 10b.12 — Window Watching

When an agent dwells at the window POI:
- Longer dwell time (8-15s) — the "contemplative" moment
- No prop state change — agent simply faces north at the window
- Optional: 1px weight-shift sway every 3s (±1px X oscillation)

---

## Phase 10d: Soul Details

### 10d.13 — Environmental Clutter

Static props drawn in bgCache or draw queue:
- **Photo frames** (2-3) on back wall: tiny colored rectangles with 1px dark border
- **Shoes by sofa rug**: 2 tiny L-shapes near sofa edge (`#3a2e20`)
- **Open book face-down** on shared table: small triangle/rectangle
- **Scattered papers** near bin: 2-3 tiny white rectangles on floor
- **Postcards** on corkboard area: 3-4 tiny colored squares

### 10d.14 — Wandering Mug

A coffee mug sprite (3×3px, warm brown) that appears on a random desk surface.
- Changes position every ~60 minutes (use `setInterval` or frame counter)
- Picks from: Claude's desk, Gemini's desk, Codex's desk, shared table, side table, counter
- Never same location twice in a row
- Drawn as part of the dynamic layer (not bgCache — it moves)

### 10d.15 — Pet Pixel Cat

A tiny (7×5px) pixel cat that exists in the room as ambient life. (Gemini: 6×4 too cramped for sleeping pose with tail)
- **Not pathfinding** — moves between 2-3 predetermined positions via simple fade
- Positions tied to circadian cycle:
  - Morning/afternoon: curled up in window sunbeam (near window, on floor)
  - Evening: near the arc lamp in reading nook (warm spot)
  - Night: near server rack (warm electronics)
- Animation: sleeping pose (2-frame slow breathing, ±1px vertical)
- Draw at `LAYER.DEFAULT`, does not block pathfinding or agent movement
- Color: warm orange-tabby (`#c87840` body, `#a06030` stripes, `#1a1a2e` ear tips)

---

## Non-Goals (Phase 10 Exclusions)

| Feature | Why excluded |
|---------|-------------|
| Canvas expansion (>480×270) | Too many coord dependencies. Phase 11+. |
| Transcript inspector | Operator feature. Phase 11. |
| Layout editor | Infrastructure feature. Phase 11+. |
| AG-UI / OpenTelemetry | Protocol work. Phase 11+. |
| Sound/audio | Controversial, off-scope. Maybe Phase 11. |
| Full layout refactor | Positions remain hardcoded. |
| Moving pet (pathfinding) | Too complex for ambient detail. Fade between spots. |

---

## Architecture Notes

### New Files
| File | Purpose |
|------|---------|
| `client/canvas/layout/cozy.ts` | New furniture draw functions (coffee machine, fridge, window, TV, chair, etc.) |
| `client/canvas/circadian.ts` | Time-of-day tint calculation + overlay drawing |
| `client/canvas/propState.ts` | Mutable prop visual state (open/closed/active) |
| `client/canvas/pet.ts` | Pixel cat position + breathing animation |

### Modified Files
| File | Change |
|------|--------|
| `client/canvas/layout/constants.ts` | New prop positions, palette additions (window sky, cat colors) |
| `client/canvas/layout/room.ts` | Sunbeam light strips on floor |
| `client/canvas/renderer.ts` | Circadian overlay, prop state rendering, pet drawing, clutter |
| `client/canvas/pathfinding.ts` | New collision rects for kitchen/nook furniture |
| `client/canvas/movement.ts` | New POIs (coffee machine, fridge, window, reading nook, TV) |
| `client/canvas/idleLife.ts` | Prop-specific dwell actions (steam, fridge light, contemplation) |

### Non-Regression
- Walking/pathfinding must still work after room rearrangement
- Existing desk/sofa/huddle behaviors unchanged
- Sub-agent seat assignment unaffected
- Token analytics, attention queue, event log all unaffected
- All 73 existing tests must pass

---

## Testing Plan

### Visual Verification (manual — primary for this phase)
- Circadian tint visibly changes across 5 time phases
- Window sky color matches time of day
- Lamps brighten at evening/night
- Kitchen props render correctly at back wall
- Window with curtains and herbs looks cozy
- Reading nook chair + arc lamp look inviting
- TV flickers near sofa
- Coffee steam particles appear during interaction
- Fridge light spill visible during opening
- Cat appears in correct circadian position
- Wandering mug changes location periodically
- Environmental clutter visible but not overwhelming
- Agents walk to new POIs without getting stuck
- No furniture overlap or z-order glitches

### Automated Tests
- Collision grid includes new furniture rects
- New POIs are reachable via BFS
- Prop state auto-reverts after timer
- Circadian phase calculation correct for all hours
