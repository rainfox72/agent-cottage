# Phase 4: Warmth & Polish

## Goal

Shift Agent Office from "good charming pixel workspace" to "polished, intentional, warm, cozy AI home workspace."

This phase focuses on **emotional tone** — transforming the cool-blue cyber-office into a warm creative studio with evening-study atmosphere, while preserving tech identity through cool monitor glows and agent-colored accents. No new features; only visual, atmospheric, and interaction quality improvements.

## Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Palette direction | Warm-Cool Duality (~50/50) | Warm room surfaces + cool tech glow as contrast |
| Claude identity color | Wine/Burgundy (#8c2848 primary) | Best hue separation from Codex/Gemini, warm but distinct |
| Room framing | Expand to fill canvas (~96%) | Removes diorama-in-void effect |
| Ambient life scope | Light layer (lamp glow + monitor flicker) | High leverage without scope creep |
| Implementation order | Palette-first | Emotional tone change leads; spatial and material changes build on it |

## Current State Analysis

### What works (Phase 3 result)
- Room reads as bounded workspace with wall depth, props, and environmental context
- Workstations have wider desks, monitors, chairs, and desk accessories
- Depth stagger (Claude/Codex row 1, Gemini row 2) creates spatial composition
- Identity colors are distinct across sprites, monitors, and labels
- PNG asset pipeline and static bg cache architecture are solid

### Key weaknesses (ranked by impact)
1. **Cool blue monoculture** — every surface is blue-purple. Reads as "cyberpunk server room," not "home workspace"
2. **Room floats in void** — dark border (50px left, 30px right) creates diorama effect
3. **Flat material hierarchy** — walls, floor, and furniture are all similar blue-grey values
4. **Labels over-compete** — name labels at 0.7 opacity add permanent visual noise
5. **No warm light source** — no desk lamp or ambient warmth to balance cool monitor glows

## Design Specification

### Step 0: Palette Shift

The defining change of Phase 4. Update all room surface colors from cool blue to warm-neutral tones.

**PALETTE token mapping:**

| Token | Current | Proposed | Description |
|-------|---------|----------|-------------|
| void | #1a1c2c | #16130f | Cool black → warm black |
| floorDark | #202040 | #24201a | Blue → warm brown |
| floorLight | #262650 | #2e2820 | Blue → warm brown |
| wallBase | #29366f | #3a3028 | Blue → warm clay |
| wallAlt | #283460 | #342c22 | Blue → warm clay alt |
| wallTop | #3b5dc9 | #5a4a38 | Bright blue → warm trim |
| wallDark | #1e2d5a | #1e1810 | Blue → dark wood edge |
| surfaceDark | #1a1a2e | #1e1812 | Blue → dark wood |
| surface | #24243e | #3a2e20 | Blue → wood mid |
| surfaceLight | #333355 | #5a4830 | Blue → warm wood light |
| monitorGlow | #639bff | #639bff | **Unchanged** — cool tech accent |
| skin | #d2a07c | #d2a07c | **Unchanged** |

**New tokens:**

| Token | Value | Purpose |
|-------|-------|---------|
| lampGlow | #d89040 | Warm desk lamp light source (shifted orange to separate from Gemini gold) |
| lampSoft | #b87028 | Lamp ambient/halo |

**Claude identity color shift:**

| Token | Current | Proposed |
|-------|---------|----------|
| body | #5b52d4 | #6a2040 |
| bodyLight | #7c6ff7 | #8c2848 |
| screen | #a59bff | #b85070 |
| accent | #c4beff | #d88898 |
| shadow | #3a3490 | #5c1a30 |

**Claude color constraint:** Must maintain hue separation from:
- `redAlert` (#f43f5e) — Claude is burgundy-rose, not pure red
- `lampGlow` (#d89040) — different hue entirely (warm yellow vs wine)
- Wood surfaces (#3a2e20 range) — Claude is more saturated and pinker
- Highlight end should lean slightly lighter and rosier so sprite pops against warm backgrounds

Codex (green) and Gemini (gold) identity colors are **unchanged**.

**Hardcoded color audit:** Grep for all hardcoded hex values beyond `PALETTE` and `IDENTITY_COLORS`. Known instances that need updating:
- `layout.ts` line ~313: pen tip `#7c6ff7` → use Claude's new accent or a neutral color
- `layout.ts` line ~427: whiteboard text `#5b52d4` → neutral marker color (not tied to Claude)
- `layout.ts` lines using `#3b5dc9` directly instead of `PALETTE.wallTop` → use the token
- `layout.ts`: cable run colors hardcoded to old blue tones → use `PALETTE.void` or a warm-neutral variant (e.g., `#201a14`)
- `layout.ts`: desk accessory colors (pen holder, coffee mug, notepad) — any old blue-tinted values → warm-neutral equivalents
- `layout.ts`: whiteboard content area and water cooler colors — any remaining blue tints → neutral or warm-neutral
- `layout.ts`: vignette gradient colors baked to old void tone → use `PALETTE.void` for consistency
- `sprites.ts`: Claude `IDENTITY_COLORS` — update body/bodyLight/screen/accent/shadow to match the Claude identity color shift table above
- `styles.css`: `--status-typing: #7c6ff7` → should NOT match Claude primary; use a neutral cool-blue status color (e.g., `#38bdf8` which is already `--status-reading`, or a distinct `#6888cc`)
- `styles.css`: `--status-idle` and `--task-pending` — verify these don't use old Claude blue values
- `styles.css`: hardcoded RGBA values (lines ~263, ~383, ~446, ~650, ~652) — audit and shift any blue-tinted RGBA to warm-neutral equivalents

**CSS variable updates** (styles.css `:root`):

| Variable | Current | Proposed |
|----------|---------|----------|
| --bg-deep | #080810 | #0a0806 |
| --bg-panel | #0c0c1a | #100e0a |
| --bg-surface | #12122a | #181410 |
| --bg-elevated | #1a1a3a | #201c16 |
| --bg-hover | #22224a | #2a2620 |
| --border-dim | #1e1e3e | #2a2418 |
| --border-glow | #2a2a5a | #3a3428 |
| --text-primary | #d0d0e8 | #d8d0c8 |
| --text-secondary | #8888aa | #a09888 |
| --text-muted | #555577 | #605848 |
| --claude-primary | #7c6ff7 | #8c2848 |
| --claude-glow | #9d93ff | #b85070 |
| --claude-dim | #4a4090 | #5c1a30 |
| --claude-bg | rgba(124,111,247,0.08) | rgba(140,40,72,0.08) |

### Step 1: Room Expansion

Expand the room to fill ~96% of the 480×270 scene canvas. Target minimal void margins.

**Updated ROOM bounds:**

| Property | Current | Proposed | Note |
|----------|---------|----------|------|
| floorX | 50 | 10 | Push left |
| floorY | 50 | 46 | Below back wall |
| floorW | 400 | 464 | Near-full width |
| floorH | 210 | 220 | Taller |
| backWallX | 50 | 10 | Match floor |
| backWallY | 10 | 4 | Near scene top |
| backWallW | 400 | 464 | Match floor |
| backWallH | 40 | 42 | Slightly taller |
| leftWallX | 50 | 10 | Match floor |
| leftWallY | 10 | 4 | Match wall top |
| leftWallW | 16 | 16 | Unchanged |
| leftWallH | 250 | 262 | Extend to near bottom |

**Top margin flexibility constraint:** The values above are targets. Allow 8–12px top margin during implementation. If the back wall and decor feel cramped at Y=4, adjust to Y=6 or Y=8. The goal is ~96% fill, not a specific pixel value.

**Workstation repositioning:** Spread workstations into the wider floor. Approximate new positions (tune during implementation):
- Claude: deskX ~90 (left zone)
- Codex: deskX ~320 (right zone)
- Gemini: deskX ~200 (center, row 2)

**Prop repositioning:** All PROP_POSITIONS need adjustment to fit the expanded room. Back-wall props shift leftward. Break-area props shift to fill the wider floor. Server rack stays in back-right corner.

**Repositioning checklist (Codex R1):** The following items need manual coordinate updates during Step 1:
- All entries in `PROP_POSITIONS` — especially `hangingPlant` (currently x:54) which will float off-wall if leftWallX moves to 10
- All entries in `WORKSTATIONS` — deskX, deskY values spread into wider floor
- Sub-agent offset positions — verify visual spacing after wider desk layout; may need tweaking
- Cable run start/end coordinates — verify they still connect to the correct desk positions

### Step 2: Warm Materials

Shift furniture from blue-grey to warm wood surfaces. The palette tokens from Step 0 handle most of this automatically, but specific adjustments:

- **Desk top surface:** Uses `surface` (#3a2e20) — reads as warm wood
- **Desk front panel:** Uses `surfaceDark` (#1e1812) — darker wood
- **Desk legs:** #14100a — very dark wood
- **Chair frame:** Warm wood tone (#1e1812) instead of blue-grey. Identity-tinted seat back stays.
- **Whiteboard frame:** Shift from `surfaceLight` (#333355→#5a4830) — warm wood frame. Content area stays light.
- **Server rack:** Keep current dark cool tones (#12122a, #1a1a36) — it's tech hardware, not furniture. The contrast with the warm room reinforces the duality.

### Step 3: Desk Lamp

New procedural prop per workstation — a small desk lamp with warm glow.

**Lamp drawing (static, in bg cache):**
- Lamp base: 4×2px warm metal (#5a4830)
- Lamp arm: 1×4px angled (#5a4830)
- Lamp shade: 6×3px (#b87028)
- Light source: 2×1px bright (#d89040)

**Lamp glow (static, in bg cache):**
- 2–3 concentric rects centered on lamp, decreasing alpha (0.06 → 0.03 → 0.01)
- Color: lampGlow (#d89040) at low opacity
- Radius: ~16px around lamp position
- Creates a warm pool of light per workstation

**Varied emphasis constraint:** Not all three lamps should look identical.
- One station gets a stronger, more prominent lamp (e.g., Claude — the orchestrator's station)
- One station relies more on ambient room warmth plus its monitor glow (e.g., Codex)
- Third station gets a moderate lamp (e.g., Gemini)
- Variation through: lamp size, glow radius, glow alpha. Not through absence — every station has some warm light support.

**Lamp position:** On desk surface, opposite side from monitor. E.g., monitor at deskX+18, lamp at deskX+40.

**Implementation note (Codex R1):** Lamps are fully procedural (no PNG assets). No changes to `preloadAssets()` needed. Lamp params (size, glow radius, glow alpha per station) should be static constants in layout.ts, not WorkstationConfig fields — they don't change at runtime.

### Step 4: Monitor Flicker

Move monitor screen rendering from bg cache to dynamic draw queue. Add subtle per-frame alpha variation to screen content lines.

**Implementation:**
- Extract monitor screen content drawing (the 4 horizontal lines inside the monitor frame) from `drawDeskMonitor()` in bg cache
- Draw only the monitor frame + stand in bg cache
- Draw screen content as a dynamic drawable at `LAYER.DEFAULT`, with alpha variation:
  ```
  globalAlpha = 0.4 + Math.sin((animFrame + agentOffset) * 0.08) * 0.03
  ```

**Restraint constraints:**
- Slow cycle: multiply frame by 0.08 (not 0.5+)
- Low amplitude: ±0.03 (barely perceptible)
- Desynchronized: each monitor gets a different phase offset via `hashStr(agentId)` — they should NOT pulse in unison
- Vary flicker speed slightly per agent (e.g., 0.07 / 0.08 / 0.09) so monitors never sync over long periods (per Gemini R1)
- The effect should feel like a screen gently refreshing, not a strobe
- **Performance note (Codex R1):** Moving monitor content to dynamic queue adds ~3 drawables total (one per monitor). Negligible performance impact. Group all screen content lines per monitor into a single draw call rather than 4 separate ones.

### Step 5: Label & Interaction Polish

**Label opacity:**
- Default: 0.7 → 0.5
- Hover/selected: 1.0 (unchanged)

**Label behavior tuning:**
- Hide name label entirely when speech bubble is active (bubble already conveys identity via color)
- Role badge: only on hover or selection (unchanged from Phase 3)
- Reduce default label font size by ~15% to make labels quieter without changing their style

**Selection glow:**
- Use agent identity color at low alpha — NOT generic warm glow
- Claude selection = burgundy glow, Codex = green glow, Gemini = gold glow
- Must read as "selection" immediately, distinct from lamp glow and alert colors
- Slightly larger radius than current for better visibility against warm floor

**CSS panel warm shift:** All panel CSS variables updated in Step 0 (see table above). This makes the right-side panels (Agent Detail, Tasks, Event Log) feel cohesive with the warm canvas.

## Design Constraints

### Material Separation
The warm shift affects walls, floor, furniture, Claude's color, selection glow, and UI panels simultaneously. To prevent the scene from becoming "all brown," maintain these separation rules:

| Surface pair | Minimum brightness step | Hue separation |
|-------------|------------------------|----------------|
| Floor ↔ Wall | ≥10 brightness values | Floor = desaturated brown, wall = redder clay/earth. Hue shift is as important as value shift to prevent "all brown" (per Gemini R1). |
| Floor ↔ Furniture | ≥15 brightness values | Furniture lighter and more amber than floor |
| Furniture ↔ Agent sprites | Agents are saturated colors; furniture is desaturated wood | Always distinct |
| Agent sprites ↔ UI states | Identity colors vs status colors — pre-existing separation | Maintain |
| Monitor glow ↔ Room surfaces | Cool blue vs warm brown — complementary contrast | Always distinct |
| Lamp glow ↔ Claude color | Yellow-warm vs burgundy-rose — different hue | Always distinct |

### Rendering Architecture
- Static elements (walls, floor, desk surfaces, lamp glow, lamp body, cable runs, PNG props) stay in `ensureBgCache()`
- Dynamic elements (agents, chairs, speech bubbles, parent-child links, server LEDs, **monitor screen content**) go in the render queue
- Monitor frame stays in bg cache; only screen content moves to dynamic queue
- All dynamic drawables use `LAYER.*` constants

## Scope

### In scope
- Palette warm shift (room surfaces + Claude identity + CSS panels)
- Room expansion to ~96% canvas fill
- Warm wood furniture materials
- Desk lamp with warm glow (varied per station)
- Monitor screen flicker (subtle, desynchronized)
- Label opacity + behavior refinement
- Selection glow warmth
- Workstation and prop repositioning

### Out of scope (later phases)
- Particle effects (dust motes, light particles)
- Plant sway animation
- Clock ticking
- Shadow animation
- Window/exterior elements
- New PNG asset imports
- Sound design
- Additional furniture types

## Review Process

### Gemini design review loop
After Step 0 (palette) is drafted:
1. Send palette + screenshot to Gemini for art direction critique
2. Ask for concrete feedback on warmth balance, readability, material separation
3. Revise if needed, re-send
4. Continue until visual direction is solid

### Codex plan review loop
After Gemini review stabilizes:
1. Send full plan to Codex for implementation feasibility review
2. Ask about: rendering performance, bg cache invalidation, CSS variable scoping, WorkstationConfig changes
3. Revise if needed

### Code review during implementation
- Codex review after Steps 0–1 (palette + room expansion)
- Codex review after Steps 2–3 (materials + lamp)
- Final Codex review after Step 5

## Risks

| Risk | Mitigation |
|------|-----------|
| Warm palette too muddy/samey | Material separation constraints above; Gemini review |
| Claude burgundy blends with redAlert | Explicit hue constraint; burgundy-rose not pure red |
| Room expansion breaks prop/workstation positioning | Reposition all in Step 1; verify with screenshot |
| Monitor flicker too distracting | Strict restraint constraints; can be disabled via constant |
| Palette change requires CSS + canvas sync | Step 0 updates both atomically |
| Cable runs invisible on warm floor | Cable runs use void color; verify visibility after palette shift. May need to lighten to #201a14 or add subtle alpha overlay |
| Claude shadow vs redAlert confusion at pixel scale | Test at native 480×270 resolution; ensure shadow (#5c1a30) reads as wine, not red |
