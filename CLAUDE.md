# Agent Cottage

## Project Overview

Pixel-art office visualization for monitoring AI coding agent (Claude, Codex, Gemini) workflows in real-time. 480x270 canvas, procedural `fillRect` only (no sprite sheets), event-sourced backend.

## Tech Stack

- **Frontend:** Vite + React 19 + TypeScript + Canvas 2D + Zustand
- **Backend:** Express 5 + WebSocket + JSONL persistence
- **Tests:** Vitest (run `npx vitest run`)
- **Typecheck:** `npx tsc --noEmit`

## Architecture

### Event Pipeline
```
Claude hooks / office-dispatch.sh / office-emit.sh
  → /ingest/{claude,codex,gemini,manual}
  → Normalizer (per-source)
  → ProjectionEngine (agents, tasks, workflows, timeline, session, tokens, attention)
  → WebSocket broadcast → Client store → Canvas + UI panels
```

### Key Directories
- `client/canvas/` — Pixel-art rendering pipeline (renderer, sprites, layout, movement, effects)
- `client/components/` — React UI panels (TopBar, AgentDetail, AttentionQueue, OpsDigest, TaskBoard, EventLog, TranscriptDrawer)
- `client/store/` — Zustand state + WebSocket connection
- `server/normalizers/` — Per-source event normalization (Claude=rich hooks, Codex/Gemini=dispatch wrapper)
- `server/projections/` — Event-sourced projections + IssueEvaluator (attention system)
- `server/transcripts/` — JSONL transcript parser, indexer, linker
- `shared/` — Types, capabilities, attention interfaces
- `scripts/` — Hook relay, event emission, dispatch wrapper, doctor, skill installer
- `skills/` — Portable Claude Code skills (installed via `scripts/install-skills.sh`)
- `config/` — Attention thresholds

### Canvas Rendering Layers
```
renderBackground.ts  — bgCache (static furniture) + dynamic (monitors, lamps, all-clear LED)
renderAgents.ts      — Primary + sub-agent sprites with animations
renderOverlays.ts    — Huddle zones, handoff arcs, furniture foreground, desk indicators, ops overlay
renderEffects.ts     — Dust motes, particles
renderer.ts          — Thin orchestrator (~100 lines)
```

### Sprite System
- 10x16px procedural sprites, 4-direction facing (N/S/E/W)
- Files: spriteColors, spriteStatus, spriteIdentity, spriteBody, spriteUI
- Identity accessories: Claude=halo, Codex=visor, Gemini=scarf

### Attention System (Phase 14)
- `IssueEvaluator` — server-side, projection-like service (evaluate/getState/reset)
- 8 issue classes: blocked_agent, waiting_on_user, orphaned_task, stalled_handoff, silent_cost_burn, stuck_swarm, session_drift, stalled_workflow
- `SourceCapabilities` — per-source fidelity matrix (exact/inferred/none)
- `sourceConfidence` on `AttentionItem` — inferred data never shown as exact
- `MAX_OPS_OVERLAY_ALPHA = 0.08` — ambient visual cues never exceed this

## Important Constraints

- **Procedural only** — all sprites and furniture via `fillRect`. No sprite sheets for characters
- **Event truth vs confidence** — `CanonicalEvent` carries what happened; `SourceCapabilities` + `AttentionItem.sourceConfidence` carry how much to trust it. Never conflate these
- **archive_agent safety** — NEVER for primary agents, NEVER during active work, ONLY for stale sub-agents (>10min idle, no task, not blocked). Server-side guard in `server/routes/ingest.ts`
- **Attention is server-driven** — client renders only what server evaluates. No client-side parallel heuristics
- **Circadian stays dominant** — ops overlays are additive tints, never replace the circadian system

## Commands

```bash
npm run dev          # Start both servers (backend :3001, frontend :5173)
npm run typecheck    # npx tsc --noEmit
npm test             # npx vitest run
npm run doctor       # Check hook wiring
```

## Scripts

| Script | Purpose |
|--------|---------|
| `office-hook.sh` | Claude Code hook relay → `/ingest/claude` |
| `office-emit.sh` | Workflow event emission (tasks, handoffs, sessions) |
| `office-dispatch.sh` | Wrap Codex/Gemini CLI with auto status + session tracking |
| `office-doctor.sh` | Hook diagnostic + auto-repair (`--fix`) |
| `install-skills.sh` | Install Claude Code skills with correct paths |
