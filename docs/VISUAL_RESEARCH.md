# Visual Research Report: Characters, Furniture, Effects & Interactions

> **Date:** 2026-03-16
> **Researchers:** Gemini (art direction), Codex (engineering), Claude (3 sub-agents: sprites, environment, VFX)
> **Focus:** How to make Agent Office visually stunning — better characters, richer furniture, more atmospheric effects, more believable interactions

---

## Executive Summary

Agent Office's visual foundation is solid (warm palette, circadian lighting, cozy furniture). The biggest gap vs competitors is **character quality** — our 16×20px procedural sprites are functional but lack personality compared to pixel-agents' 6-palette Metro City characters with directional animations.

**Top 5 visual upgrades by impact-to-effort ratio:**

| Priority | Upgrade | Impact | Effort | Source |
|----------|---------|--------|--------|--------|
| 1 | **Ambient dust motes + sunbeam particles** | Very High | S | VFX agent |
| 2 | **Monitor scanlines + dynamic glow at night** | High | S | Gemini + Environment agent |
| 3 | **Agent identity accessories** (halo, visor, scarf) | High | S-M | Gemini |
| 4 | **6-frame idle breathing** with head lag | High | M | All agents |
| 5 | **Emote icons** (3×3px) replacing text bubbles | High | S | VFX agent |

---

## 1. Agent Character Design

### Current State
- 16×20px procedural sprites drawn with `fillRect`
- Identity via color only (Claude purple, Codex green, Gemini gold)
- 2-frame walk bob (±1px vertical)
- No directional sprites (N/S only, "crab walk" for E/W)
- No idle variations, no typing animation detail

### Competitor Benchmark: pixel-agents
- JIK-A-4 Metro City character pack
- **6 palette variants** with hue-shift colorization
- **3 directions** (down, up, right — left is mirrored)
- **3 animation states** (idle, walk, type/read)
- Hex-array sprite data (not traditional sprite sheets)
- 16×16 tile grid, characters fit within ~16×20px

### Recommended Upgrades

**Proportions:**
- Increase height to **24px** (current ~20px) for chibi 2-heads-tall ratio
- Head: 8×8px, Body: 8×12px, Legs: 8×4px
- Eyes: 2×1px high contrast against skin

**Identity Accessories (Gemini recommendation):**
| Agent | Accessory | Pixels | Color |
|-------|-----------|--------|-------|
| Claude | Floating halo ring / glass dome | 3-4px above head | `#d0a0f0` semi-transparent |
| Codex | Heavy visor with scanning line | 4px wide across eyes | `#34d399` with 1px sweep |
| Gemini | Translucent energy scarf | 3px trailing behind | `#ffd060` with alpha fade |

**Animation Frame Counts:**
| Action | Current | Target | Technique |
|--------|---------|--------|-----------|
| Idle breathing | 2 frames | **6 frames** | Body 1px squash at frame 3, head lags at frame 4 |
| Walking | 2-frame bob | **4 frames** | Contact-passing-contact-passing cycle |
| Typing | Static | **4 frames** | 1px "hand" pixels alternating at desk edge |
| Reading | Static | **2 frames** | Slight head tilt (1px) every 60 frames |
| Drinking | None | **3 frames** | Cup raise from desk to face, return |

**Selective Outlining:**
- Replace black outline with darker identity color
- Claude shadow: `#603878`, Codex: `#0d6b40`, Gemini: `#906810`

**Upgrade Path (Codex recommendation):**
1. Sprite-sheet body base (keep procedural furniture)
2. Per-agent animation state controller
3. East/west facings (horizontal flip minimum)
4. Handheld/context prop overlays
5. Layered paper-doll system for scalability

---

## 2. Furniture & Environment Quality

### Current State
- Procedural `fillRect`-based furniture (solid, functional)
- Basic shadows (`drawGroundShadow`)
- Flat surfaces without texture
- Some ambient details (coffee machine, fridge, herbs)

### What Makes Great Pixel Rooms Stand Out

**Material Textures:**
| Material | Current | Improvement | Technique |
|----------|---------|-------------|-----------|
| Wood | Flat 2-tone brown | **Grain dithering** | 1px streaks of `#5a4228` on `#7a5c38` + 2×2 "knot" cluster |
| Metal | Flat dark | **High contrast specular** | Sharp bright pixel next to very dark (skip mid-tone) |
| Glass | Flat with alpha | **Diagonal reflection** | 1px white line at 45° from top-left, `alpha: 0.3` |
| Fabric | Flat fill | **Checkerboard dithering** | 2×2 alternating between highlight and shadow colors |

**Ambient Occlusion (1px darkening at junctions):**
- Where furniture meets floor: `rgba(0,0,0,0.15)` — 1px line
- Where furniture meets wall: darker pixel at corner
- Chair legs touching floor: tighter shadow at contact point

**Rim Lighting:**
- 1px top-left highlight on all wood objects (`#987448`)
- At night, rim intensity inversely scales with ambient (stronger rims in darkness)

**Monitor Improvements:**
- **Scanlines**: 1px horizontal lines at 2px intervals, `alpha: 0.1`
- **Screen reflection on agent face**: Faint identity-color tint on front-facing sprite pixels when near monitor
- **Monitor sparkline**: Tiny 16×4px activity graph inside monitor screen showing event frequency

---

## 3. Visual Effects & Atmosphere

### Quick Wins (< 50 lines each)

**1. Ambient Dust Motes**
3-4 always-active 1px particles drifting slowly across the scene.
- Color: white/light-amber, `alpha: 0.08-0.12`
- Speed: 1px per ~30 frames
- In sunbeams: use beam color at `alpha: 0.15-0.25` with sine-wave drift
- Zero performance concern — well within particle budget

**2. Shimmer on Working Agents**
1px bright column that sweeps across sprite bounds using `globalCompositeOperation = 'lighter'`.
- Speed: one sweep every 20 frames
- Communicates "active processing" far better than a static pose
- ~15 lines in the agent drawable

**3. Raise MAX_CONCURRENT_EFFECTS to 8**
Current cap of 3 is extremely conservative. Canvas 2D handles 200-500 active 1px particles easily at 30fps.

**4. Marching Ants on Parent Links**
Animate `lineDashOffset` in `drawParentLink`:
```typescript
ctx.lineDashOffset = -(animFrame * 0.5);
```
2-line change. Shows active data flow direction.

### Medium Effort (100-200 lines)

**5. Confetti on Workflow Completion**
15 particles in 3-4 identity colors with gravity (`vy += 0.15/frame`) and horizontal scatter.

**6. Screen Shake on Error**
```typescript
ctx.save();
ctx.translate(shakeX, shakeY); // 1-2px, decaying over 200ms
// ... entire render pass ...
ctx.restore();
```

**7. Rain on Window**
3-5 single-pixel drops sliding down the window pane.
- 1px bright blue-white, moves down 1px every 3-5 frames
- 1px darker trail pixel above
- "Splash" at bottom: 1px horizontal spread for 2 frames

**8. Emote Icon System**
Replace text in speech bubbles with 3×3px or 5×5px pixel icons:
- `!` = blocked/error (red)
- `?` = waiting (amber)
- `...` = thinking (gray)
- `✓` = done (green)
- `⚡` = fast execution (cyan)
- `🔧` = tool use (brown)

### Larger Features (300+ lines)

**9. Per-Light-Source Glow Pass**
Draw all light sources (desk lamps, monitors, floor lamps, TV) as separate `globalCompositeOperation = 'screen'` composite with alpha 0.03-0.06.

**10. Pixel Bloom/Glow**
Draw bright elements at 2x size with `alpha: 0.05-0.1` using `'lighter'` composite operation.

---

## 4. Interaction Visual Feedback

### Tool-Specific Visualization
| Tool | Visual | Duration |
|------|--------|----------|
| Read/Grep | Blue scanner line sweeping across monitor | While active |
| Write/Edit | Syntax-colored pixels scrolling on monitor (green/purple/blue) | While active |
| Bash | Terminal prompt blinking on monitor | While active |
| Search | Magnifying glass pulsing in speech bubble | While active |

### Agent-Prop Interactions (Enhanced)
| Interaction | Animation | Frames |
|-------------|-----------|--------|
| Making coffee | Cup raise from counter, steam particles | 3 frames + particles |
| Opening fridge | Door sprite offset, white light spill | 4 frames |
| Drinking coffee | Cup from desk to face, sip, return | 3 frames |
| Playing game | Controller prop with alternating thumb pixels | 2-frame loop |
| Reading book | Slight head tilt, held-paper prop | 2 frames |
| Typing | 1px "hand" pixels alternating at keyboard | 4 frames |

### Agent-to-Agent Interactions
- **Turn-taking speech bubbles**: Alternate which agent has the "active" bubble
- **Gaze/facing shifts**: Agents face each other during conversations
- **Shared conversation halo**: Subtle glow around conversing pair
- **Handoff comet tail**: 3-4 fading copies behind the lead pixel in handoff arc

---

## 5. Atmosphere — "Good to Great" Checklist

### What We Have ✓
- [x] Plants (multiple, varied sizes)
- [x] Warm lighting (desk/floor/arc lamps)
- [x] Scattered clutter (papers, books, shoes)
- [x] Hot beverage (wandering mug)
- [x] Window with circadian sky
- [x] Pixel cat
- [x] Circadian lighting (5 phases)

### What Would Make It Great
- [ ] **Dust motes in sunbeams** (3-4 floating pixels)
- [ ] **Monitor glow scaling at night** (brighter, wider radius)
- [ ] **Cushion dithering on sofa** (checkerboard fabric texture)
- [ ] **AO darkening at furniture junctions** (1px darker pixels)
- [ ] **Wandering mug steam** (extend coffee machine pattern)
- [ ] **Rain on window** (optional weather state)
- [ ] **Curtain sway** (1px horizontal shift every ~120 frames)
- [ ] **Plant leaf micro-movement** (1px on leaf tip, very slow)
- [ ] **Wood grain knots** on desk surfaces
- [ ] **Specular highlights** on metal surfaces (1px bright)
- [ ] **Agent typing hands** (alternating 1px white pixels at desk edge)
- [ ] **Cat occasional stretch** (2-frame animation)

---

## 6. Technical Approach (Codex)

**Best upgrade path:**
1. **Keep procedural furniture** — it's maintainable and matches the style
2. **Move agents to sprite-sheet clips** — PNG loaded via existing `preloadAssets()`
3. **Add per-agent `AnimState`**: `{ state, facing, elapsedMs, clipFrame, variant, holdItem }`
4. **Overlay props** for context (book, coffee cup, controller)
5. **Layered paper-doll system** for future scalability

**Performance budget:**
- 200-500 active 1px particles at 30fps = comfortable
- Batch by `fillStyle` (changing color is 25x more expensive than changing alpha)
- Per-light-source glow: 1 `createRadialGradient` per light source per frame = fine at our scale
- Sprite sheet `drawImage` cropping is faster than 50+ `fillRect` calls per agent

**Files to change:**
- `client/canvas/sprites.ts` — major rewrite for sprite sheet system
- `client/canvas/renderer.ts` — add shimmer, scanlines, glow passes
- `client/canvas/particles.ts` — add ambient dust, confetti, raise cap
- `client/canvas/animation.ts` — per-agent animation state
- `client/canvas/layout/furniture.ts` — add grain, dithering, AO
- New: `client/canvas/spriteSheets.ts` — sprite sheet loader + frame selector
- New: `public/sprites/` — PNG sprite sheet assets
