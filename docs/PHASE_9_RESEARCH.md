# Phase 9 Competitive Research & Brainstorming Report

> **Date:** 2026-03-16
> **Researchers:** Claude (lead + 3 sub-agents), Gemini, Codex
> **Status:** Agent Office v0.8.0 (Phase 8 complete)

---

## 0. Strategic Tension — Two Schools of Thought

All three agents agreed on the gap analysis but **diverged sharply on Phase 9 direction**:

| Agent | Philosophy | Top Recommendations |
|-------|-----------|---------------------|
| **Gemini** | "The Living Office" — chase visual charm & game feel | A* pathfinding, layout editor, autonomous idle, audio, cost heatmap |
| **Codex** | "Operator Truth" — don't chase game-ification | Transcript inspector, cost telemetry, adapter layer, compact companion mode |
| **Claude** | Hybrid — pathfinding is table stakes, but operator features are our moat | Walking + idle life first (visual parity), then token analytics (operator gap) |

**Codex's key argument:** *"Phase 9 should not chase full game-ification. The strongest move is to keep Agent Office's workflow-truth advantage and add missing operator features first: transcript inspection, cost telemetry, and broader adapter support."*

**Gemini's key argument:** *"Every competitor has walking. Without pathfinding, we look like a dashboard with sprites, not a living office."*

**The real question:** Are we building a **monitoring tool** (Codex's direction) or a **living workspace** (Gemini's direction)? The answer is probably both — but Phase 9 needs to pick a center of gravity.

---

## 1. Competitive Landscape — 15 Projects Analyzed

The "pixel-art agent office" space has exploded since early 2025. Here's what exists:

### Tier 1: Direct Competitors (same concept, active)

| Project | Platform | Stars | Key Differentiator |
|---------|----------|-------|--------------------|
| **[Pixel Agents](https://github.com/pablodelucca/pixel-agents)** | VS Code Extension | ~4.5k | Layout editor, 6 character sprites, JSONL file watching |
| **[Pixel Agent Desk](https://github.com/Mgpixelart/pixel-agent-desk)** | Electron App | ~65 | A* pathfinding, token/cost analytics, PiP mode, particle effects |
| **[Agent-Office (harishkotra)](https://github.com/harishkotra/agent-office)** | Web (Phaser+React) | Active | Self-growing teams, Ollama-powered, agents hire interns |
| **[Claw-Empire](https://github.com/GreenSheep01201/claw-empire)** | Local-first | Active | 600+ skill catalog, CEO metaphor, git worktree isolation per agent |
| **[OpenClaw Office](https://github.com/WW-AI-Lab/openclaw-office)** | Web (npx install) | Active | Dual 2D isometric + 3D view, full console (Channels, Cron, Settings) |

### Tier 2: Adjacent / Inspirational

| Project | Stars | What We Can Learn |
|---------|-------|-------------------|
| **[Agent Town](https://github.com/geezerrrr/agent-town)** | Active | Town metaphor: Library = memory, Workshop = skills, Marketplace = skill acquisition |
| **[AI Town (a16z)](https://github.com/a16z-infra/ai-town)** | ~9.4k | Convex backend, pixi-react rendering, simulation engine architecture |
| **[Stanford Generative Agents](https://github.com/joonspk-research/generative_agents)** | ~20.6k | Memory stream (observe → reflect → plan), emergent social behaviors |
| **[AgentsView](https://github.com/wesm/agentsview)** | Active | Analytics: heatmaps, velocity metrics, tool usage, SQLite session indexing |
| **[VoltAgent](https://github.com/VoltAgent/voltagent)** | ~5.1k | Flowchart workflow visualization, execution traces |
| **[Mission Control](https://github.com/jeturing/mission-control)** | Active | Hybrid: traditional dashboard grid + pixel office view toggle |
| **[Star-Office-UI]** | Active | Cozy aesthetic: fireplace, pets, mountain lodge theme |
| **[AgentRoom](https://github.com/liuyixin-louis/agentroom)** | Active | Tauri desktop app, transcript browsing, search, per-project offices, token dashboard |
| **[Multi-Agent Dashboard](https://github.com/TheAIuniversity/multi-agent-dashboard)** | Active | WebSockets + SQLite, analytics, AI-generated summaries |
| **[ctrl / Bulletproof](https://bulletproof.sh/)** | Active | Session inspector, cost tracking, layout/themes, multi-machine, sharing |

---

## 2. Deep Dive — Two Primary Competitors

### 2A. Pixel Agents (pablodelucca) — 4.5k stars

**Platform:** VS Code Extension (WebviewViewProvider)
**Stack:** React 19 + Vite + Canvas 2D + TypeScript
**Agent Source:** Claude Code JSONL transcript file watching (hybrid `fs.watch` + 2s polling)

**Standout Features:**
- **Full layout editor** — Tile-based with 7 floor patterns, wall auto-tiling (16 bitmask pieces), furniture catalog with rotation/state toggles, drag-to-move, undo/redo (50 levels), grid expansion up to 64x64
- **BFS pathfinding** — Characters walk between desks, wander when idle
- **6 pre-colored character sprites** from JIK-A-4's Metro City pack (7 frames × 3 directions)
- **Matrix spawn/despawn effect** — Digital rain per-pixel animation
- **Sound notifications** — Web Audio API two-note chime on completion
- **Cross-window layout persistence** — `~/.pixel-agents/layout.json` with atomic writes + file watching
- **HSBC colorization** — Photoshop-style recoloring for floors and furniture
- **Sub-agent visualization** — Child characters with negative IDs near parent
- **Permission speech bubbles** — Amber "..." when waiting for user input

**Architecture Notes:**
- 7-stage asset pipeline with Claude Vision auto-metadata
- Per-character seat blocking (`withOwnSeatUnblocked`)
- 300ms tool-done delay to prevent React batching hiding brief active states
- Their `CLAUDE.md` is an extraordinary ~400-line compressed reference

### 2B. Pixel Agent Desk (Mgpixelart) — 65 stars

**Platform:** Standalone Electron App
**Stack:** JavaScript + HTML5 Canvas + Node.js
**Agent Source:** Claude Code hooks posting JSON via HTTP to localhost

**Standout Features:**
- **A* pathfinding on collision map image** — Uses a WebP image's alpha channel as walkability data (transparent = walkable, opaque = blocked). Artists paint the collision map visually.
- **Layer-composited rendering** — Background → laptop objects → Y-sorted characters → foreground → particles
- **Particle effects system** — Confetti (completion), warning triangles (errors), floating code chars (focus), expanding rings (state changes)
- **Laptop state binding** — Physical laptop sprites open/close based on agent activity
- **Web dashboard** — 3 views: Overview (floorplan + KPI), Activity Mesh (GitHub-style heatmap), Token Usage (cost analytics with model breakdowns)
- **Picture-in-Picture mode** — Floating mini-window
- **Token/cost analytics** — Real-time session cost tracking per model
- **Deterministic avatar hashing** — Consistent avatar assignment via ID hash
- **State debouncing** — 500ms Working-to-Thinking (same approach as ours!)

---

## 3. Feature Gap Analysis

### What We're MISSING (Gaps)

| Gap | Found In | Impact |
|-----|----------|--------|
| **Walking / pathfinding** | Pixel Agents (BFS), Pixel Agent Desk (A*), Agent Town, harishkotra | HIGH — #1 visual gap. Fade/teleport feels like a dashboard, not a living office |
| **Layout editor** | Pixel Agents (full tile editor), harishkotra | HIGH — User customization creates ownership and engagement |
| **Token/cost analytics** | Pixel Agent Desk, AgentsView | MEDIUM — Users care about cost of agentic work |
| **Autonomous idle behaviors** | harishkotra (water cooler, chat), Stanford Generative Agents | MEDIUM — Idle agents just sitting on sofa feels lifeless |
| **Sound/audio** | Pixel Agents (completion chime) | LOW-MEDIUM — Adds sensory depth |
| **Spawn/despawn effects** | Pixel Agents (Matrix rain) | LOW — Visual polish gap |
| **VS Code / IDE integration** | Pixel Agents | MEDIUM — Reaches devs in their environment |
| **Dual view modes** | OpenClaw Office, Mission Control | LOW — Dashboard + pixel toggle |

### What We HAVE That Others DON'T (Our Strengths)

| Strength | Details |
|----------|---------|
| **Multi-agent orchestration** | Claude + Codex + Gemini as first-class primary agents (most competitors are Claude-only) |
| **Two-channel architecture** | Activity (free hooks) + Workflow (intentional milestones) — architecturally superior |
| **Attention Queue** | Intervention inbox (blocked, stale, unassigned, stalled) — no competitor has this |
| **Workflow Health Board** | Per-workflow active/slowing/stalled indicators |
| **Dynamic huddle relocation** | Agents cluster by workflowId on handoff — unique spatial feature |
| **Handoff arcs** | Visual paper arc animation between agents |
| **office-dispatch wrapper** | Zero-token status tracking for hookless agents (Codex/Gemini) |
| **Hook doctor** | Self-diagnostic + auto-repair for hook wiring |
| **Event-sourced projections** | Full state reconstruction from event log — most competitors use mutable state |
| **Ghost auto-cleanup** | Server-side 60s sweep with 10min threshold |

### Our Unique Position

We are the **only project** that:
1. Natively supports multiple AI agent providers (Claude + Codex + Gemini)
2. Has a proper event-sourced architecture with projections
3. Provides workflow-level orchestration (not just session monitoring)
4. Offers an attention/intervention system for blocked agents

Most competitors focus on **visualization only** for **Claude Code only**. We do **orchestration + visualization** for **multi-agent workflows**.

---

## 4. Phase 9 Feature Candidates

Based on all research, here are the highest-impact features ranked by gap severity × feasibility:

### A. Walking & Pathfinding (Priority: CRITICAL)

**What:** Replace fade/teleport with actual character walking. Grid-based A* or BFS pathfinding.
**Why:** Every single competitor has this. It's the #1 visual gap. Without it, we look like a dashboard with sprites, not a living office.
**Complexity:** M/L
**Inspired by:** Pixel Agent Desk (A* on collision map), Pixel Agents (BFS), all game-engine competitors
**Approach options:**
- **Option A (Pixel Agent Desk style):** Collision map as image — artists paint walkability
- **Option B (Pixel Agents style):** Tile grid with seat blocking — simpler, fits our layout system
- **Option C:** Simple waypoint system — pre-defined paths between furniture, no grid needed

### B. Autonomous Idle Behaviors (Priority: HIGH)

**What:** Idle agents don't just sit on sofa — they walk to water cooler, stand near server rack, chat with other idle agents via speech bubbles.
**Why:** Makes the office feel alive. Current sofa behavior is a dead end visually.
**Complexity:** M (depends on pathfinding being done first)
**Inspired by:** harishkotra/agent-office, Stanford Generative Agents
**Dependencies:** Requires walking/pathfinding (Feature A)

### C. Layout Editor v1 (Priority: HIGH)

**What:** "Build Mode" — drag furniture, reposition desks, change floor/wall textures. Save to `layout.json`.
**Why:** User customization = ownership = engagement. Pixel Agents (4.5k stars) proves this is a killer feature.
**Complexity:** L
**Inspired by:** Pixel Agents (full tile editor with 7 floor patterns, wall auto-tiling, furniture catalog)
**Note:** Our 4-module layout system (constants/furniture/props/room) would need a config-driven refactor

### D. Token/Cost Analytics Overlay (Priority: MEDIUM)

**What:** Track token usage and cost from hook payloads. Show as heatmap overlay, per-agent cost badges, or dashboard panel.
**Why:** Cost visibility is a major user pain point for agentic work. Pixel Agent Desk makes this central.
**Complexity:** M
**Inspired by:** Pixel Agent Desk (token analytics + cost), AgentsView (heatmaps, velocity metrics)

### E. Spawn/Despawn Effects (Priority: MEDIUM)

**What:** Matrix-style digital rain when agents spawn, confetti particles on task completion, expanding rings on state changes.
**Why:** Visual polish that makes state transitions feel meaningful.
**Complexity:** S
**Inspired by:** Pixel Agents (Matrix rain), Pixel Agent Desk (confetti + particles)

### F. Sound Design (Priority: LOW-MEDIUM)

**What:** Subtle 8-bit audio: keyboard clacking (typing), ping (task complete), ambient office hum.
**Why:** Adds sensory depth. One competitor has completion chimes.
**Complexity:** S
**Inspired by:** Pixel Agents (Web Audio API chime)

### G. Session Search + Transcript Inspector (Priority: MEDIUM — Codex's #1 pick)

**What:** Per-agent and per-workflow transcript browsing, keyword search, event-to-transcript linking.
**Why:** AgentRoom, ctrl, and Multi-Agent Dashboard all make inspection a first-class feature. Reinforces our "companion usefulness" direction.
**Complexity:** M
**Inspired by:** AgentRoom (Tauri, transcript browsing + search), ctrl/Bulletproof (session inspector)

### H. Always-On Compact Companion (Priority: MEDIUM)

**What:** Mini-map view with attention count, blocked agents, active workflows, and quick terminal focus. PiP-style floating window.
**Why:** Pixel Agent Desk and ctrl validate persistent ambient visibility. Users want to glance, not switch tabs.
**Complexity:** M
**Inspired by:** Pixel Agent Desk (PiP), ctrl (compact view)

### I. Multi-Adapter Ingestion Layer (Priority: MEDIUM-LOW for Phase 9)

**What:** Formal adapter system for Codex, Gemini, Cline, Aider, OpenCode JSONL emitters with source confidence indicators.
**Why:** The market is moving to multi-agent, multi-tool monitoring. We already support 3 agents but the adapter layer isn't formalized.
**Complexity:** M/L
**Inspired by:** AgentRoom (multi-agent Tauri), ctrl (multi-machine)

### J. VS Code Extension Port (Priority: MEDIUM but LARGE scope)

**What:** Package Agent Office as a VS Code WebView extension.
**Why:** Reaches devs where they work. Pixel Agents' 4.5k stars vs our niche proves distribution matters.
**Complexity:** L/XL
**Note:** Our browser-based approach has broader reach (works everywhere), but VS Code is where devs live

---

## 5. Cross-Agent Discussion Summary

### Gemini's Recommendations
Theme: **"The Living Office"**
1. A* Pathfinding & Walking (M/L) — from Pixel Agent Desk
2. Visual Layout Editor (L) — from Pixel Agents
3. Worker Autonomy / Social Idle (M) — from harishkotra
4. Cozy Audio (S) — differentiator
5. Cost & Token Heatmap (M) — from Pixel Agent Desk

Proposed roadmap: 9a (Spatial Intelligence) → 9b (Creative Agency) → 9c (Social Presence) → 9d (Sensory Polish)

### Claude's Research Findings
- **12 projects analyzed** across 3 sub-agents
- Key insight: we're the only multi-agent orchestrator; competitors are visualization-only
- Strongest signal: pathfinding + layout editor are table stakes now
- Novel finding: collision-map-as-image approach (Pixel Agent Desk) is elegant
- Novel finding: Agent Town's spatial metaphors (Library = memory, Workshop = skills) could inspire future phases

### Codex's Focus Areas
- Engineering feasibility analysis (still completing)
- Web search for additional competitors
- Emphasis on concrete implementation approaches

---

## 6. Proposed Phase 9 Plan — Two Options

### Option A: "The Living Office" (Gemini-aligned)
*Center of gravity: visual parity with competitors, then operator features.*

| Sub-phase | Feature | Size | Risk |
|-----------|---------|------|------|
| **9a** | Walking & pathfinding (BFS grid, waypoints, Y-sort) | M | Medium — touches renderer heavily |
| **9b** | Autonomous idle life (wander, water cooler, chat bubbles) | M | Low — builds on 9a |
| **9c** | Particle & audio polish (spawn effects, confetti, 8-bit audio) | S | Low |
| **9d** | Token analytics (per-agent cost badges, session cost in TopBar) | M | Low |

**Pros:** Closes the #1 visual gap. Makes the office feel alive. High user delight.
**Cons:** Walking is complex and doesn't improve operator utility. Risk of "game engine creep."

### Option B: "Operator Truth+" (Codex-aligned)
*Center of gravity: deepen our unique strengths, add missing operator features.*

| Sub-phase | Feature | Size | Risk |
|-----------|---------|------|------|
| **9a** | Token/cost telemetry (hook payload parsing, per-agent badges, cost rollups) | M | Low |
| **9b** | Transcript inspector (per-agent browsing, keyword search, event linking) | M | Medium — new UI surface |
| **9c** | Always-On Companion Mode (compact mini-map, attention count, PiP-style) | M | Medium |
| **9d** | Spawn/despawn particle effects + optional audio | S | Low |

**Pros:** Reinforces our moat (orchestration + trust). Addresses operator pain points. Lower risk.
**Cons:** Doesn't close the visual gap. Office still feels like a "dashboard with sprites."

### Option C: Hybrid (Claude's recommendation)
*Walking is table stakes. Token analytics is overdue. Do both, skip the kitchen sink.*

| Sub-phase | Feature | Size | Risk |
|-----------|---------|------|------|
| **9a** | Walking & pathfinding (BFS, waypoints, Y-sort depth) | M | Medium |
| **9b** | Autonomous idle behaviors (wander, water cooler, chat) | M | Low |
| **9c** | Token/cost analytics (hook payload parsing, per-agent badges) | M | Low |
| **9d** | Particle polish (spawn effects, completion confetti) | S | Low |

**Deferred to Phase 10:**
- Layout editor (L — needs layout refactor)
- Transcript inspector (M — new UI surface)
- Always-On Companion / PiP mode (M)
- Audio (S — nice-to-have, controversial)
- VS Code extension (L/XL)

**Pros:** Visual parity AND operator value. Focused scope. Walking + analytics = two biggest gaps closed.
**Cons:** 3 Medium features in one phase is ambitious but achievable.

---

## 7. Decision Points

**The big question: Option A, B, or C?**

| # | Decision | Options |
|---|----------|---------|
| 1 | **Phase 9 direction** | A (Living Office), B (Operator Truth+), or C (Hybrid)? |
| 2 | **Layout editor timing** | Phase 9 (ambitious), Phase 10 (safer), or never (stay focused)? |
| 3 | **VS Code extension** | Explore in Phase 10, keep as browser-only forever, or start a parallel track? |
| 4 | **Sound design** | Include with off-by-default toggle, or skip entirely? |
| 5 | **Token data source** | Hook payloads may not always have token data. Build optimistically? |

**Decision: Option C (Hybrid)** — confirmed by user. Walking + idle life + token analytics + particle polish.

Key scoping decisions:
- **Walking uses hard blockers only** — static furniture collision, no agent-agent blocking, no crowd sim
- **Primary vs sub-agent distinction** — primaries get rich idle life; sub-agents stay near their seat
- **No layout editor dependency** — movement works with existing hardcoded layout
- **Workflow readability > motion sophistication**

See [PHASE_9.md](./PHASE_9.md) for the full implementation spec.
