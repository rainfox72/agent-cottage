# Phase 15: The Cinematic Cottage

**Status:** Design approved
**Predecessor:** Phase 14 (The Operations Room, v0.14.0)
**Direction:** Visual atmosphere — make screenshots irresistible and the room feel alive
**Tagline:** "Screenshots win."

---

## Vision

Phase 14 added operational utility. Phase 15 swings back to visual charm before the public GitHub launch as **Agent Cottage**. The goal is to make the 480x270 canvas feel cinematic — a cozy cottage in the woods where AI agents work from home.

No new furniture. No new features. Make what exists cinematic.

**Guiding principles:**
- Every visual change serves atmosphere, not decoration
- Golden hour is the signature screenshot moment — protect it
- Agents and desk activity remain the visual foreground at all times
- Microdrama is "felt, not seen" — if you notice it consciously, it's too strong
- Restraint is the hardest part — less is more

**Constraint:** All rendering via `fillRect`. No sprite sheets. No images for characters. No sound.

---

## Competitive Context

The visual gap vs competitors isn't more furniture — it's atmosphere.

- **Pixel Agents** (4,800 stars) — clean but standardized visuals, layout editor focus
- **Bulletproof ctrl** — 30 visual themes, but theme-switching is surface-level
- **PixelHQ** — iPhone/macOS native, whiteboard/huddle focus
- **Star Office UI** — guest agents, daily notes, "office tells its own story"

**Our differentiation:** Cinematic atmosphere with a cottage identity. No one else has circadian lighting + procedural fillRect at this level of ambient life.

---

## Priority Order

```
Phase 15a — Window Theater                                [M]
  1.  Cloud bands (drifting, circadian-colored)             [S]
  2.  Forest treeline silhouette (circadian color shifts)   [S-M]
  3.  Golden-hour rim lighting on tree crowns               [S]
  4.  Night starfield + distant cottage light               [S]
  5.  Sparse daytime birds                                  [S]

Phase 15b — Desk Glow Drama                               [M]
  6.  Tool-colored desk surface light spill                 [S-M]
  7.  Typing keyboard flicker                               [S]
  8.  Agent face/chest reflection                           [S]

Phase 15c — Soft Microdrama                               [S-M]
  9.  Curtain sway                                          [S]
  10. Plant foliage sway                                    [S]
  11. Book page flip                                        [S]
  12. Enhanced coffee steam                                 [S]

Phase 15d — Night Shift Creatures (stretch goal)          [S]
  13. Fireflies outside window                              [S]
  14. Cat eye glint                                         [S]
```

---

## Phase 15a: Window Theater

### Goal

Transform the window into the strongest screenshot anchor. A cottage window looking out at a forest — not a city.

### Where it lives

`renderBackground.ts` dynamic section, drawn within the existing window frame area. Layer order: sky → clouds → landscape → details → curtains (curtains stay visually in front).

### 15a.1 — Cloud Bands

2-3 clouds (6x2 to 12x3px) drifting at 0.03-0.05 px/frame. Colors shift with circadian phase:
- Dawn: soft pink-tinged `#d8b8c0`
- Day: white-cream `#e8e4dc`
- Golden: warm amber-edged `#e8c890`
- Evening: deep purple-gray `#8070a0`
- Night: not visible (below star layer)

Each cloud has slightly different speed and vertical position. Clouds wrap when they exit the window boundary. Motion must be very slow — "time-lapse" feel, not "windy."

### 15a.2 — Forest Treeline Silhouette

Irregular top edge with 3-5 tree crown shapes. Static shape, dynamic color per circadian phase:
- Dawn: misty blue `#3a4a5a`
- Day: deep forest green `#2a5a3a`
- Golden: warm dark `#8a6a3a`
- Evening: deep blue-green `#2a3a4a`
- Night: near-black `#1a2a1a`

Positioned in the lower third of the window. Drawn as a series of `fillRect` calls forming the tree crown shapes.

### 15a.3 — Golden-Hour Rim Lighting

**This is the signature screenshot moment.** During the `golden` circadian phase:
- 1px highlight in `#ffb854` along the top edge of each tree crown
- Warm wash on the sky area above the treeline
- This detail must be preserved carefully — it's the most valuable visual in the phase

Duration: follows the `golden` phase timing (existing circadian lerp transitions apply).

### 15a.4 — Night Starfield + Distant Cottage Light

Night phase only:
- 5-8 stars (1x1px white/cream) at varying positions in the sky area above the treeline
- Each star has an independent twinkle cycle (90-180 frames), implemented as alpha oscillation between 0.2 and 0.8
- Stars appear during `evening` transition, full brightness at `night`

**Distant cottage light:** 1-2px warm glow (`#ffd27a`) positioned low in the treeline, suggesting another cottage in the distance. Steady glow, subtle — reads as cozy, not attention-grabbing. Alpha ~0.4-0.5.

### 15a.5 — Sparse Daytime Birds

Day and golden phases only:
- 1-2 bird dots (1px dark `#3a3a3a`) moving slowly across the sky area
- Very sparse — a bird appears every 300-600 frames, crosses the window in ~200 frames, then gone
- Maximum 1 bird visible at a time
- Feels like occasional life, not constant animation

### Implementation Notes

**Existing `drawWindowSky()` in `cozy.ts`** already draws sky fill, glass shine, and night stars. The window theater content (clouds, treeline, details) must be drawn AFTER the sky fill but BEFORE the glass shine. The existing night stars in `drawWindowSky()` must be REMOVED to avoid duplication with the new 15a.4 starfield.

**Refactoring requirement:** The current `drawWindowSky()` in `cozy.ts` draws sky fill, glass shine, and existing night stars in one monolithic function. Phase 15 must split this into `drawWindowSkyFill()` (sky color only) and `drawWindowGlassShine()` (shine + cross bars), with the theater layers (clouds, treeline, details) drawn between them. The existing night stars in `drawWindowSky()` must be removed — they are replaced by the new 15a.4 starfield.

**CircadianState extension:** The `CircadianState` must be extended with a `transitionProgress: number` field (0.0 = start of phase, 1.0 = fully transitioned) so theater layers can fade in/out smoothly during phase transitions.

**Window dimensions:** `{ x: 140, y: 8, w: 52, h: 28 }` with cross bars at ~y:21. Cloud and treeline sizes should be tuned visually during implementation — the spec values are starting points.

### Non-Regression Rules

- Window theater is atmospheric background — never competes with agents or desk activity
- If it pulls attention on first glance, tone it down
- All rendering stays within the existing window frame boundaries
- Curtains remain visually in front (window content drawn before curtains)
- Total budget: < 35 rects/frame for entire window theater

---

## Phase 15b: Desk Glow Drama

### Goal

Monitor light spills onto desk surfaces. You can tell who's doing what just from the light, without reading UI.

### Where it lives

- Desk spill: enqueued as a background drawable via `enqueueBackgroundDrawables()` in `renderBackground.ts`, at the same layer as monitor content. Drawn after monitor glow, before agent sprites in the Y-sorted drawable queue.
- Face reflection: `renderAgents.ts` after agent sprite drawing

### 15b.6 — Tool-Colored Desk Surface Light Spill

Each active primary agent's desk gets a soft rectangular glow (12x5px) on the desk surface below the monitor. Color follows tool activity via existing `extractToolHint()`:

| Tool activity | Spill color | Hex |
|--------------|-------------|-----|
| Read/Grep/Glob | Blue | `#639bff` |
| Write/Edit/Bash | Green | `#34d399` |
| Waiting/Notification | Amber | `#d89040` |
| Blocked | Red | `#f43f5e` |
| Idle | No spill | — |

Alpha: 0.06-0.08. Blocked red should be the rarest and strongest signal — preserve its meaning.

**Color derivation:** Use `agent.status` for waiting/blocked colors (these statuses are on `AgentState`, not returned by `extractToolHint()`). Use `extractToolHint()` from `spriteStatus.ts` for read/write distinction (it returns `'read' | 'write' | 'active' | null`). Fallback chain: `status === 'blocked'` → red, `status === 'waiting'` → amber, `extractToolHint() === 'read'` → blue, `extractToolHint() === 'write'` → green, `extractToolHint() === 'active'` (Codex/Gemini generic) → agent identity color at reduced alpha (0.04) as a faint working indicator, else → no spill.

**Restraint:** Spill stays at 12x5px. Don't make it wider or softer — desks must not glow more than the agents themselves.

### 15b.7 — Typing Keyboard Flicker

When agent status is `typing`, desk spill alpha oscillates between 0.04 and 0.08 on a 6-8 frame cycle. Reads as "active keystrokes" — keyboard life, not an alarm.

### 15b.8 — Agent Face/Chest Reflection

2x1px highlight on the agent's chest area in the monitor's tool color, at alpha 0.05. Drawn in `renderAgents.ts` after the agent sprite.

Very faint — a reward-for-looking detail, not a second status effect. Should not read as a separate visual element.

**Insertion point:** Added as a separate `fillRect` call after the `drawAgent()` call in `renderAgents.ts` `enqueuePrimaryAgents()`, using the agent's render position.

### Non-Regression Rules

- Desk glow is secondary to monitor content and agent readability
- If glow starts dominating the workstation visually, dial it back
- Blocked red is the strongest signal — use sparingly, preserve meaning
- Budget: 3 agents x ~3 rects each = ~9 rects/frame

---

## Phase 15c: Soft Microdrama

### Goal

The room "breathes." Nothing big, everything alive. Subconscious-level animation.

### Where it lives

- Curtains/plants: `renderBackground.ts` dynamic section (moved from bgCache for these specific elements)
- Book flip: `renderBackground.ts` dynamic section
- Steam: `renderBackground.ts` (coffee steam is currently in the dynamic background pass, not renderEffects.ts)

### 15c.9 — Curtain Sway

Window curtains shift ±1px horizontally on a slow sine cycle (~180 frames period, ~6 seconds). Each curtain has a different phase offset so they never move in sync.

Drawn in dynamic pass (not bgCache). **Implementation requirement:** `drawWindowCurtains()` is currently called inside `ensureBgCache()` in `renderBackground.ts`. It must be REMOVED from bgCache and re-drawn in the dynamic pass to enable sway. Same for window herbs (`drawWindowHerbs()`) for plant sway (15c.10). Failing to remove from bgCache will cause double-drawing artifacts (static + dynamic).

### 15c.10 — Plant Foliage Sway

**Windowsill herb pots only** (drawn procedurally in `drawWindowHerbs()` in `cozy.ts`). The hanging plant is a PNG prop baked in bgCache and is NOT included in the sway — moving a PNG would require either re-rendering it per frame or a more complex offset approach. Keep scope tight: herbs sway, hanging plant stays static.

Herb pots get 1px vertical bob on a slow sine (~200-240 frames, different per pot). Only the top foliage portion shifts — the pot stays fixed.

These herb pots move from bgCache to dynamic drawing. The visual logic of fixed pot + moving foliage is important for believability.

### 15c.11 — Book Page Flip

Open book on shared table gets an occasional 1px color shift on its top edge: `#e0e0d8` → `#d0d0c8` and back. Triggers every 240-420 frames randomly (not on a fixed loop).

The open book is a PNG prop baked in bgCache. The page flip is implemented as a small overlay rect (3x2px) drawn on top of the book in the dynamic pass — the book itself stays in bgCache.

Randomized timing is important — it should feel like a small surprise, not a repeating cycle.

### 15c.12 — Enhanced Coffee Steam

Current: 3 particles, basic drift. Upgrade to 2-stage puff:
- Stage 1: spawn at alpha 0.4, rise 1-2px
- Stage 2: continue rising, fade to alpha 0.08, slight horizontal wobble (±1px)
- Total drift: 3-4px vertical before disappearing

Still capped at 3 concurrent particles. Wider drift path adds organic movement.

### Non-Regression Rules

- **These are "felt, not seen"** — if you notice them consciously, they're too strong
- No sway exceeds 1px in any direction
- No movement cycle faster than 150 frames (~5 seconds at 30fps)
- Micro-motions never compete with agents, desk glow, or window theater
- If they draw attention on first glance, tone them down
- Budget: ~8-12 additional rects/frame across all microdrama

---

## Phase 15d: Night Shift Creatures (Stretch Goal)

### Goal

A small night-only reward for watching. Lowest priority — cut first if scope gets tight.

### Where it lives

Fireflies: enqueued as background drawables in `enqueueBackgroundDrawables()` within the window area, drawn at window layer depth (behind curtains, behind agents). Cat eye glint: drawn in `renderAgents.ts` or `renderOverlays.ts` at the cat's render position, NOT in `renderEffects.ts`. Only active during `evening` and `night` circadian phases.

### 15d.13 — Fireflies Outside Window

2-3 warm yellow dots (`#f6d28a`, 1x1px) visible through the window glass, outside the room. Slow figure-8 drift path (radius 3-5px). Alpha pulse 0.2-0.6 on independent cycles.

**Fireflies are outside-only.** This boundary is important — they are seen through the window, not flying in the room. Feels like a summer evening outside the cottage.

Only active at `evening` and `night` phases.

### 15d.14 — Cat Eye Glint

When the cat is in its night position (near server rack or arc lamp): occasional eye glint of 2x1px `#f2e6a2` at alpha 0.5. Appears for 10-15 frames, triggers randomly every 300-600 frames.

**Keep this rare.** It should feel like a small surprise — "the cat noticed something" — not a repeating effect you start expecting.

### Non-Regression Rules

- Night creatures are below window theater, desk glow, and agents in visual hierarchy
- Never become a stronger visual anchor than the three main pillars
- If Phase 15 scope gets tight, this entire section is cut first
- Budget: 3-5 rects/frame max, night phases only

---

## Architecture Notes

### Modified Files

| File | Change |
|------|--------|
| `client/canvas/renderBackground.ts` | Window theater (clouds, treeline, stars, birds), desk glow spill, curtain/plant sway, book flip |
| `client/canvas/renderAgents.ts` | Agent face/chest reflection, cat eye glint (at cat render position) |
| `client/canvas/renderEffects.ts` | Enhanced coffee steam |
| `client/canvas/circadian.ts` | Extend `CircadianState` to expose `transitionProgress: number` (0-1 lerp factor within current phase transition) for smooth star appearance and golden-hour rim timing. Export phase info for window theater color lookups. |
| `client/canvas/pet.ts` | Cat eye glint state (night position detection) |

### No New Files Expected

All changes are additions to existing rendering functions. No new modules needed.

### Non-Regression Requirements

- All existing 186 tests continue passing
- 0 type errors
- "All clear" state looks identical to v0.14.0 except for the new atmospheric elements
- Phase 14 attention indicators continue working unchanged
- bgCache is NOT invalidated by any Phase 15 change (swaying elements move to dynamic pass)
- No ambient VFX interferes with click hit-testing
- Demo mode continues working

---

## Testing Plan

### Visual Verification (manual — all Phase 15 is visual)

**Window Theater:**
- Dawn: misty treeline, pink-tinged clouds
- Day: green forest, cream clouds drifting slowly, occasional bird
- Golden: **signature moment** — amber rim on tree crowns, warm sky wash
- Evening: darkening treeline, first stars appearing
- Night: starfield twinkling, distant cottage light glowing, dark silhouette

**Desk Glow:**
- Agent reading → blue desk spill
- Agent writing → green desk spill
- Agent blocked → red desk spill (strongest)
- Agent idle → no spill
- Typing → spill pulses subtly
- Face reflection barely visible unless you look for it

**Soft Microdrama:**
- Curtains sway slowly, out of sync
- Plant foliage bobs, pots stay fixed
- Book page flips occasionally (random, not looped)
- Coffee steam puffs in 2 stages with wider drift

**Night Creatures (if implemented):**
- Fireflies visible through window only — not in room
- Cat eye glint rare and surprising

### Performance Verification
- Frame rate stays at 30fps (check animation.ts clock)
- No visible jank during circadian transitions
- Total drawable count increase ~55 rects/frame estimate across all features (35 window + 9 desk glow + 12 microdrama; night creatures add 3-5 only at night) — not a hard guarantee, tune during implementation

---

## What Phase 15 Is NOT

| Feature | Why excluded |
|---------|-------------|
| New furniture | We have enough — make it cinematic, not cluttered |
| Sound effects | Deferred |
| Weather (rain/snow) | Too complex, doesn't match cottage calm |
| Walk-by physics | Scope creep, tangential to atmosphere |
| Deep work spotlight dimming | Competes with desk glow as primary signal |
| Agent personality emotes | Phase 12 already has emote system |
| Layout changes | Room layout is locked |

---

## Design Provenance

Developed through multi-agent brainstorming (Gemini art direction + Codex engineering analysis):
- Both agents independently recommended: "don't add furniture, make what exists cinematic"
- Window theater was both agents' #1 pick
- Desk glow was both agents' #2 pick
- Cottage exterior (forest, not city) was user direction after project rename to Agent Cottage
- Night creatures scoped to restrained stretch goal per user preference
- Name changed from Agent Office → Agent Cottage ("WFH — Watch your AI agents work from home")
