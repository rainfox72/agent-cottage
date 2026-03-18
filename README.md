# Agent Cottage

> WFH — Watch your AI agents work from home

A pixel-art virtual cottage that visualizes your AI coding agents (Claude, Codex, Gemini) working in real-time. Watch them walk between desks, collaborate on tasks, and idle at the coffee machine — while actually monitoring what they're doing.

**Not just decorative.** Agent Cottage has a server-side attention system that tells you when something needs your attention: blocked agents, stalled handoffs, runaway costs, stuck sub-agent swarms. The pixel art is charming, but the triage is real.

## Screenshots

**Daytime** — agents working at their desks, forest treeline through the window, attention queue in sidebar
![Daytime](assets/screenshots/daytime.png)

**Golden Hour** — the signature moment. Warm amber lighting, tree crown rim glow, the cottage at its coziest
![Golden Hour](assets/screenshots/golden-hour.png)

**Night** — circadian lighting shifts to deep blue, agents still working, pixel cat roaming
![Night](assets/screenshots/night-with-agents.png)

## Features

**Live Monitoring**
- Claude Code hooks capture every tool use, status change, and sub-agent lifecycle automatically
- Codex and Gemini tracked via dispatch wrapper (zero-token status updates)
- WebSocket real-time broadcast — office updates instantly

**Operational Triage**
- Server-side attention system with 8 issue classes (blocked agents, orphaned tasks, cost burns, stuck swarms...)
- Configurable thresholds — conservative defaults, no alert spam
- Source confidence tracking — inferred Codex/Gemini data clearly marked as estimated
- One-click actions: focus terminal, archive stale agents, inspect transcript

**Pixel Art Office**
- 480x270 procedural canvas — all `fillRect`, no sprite sheets
- 10x16px agent sprites with identity accessories (Claude halo, Codex visor, Gemini scarf)
- 4-direction walking via BFS pathfinding, idle life (sofa, POI wandering, social bubbles)
- Circadian lighting (dawn/day/golden/evening/night), kitchenette, reading nook, pixel cat
- Ambient cues tied to operational state — desk indicators, severity tints, all-clear LED

**Session Intelligence**
- Transcript inspector with confidence-based event linking
- Token and cost analytics per agent and session
- Ops digest panel (completed tasks, blockers, handoffs at a glance)
- JSONL persistence — survives server restarts

## Prerequisites

- **Node.js** 18+ (tested with 24.x)
- **Claude Code CLI** (for automatic hook integration)
- Optional: **Codex CLI** (`codex`) for multi-agent Codex dispatch
- Optional: **Gemini CLI** (`gemini`) for multi-agent Gemini dispatch

## Quick Start

```bash
# Clone and install
git clone https://github.com/rainf/agent-cottage.git
cd agent-cottage
npm install

# Install Claude Code skills
./scripts/install-skills.sh

# Start the office
npm run dev
# Open http://localhost:5173

# In any Claude Code session, run:
/agent-cottage
```

## How It Works

Agent Cottage uses Claude Code **hooks** to automatically capture what Claude is doing — every file read, code write, bash command, and sub-agent spawn. No manual annotation needed.

For Codex and Gemini, the `office-dispatch.sh` wrapper tracks their status:

```bash
# Instead of raw CLI calls:
codex exec -

# Use the dispatch wrapper:
./scripts/office-dispatch.sh codex "Code review" -- codex exec --skip-git-repo-check -
```

The dispatch wrapper emits status events at zero LLM token cost (just localhost HTTP calls).

### Architecture

```
Claude Code hooks ─────────────┐
office-dispatch.sh (Codex) ────┤──→ Express server (:3001)
office-dispatch.sh (Gemini) ───┤      ├── Normalizers (per-source)
office-emit.sh (manual) ───────┘      ├── Projection Engine (event-sourced)
                                       ├── IssueEvaluator (attention system)
                                       └── WebSocket broadcast
                                              ↓
                                       React + Canvas 2D (:5173)
                                          ├── Pixel art office
                                          ├── Attention queue
                                          ├── Ops digest
                                          └── Transcript inspector
```

## Skills

Agent Cottage includes Claude Code skills for session management:

| Skill | Trigger | What it does |
|-------|---------|-------------|
| `/agent-cottage` | Start session | Checks server, wires hooks, spawns Claude as agent |
| `/agent-cottage-stop` | Stop session | Ends session, stops server, persists events |
| `/codex-agent` | Dispatch to Codex | Routes tasks to Codex CLI with office tracking |
| `/gemini-agent` | Dispatch to Gemini | Routes tasks to Gemini CLI with office tracking |
| `/multi-agent-orchestrator` | Route task | Picks best agent for the task type |

Install with:
```bash
./scripts/install-skills.sh
```

## Configuration

### Attention Thresholds

Edit `config/attention.json` to tune when alerts fire:

```json
{
  "blocked_agent_timeout_ms": 30000,
  "stalled_handoff_timeout_ms": 180000,
  "silent_cost_burn_min_rate": 500,
  "stuck_swarm_min_subs": 3
}
```

Defaults are conservative — a noisy queue kills trust faster than a quiet one misses a signal.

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
