# Phase 10: Hearth & Hardware

*Where the code is warm and the coffee is always brewing.*

---

## Vision

Phase 10 transforms Agent Office from a polished workspace into a **place you want to watch**. Not because it's useful (it already is), but because it feels like home.

Think: a lo-fi hip hop study room meets a Studio Ghibli workshop. The kind of space where you'd leave the tab open just for the ambience — where the soft glow of a desk lamp, the gentle rise of coffee steam, and the quiet hum of a fridge make you feel like your AI agents aren't just tools, but roommates with good taste.

**This phase is aesthetic-first.** No new operator features. No transcript inspectors. No infrastructure. Just warmth, charm, and little moments that make people smile.

---

## Design Principles

1. **Lived-in, not decorated.** The space should look like someone *actually lives here* — not like a showroom. Forgotten mugs, open books, shoes by the rug.

2. **Warmth over brightness.** Every light source should feel intentional — a desk lamp, a window, a TV glow. The room should feel like it has *atmosphere*, not just illumination.

3. **Moments, not mechanics.** Agent interactions with props should feel like tiny slice-of-life vignettes, not game mechanics. An agent making coffee isn't a "feature" — it's a *feeling*.

4. **Time passes here.** The room should change with the time of day. Morning light through the window, evening lamp warmth, late-night monitor glow. The office has a heartbeat.

5. **Details reward attention.** Small things — a wandering mug, a pet curled in a sunbeam, herbs growing on the windowsill — are discovered, not announced.

---

## Sub-Phases

### 10a: The Hearth — New Zones & Furniture

Add three new "life zones" to the room, staying within the existing 480×270 canvas. This means repurposing some underused space, not expanding.

**Kitchenette Corner** (top-left, replacing/condensing some back-wall space)
- Coffee machine — small box with red power LED, carafe detail
- Mini-fridge — cream or mint body, handle, subtle door line
- Small counter surface — dark wood, snack items on top
- Floating snack shelf — 3-4 tiny colorful boxes above the counter

**Sunbeam Window** (center back wall, above/between desks)
- Large window frame — white/cream frame, glass with slight blue tint
- Curtains — soft beige, pulled to sides, fabric folds
- Windowsill herbs — 3 tiny potted plants
- *This window becomes the anchor for the circadian lighting system*

**Reading Nook** (bottom-right area, near round table)
- Wingback armchair — deep teal or dusty burgundy
- Small side table — stacked book + steaming tea cup
- Arc floor lamp — curved pole, warm glow pool

**Cozy Detail Layer**
- TV on the wall near sofa — larger monitor style, flickering content
- Slippers/shoes by the sofa rug
- Open book face-down on shared table
- Forgotten coffee mug that appears on a random desk each hour
- Photo frames / postcards on back wall

### 10b: Little Moments — Agent-Prop Interactions

Extend the idle life system so agents don't just *stand near* POIs — they visibly *interact* with them.

**The Morning Brew** (Coffee machine)
- Agent walks to coffee machine, faces it
- 3s dwell: tiny white steam puffs rise from machine
- Agent walks away. A small mug sprite appears on the counter briefly.

**The Midnight Snack** (Fridge)
- Agent walks to fridge, faces it
- 2s dwell: fridge "opens" — white rectangular glow spills onto floor tiles
- Fridge "closes" after agent leaves

**Window Watching** (Window)
- Agent stands at window, faces north
- 5-10s long dwell — the "contemplative" moment
- Slight weight-shift animation (1px sway)

**The Deep Dive** (Bookshelf)
- Agent stands at perpendicular shelf
- 4s dwell — a tiny "book" pixel appears in hand position

**Sofa Slump** (Sofa)
- When idle on sofa for extended period, agent "leans back" — +1px Y offset
- If TV is nearby, screen flicker tints the agent's face with identity color

**Shared Meal** (Dining/snack area)
- Two idle agents near kitchen at same time — both face the counter
- Social bubble "..." appears — the break-room moment

### 10c: Circadian Glow — Time-of-Day Lighting

Sync the room's atmosphere to the user's local clock. This is the single highest-impact visual upgrade — it makes the office feel alive across the entire day.

**Implementation:** Full-screen tint overlay after bgCache, before dynamic layer.

| Time | Mood | Overlay | Alpha | Key Visual |
|------|------|---------|-------|-----------|
| 06:00-09:00 | Golden morning | `#ffb854` | 0.12 | Warm sunbeam strips from window onto floor |
| 09:00-16:00 | Bright workday | `#ffffff` | 0.03 | Clean, high-contrast, neutral |
| 16:00-19:00 | Golden hour | `#ff7043` | 0.15 | Long warm shadows, amber floor highlights |
| 19:00-22:00 | Evening studio | `#4a4e69` | 0.20 | Lamp pools become dominant, blue window tint |
| 22:00-06:00 | Late night | `#1a1a2e` | 0.35 | Monitor glow primary, server LEDs visible, cozy lamplight |

**Window behavior:**
- Morning/afternoon: bright blue-white sky visible through glass
- Evening: deep blue/purple gradient
- Night: dark, stars optional (1-2 twinkling pixels)

**Lamp behavior:**
- Existing desk lamp glows intensify in evening/night
- New arc lamp in reading nook activates at dusk
- Floor lamps glow brighter at night
- Server rack LEDs become more visible at night (already scale with activity)

### 10d: Soul Details — Environmental Storytelling

The smallest things that make the biggest emotional difference.

**The Wandering Mug**
A coffee mug sprite appears on a random desk surface each session. Changes position every ~60 minutes. Never on the same desk twice in a row. A tiny detail that implies "someone was just here."

**Pet Companion** (optional — discuss)
A tiny pixel cat (or Ghibli-style dust sprite / robot companion) that:
- Sleeps in the sunbeam from the window during morning/afternoon
- Moves to a warm lamp spot in the evening
- Curls up near the server rack at night (warm electronics)
- Doesn't block pathfinding, doesn't interact with agents
- Pure ambient life

**Seasonal Hints** (stretch)
- Rain drops on window glass (occasional, random)
- Plant growth — herbs on windowsill get slightly taller over days
- Snow on windowsill in winter months

**Sound Design** (optional, off-by-default)
- Keyboard clacking when agents type (very quiet, lo-fi)
- Soft "ding" on task completion
- Ambient coffee machine gurgle
- Toggle in settings — defaults to muted

---

## Feasibility Summary (from Codex)

| Feature | Complexity | Blocker? |
|---------|-----------|----------|
| New furniture (coffee machine, fridge, microwave, TV, snack shelf) | S each | No |
| Curtained window | M | No — higher visual bar, no arch blocker |
| Dining table with seats | M | Needs seat + collision sync |
| Circadian lighting overlay | **S** | **No — cheapest high-impact item** |
| Environmental details (mugs, books, shoes) | S | No |
| Pet companion (static positions) | S | No — if it doesn't move via pathfinding |
| Pet companion (moving) | M | Needs separate movement logic |
| Agent-prop interactions (coffee, fridge) | M | Needs per-prop visual state + idle life expansion |
| Room rearrangement for new zones | M | Sync collision/seat/POI coords |
| Canvas expansion beyond 480×270 | **L** | **Avoid in Phase 10** — too many coord dependencies |

**Codex's recommended order:**
1. Don't expand canvas — rearrange within 480×270
2. Static cozy furniture + environmental details first
3. Circadian lighting second (cheapest atmosphere win)
4. 2-3 recognizable interactions last (coffee, fridge, TV)

---

## Vibe References

- Lo-fi hip hop "study girl" stream — warm desk lamp, rain on window, cat, coffee
- Studio Ghibli workspaces — Kiki's bakery, Howl's living room, Totoro house
- Stardew Valley farmhouse — pixel warmth, seasonal changes, small cozy details
- Animal Crossing house — furniture placement, personal touches, ambient life

---

## What This Phase is NOT

- Not a layout editor (no drag-and-drop)
- Not an operator feature (no transcript inspector, no search)
- Not infrastructure (no AG-UI, no OpenTelemetry)
- Not a game engine expansion (no complex pathfinding updates)
- Not a canvas resize (stay at 480×270)

Those are Phase 11: "Inspector & Identity."

---

## Phase Names Considered

| Name | Vibe |
|------|------|
| **Hearth & Hardware** | The tech is warm here |
| **Cozy Core** | Simple, direct |
| **The Lived-In Logic** | Poetry |
| **Warm Workflow** | Catchy |
| **Homebrew Intelligence** | Playful |

**Recommended: "Hearth & Hardware"** — it captures the duality of cozy domestic warmth (hearth) and the tech workspace (hardware). The ampersand gives it personality.
