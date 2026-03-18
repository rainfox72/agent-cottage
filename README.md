# Agent Cottage

> WFH — Watch your AI agents work from home

A pixel-art virtual cottage that visualizes your AI coding agents (Claude, Codex, Gemini) working in real-time. Watch them walk between desks, collaborate on tasks, and idle at the coffee machine — while actually monitoring what they're doing.

**Two things in one repo:**

1. **Multi-agent skills** — Claude Code skills that let Claude orchestrate Codex and Gemini directly from the terminal. Route tasks to the best agent, run multi-round discussions between all three, dispatch code reviews to Codex and design reviews to Gemini. Works standalone — no cottage needed.

2. **The cottage** — A pixel-art monitoring companion that visualizes all three agents working. Circadian lighting, BFS pathfinding, idle life, operational triage. Charming, but not just decorative — it has a server-side attention system that tells you when something needs your attention.

## Screenshots

**Daytime** — agents working at their desks, forest treeline through the window, attention queue in sidebar
![Daytime](assets/screenshots/daytime.png)

**Golden Hour** — the signature moment. Warm amber lighting, tree crown rim glow, the cottage at its coziest
![Golden Hour](assets/screenshots/golden-hour.png)

**Night** — circadian lighting shifts to deep blue, agents still working, pixel cat roaming
![Night](assets/screenshots/night-with-agents.png)

## Multi-Agent Skills (works without the cottage)

The skills alone are valuable — they teach Claude Code how to dispatch work to Codex CLI and Gemini CLI, with safe prompting patterns, permission mirroring, and a multi-round discussion protocol.

**Install just the skills:**
```bash
git clone https://github.com/rainfox72/agent-cottage.git
cd agent-cottage
./scripts/install-skills.sh
```

Then in any Claude Code session:

```
> Use codex to review my auth module
  → Claude dispatches to Codex CLI with proper context briefing

> Ask gemini to review the UI design
  → Claude dispatches to Gemini CLI with project context

> Discuss the architecture with codex and gemini
  → Multi-round discussion: independent proposals → cross-pollination → convergence → summary
```

| Skill | What it does |
|-------|-------------|
| **codex-agent** | Dispatch tasks to Codex CLI. Auto-includes project context (Codex has no memory between calls). Code review, testing, refactoring. |
| **gemini-agent** | Dispatch tasks to Gemini CLI. Auto-includes project context. Design review, content writing, visual feedback. |
| **multi-agent-orchestrator** | Route tasks to the best agent automatically. "Discuss" triggers multi-round convergence between all three agents. |
| **agent-cottage** | Start the pixel-art monitoring companion (optional). |
| **agent-cottage-stop** | Stop the monitoring companion. |

### Why context briefing matters

Both Codex and Gemini run in **stateless exec mode** — they have zero memory between dispatches. The skills enforce that every prompt includes project identity, files to read, current status, and specific instructions. Without this, you get vague responses from agents that don't know what they're looking at.

### Discussion mode

When you say "discuss", Claude doesn't just fire-and-forget. It runs a convergence loop:
1. **Round 1** — Dispatch to Codex and Gemini in parallel with full project context
2. **Round 2** — Share each agent's response with the other, ask them to revise
3. **Round 3** — If still divergent, one more round (max 3)
4. **Summary** — Claude synthesizes agreements, disagreements, and its own recommendation

Claude participates as the third voice — it's a three-way discussion, not just a relay.

## The Cottage (optional monitoring companion)

### Features

**Live Monitoring**
- Claude Code hooks capture every tool use, status change, and sub-agent lifecycle automatically
- Codex and Gemini tracked via dispatch wrapper (zero-token status updates)
- WebSocket real-time broadcast — cottage updates instantly

**Operational Triage**
- Server-side attention system with 8 issue classes (blocked agents, orphaned tasks, cost burns, stuck swarms...)
- Configurable thresholds — conservative defaults, no alert spam
- Source confidence tracking — inferred Codex/Gemini data clearly marked as estimated
- One-click actions: focus terminal, archive stale agents, inspect transcript

**Pixel Art Cottage**
- 480x270 procedural canvas — all `fillRect`, no sprite sheets
- 10x16px agent sprites with identity accessories (Claude halo, Codex visor, Gemini scarf)
- 4-direction walking via BFS pathfinding, idle life (sofa, POI wandering, social bubbles)
- Circadian lighting (dawn/day/golden/evening/night) with forest exterior through the window
- Window theater: drifting clouds, twinkling starfield, golden-hour rim glow on treeline
- Pixel cat that walks between warm spots with personality animations

**Session Intelligence**
- Transcript inspector with confidence-based event linking
- Token and cost analytics per agent and session
- Ops digest panel (completed tasks, blockers, handoffs at a glance)
- JSONL persistence — survives server restarts

### Prerequisites

- **Node.js** 18+ (tested with 24.x)
- **Claude Code CLI** (for automatic hook integration)
- Optional: **Codex CLI** (`codex`) for multi-agent dispatch
- Optional: **Gemini CLI** (`gemini`) for multi-agent dispatch

### Quick Start

```bash
git clone https://github.com/rainfox72/agent-cottage.git
cd agent-cottage
npm install

# Install skills (works standalone even without the cottage)
./scripts/install-skills.sh

# Start the cottage
npm run dev
# Open http://localhost:5173

# In any Claude Code session:
/agent-cottage
```

### How It Works

```
Claude Code hooks ─────────────┐
office-dispatch.sh (Codex) ────┤──→ Express server (:3001)
office-dispatch.sh (Gemini) ───┤      ├── Normalizers (per-source)
office-emit.sh (manual) ───────┘      ├── Projection Engine (event-sourced)
                                       ├── IssueEvaluator (attention system)
                                       └── WebSocket broadcast
                                              ↓
                                       React + Canvas 2D (:5173)
                                          ├── Pixel art cottage
                                          ├── Attention queue
                                          ├── Ops digest
                                          └── Transcript inspector
```

### Configuration

Edit `config/attention.json` to tune when alerts fire:

```json
{
  "blocked_agent_timeout_ms": 30000,
  "stalled_handoff_timeout_ms": 180000,
  "silent_cost_burn_min_rate": 500,
  "stuck_swarm_min_subs": 3
}
```

### Hook Doctor

If hooks aren't working:
```bash
npm run doctor        # Check what's wrong
npm run doctor -- --fix  # Auto-repair
```

## Development

```bash
npm run dev          # Start both servers
npm test             # Run all tests (186 tests)
npm run typecheck    # TypeScript check
```

### Project Structure

```
client/
  canvas/          # Pixel art rendering (sprites, layout, movement, effects)
  components/      # React UI panels
  store/           # Zustand state + WebSocket
server/
  normalizers/     # Per-source event normalization
  projections/     # Event-sourced state + IssueEvaluator
  transcripts/     # JSONL transcript parsing
shared/            # Types, capabilities, attention interfaces
scripts/           # Hooks, emit, dispatch, doctor, installer
skills/            # Portable Claude Code skills
config/            # Attention thresholds
```

## License

MIT — see [LICENSE](LICENSE)

### Asset Attribution

Furniture sprites from [Pixel Agents](https://github.com/pablodelucca/pixel-agents) (MIT, Copyright (c) 2026 Pablo De Lucca). See [assets/ATTRIBUTION.md](assets/ATTRIBUTION.md) for details.
