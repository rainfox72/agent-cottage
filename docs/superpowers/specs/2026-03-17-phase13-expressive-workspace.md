# Phase 13: The Expressive Workspace

**Status:** Approved
**Version:** v0.13.0
**Predecessor:** Phase 12.5 cleanup (v0.12.0)
**Reviewers:** Gemini (art direction), Codex (engineering architecture)

---

## Vision

Transform Agent Office from a "cozy diorama" into a "living workspace" where agents visibly do different work, move with directional intent, and interact with a richer environment. The three pillars:

1. **Directional sprites** — agents face the direction they walk, ending "crab-walk"
2. **Tool-specific monitors** — what agents do is reflected on their screens
3. **Structural cleanup** — decompose renderer/sprites for maintainability and future phases

**Guiding principles:**
- Incremental migration — no big-bang refactors; each step compiles and passes tests
- Facing is a client-only concept — never leaks into server projections
- Tool VFX only where we have trustworthy data (Claude hooks); generic fallback for Codex/Gemini
- Cat is a citizen of the drawable queue once it moves

---

## Build Order

The build order is carefully sequenced so each step depends only on prior steps.

```
Step 1: sprites.ts decomposition (6 files, no behavior change)
Step 2: Facing type extraction + semantic split (arrivalFacing vs walkFacing)
Step 3: E/W directional sprites (hybrid body + accessory overlays)
Step 4: Tool-specific monitor VFX (Read/Write for Claude, generic for others)
Step 5: renderer.ts incremental decomposition (layer by layer, 5 target files)
Step 6: Pixel cat movement + personality
```

---

## Step 1: sprites.ts Decomposition

**Goal:** Split 681-line `sprites.ts` into 6 focused files with zero behavior change.

**Dependency graph (Codex audit):**

```
sprites.ts (dispatcher)
  ├── spriteColors.ts (SpriteColors, getColors, getSubAgentColors)
  ├── spriteBody.ts (shared body geometry per facing)
  │     └── imports spriteColors, spriteStatus
  ├── spriteIdentity.ts (Claude/Codex/Gemini overlays + accessories)
  │     └── imports spriteColors, spriteStatus
  ├── spriteStatus.ts (getIdleDy, drawSelectiveOutline, drawStatusEffect, micro-icons)
  │     └── imports spriteColors
  └── spriteUI.ts (bubbles, emotes, laptops, zzz, parent links)
        └── imports spriteColors
```

### File contents

| File | Functions | ~Lines |
|------|-----------|--------|
| `spriteColors.ts` | `SpriteColors` type, `IDENTITY_COLORS`, `getColors()`, `getSubAgentColors()`, `px()` helper | ~80 |
| `spriteStatus.ts` | `getIdleDy()`, `drawSelectiveOutline()`, `drawStatusEffect()`, `drawGearIcon()`, `drawMagnifierIcon()`, `drawWarningIcon()`, `drawHourglassIcon()` | ~120 |
| `spriteBody.ts` | `drawPrimarySouth()`, `drawPrimaryNorth()`, `drawPrimaryEast()` (new), `drawSubAgentSprite()`, `drawSubAgentSpriteNorth()` | ~200 |
| `spriteIdentity.ts` | `drawClaudeOverlay()`, `drawCodexOverlay()`, `drawGeminiOverlay()`, north-facing accessory hints | ~120 |
| `spriteUI.ts` | `drawSpeechBubble()`, `drawEmoteBubble()`, `getEmoteForActivity()`, `EMOTE_ICONS`, `drawEmoteIcon()`, `drawLaptop()`, `drawLaptopOnLap()`, `drawSleepZzz()`, `drawParentLink()` | ~180 |
| `sprites.ts` | `drawAgent()` dispatcher only, re-exports public API | ~60 |

### Key refactoring: Extract drawStatusEffect from identity sprites

Currently `drawClaudeSprite()`, `drawCodexSprite()`, `drawGeminiSprite()` each call `drawStatusEffect()` internally (sprites.ts:127, 166, 208). This must be extracted so the rendering pipeline becomes:

```
1. drawBody(facing, colors, dy)        // spriteBody.ts
2. drawIdentityOverlay(identity, ...)   // spriteIdentity.ts — accessories, unique details
3. drawStatusEffect(status, ...)        // spriteStatus.ts — typing hands, reading doc, icons
```

This layered approach enables E/W sprites in Step 3 — the side-view body only needs one implementation, with identity/status overlaid on top.

### Verification

- All existing `drawAgent()` call sites unchanged
- All re-exports preserved in `sprites.ts`
- `npx tsc --noEmit` passes
- `npx vitest run` — 88 tests pass
- Visual verification: no rendering changes

---

## Step 2: Facing Type + Semantic Split

**Goal:** Separate "arrival facing" (static, per-seat) from "walk facing" (dynamic, per-tick). Prepare the type system for 4-direction facing.

### New file: `client/canvas/facing.ts`

```typescript
export type Facing = 'north' | 'south' | 'east' | 'west';

/** Compute walk-direction facing from tile movement */
export function getWalkFacing(fromCol: number, fromRow: number, toCol: number, toRow: number): Facing {
  const dx = toCol - fromCol;
  const dy = toRow - fromRow;
  // Prefer horizontal facing when moving diagonally (agents walk 4-dir, but just in case)
  if (dx > 0) return 'east';
  if (dx < 0) return 'west';
  if (dy < 0) return 'north';
  return 'south';
}
```

### Type migration

| File | Change |
|------|--------|
| `seats.ts:10` | Delete local `Facing` type, import from `facing.ts` |
| `movement.ts:6` | Import `Facing` from `facing.ts` instead of `seats.ts` |
| `pathfinding.ts:9` | Import `Facing` from `facing.ts` |
| `layout/constants.ts:113` | Import `ArrivalFacing` for `AuxDeskConfig.facing` (narrower subtype, N/S only — desks can't face E/W) |
| `sprites.ts` (dispatcher) | Change `facing: 'north' \| 'south'` → `facing: Facing` |

**Subtype for seat orientation:**
```typescript
// In facing.ts
export type ArrivalFacing = 'north' | 'south';  // desks/seats only face N/S
export type Facing = ArrivalFacing | 'east' | 'west';
```
`AuxDeskConfig.facing`, seat configs, and `MovementDestination.arrivalFacing` use `ArrivalFacing`. Dynamic walk facing and `AgentRenderPosition.facing` use the full `Facing`.

### Semantic split

| Concept | Field name | Where | Values |
|---------|-----------|-------|--------|
| Seat orientation | `arrivalFacing` | `MovementDestination`, seat configs | `'north' \| 'south'` (desks only face N/S) |
| Walk direction | `walkFacing` | `AgentMovement`, computed per-tick | `'north' \| 'south' \| 'east' \| 'west'` |
| Render facing | `facing` | `AgentRenderPosition` | All 4 values; = walkFacing while walking, arrivalFacing when stopped |

### AgentRenderPosition expansion

```typescript
export interface AgentRenderPosition {
  x: number;
  y: number;
  facing: Facing;         // was 'north' | 'south'
  seatType: string;
  isWalking: boolean;     // NEW — needed for walk animation selection
}
```

**Note:** `walkFrame` is NOT stored here. Walk animation is driven by `agentAnim.ts` (via `animState.frameIndex` on the `walk` action), not a separate counter. The `isWalking` flag tells `OfficeCanvas.tsx` to tick `agentAnim` with action `'walk'`.
```

### Walk facing computation

In `movement.ts`, when advancing along path, compute facing from current tile to next tile:

```typescript
// In getWalkPosition(), after advancing pathIndex:
const facing = getWalkFacing(
  path[agent.pathIndex - 1].col, path[agent.pathIndex - 1].row,
  path[agent.pathIndex].col, path[agent.pathIndex].row,
);
agent.facing = facing;  // dynamic walk facing
```

When walk completes, facing reverts to `destination.arrivalFacing`.

### Animation unification

Current state: `agentAnim.ts` has a `walk` action (never ticked), and `movement.ts` has its own `walkFrame`. Unify:

- Remove `walkFrame` from `movement.ts` return value
- Export `getWalkingAgentIds(): string[]` from `movement.ts` (iterates the private `movements` Map, returns IDs of agents with active paths)
- In `OfficeCanvas.tsx`, after `tickMovement()`, call `getWalkingAgentIds()` and tick `agentAnim` with action `'walk'` for each
- `agentAnim.ts` FRAME_CONFIG `walk: { frames: 4, duration: 150 }` drives the walk cycle
- `spriteBody.ts` reads `animState.frameIndex` for walk leg alternation

### Tests to add

- `getWalkFacing(from, to)` — 4 directions + same-tile edge case
- `AgentRenderPosition` facing in walking/stopped/seat states

### Important constraint

**Facing stays client-only.** Do NOT add facing to `shared/types.ts` or `AgentState`. It is purely a rendering concern.

---

## Step 3: E/W Directional Sprites

**Goal:** Agents face the direction they walk. Hybrid approach — shared body + per-agent accessory overlays.

### Shared side-view body (`spriteBody.ts`)

**Proportions:** 10×16px (narrower than 16px front view)

```
East-facing canonical (10px wide × 16px tall):

     ██          <- ear (1×1)
    █████        <- head 5×5 (eye at x+3 for forehead depth — Gemini rec)
    █○███        <- eye at x+1 from head left
    █████
     ████        <- neck transition
    ██████       <- body 6×8, one-arm-forward
    ██████
    ██████
    ██████
    ██████
    ██████
    ██████
     █ █         <- legs (2-frame walk alternation)
     █ █
```

**Walk animation (4 frames, 150ms/frame):**

| Frame | Left leg | Right leg | Note |
|-------|----------|-----------|------|
| 0 | x+2 | x+6 | Contact — both planted |
| 1 | x+1 | x+6 | Passing — left forward |
| 2 | x+2 | x+6 | Contact — both planted |
| 3 | x+2 | x+7 | Passing — right forward |

**West-facing:** Mirror via `ctx.save(); ctx.translate(x + width, y); ctx.scale(-1, 1);` inside `spriteBody.ts`. Integer translate to avoid sub-pixel blur.

**IMPORTANT:** The `save/scale/restore` for body mirroring MUST be completely closed before any overlay/accessory drawing begins. If a developer accidentally draws accessories inside the scale block, they will be double-mirrored (appearing correct for west but breaking east). Add a code comment at the `restore()` call: `// ← mirror ends here; overlays drawn in world-space below`

### Per-agent accessory overlays (spriteIdentity.ts)

Drawn AFTER body in world-space coordinates (never inside the mirror transform):

| Agent | East-facing | West-facing | Notes |
|-------|------------|-------------|-------|
| Claude | Halo at `(headCenterX, headY - 3)` | Same position (symmetric) | 3-frame sparkle cycle unchanged |
| Codex | Visor at face side `(headX + 1, eyeY)` | Visor at `(headX + width - 2, eyeY)` | Scan direction flips with face; suppress pulse when blocked |
| Gemini | Scarf trails at `(bodyX + bodyW, neckY)` | Scarf at `(bodyX - 2, neckY)` | 6px dithered, alpha fade at tail end |

**Selective outline flip (Gemini recommendation):**
Shadow-side outline must track the "back" edge of the agent:
- East-facing: shadow on left shoulder, left leg
- West-facing: shadow on right shoulder, right leg

### drawAgent dispatcher update

```typescript
export function drawAgent(ctx, x, y, colors, isPrimary, status, animFrame, identity?, facing: Facing = 'south', animState?) {
  if (!isPrimary) { /* sub-agent logic unchanged — sub-agents retain N/S only */ }

  switch (facing) {
    case 'east':
    case 'west':
      // Walking agents suppress idle bob (dy=0) — no breathing while in motion
      const dy = 0;
      drawPrimaryEast(ctx, x, y, colors, status, animFrame, facing === 'west', animState);
      drawIdentityOverlay(ctx, x, y, colors, identity, facing, animFrame, animState);
      drawStatusEffect(ctx, x, y, dy, colors, status, animFrame, animState);
      break;
    case 'north':
      drawPrimaryNorth(ctx, x, y, colors, status, animFrame, identity, animState);
      break;
    case 'south':
    default:
      // Existing identity-specific sprites (Claude/Codex/Gemini)
      drawIdentitySprite(ctx, x, y, colors, identity, status, animFrame, animState);
      break;
  }
}
```

**Note:** `identity?` and `animState?` remain optional to preserve compatibility with archive transition call sites at `renderer.ts:772,783` which omit these parameters.

**Sub-agent E/W handling:** Sub-agents walk to seats via `startWalk()` and will receive E/W facing values during walks. Since sub-agents are too small (10×10px) for meaningful side profiles, they retain south-facing during walks. In the sub-agent branch of `drawAgent`, override: `if (isWalking && (facing === 'east' || facing === 'west')) facing = 'south';`

### Facing persistence

After walk ends, agent retains last walk direction until:
- Seated at desk → reverts to desk's `arrivalFacing` (north or south)
- Idle on sofa → facing `'south'` (toward camera)
- At POI → facing determined by POI config

### Archive transition fix (Codex found)

Archive fade-out at `renderer.ts:772,783` must pass the agent's last known facing, not default to south. This requires a schema change:

1. **Extend `TransitionAgent.renderPos`** in `client/store/state.ts:27`:
   ```typescript
   renderPos?: { x: number; y: number; facing: Facing };  // was { x: number; y: number }
   ```
2. **Update `snapshotRenderPos()`** in `state.ts:361-372` to capture facing from the agent's current render position alongside x/y.
3. **Update archive renderer blocks** at `renderer.ts:772,783` to read `trans.renderPos.facing` and pass it to `drawAgent`.

### Visual verification checklist

- [ ] Agent walks east — faces right with side profile
- [ ] Agent walks west — faces left (mirrored body, correct accessories)
- [ ] Agent arrives at desk — reverts to desk facing (north or south)
- [ ] Claude halo visible from east/west
- [ ] Codex visor on correct face side both directions
- [ ] Gemini scarf trails behind in both directions
- [ ] Selective outline shadow on back edge
- [ ] Walk animation legs alternate smoothly
- [ ] Sub-agents unchanged (they don't walk E/W)

---

## Step 4: Tool-Specific Monitor VFX

**Goal:** Make monitors reflect what agents are doing. Claude gets tool-specific VFX; Codex/Gemini get generic active VFX.

### Tool hint extraction

New function in `spriteStatus.ts` (permanent home — belongs to sprite domain, not render infrastructure):

```typescript
export function extractToolHint(
  displayActivity: string | undefined,
  identity: string,
): 'read' | 'write' | 'active' | null {
  // Only Claude has reliable tool data from hooks
  if (identity === 'claude' && displayActivity) {
    if (displayActivity.startsWith('Using Read') || displayActivity.startsWith('Using Grep') || displayActivity.startsWith('Using Glob')) {
      return 'read';
    }
    if (displayActivity.startsWith('Using Write') || displayActivity.startsWith('Using Edit') || displayActivity.startsWith('Using Bash')) {
      return 'write';
    }
  }
  // Codex/Gemini: generic activity fallback — NOT tool-specific truth.
  // These agents lack tool-level hooks, so 'active' means "doing something"
  // without claiming what tool they're using.
  if (displayActivity) return 'active';
  return null;
}
```

**Data flow (Codex recommendation — use displayActivity directly, not debounced status):**

```
agent.displayActivity (non-debounced text from projection)
  → extractToolHint(displayActivity, identity)
  → toolHint passed to drawMonitorScreenContent()
```

### drawMonitorScreenContent changes

Extend signature: `drawMonitorScreenContent(ctx, deskX, deskY, accentColor, alpha, monitorOffsetX, monitorOffsetY, animFrame, toolHint?)`

| toolHint | VFX | Detail |
|----------|-----|--------|
| `'read'` | Blue scan beam | 2px tall gradient beam (`#639bff` at 100%, next row at 40%) sweeping top→bottom, wrapping every 20 frames |
| `'write'` | Green syntax scroll | 2-3 colored lines (`#34d399`, `#b070d0`, `#60a0ff`) scrolling upward 1px per 3 frames |
| `'active'` | Generic activity indicator (NOT tool-specific) | Screen content alpha +0.1, 1px bar bouncing left→right. This is an "agent is doing something" fallback for Codex/Gemini which lack tool-level hooks — it does NOT imply any specific tool. |
| `null` | Current behavior | Static colored content lines |

### Monitor ambient glow shift (Gemini recommendation)

**Prerequisite:** `drawMonitorAmbientGlow` is currently called inside `ensureBgCache()` (the static background cache). Since tool hints change dynamically, the glow must be **moved from `ensureBgCache` to the per-frame drawable queue** (same pattern used for lamp glows in Phase 10). After this move:

- `'read'` → blue tint (`#639bff` at alpha 0.03)
- `'write'` → green tint (`#34d399` at alpha 0.03)
- `'active'` → current identity color (unchanged)

### Tests

- `extractToolHint()` unit tests: Claude Read/Grep/Write/Edit/Bash → correct hints; Codex/Gemini → 'active' or null; empty string → null

---

## Step 5: renderer.ts Incremental Decomposition

**Goal:** Split 955-line renderer into 5 files via incremental layer extraction. Each step compiles and tests independently.

### RenderFrameContext (extract first)

New file: `renderShared.ts`

```typescript
export interface RenderFrameContext {
  ctx: CanvasRenderingContext2D;
  state: RenderState;
  animFrame: number;
  circadian: CircadianState;
  agentPositions: Record<string, AgentRenderPosition>;
  drawables: Drawable[];
  hitBoxes: HitBox[];
  labels: AgentLabelInfo[];
  lastAgentPositions: Record<string, { x: number; y: number }>;
}

// Shared helpers (currently in renderer.ts)
export function hashStr(s: string): number { ... }
export function getTransitionAlpha(agent, transitionAgents, now): number { ... }
export function isStaleAgent(agent, now): boolean { ... }
```

### Incremental migration steps

**Hard rule: Each sub-step is a pure code move with ZERO behavior change.** No new features, no refactored logic, no renamed variables, no "while we're here" improvements. The goal is identical rendering output after each step. Refactor and feature changes must never be blurred together.

| Step | Extract to | What moves | ~Lines | Behavior change |
|------|-----------|-----------|--------|----------------|
| 5.1 | `renderShared.ts` | Types, helpers, `RenderFrameContext` | ~80 | None — types only |
| 5.2 | `renderEffects.ts` | Dust motes, circadian overlay, sunbeams, vignette | ~100 | None — same draw calls, different file |
| 5.3 | `renderAgents.ts` | `enqueuePrimaryAgents()`, `enqueueSubAgents()` — agent sprites, shadows, selection glow, heartbeat glow | ~250 | None — same closures, same queue |
| 5.4 | `renderOverlays.ts` | Speech/emote bubbles, parent links, labels, foreground furniture edges, handoff arcs, huddle zones | ~200 | None — same closures, same queue |
| 5.5 | `renderBackground.ts` | Static bgCache management (`ensureBgCache`, ~155 lines) + dynamic per-frame background (lamp glows, window sky, circadian tint, sunbeams, monitor ambient glow, ~150 lines) | ~300 | None — same cache logic, same draws |
| 5.6 | Clean up `renderer.ts` | Orchestrator: build `RenderFrameContext`, call layers, sort drawables, execute draw | ~150 | None — same sort, same execution |

**After each sub-step:** `npx tsc --noEmit` + `npx vitest run` + visual diff (see Testing Plan).

### Orchestrator pattern (final renderer.ts)

```typescript
class OfficeRenderer {
  render(ctx, state, frame) {
    const frameCtx = buildFrameContext(ctx, state, frame, this);

    // Background (bgCache blit + dynamic bg elements)
    enqueueBackground(frameCtx);

    // Cat (now in drawable queue — Codex/Gemini recommendation)
    enqueueCat(frameCtx);

    // Agents
    enqueuePrimaryAgents(frameCtx);
    enqueueSubAgents(frameCtx);

    // Overlays
    enqueueOverlays(frameCtx);

    // Sort & draw
    frameCtx.drawables.sort(drawableSortFn);
    for (const d of frameCtx.drawables) d.draw(frameCtx.ctx);

    // Post-sort effects (always on top)
    renderEffects(frameCtx);

    // Update outputs
    this.hitBoxes = frameCtx.hitBoxes;
    this._agentLabels = frameCtx.labels;
    this._lastAgentPositions = frameCtx.lastAgentPositions;
  }
}
```

### Circular import prevention

- `renderShared.ts` imports nothing from other render files
- All layer files import from `renderShared.ts` and sprite/layout modules
- `renderer.ts` (orchestrator) imports from all layer files
- No layer file imports from `renderer.ts`

---

## Step 6: Pixel Cat Movement + Personality

**Goal:** Cat walks between circadian positions instead of fading. Gains personality animations.

**Scope constraint:** This is a lightweight ambient behavior upgrade to `pet.ts`, NOT a generalized movement subsystem. The cat does not participate in the agent movement pipeline, does not use `movement.ts` or `agentAnim.ts`, and has no interaction with workflow state. It manages its own simple walk state internally within `pet.ts`. The BFS import from `pathfinding.ts` is the only shared dependency.

### Movement

- Import `bfs()` and `getGrid()` from `pathfinding.ts` (export `getGrid` if not already public)
- Export `TileCoord = { col: number; row: number }` from `pathfinding.ts` for `CatState.path` typing
- Reuse existing BFS algorithm on the same collision grid (cat walks around furniture, not through it)
- Walk speed: 500ms/tile (slower than agents' 300ms)
- Path computed once when target position changes (circadian phase transition)
- No per-frame replanning

### Walk animation

2-frame leg alternation (simpler than agents' 4-frame):

| Frame | Legs | Duration |
|-------|------|----------|
| 0 | Both legs at rest positions | 500ms |
| 1 | Front leg +1px forward, back leg +1px back | 500ms |

### Personality animations (Gemini recommendations)

| Animation | Trigger | Frames | Duration |
|-----------|---------|--------|----------|
| **Stretch** | Arrival at new position | 2 frames: body elongates +1px height, returns | 800ms total |
| **Tail flick** | Idle at position (every ~120 frames) | 1px shift at tail tip, return | 400ms |
| **Pause and look** | Mid-path, randomly (20% chance per tile) | Stop for 1s, face `'south'` (toward camera) | 1000ms |

**Note on "pause and look":** True nearest-agent detection would require passing agent positions to `updateCat()`. For Phase 13, the cat simply faces south when pausing (toward the viewer). Nearest-agent gaze is deferred to Phase 14.

### Drawable queue integration

Cat must enter `drawables[]` for correct occlusion:

```typescript
drawables.push({
  sortY: catY + 4,  // foot level
  layer: LAYER.AGENT,
  draw: (c) => drawCat(c, animFrame, catWalkState),
});
```

Remove current direct `drawCat()` call from renderer (currently at renderer.ts:322, outside queue).

### Cat state

Extend `pet.ts` with walk state:

```typescript
interface CatState {
  position: { x: number; y: number };
  targetPosition: { x: number; y: number };
  path: TileCoord[] | null;
  pathIndex: number;
  walkTimer: number;
  walkFrame: number;
  personality: 'idle' | 'walking' | 'stretching' | 'looking' | 'tail_flick';
  personalityTimer: number;
}
```

---

## Non-Regression Rules

**Readability over flair.** These rules are hard constraints, not suggestions:

1. **Workflow/task state must remain the primary visual signal.** Directional sprites, monitor VFX, and cat movement are secondary to status icons, speech bubbles, and the attention queue. If any new visual competes with or obscures state readability, the new visual loses.
2. **Agent identity must remain recognizable in all facings.** If an agent is unidentifiable from a facing (east/west/north), that facing is broken — fix it before shipping.
3. **Monitor VFX must not create false precision.** Codex/Gemini monitors show generic activity, never tool-specific effects, because we lack trustworthy tool data for them. The system must not guess or infer tools.
4. **Inspector and transcript features must remain fully functional.** Clicking agents, opening the transcript drawer, event log filtering — none of these may regress during decomposition.
5. **Demo mode and simulation must continue working.** Simulate events must render correctly through the new layer pipeline.

---

## Non-Goals (Phase 13 Exclusions)

| Feature | Why deferred |
|---------|-------------|
| Time-travel replay | Phase 14 — architecturally independent |
| Weather (rain, lightning, curtains) | Phase 14 — ambient polish |
| Bash/Search/Glob monitor VFX | Follow-up after Read/Write land cleanly |
| Full per-pixel east/west identity sprites | Mirror is sufficient; per-pixel in Phase 14+ if needed |
| Agent "needs" / personality system | Visual only in this phase, no gameplay |
| Dynamic footprints on rugs | Gemini suggestion — defer to Phase 14 polish |
| Screen-to-face reflection | Gemini suggestion — defer to Phase 14 polish |

---

## Testing Plan

### Unit tests (new)

| Test file | Tests |
|-----------|-------|
| `facing.test.ts` | `getWalkFacing()` — 4 directions, same-tile, diagonal preference |
| `spriteStatus.test.ts` | `extractToolHint()` — Claude tools, Codex/Gemini fallback, empty string, null |
| `agentRender.test.ts` | `AgentRenderPosition` facing in walking/stopped/seated/POI states |
| `catMovement.test.ts` | Cat path planning, reachability, speed, personality trigger probability |

### Visual verification (per step)

- Step 1: No visual changes (pure file split) — screenshot comparison before/after
- Step 2: No visual changes (type refactor) — screenshot comparison before/after
- Step 3: Agents face walk direction, accessories correct in all 4 facings
- Step 4: Claude monitor shows blue beam (Read) / green scroll (Write); Codex/Gemini show generic active
- Step 5: **No visual changes (pure decomposition)** — this step requires extra validation:
  - Screenshot before starting Step 5 (baseline)
  - Screenshot after each sub-step (5.1–5.6)
  - Pixel-compare baseline vs final using Playwright `toHaveScreenshot()` or manual overlay
  - Verify: demo mode renders identically, agent click/select works, inspector drawer opens, compact mode renders, all 3 primary agents visible at desks
- Step 6: Cat walks between spots, stretches on arrival, tail flicks, pauses to look

### Playwright smoke test (new, for Step 5+)

Add a minimal Playwright test that:
1. Navigates to `http://localhost:5173`
2. Waits for canvas to render (check for non-blank pixels)
3. Takes a screenshot
4. Clicks an agent position → verifies AgentDetail panel appears
5. Navigates to `?view=compact` → verifies compact canvas renders

This gives us a regression safety net for the renderer decomposition and all future visual work.

---

## Architecture Diagram (after Phase 13)

```
client/canvas/
├── facing.ts              (NEW — Facing type + getWalkFacing)
├── spriteColors.ts        (NEW — from sprites.ts)
├── spriteStatus.ts        (NEW — from sprites.ts + extractToolHint)
├── spriteBody.ts          (NEW — shared body geometry, E/W/N/S)
├── spriteIdentity.ts      (NEW — per-agent overlays + accessories)
├── spriteUI.ts            (NEW — bubbles, emotes, icons, links)
├── sprites.ts             (SLIMMED — dispatcher + re-exports)
├── renderer.ts            (SLIMMED — orchestrator only)
├── renderShared.ts        (NEW — RenderFrameContext, helpers)
├── renderBackground.ts    (NEW — from renderer.ts)
├── renderAgents.ts        (NEW — from renderer.ts)
├── renderOverlays.ts      (NEW — from renderer.ts)
├── renderEffects.ts       (NEW — from renderer.ts)
├── pet.ts                 (EXTENDED — walk state, personality)
├── agentAnim.ts           (MODIFIED — walk action now ticked)
├── movement.ts            (MODIFIED — walkFacing, getWalkingAgentIds; walkFrame removed)
├── seats.ts               (MODIFIED — arrivalFacing, isWalking in RenderPosition)
├── pathfinding.ts         (UNCHANGED)
├── animation.ts           (UNCHANGED)
├── circadian.ts           (UNCHANGED)
├── particles.ts           (UNCHANGED)
├── propState.ts           (UNCHANGED)
├── idleLife.ts            (UNCHANGED)
├── assets.ts              (UNCHANGED)
├── OfficeCanvas.tsx        (MODIFIED — tick walk anim, pass toolHint)
└── layout/
    ├── constants.ts       (MODIFIED — import Facing)
    ├── furniture.ts       (UNCHANGED)
    ├── props.ts           (MODIFIED — drawMonitorScreenContent + toolHint)
    ├── room.ts            (UNCHANGED)
    ├── cozy.ts            (UNCHANGED)
    └── index.ts           (UNCHANGED)
```

---

## Estimated Complexity

| Step | Effort | Risk | Notes |
|------|--------|------|-------|
| 1. Sprites split | M | Low | Pure file moves, no behavior change |
| 2. Facing type | S | Low | Type refactor, 6 files updated |
| 3. E/W sprites | L | Medium | New art + facing logic + accessory positioning |
| 4. Monitor VFX | S-M | Low | Contained to props.ts + renderer workstation loop |
| 5. Renderer split | L | Medium | Incremental, but many closure-captured variables to thread |
| 6. Cat movement | M | Low | Independent, reuses existing pathfinding |
