# Phase 13: The Expressive Workspace — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add E/W directional sprites, tool-specific monitor VFX, decompose renderer/sprites into focused modules, and give the pixel cat walking behavior.

**Architecture:** Incremental 6-step build — sprites split first (foundation), then facing types, then E/W art, then monitor VFX, then renderer decomposition, then cat movement. Each step compiles and passes tests independently. No big-bang refactors.

**Tech Stack:** TypeScript, Canvas 2D, Vite, Vitest, Playwright (new for smoke tests)

**Spec:** `docs/superpowers/specs/2026-03-17-phase13-expressive-workspace.md`

---

## Task 1: sprites.ts Decomposition (6 files, zero behavior change)

**Files:**
- Create: `client/canvas/spriteColors.ts`
- Create: `client/canvas/spriteStatus.ts`
- Create: `client/canvas/spriteIdentity.ts`
- Create: `client/canvas/spriteUI.ts`
- Modify: `client/canvas/sprites.ts` (slim to dispatcher + re-exports)
- Note: `spriteBody.ts` is created in Task 3 (E/W sprites), not here

### Sub-task 1.1: Extract spriteColors.ts

- [ ] **Step 1: Create `client/canvas/spriteColors.ts`**

Move from `sprites.ts`:
- `AgentAnimState` import (line 3)
- `SpriteColors` interface (lines 26-32)
- `IDENTITY_COLORS` constant (lines 34-56)
- `getColors()` function (lines 58-60)
- `getSubAgentColors()` function (lines 62-71)
- `px()` helper (lines 73-77)

Export all. This file has zero dependencies on other sprite files.

- [ ] **Step 2: Update imports in sprites.ts**

Replace the moved code with:
```typescript
import { px, getColors, getSubAgentColors, type SpriteColors } from './spriteColors';
export { getColors, getSubAgentColors, type SpriteColors } from './spriteColors';
```

- [ ] **Step 3: Verify**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors, 88 tests pass

- [ ] **Step 4: Commit**

```bash
git add client/canvas/spriteColors.ts client/canvas/sprites.ts
git commit -m "refactor: extract spriteColors.ts from sprites.ts"
```

### Sub-task 1.2: Extract spriteStatus.ts

- [ ] **Step 1: Create `client/canvas/spriteStatus.ts`**

Move from `sprites.ts`:
- `IDLE_DY` constant + `getIdleDy()` (lines 6, 8-16)
- `drawSelectiveOutline()` (lines 19-24)
- `drawStatusEffect()` (lines 243-282)
- `drawGearIcon()` (lines 287-306)
- `drawMagnifierIcon()` (lines 309-320)
- `drawWarningIcon()` (lines 323-337)
- `drawHourglassIcon()` (lines 340-365)

Import `px` and `SpriteColors` from `./spriteColors`. Import `AgentAnimState` from `./agentAnim`. Import `AgentStatus` from `@shared/types`.

Export: `getIdleDy`, `drawSelectiveOutline`, `drawStatusEffect`.

- [ ] **Step 2: Update imports in sprites.ts**

```typescript
import { getIdleDy, drawSelectiveOutline, drawStatusEffect } from './spriteStatus';
```

- [ ] **Step 3: Verify**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors, 88 tests pass

- [ ] **Step 4: Commit**

```bash
git add client/canvas/spriteStatus.ts client/canvas/sprites.ts
git commit -m "refactor: extract spriteStatus.ts from sprites.ts"
```

### Sub-task 1.3: Extract spriteIdentity.ts

- [ ] **Step 1: Create `client/canvas/spriteIdentity.ts`**

Move from `sprites.ts`:
- `drawClaudeSprite()` (lines 82-129)
- `drawCodexSprite()` (lines 132-168)
- `drawGeminiSprite()` (lines 171-210)

**Critical refactoring during this move:** These functions currently call `drawStatusEffect()` internally (Claude line 128, Codex line 167, Gemini line 209). **Remove the `drawStatusEffect()` calls from inside each identity sprite.** The identity sprite functions should only draw the body + identity-specific accessories (halo, visor, scarf, outline). `drawStatusEffect()` must be called separately by the `drawAgent` dispatcher AFTER the identity sprite, creating the layered pipeline:
1. `drawIdentitySprite()` → body + accessories
2. `drawStatusEffect()` → typing hands, reading doc, status icons

This decoupling is architecturally load-bearing — Task 3 (E/W sprites) relies on the separation to avoid reimplementing status effects for each facing.

Update `drawAgent` dispatcher in `sprites.ts` to call `drawStatusEffect()` after the identity sprite:
```typescript
// In drawAgent, south-facing branch:
drawIdentitySprite(ctx, rx, ry, colors, identity, status, frame, animState);
const dy = getIdleDy(status, frame, animState);
drawStatusEffect(ctx, rx, ry, dy, colors, status, frame, animState);
```

Import `px`, `SpriteColors` from `spriteColors.ts`. Import `getIdleDy`, `drawSelectiveOutline` from `spriteStatus.ts`.

Export: `drawClaudeSprite`, `drawCodexSprite`, `drawGeminiSprite`.

- [ ] **Step 2: Update imports in sprites.ts**

```typescript
import { drawClaudeSprite, drawCodexSprite, drawGeminiSprite } from './spriteIdentity';
```

- [ ] **Step 3: Verify**

Run: `npx tsc --noEmit && npx vitest run`

- [ ] **Step 4: Commit**

```bash
git add client/canvas/spriteIdentity.ts client/canvas/sprites.ts
git commit -m "refactor: extract spriteIdentity.ts from sprites.ts"
```

### Sub-task 1.4: Extract spriteUI.ts

- [ ] **Step 1: Create `client/canvas/spriteUI.ts`**

Move from `sprites.ts`:
- `drawSpeechBubble()` (lines 476-525)
- `EMOTE_ICONS` + `drawEmoteIcon()` (lines 529-535, 537-546)
- `drawEmoteBubble()` (lines 548-584)
- `getEmoteForActivity()` (lines 587-595)
- `drawLaptop()` (lines 600-614)
- `drawLaptopOnLap()` (lines 617-628)
- `drawSleepZzz()` (lines 649-676)
- `drawParentLink()` (lines 679-697)

Import `SpriteColors` from `./spriteColors`. Import `AgentStatus` from `@shared/types`.

- [ ] **Step 2: Update sprites.ts — re-export all public UI functions**

```typescript
export { drawSpeechBubble, drawEmoteBubble, getEmoteForActivity, drawLaptop, drawLaptopOnLap, drawSleepZzz, drawParentLink } from './spriteUI';
```

- [ ] **Step 3: Update renderer.ts imports**

`renderer.ts` currently imports these from `./sprites`. The re-exports ensure no import changes needed. Verify by checking `renderer.ts` line 1-20 imports still resolve.

- [ ] **Step 4: Verify**

Run: `npx tsc --noEmit && npx vitest run`

- [ ] **Step 5: Commit**

```bash
git add client/canvas/spriteUI.ts client/canvas/sprites.ts
git commit -m "refactor: extract spriteUI.ts from sprites.ts"
```

### Sub-task 1.5: Slim sprites.ts to dispatcher

- [ ] **Step 1: Verify sprites.ts now contains only:**

- `drawAgent()` dispatcher (lines 435-473)
- `drawPrimaryAgentNorth()` (lines 370-409) — stays here until Task 3 moves it to `spriteBody.ts`
- `drawSubAgentSprite()` (lines 213-240) — stays until Task 3
- `drawSubAgentSpriteNorth()` (lines 412-431) — stays until Task 3
- All necessary imports from the 4 new files
- Re-exports for all public API functions

- [ ] **Step 2: Verify no external import paths changed**

Run: `grep -r "from.*sprites" client/ --include="*.ts*" | grep -v node_modules | grep -v spriteColors | grep -v spriteStatus | grep -v spriteIdentity | grep -v spriteUI`

All external consumers should still import from `./sprites`.

- [ ] **Step 3: Full verify**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors, 88 tests pass
Visual: Open http://localhost:5173 — no rendering changes

- [ ] **Step 4: Commit**

```bash
git add -A client/canvas/sprite*.ts
git commit -m "refactor: complete sprites.ts decomposition — 4 new files, dispatcher only remains"
```

---

## Task 2: Facing Type Extraction + Semantic Split

**Files:**
- Create: `client/canvas/facing.ts`
- Create: `client/canvas/__tests__/facing.test.ts`
- Modify: `client/canvas/seats.ts` (lines 10, 213-218)
- Modify: `client/canvas/movement.ts` (lines 6, 22-32, 99-117)
- Modify: `client/canvas/pathfinding.ts` (line 9, 163-167)
- Modify: `client/canvas/sprites.ts` (drawAgent facing parameter)
- Modify: `client/canvas/layout/constants.ts` (line 113)

### Sub-task 2.1: Create facing.ts with tests

- [ ] **Step 1: Write failing test**

Create `client/canvas/__tests__/facing.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { getWalkFacing } from '../facing';

describe('getWalkFacing', () => {
  it('returns east when moving right', () => {
    expect(getWalkFacing(5, 5, 6, 5)).toBe('east');
  });
  it('returns west when moving left', () => {
    expect(getWalkFacing(5, 5, 4, 5)).toBe('west');
  });
  it('returns north when moving up', () => {
    expect(getWalkFacing(5, 5, 5, 4)).toBe('north');
  });
  it('returns south when moving down', () => {
    expect(getWalkFacing(5, 5, 5, 6)).toBe('south');
  });
  it('returns south for same tile (fallback)', () => {
    expect(getWalkFacing(5, 5, 5, 5)).toBe('south');
  });
  it('prefers horizontal when diagonal', () => {
    expect(getWalkFacing(5, 5, 6, 4)).toBe('east');
    expect(getWalkFacing(5, 5, 4, 6)).toBe('west');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run client/canvas/__tests__/facing.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Create `client/canvas/facing.ts`**

```typescript
export type ArrivalFacing = 'north' | 'south';
export type Facing = ArrivalFacing | 'east' | 'west';

/** Compute walk-direction facing from tile movement */
export function getWalkFacing(fromCol: number, fromRow: number, toCol: number, toRow: number): Facing {
  const dx = toCol - fromCol;
  const dy = toRow - fromRow;
  if (dx > 0) return 'east';
  if (dx < 0) return 'west';
  if (dy < 0) return 'north';
  return 'south';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run client/canvas/__tests__/facing.test.ts`
Expected: 7 tests PASS

- [ ] **Step 5: Commit**

```bash
git add client/canvas/facing.ts client/canvas/__tests__/facing.test.ts
git commit -m "feat: add facing.ts with Facing type and getWalkFacing()"
```

### Sub-task 2.2: Migrate Facing imports across codebase

- [ ] **Step 1: Update seats.ts**

Delete `export type Facing = 'north' | 'south';` at line 10. Add import:
```typescript
import type { Facing } from './facing';
export type { Facing } from './facing';
```

Update `AgentRenderPosition` interface (lines 213-218) to add `isWalking`:
```typescript
export interface AgentRenderPosition {
  x: number;
  y: number;
  facing: Facing;
  seatType: SeatType | 'desk';
  isWalking: boolean;
}
```

Update `getAgentRenderPosition()` to populate `isWalking` from movement state.

- [ ] **Step 2: Update movement.ts**

Change import at line 6 from `import type { Facing } from './seats'` to `import type { Facing } from './facing'`. Add `getWalkFacing` import.

**Semantic renames (do all together to stay compilable):**
- `MovementDestination.facing` → `arrivalFacing` (this is the seat orientation)
- `AgentMovement.facing` (line 29) → `walkFacing` (this is the dynamic walk direction)
- Update ALL references to these fields within `movement.ts` (`dest.facing` → `dest.arrivalFacing`, `mv.facing` → `mv.walkFacing`, etc.)

Add export:
```typescript
export function getWalkingAgentIds(): string[] {
  return Array.from(movements.keys()).filter(id => {
    const m = movements.get(id);
    return m && m.pathIndex < m.path.length;
  });
}
```

- [ ] **Step 2b: Intermediate compile check after movement.ts rename**

Run: `npx tsc --noEmit`
Expected: Errors in `pathfinding.ts` (still references old `facing` field) — this is expected, fixed in Step 3.

- [ ] **Step 3: Update pathfinding.ts**

Change import at line 9 from `import type { Facing } from './seats'` to `import type { ArrivalFacing } from './facing'`.

Update `MovementDestination.facing` → `arrivalFacing: ArrivalFacing`.

Export `TileCoord` type:
```typescript
export type TileCoord = { col: number; row: number };
```

- [ ] **Step 3b: Intermediate compile check**

Run: `npx tsc --noEmit`
Expected: Should now compile cleanly (movement.ts + pathfinding.ts both updated).

- [ ] **Step 4: Update layout/constants.ts**

Import `ArrivalFacing` from `../facing`. Change `AuxDeskConfig.facing` type to `ArrivalFacing`.

- [ ] **Step 5: Update sprites.ts dispatcher**

Change `facing: 'north' | 'south' = 'south'` to `facing: Facing = 'south'` with import from `./facing`.

- [ ] **Step 6: Update OfficeCanvas.tsx**

After `tickMovement()`, tick walk animation for walking agents:
```typescript
import { getWalkingAgentIds } from './movement';

// After tickMovement(deltaMs):
const walkingIds = getWalkingAgentIds();
for (const id of walkingIds) {
  tickAgentAnim(id, 'walk', deltaMs);
}
```

- [ ] **Step 7: Add agentRender.test.ts**

Create `client/canvas/__tests__/agentRender.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
// Test getAgentRenderPosition facing logic
// These tests validate the core facing persistence behavior

describe('AgentRenderPosition facing', () => {
  it('returns desk arrivalFacing when agent is seated', () => {
    // Agent at south-facing desk → facing south
  });
  it('returns walkFacing when agent is walking', () => {
    // Agent walking east → facing east
  });
  it('returns south when agent is on sofa', () => {
    // Idle agent on sofa → facing south (toward camera)
  });
  it('returns isWalking=true when agent has active path', () => {
    // Walking agent → isWalking true
  });
  it('returns isWalking=false when agent is seated', () => {
    // Seated agent → isWalking false
  });
});
```

Fill in test bodies based on the actual `getAgentRenderPosition` implementation after Step 1 updates.

- [ ] **Step 8: Verify**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors, 99 tests pass (88 + 6 facing + 5 agentRender)

- [ ] **Step 9: Commit**

```bash
git add client/canvas/facing.ts client/canvas/seats.ts client/canvas/movement.ts client/canvas/pathfinding.ts client/canvas/sprites.ts client/canvas/layout/constants.ts client/canvas/OfficeCanvas.tsx
git commit -m "refactor: extract Facing to facing.ts, split arrivalFacing vs walkFacing"
```

---

## Task 3: E/W Directional Sprites

**Files:**
- Create: `client/canvas/spriteBody.ts`
- Modify: `client/canvas/spriteIdentity.ts` (add E/W overlay functions)
- Modify: `client/canvas/sprites.ts` (update dispatcher for 4-way facing)
- Modify: `client/canvas/movement.ts` (compute walkFacing per-tick)
- Modify: `client/store/state.ts` (extend TransitionAgent.renderPos with facing)

### Sub-task 3.1: Create spriteBody.ts with east-facing body

- [ ] **Step 1: Create `client/canvas/spriteBody.ts`**

Move from `sprites.ts`: `drawPrimaryAgentNorth()`, `drawSubAgentSprite()`, `drawSubAgentSpriteNorth()`.

Add new `drawPrimaryEast()`:
```typescript
import { px, type SpriteColors } from './spriteColors';
import { getIdleDy, drawSelectiveOutline } from './spriteStatus';
import type { AgentAnimState } from './agentAnim';
import type { AgentStatus } from '@shared/types';

/** East-facing primary agent — 10×16px side profile */
export function drawPrimaryEast(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  colors: SpriteColors,
  status: AgentStatus,
  frame: number,
  mirror: boolean,  // true = west-facing
  animState?: AgentAnimState,
) {
  ctx.save();
  if (mirror) {
    ctx.translate(Math.round(x + 10), Math.round(y));
    ctx.scale(-1, 1);
    x = 0; y = 0;
  }

  // Head 5×5
  px(ctx, x + 2, y + 1, 5, 5, colors.body);
  px(ctx, x + 2, y + 0, 2, 1, colors.body);  // ear
  // Eye at x+3 (forehead depth — Gemini rec)
  px(ctx, x + 3, y + 3, 1, 1, '#e0e0e8');
  // Face detail
  px(ctx, x + 2, y + 2, 1, 3, colors.screen);

  // Neck
  px(ctx, x + 3, y + 6, 4, 1, colors.body);

  // Body 6×8 with one-arm-forward
  px(ctx, x + 2, y + 7, 6, 6, colors.body);
  px(ctx, x + 2, y + 7, 1, 5, colors.bodyLight);  // arm highlight

  // Legs with walk animation
  const walkFi = animState?.action === 'walk' ? (animState.frameIndex % 4) : 0;
  const legFrames = [
    { lx: x + 3, rx: x + 6 },  // 0: contact
    { lx: x + 2, rx: x + 6 },  // 1: left forward
    { lx: x + 3, rx: x + 6 },  // 2: contact
    { lx: x + 3, rx: x + 7 },  // 3: right forward
  ];
  const lf = legFrames[walkFi] ?? legFrames[0];
  px(ctx, lf.lx, y + 13, 2, 2, colors.shadow);
  px(ctx, lf.rx, y + 13, 2, 2, colors.shadow);

  // Selective outline — shadow on back edge (left for east, right for west handled by mirror)
  px(ctx, x + 2, y + 1, 1, 1, colors.shadow);  // head back
  px(ctx, x + 2, y + 7, 1, 6, colors.shadow);   // body back edge

  ctx.restore();
  // ← mirror ends here; overlays drawn in world-space below
}
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add client/canvas/spriteBody.ts client/canvas/sprites.ts
git commit -m "feat: add spriteBody.ts with E/W side-view body"
```

### Sub-task 3.2: Add E/W identity overlays

- [ ] **Step 1: Add E/W overlay functions to `spriteIdentity.ts`**

```typescript
import type { Facing } from './facing';

/** Draw identity-specific accessory for E/W facing (world-space, after body mirror) */
export function drawIdentityOverlayEW(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  colors: SpriteColors,
  identity: string | undefined,
  facing: Facing,
  frame: number,
  status: AgentStatus,
) {
  if (!identity) return;

  const isEast = facing === 'east';
  const headCenterX = x + 5;
  const headY = y;

  if (identity === 'claude') {
    // Halo — symmetric, same both directions
    if (status !== 'blocked' && status !== 'waiting') {
      const haloFrame = Math.floor(frame / 30) % 3;
      if (haloFrame === 0) {
        px(ctx, headCenterX - 1, headY - 2, 2, 1, colors.accent);
      } else if (haloFrame === 1) {
        px(ctx, headCenterX - 2, headY - 3, 1, 1, colors.accent);
        px(ctx, headCenterX + 1, headY - 3, 1, 1, colors.accent);
      } else {
        px(ctx, headCenterX - 1, headY - 2, 2, 1, colors.accent);
        px(ctx, headCenterX - 3, headY - 2, 1, 1, colors.screen);
        px(ctx, headCenterX + 2, headY - 2, 1, 1, colors.screen);
      }
    }
  } else if (identity === 'codex') {
    // Visor on face side
    if (status !== 'blocked') {
      const visorPulse = 0.5 + 0.5 * Math.sin(frame * 0.1);
      const visorX = isEast ? x + 2 : x + 7;
      ctx.save(); ctx.globalAlpha = visorPulse;
      px(ctx, visorX, y + 3, 1, 2, colors.accent);
      ctx.restore();
    }
  } else if (identity === 'gemini') {
    // Scarf trails behind
    const scarfX = isEast ? x + 8 : x - 2;
    const scarfPattern = [colors.bodyLight, colors.body, colors.bodyLight, colors.body];
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.globalAlpha = 1 - i * 0.15;
      px(ctx, scarfX + (isEast ? i : -i), y + 6, 1, 1, scarfPattern[i % 4]);
      ctx.restore();
    }
  }
}
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add client/canvas/spriteIdentity.ts
git commit -m "feat: add E/W identity overlay functions"
```

### Sub-task 3.3: Update dispatcher + movement for 4-way facing

- [ ] **Step 1: Update `drawAgent` in sprites.ts**

Add E/W cases to the switch statement as shown in spec. Set `dy = 0` for walking agents. Override sub-agents to south during E/W walks.

- [ ] **Step 2: Update movement.ts — compute walkFacing per-tick**

In `getWalkPosition()`, after advancing `pathIndex`, call `getWalkFacing()` to set `agent.walkFacing`. When walk completes, revert to `destination.arrivalFacing`.

- [ ] **Step 3: Update store/state.ts — extend TransitionAgent.renderPos**

1. Add `facing: Facing` to `TransitionAgent.renderPos` type (state.ts:27)
2. Update `snapshotRenderPos()` (state.ts:361-372) — the input `Record<string, {x,y}>` must become `Record<string, {x,y,facing}>`. Update the call site in `OfficeCanvas.tsx` (or wherever `snapshotRenderPos` is invoked) to pass each agent's current facing from their render position.
3. Update archive renderer blocks at `renderer.ts:772,783` to read `trans.renderPos.facing` and pass to `drawAgent`.

- [ ] **Step 4: Verify**

Run: `npx tsc --noEmit && npx vitest run`
Visual: Agents face walk direction, revert to desk facing on arrival.

- [ ] **Step 5: Commit**

```bash
git add client/canvas/sprites.ts client/canvas/movement.ts client/store/state.ts client/canvas/renderer.ts
git commit -m "feat: 4-way directional sprites — agents face walk direction"
```

---

## Task 4: Tool-Specific Monitor VFX

**Files:**
- Create: `client/canvas/__tests__/spriteStatus.test.ts`
- Modify: `client/canvas/spriteStatus.ts` (add `extractToolHint`)
- Modify: `client/canvas/layout/props.ts` (extend `drawMonitorScreenContent`)
- Modify: `client/canvas/renderer.ts` (pass toolHint to monitor draw, move ambient glow)

### Sub-task 4.1: extractToolHint with tests

- [ ] **Step 1: Write failing test**

Create `client/canvas/__tests__/spriteStatus.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { extractToolHint } from '../spriteStatus';

describe('extractToolHint', () => {
  it('returns read for Claude using Read', () => {
    expect(extractToolHint('Using Read on file.ts', 'claude')).toBe('read');
  });
  it('returns read for Claude using Grep', () => {
    expect(extractToolHint('Using Grep to search', 'claude')).toBe('read');
  });
  it('returns write for Claude using Edit', () => {
    expect(extractToolHint('Using Edit on main.ts', 'claude')).toBe('write');
  });
  it('returns write for Claude using Bash', () => {
    expect(extractToolHint('Using Bash to run tests', 'claude')).toBe('write');
  });
  it('returns active for Codex with displayActivity', () => {
    expect(extractToolHint('Working on task', 'codex')).toBe('active');
  });
  it('returns active for Gemini with displayActivity', () => {
    expect(extractToolHint('Reviewing code', 'gemini')).toBe('active');
  });
  it('returns null for empty displayActivity', () => {
    expect(extractToolHint(undefined, 'claude')).toBeNull();
    expect(extractToolHint('', 'claude')).toBeNull();
  });
  it('returns null for idle agents', () => {
    expect(extractToolHint(undefined, 'codex')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run client/canvas/__tests__/spriteStatus.test.ts`

- [ ] **Step 3: Implement extractToolHint in spriteStatus.ts**

Add the function as defined in the spec. Handle empty string as null.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run client/canvas/__tests__/spriteStatus.test.ts`
Expected: 8 tests PASS

- [ ] **Step 5: Commit**

```bash
git add client/canvas/spriteStatus.ts client/canvas/__tests__/spriteStatus.test.ts
git commit -m "feat: add extractToolHint() for tool-specific monitor VFX"
```

### Sub-task 4.2: Extend drawMonitorScreenContent

- [ ] **Step 1: Update `drawMonitorScreenContent` in `layout/props.ts`**

Extend signature with `animFrame: number` and `toolHint?: 'read' | 'write' | 'active' | null`.

Add VFX rendering after existing content lines:
- `'read'`: 2px blue gradient beam sweeping top→bottom
- `'write'`: 2-3 colored lines scrolling upward
- `'active'`: brighter alpha + bouncing 1px bar
- `null`: existing behavior unchanged

- [ ] **Step 2: Move `drawMonitorAmbientGlow` from ensureBgCache to per-frame**

In `renderer.ts`, move the `drawMonitorAmbientGlow` calls from `ensureBgCache()` (lines 148-152) into the workstation loop in `render()`, right after `drawMonitorScreenContent`. Pass `toolHint` to shift glow color.

**Note for Task 5:** After renderer decomposition, this per-frame ambient glow call should land in `renderBackground.ts` alongside other dynamic per-frame background elements (lamp glows, window sky). Sub-task 5.5 must account for this.

- [ ] **Step 3: Update renderer workstation loop**

In `renderer.ts` workstation loop (lines 386-400), get agent for each workstation, extract tool hint, pass to `drawMonitorScreenContent`:
```typescript
const agentId = Object.keys(state.agents.active).find(id => state.agents.active[id]?.identity === wsId);
const agent = agentId ? state.agents.active[agentId] : undefined;
const toolHint = agent ? extractToolHint(agent.displayActivity, agent.identity) : null;
drawMonitorScreenContent(c, ws.deskX, ws.deskY, colors.bodyLight, alpha, ws.monitorOffsetX, ws.monitorOffsetY, animFrame, toolHint);
```

- [ ] **Step 4: Verify**

Run: `npx tsc --noEmit && npx vitest run`
Visual: Start a Claude session, use Read/Edit tools — monitor should show blue beam / green scroll.

- [ ] **Step 5: Commit**

```bash
git add client/canvas/layout/props.ts client/canvas/renderer.ts
git commit -m "feat: tool-specific monitor VFX — Read/Write for Claude, generic for others"
```

---

## Task 5: renderer.ts Incremental Decomposition

**Files:**
- Create: `client/canvas/renderShared.ts`
- Create: `client/canvas/renderEffects.ts`
- Create: `client/canvas/renderAgents.ts`
- Create: `client/canvas/renderOverlays.ts`
- Create: `client/canvas/renderBackground.ts`
- Modify: `client/canvas/renderer.ts` (slim to orchestrator)

**Hard rule:** Each sub-task is a pure code move with ZERO behavior change.

### Sub-task 5.1: Extract renderShared.ts

- [ ] **Step 1: Create `client/canvas/renderShared.ts`**

Move from `renderer.ts`:
- `RenderFrameContext` interface (new, wrapping existing params)
- `hashStr()` function (lines 947-953)
- `getTransitionAlpha()` function (lines 939-945)
- `isStaleAgent()` function (lines 50-53)
- `AgentLabelInfo` interface
- Type imports shared across layers

- [ ] **Step 2: Update renderer.ts to import from renderShared**

- [ ] **Step 3: Verify**

Run: `npx tsc --noEmit && npx vitest run`

- [ ] **Step 4: Commit**

```bash
git add client/canvas/renderShared.ts client/canvas/renderer.ts
git commit -m "refactor: extract renderShared.ts — types and helpers"
```

### Sub-task 5.2: Extract renderEffects.ts

- [ ] **Step 1: Move dust motes, vignette, circadian overlay to `renderEffects.ts`**

- [ ] **Step 2: Verify** — `npx tsc --noEmit && npx vitest run`

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderEffects.ts client/canvas/renderer.ts
git commit -m "refactor: extract renderEffects.ts — dust motes, vignette, circadian"
```

### Sub-task 5.3: Extract renderAgents.ts

- [ ] **Step 1: Move primary agent + sub-agent enqueue logic to `renderAgents.ts`**

This includes sprites, shadows, selection glow, heartbeat glow. All closures capturing agent state become parameters via `RenderFrameContext`.

- [ ] **Step 2: Verify** — `npx tsc --noEmit && npx vitest run`

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderAgents.ts client/canvas/renderer.ts
git commit -m "refactor: extract renderAgents.ts — primary and sub-agent rendering"
```

### Sub-task 5.4: Extract renderOverlays.ts

- [ ] **Step 1: Move bubbles, parent links, labels, foreground furniture, handoff arcs, huddle zones to `renderOverlays.ts`**

- [ ] **Step 2: Verify** — `npx tsc --noEmit && npx vitest run`

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderOverlays.ts client/canvas/renderer.ts
git commit -m "refactor: extract renderOverlays.ts — bubbles, links, labels, foreground"
```

### Sub-task 5.5: Extract renderBackground.ts

- [ ] **Step 1: Move `ensureBgCache()` and dynamic background elements to `renderBackground.ts`**

- [ ] **Step 2: Verify** — `npx tsc --noEmit && npx vitest run`

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderBackground.ts client/canvas/renderer.ts
git commit -m "refactor: extract renderBackground.ts — bgCache and dynamic background"
```

### Sub-task 5.6: Final orchestrator cleanup

- [ ] **Step 1: Clean renderer.ts to orchestrator pattern**

Should contain only: `buildFrameContext()`, `render()` calling layer functions, sort + draw, output updates. Target: ~150 lines.

- [ ] **Step 2: Full regression check**

Run: `npx tsc --noEmit && npx vitest run`
Visual: Compare screenshot with Step 5 baseline — pixel-identical expected.
Check: demo mode, agent click/select, inspector drawer, compact mode.

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderer.ts
git commit -m "refactor: renderer.ts is now a thin orchestrator — decomposition complete"
```

### Sub-task 5.7: Add Playwright smoke test

- [ ] **Step 1: Install Playwright**

Run: `npm install -D @playwright/test && npx playwright install chromium`

- [ ] **Step 2: Create `playwright.config.ts`**

```typescript
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  webServer: {
    command: 'npm run dev',
    port: 5173,
    reuseExistingServer: true,
  },
  use: { baseURL: 'http://localhost:5173' },
});
```

- [ ] **Step 3: Create `e2e/smoke.spec.ts`**

```typescript
import { test, expect } from '@playwright/test';

test('office renders with agents', async ({ page }) => {
  await page.goto('http://localhost:5173');
  await page.waitForTimeout(2000);
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(page).toHaveScreenshot('office-baseline.png', { maxDiffPixelRatio: 0.01 });
});

test('compact mode renders', async ({ page }) => {
  await page.goto('http://localhost:5173?view=compact');
  await page.waitForTimeout(1000);
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
});
```

- [ ] **Step 4: Run and capture baseline**

Run: `npx playwright test e2e/smoke.spec.ts --update-snapshots`

- [ ] **Step 5: Commit**

```bash
git add e2e/ playwright.config.ts package.json package-lock.json
git commit -m "test: add Playwright smoke test for renderer regression"
```

---

## Task 6: Pixel Cat Movement + Personality

**Files:**
- Create: `client/canvas/__tests__/catMovement.test.ts`
- Modify: `client/canvas/pet.ts` (rewrite with walk state)
- Modify: `client/canvas/pathfinding.ts` (export TileCoord)
- Modify: `client/canvas/renderEffects.ts` or `renderAgents.ts` (cat in drawable queue)

### Sub-task 6.1: Export pathfinding helpers + write cat tests

- [ ] **Step 1: Export `TileCoord` from pathfinding.ts**

```typescript
export type TileCoord = { col: number; row: number };
```

**Note:** `getGrid()` lives in `movement.ts` (line 44), NOT `pathfinding.ts`. Cat should import `bfs` and `worldToTile`/`tileToWorld` from `pathfinding.ts`, and import `getGrid` from `movement.ts` (or access the grid through `initMovement` which builds and caches it). Do NOT duplicate grid construction in `pathfinding.ts`.

- [ ] **Step 2: Write cat movement test**

Create `client/canvas/__tests__/catMovement.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { getCatTargetForPhase, CAT_POSITIONS } from '../pet';

describe('cat movement', () => {
  it('returns correct position for dawn', () => {
    const pos = getCatTargetForPhase('dawn');
    const expected = CAT_POSITIONS.find(p => p.phases.includes('dawn'));
    expect(pos).toEqual(expected);
  });
  it('returns correct position for night', () => {
    const pos = getCatTargetForPhase('night');
    const expected = CAT_POSITIONS.find(p => p.phases.includes('night'));
    expect(pos).toEqual(expected);
  });
  it('returns different positions for different phases', () => {
    const dawn = getCatTargetForPhase('dawn');
    const night = getCatTargetForPhase('night');
    expect(dawn).not.toEqual(night);
  });
});
```

- [ ] **Step 3: Verify test fails**

Run: `npx vitest run client/canvas/__tests__/catMovement.test.ts`

- [ ] **Step 4: Commit**

```bash
git add client/canvas/pathfinding.ts client/canvas/__tests__/catMovement.test.ts
git commit -m "test: add cat movement tests + export TileCoord from pathfinding"
```

### Sub-task 6.2: Rewrite pet.ts with walk state

- [ ] **Step 1: Rewrite `pet.ts`**

Replace fade-based transitions with BFS-based walking:
- Import `bfs`, `worldToTile`, `tileToWorld`, `TileCoord` from `pathfinding.ts`
- Add `CatState` interface with walk state, path, personality timer
- `updateCat()` now computes BFS path when target changes, advances along path at 500ms/tile
- `drawCat()` accepts walk state, draws 2-frame leg alternation when walking
- Add personality: stretch on arrival (800ms), tail flick every ~120 frames (400ms), 20% pause-and-look mid-path (1s, face south)
- Export `getCatTargetForPhase` for testing
- Export `getCatDrawable()` returning `{ sortY, layer, draw }` for drawable queue integration

- [ ] **Step 2: Run cat tests**

Run: `npx vitest run client/canvas/__tests__/catMovement.test.ts`

- [ ] **Step 3: Commit**

```bash
git add client/canvas/pet.ts
git commit -m "feat: pixel cat walks between spots with personality animations"
```

### Sub-task 6.3: Integrate cat into drawable queue

- [ ] **Step 1: Move cat from direct draw to drawable queue**

In `renderAgents.ts` (or `renderer.ts` orchestrator), replace the direct `updateCat(); drawCat()` calls with:
```typescript
updateCat(circadian);
const catDrawable = getCatDrawable(animFrame);
if (catDrawable) drawables.push(catDrawable);
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit && npx vitest run`
Visual: Cat walks between spots, correct occlusion with furniture/agents.

- [ ] **Step 3: Commit**

```bash
git add client/canvas/renderer.ts client/canvas/pet.ts
git commit -m "feat: cat enters drawable queue for correct occlusion"
```

---

## Final: Version bump + changelog

- [ ] **Step 1: Update package.json version**

Change `"version": "0.12.0"` to `"version": "0.13.0"`.

- [ ] **Step 2: Update CHANGELOG.md**

Add Phase 13 entry at top with all features.

- [ ] **Step 3: Update project memory**

Update `docs/PHASE_12.md` successor reference. Create `docs/PHASE_13.md` if needed.

- [ ] **Step 4: Final commit**

```bash
git add package.json CHANGELOG.md docs/
git commit -m "chore: bump to v0.13.0 — Phase 13 complete"
```
