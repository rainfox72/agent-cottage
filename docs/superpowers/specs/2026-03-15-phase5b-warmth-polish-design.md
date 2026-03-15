# Phase 5b: Warmth & Polish — Design Spec

## Goal

Push Agent Office from "functionally believable shared studio" → "emotionally believable, warm, lived-in home studio with clearly distinct zones and stronger room personality."

## Architecture

Phase 5b adds no new systems. All changes build on the existing Canvas 2D rendering pipeline (bg cache + drawable queue). Zone identity is established through rugs (floor-level color patches), floor lamps (warm glow pools), furniture dividers, and small props. Per-agent desk personality adds light role hints. Ambient animation adds "zzz" for sleeping agents and a clock tick.

**Tech:** Canvas 2D, existing `layout.ts` draw functions, `sprites.ts` for animations. No server/store/WebSocket changes.

---

## Design Decisions (User-Approved)

| Decision | Choice |
|----------|--------|
| Per-agent desk personality | Medium — subtle hints, zone identity first |
| Zone boundaries | Mixed — rugs + light furniture dividers |
| Ambient animation | Moderate — "zzz" + lamp glow pools + clock tick |
| Round table identity | Collaboration/meeting spot |
| Approach | Zone-by-zone (sofa → collab → desks → ambient) |

## Gemini Art Direction (Round 1 — Accepted)

| Recommendation | Status |
|----------------|--------|
| Irregular rug edges (dithered/worn, not flat rects) | Accepted |
| Cream border on sage rug to lift off dark floor | Accepted |
| Collab lamp stays warm (not cooler), radius 12px | Accepted |
| 1px furniture shadow pass for grounding | Accepted — high priority |
| Identity desk props adapted to user direction | Accepted |
| Small floor prop (book near round table) | Accepted |
| Refined rug positions and sizes | Accepted |
| "zzz" at alpha 0.6 for floating-thought feel | Accepted |
| Chair identity mats | Deferred |
| Tech corner expansion (UPS, blue pulse) | Deferred |
| Floor wire clutter | Deferred (cable runs already exist) |

---

## Scope

### In Scope (Phase 5b)
- Zone-defining rugs (2: sofa nook terracotta, collab area sage)
- Floor lamps with restrained warm glow pools (2)
- Planter divider for sofa nook
- Corkboard relocation + post-its
- Wall art replacement at old whiteboard position
- Large potted plant to frame collab area
- Small floor props (book near round table)
- Subtle per-desk personality props (3 agents)
- Monitor visibility fix
- Furniture shadow pass (1px grounding shadows)
- "zzz" animation for idle agents on sofa
- Clock hand animation
- Floor lamp glow pools (static, bg cache)

### Out of Scope (Deferred)
- "Sip" animation at round table
- Prop animations beyond clock
- Monitor dim when agent leaves desk
- Stool sprites for aux desks
- Corner clutter clusters
- Per-agent chair mats
- Tech corner expansion
- Floor wire clutter (cable runs already exist)

---

## Zone 1: Sofa Nook (Critical Priority)

The sofa nook is the weakest area. It should read as a cozy, lamp-lit break corner with its own floor identity, separated from work zones by a plant cluster.

### Rug
- **Position:** x=22, y=205
- **Size:** 60×42px
- **Color:** Terracotta/rust `#8e4432` at ~15% opacity over floor tiles
- **Shape:** Slightly irregular — rounded corners with 1px dithered edge variation. Not a flat `fillRect`. Add subtle fringe detail (1px alternating dots) on short edges.
- **Layer:** Drawn in `ensureBgCache()` after floor tiles, before furniture.

### Floor Lamp
- **Position:** x=20, y=200 (between large plant at x=14,y=195 and sofa)
- **Glow:** Radial gradient `#d89040`, alpha 0.04-0.05, radius 18-20px. Drawn before furniture in bg cache. Restrained — warms the zone without dominating.
- **Body:** Thin pole (~2px wide, 16px tall) + small shade (~6×3px). Drawn at furniture layer. Color: `PALETTE.surfaceDark` pole, `PALETTE.surface` shade.

### Planter Divider
- **Position:** x=80, y=210
- **Size:** ~16×12px
- **Design:** Brown/terracotta pot base (`PALETTE.surfaceDark`) + green foliage cluster top (`#4a6e4a` / `#5a8a5a`). Functions as visual boundary between sofa nook and work area above.

### Sofa Cushion Tints
- When an idle primary agent occupies a sofa seat, the cushion beneath them gets a very subtle tint of their identity color (~8-10% opacity). Just enough to hint at who's resting.

### "zzz" Animation
- Three small "z" characters floating upward in sequence, 4-frame animation cycle.
- Drawn at LAYER.FOREGROUND for sofa-seated agents with `idle` status.
- Color: muted white/cream `PALETTE.white` at alpha 0.6 ("floating thoughts" feel per Gemini).
- Position: offset above agent head, gentle upward bob.
- Implemented as `drawSleepZzz(ctx, x, y, frame)` in `sprites.ts`.

---

## Zone 2: Round Table / Collaboration Area (High Priority)

The right-side area should read as an intentional collaboration/planning hub — corkboard for ideas, round table for discussion, its own rug and lamp warmth, framed by the perpendicular shelf and a tall plant.

### Rug
- **Position:** x=365, y=145
- **Size:** 64×48px
- **Color:** Deep sage `#5c6b50` at ~12-15% opacity over floor tiles
- **Border:** 1px cream/tan border `#d8c8a8` to lift the rug off the dark floor (per Gemini). Draw border as 1px outline before filling interior.
- **Shape:** Slightly irregular elliptical to echo round table shape. Rounded corners, subtle edge variation.
- **Layer:** Drawn in bg cache after floor, before furniture.

### Corkboard (Relocated)
- **New position:** x=370, y=14 (back wall, above round table area)
- **Size:** ~32×16px (similar to old whiteboard)
- **Design:** Cork-colored rectangle (`#b08050`) with 2-3 small colored post-it rectangles (3×3px each) in identity-adjacent colors: lavender `#c0a0d0`, green `#80c0a0`, gold `#e0c060`. Pin dots on each.
- **Replaces:** whiteboard at old position. The old whiteboard position (x=80, y=14) gets a smaller wall art piece or second bookshelf panel.

### Floor Lamp
- **Position:** x=360, y=140 (between perpendicular shelf and round table)
- **Glow:** Radial gradient `#d89040` (stays warm per Gemini), alpha 0.03-0.04, radius 12px. Smaller/subtler than sofa lamp — "reading nook" intensity.
- **Body:** Same style as sofa lamp, slightly shorter.

### Large Potted Plant/Tree
- **Position:** x=360, y=90
- **Size:** ~14×28px (tall)
- **Design:** Brown pot base + taller foliage canopy. Fills the dead zone between perpendicular shelf top and back wall. Frames the collaboration area with vertical interest.

### Small Floor Props
- **Book on floor:** x=430, y=180, size ~4×3px. Warm paper color (`PALETTE.surfaceLight`). Reads as a reference book set down during collaboration.

### Old Whiteboard Replacement
- **Position:** x=80, y=14
- **Replacement:** Small wall art or second bookshelf panel (~24×14px). Maintains back wall visual rhythm without leaving a gap.

---

## Zone 3: Primary Desk Zone (Medium Priority)

The primary desk zone is already the strongest. Changes are the lightest touch — fix monitor visibility and add subtle per-agent personality.

### Monitor Visibility Fix
Agents currently sit at positions that overlap and obscure their monitors. Evaluate two approaches during implementation:
1. **Shift monitor position** — raise or move laterally so agent sprite doesn't fully cover it
2. **Draw monitor at higher layer** — peek above agent's head

Pick whichever reads better at pixel scale. The goal: monitor screen glow should be visible when the agent is seated.

### Per-Desk Personality Props
Small helper function `drawDeskPersonality(ctx, identity, x, y)` to keep code clean. Each prop is 1-2 draw calls, drawn in bg cache.

- **Claude (x=60):** Small notebook/paper stack beside keyboard (~4×3px, warm paper color `#d8c8a8`). Suggests planning, orchestration.
- **Codex (x=285):** Small tech accent on desk edge — a tiny secondary device or tool (~3×3px, darker tone `#405050`). Suggests builder energy.
- **Gemini (x=170):** Small sketch/reference card pinned to wall just above desk (~4×6px, light warm tone with gold edge hint). Suggests creative/design thinking.

### No Structural Changes
Desk positions, lamp positions, chair positions all stay. This zone gets personality seasoning only.

---

## Zone 4: Ambient Pass (Medium Priority)

### Furniture Shadow Pass
- **Scope:** All furniture and rugs get a 1px ground shadow.
- **Color:** `#1a1610` (void color) at alpha 0.2
- **Position:** 1px below and 1px right of furniture base edge
- **Implementation:** Add shadow drawing to each furniture draw function, or a shared `drawGroundShadow(ctx, x, y, w, h)` helper.
- **Priority:** High within this zone — massive grounding/believability impact per Gemini.

### Floor Lamp Glow Pools
- Both floor lamps (sofa x=20 + collab x=360) get warm radial gradients drawn in bg cache.
- Static warm spots — not animated. They tint the floor beneath them.
- Creates visible "pools of warmth" that differentiate lit zones from unlit floor.
- Parameters defined in Zone 1 and Zone 2 sections above.

### "zzz" Animation (Sofa)
- Defined in Zone 1 section above.
- Implementation in `sprites.ts` as `drawSleepZzz()`.
- Triggered for agents with `idle` status seated on sofa seats.

### Clock Hand Animation
- **Target:** Existing clock prop at x=170, y=12
- **Design:** Single 2px minute hand line, rotating slowly (1 tick per ~30 render frames).
- **Implementation:** Drawn per-frame in the render queue (not bg cache). Tiny rendering cost.
- **Color:** `PALETTE.surfaceLight` or `PALETTE.white` at alpha 0.7.

---

## Implementation Order

### Pass 1: Sofa Nook
1. Draw sofa rug (irregular shape, dithered edges, fringe)
2. Draw floor lamp (glow in bg cache, body at furniture layer)
3. Draw planter divider
4. Sofa cushion tints
5. "zzz" animation sprite + wiring

### Pass 2: Collaboration Area
6. Draw collab rug (sage elliptical, cream border)
7. Relocate corkboard + add post-its
8. Replace old whiteboard position with wall art
9. Draw collab floor lamp
10. Draw large potted plant/tree
11. Add floor book prop

### Pass 3: Primary Desks
12. Fix monitor visibility
13. Add per-desk personality props (drawDeskPersonality helper)

### Pass 4: Ambient Polish
14. Furniture shadow pass (all furniture)
15. Finalize floor lamp glow pools
16. Clock hand animation

Each pass is a reviewable increment for Gemini and Codex critique.

---

## Files Touched

| File | Changes |
|------|---------|
| `client/canvas/layout.ts` | New configs (rug, lamp, planter, corkboard positions), new draw functions (drawRug, drawFloorLamp, drawFloorLampGlow, drawPlanterDivider, drawCorkboard, drawDeskPersonality, drawGroundShadow), updated PROP_POSITIONS |
| `client/canvas/renderer.ts` | Wire new drawables into bg cache and render queue, clock hand per-frame drawing |
| `client/canvas/sprites.ts` | drawSleepZzz() animation, sofa cushion tint logic |

**Estimated scope:** ~250-350 lines of new drawing code across 3 files. No architectural changes.

---

## Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Rugs look like debug overlays | Irregular shapes, dithered edges, fringe detail. Test at 2x zoom. |
| Lamp glow dominates scene | Restrained alpha (0.03-0.05). Compare with desk lamp glow as reference. |
| Props clutter the room | Each zone gets 2-3 props max. Review after each pass. |
| layout.ts grows too large | Extract helper draw functions. Keep each under 20 lines. |
| Shadow pass looks wrong at pixel scale | Test 1px shadow on one piece first before applying to all. |
| Monitor fix breaks agent positioning | Evaluate both approaches, pick best at pixel scale. Minimal position shift. |

---

## Verification

After all 4 passes:
1. Run demo simulation — all agents spawn, occupy seats, transition correctly
2. Sofa nook reads as cozy break corner with distinct floor, lamp warmth, plant boundary
3. Collab area reads as planning hub with corkboard, rug, lamp, framing plant
4. Each primary desk has a subtle personality hint visible at normal zoom
5. Idle agents on sofa show "zzz" animation
6. Floor lamp glow pools are visible but restrained
7. Furniture feels grounded (shadow pass)
8. Clock hand ticks slowly
9. No rendering artifacts, no globalAlpha leaks
10. TypeScript compiles clean (`npx tsc --noEmit`)
