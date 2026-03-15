# Agent Office — Design Spec

## Overview

A local-first web app that visualizes multiple coding agents (Claude CLI, Codex CLI, Gemini CLI) as pixel-art characters in a virtual office. The system provides real-time visibility into agent states, role assignments, task progress, sub-agent lifecycles, and workflow handoffs.

**Key differentiators from existing projects (Pixel Agents, Pixel Agent Desk):**
- Standalone local web app, not a VS Code extension
- Supports multiple CLI agent types (Claude, Codex, Gemini) with extensible adapters
- Persistent agent identities with dynamic role assignment (no hardcoded job titles)
- First-class sub-agent support with visible parent-child relationships
- Event-driven architecture with bounded history, enabling workflow replay and simulation

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js + Express + TypeScript |
| Frontend framework | React 19 + TypeScript |
| Office rendering | Canvas 2D (pixel-perfect, integer zoom) |
| UI panels | React components overlaid on canvas |
| Real-time | WebSocket (ws library) |
| Persistence | In-memory (MVP) |
| Build | Vite (frontend), tsx (backend dev) |
| Package manager | npm |

## Architecture

### High-Level Data Flow

```
CLI Agents (Claude/Codex/Gemini)
  → Hooks/Adapters (send raw native payloads)
  → Backend Ingestion API (per-source endpoints)
  → Normalizer/Validator (source-specific parsers)
  → Canonical Domain Events
  → Event Store (append-only)
  → Projection Engine (derives current state)
  → WebSocket Broadcast (events + projection snapshots)
  → Frontend (Canvas office + React UI)
```

### Backend Pipeline

Six distinct stages:

1. **Ingestion API** — Receives raw payloads from hooks/adapters/simulation
   - `POST /ingest/:source` — source = `claude` | `codex` | `gemini`
   - `POST /ingest/simulate` — scripted scenario events
   - `POST /ingest/manual` — dev/debug injection

2. **Normalizer/Validator** — Source-specific parsers transform raw payloads into canonical events
   - `claude-normalizer.ts` — parses Claude hook payloads
   - `codex-normalizer.ts` — parses Codex adapter payloads
   - `gemini-normalizer.ts` — parses Gemini adapter payloads
   - Each normalizer validates input and produces canonical events

3. **Event Store** — Append-only log of canonical events
   - In-memory array as primary store (MVP)
   - Stores canonical events; raw ingress payloads kept in a separate bounded ring buffer (last 200) for debugging normalizer issues
   - Capped at 10,000 events to prevent unbounded memory growth; oldest events evicted when limit reached
   - Projections are maintained incrementally (updated on each event), not rebuilt from the event log — so eviction doesn't affect projection correctness
   - **MVP limitation:** No projection rebuild after process restart. State is lost on restart. (Future: persistent snapshots or full event retention)

4. **Projection Engine** — Derives current state from events
   - Agent projection — active/archived agents, parent-child links, roles
   - Task projection — status, assignee, handoff history
   - Workflow projection — session state, lifecycle, agent/task associations
   - Timeline projection — ordered event feed for UI

5. **WebSocket Broadcast** — Pushes updates to connected frontends
   - On each event, sends a WebSocket message with this envelope:
     ```typescript
     interface WsBroadcastMessage {
       snapshotVersion: number;                   // monotonic counter, clients ignore stale messages
       event: CanonicalEvent;                     // the triggering event
       projections: {
         agents?: AgentProjection;                // included if event affected agents
         tasks?: TaskProjection;                  // included if event affected tasks
         workflows?: WorkflowProjection;           // included if event affected workflows
       };
     }
     ```
   - Only projections affected by the event are included (e.g., `agent.status_changed` sends `agents` only)
   - On initial WebSocket connection (and on reconnect), server sends a full state snapshot of all projections
   - No custom diff protocol — simple full snapshots of affected projections

Note: Simulation is conceptually another ingress source, not a separate stage. It feeds into stage 1 (Ingestion API) like any other source. Listed separately here for clarity.

6. **Simulation Engine** — Replays scripted scenario files
   - Reads `.json` scenario files with timed event sequences
   - Injects events through the same pipeline (`POST /ingest/simulate`)
   - Demo mode works out of the box without CLI setup
   - Controls: play, pause, reset, step-forward (controllable via API and UI button)

### REST API Summary

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/ingest/:source` | Receive raw hook/adapter payloads |
| POST | `/ingest/simulate` | Inject simulation events (single event) |
| POST | `/api/simulate/start` | Start a scenario (loads and replays a scenario file) |
| POST | `/api/simulate/stop` | Stop a running simulation |
| POST | `/api/simulate/pause` | Pause a running simulation |
| POST | `/api/simulate/step` | Advance one event in paused simulation |
| POST | `/api/simulate/reset` | Reset simulation and clear state |
| POST | `/ingest/manual` | Dev/debug event injection |
| GET | `/api/state` | Current projection snapshots |
| GET | `/api/events` | Event history (paginated) |
| GET | `/api/agents` | Agent projection |
| GET | `/api/tasks` | Task projection |
| GET | `/api/workflows` | Workflow projection |
| GET | `/api/errors` | Dead-letter buffer (rejected events) |
| GET | `/api/raw-ingress` | Recent raw ingress payloads (debug) |
| WS | `/ws` | Real-time event + projection stream |

## Canonical Event Schema

### Event Envelope

Every canonical event has this structure:

```typescript
interface CanonicalEvent {
  eventId: string;          // UUID
  type: string;             // e.g., "agent.spawned"
  timestamp: number;        // Unix ms (from source)
  ingestedAt: number;       // Unix ms (when backend received it)
  source: "claude" | "codex" | "gemini" | "simulate" | "manual";
  sourceEventId?: string;   // dedupe key from source (for idempotency)
  sourceEventType?: string; // original event type from source (for debugging)
  correlationId?: string;   // links related events across a causal chain
  sessionId?: string;       // runtime session identity (distinct from workflowId)
  workflowId?: string;      // associated workflow (product-level)
  taskId?: string;          // associated task (if applicable)
  schemaVersion: number;    // event schema version (start at 1)
  payload: Record<string, unknown>; // typed per event type — see Event Types section
}
```

**Validation behavior** (`validator.ts`):
- Validates that `type` is a known event type
- Validates that `payload` contains required fields for the given event type
- Checks `sourceEventId` for duplicates using a separate bounded dedupe Set (last 10,000 IDs), independent of event store eviction
- On validation failure: logs a warning and adds to dead-letter buffer (does not crash or pass through)
- Returns `{ valid: boolean; errors?: string[] }`
- Dead-letter buffer: bounded ring buffer (last 100 rejected events) with rejection reason, accessible via `GET /api/errors`

```typescript
// Example validator usage
const result = validateEvent(event);
if (!result.valid) {
  deadLetterBuffer.push({ event, errors: result.errors, rejectedAt: Date.now() });
  console.warn(`Rejected event: ${result.errors.join(', ')}`);
  return;
}
```

### Event Types

**agent.***
| Event | Payload |
|-------|---------|
| `agent.spawned` | `{ id, name, kind: "primary" \| "sub", parentId? }` |
| `agent.status_changed` | `{ id, status: "idle" \| "typing" \| "reading" \| "waiting" \| "blocked", displayActivity?: string, blockedReason?: string }` |
| `agent.archived` | `{ id, reason }` |

**role.***
| Event | Payload |
|-------|---------|
| `role.assigned` | `{ agentId, role: string, workflowId }` |
| `role.unassigned` | `{ agentId, previousRole, workflowId }` |

**task.***
| Event | Payload |
|-------|---------|
| `task.created` | `{ id, title, workflowId }` |
| `task.assigned` | `{ taskId, agentId }` |
| `task.status_changed` | `{ taskId, status: "pending" \| "in_progress" \| "done" \| "blocked" }` |
| `task.reassigned` | `{ taskId, fromAgentId, toAgentId, reason? }` |
| `task.completed` | `{ taskId, agentId }` |

**workflow.***
| Event | Payload |
|-------|---------|
| `workflow.started` | `{ id, name }` |
| `workflow.status_changed` | `{ id, status: "active" \| "paused" \| "completed" }` |
| `workflow.completed` | `{ id }` |

**handoff.***
| Event | Payload |
|-------|---------|
| `handoff.initiated` | `{ fromAgentId, toAgentId, taskId, reason }` |
| `handoff.accepted` | `{ fromAgentId, toAgentId, taskId }` |

**Handoff semantics:** `handoff.accepted` is the event that changes `assigneeId` on the task projection and appends to `handoffHistory`. `handoff.initiated` is informational (shows intent). `task.reassigned` is for reassignments that happen outside a formal handoff flow (e.g., direct reassignment by orchestrator). Both `handoff.accepted` and `task.reassigned` update `assigneeId` and record in `handoffHistory`.

## Projection Data Models

### Agent Projection

```typescript
// Note: Use plain objects (Record<string, AgentState>) instead of Map for
// JSON serialization over WebSocket and Zustand compatibility.

interface AgentState {
  id: string;
  name: string;
  kind: "primary" | "sub";
  identity: "claude" | "codex" | "gemini" | string; // for sub-agents, can be custom
  status: "idle" | "typing" | "reading" | "waiting" | "blocked";
  currentRole?: string;        // MVP: single role. Future: currentAssignments[]
  currentTaskId?: string;
  displayActivity?: string;    // short label for speech bubble (e.g., "Writing auth...")
  blockedReason?: string;      // why agent is blocked, if status === "blocked"
  parentId?: string;           // null for primary agents
  childIds: string[];          // sub-agents spawned by this agent
  sessionId?: string;          // runtime session identity
  spawnedAt: number;
  lastEventAt: number;         // timestamp of last event for this agent
  workflowId?: string;
}

interface AgentProjection {
  active: Record<string, AgentState>;
  archived: Record<string, AgentState & {
    archivedAt: number;
    archiveReason: string;
  }>;
}
```

### Task Projection

```typescript
interface TaskState {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "done" | "blocked";
  assigneeId?: string;
  workflowId?: string;
  handoffHistory: Array<{ from: string; to: string; at: number }>;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
}

interface TaskProjection {
  tasks: Record<string, TaskState>;
}
```

### Workflow Projection

```typescript
interface WorkflowProjection {
  workflows: Record<string, {
    id: string;
    name: string;
    status: "active" | "paused" | "completed";
    agentIds: string[];
    taskIds: string[];
    startedAt: number;
    lastEventAt: number;
    completedAt?: number;
  }>;
}
```

### Timeline Projection

```typescript
interface TimelineProjection {
  events: CanonicalEvent[];  // ordered by timestamp, for UI event log
}
```

## Frontend Architecture

### Canvas Layer (Pixel Office)

- **Rendering**: Canvas 2D with integer zoom levels (2x, 3x, 4x) for pixel-perfect display
- **Tile grid**: Office floor tiles (32x32 pixels base)
- **Agents**: Simple geometric sprites, color-coded per identity
  - Primary agents: larger sprites (~24x32 px)
  - Sub-agents: smaller sprites (~16x22 px) with visual parent link
- **Furniture**: Minimal desk sprites, chairs
- **Animations**: State-driven (idle bobble, typing hands, reading page-flip, waiting clock). Animation runs on a time-based loop independent of event updates, so the office feels alive even when idle
- **Speech bubbles**: Show `displayActivity` field from agent projection (short label, not full task name)
- **Hit testing**: Each agent has a defined clickable bounding box (not derived from rendered pixels). Stored in a hit-test registry updated on layout changes
- **Interaction**: Click agent to select → shows detail in React panel

### React UI Overlay

Positioned over/beside the canvas:

1. **Top Bar** — Workflow name, active agent count, sub-agent count, settings
2. **Agent Detail Panel** (right, top) — Selected agent's identity, role, task, status, parent/children tree
3. **Task Board** (right, mid) — All tasks with status indicators, assigned agent, sub-agent markers
4. **Event Log** (right, bottom) — Scrollable timeline with timestamps, color-coded by agent

### State Management

Uses **Zustand** for lightweight reactive state:

```typescript
// client/store/state.ts
interface OfficeStore {
  agents: AgentProjection;
  tasks: TaskProjection;
  workflows: WorkflowProjection;
  timeline: CanonicalEvent[];
  selectedAgentId: string | null;

  // Actions (called when WebSocket messages arrive)
  applyEvent: (msg: WsBroadcastMessage) => void;
  setFullState: (snapshot: FullStateSnapshot) => void;
  selectAgent: (id: string | null) => void;
}
```

- On WebSocket connect: server sends full state snapshot → `setFullState()`
- On each event: server sends `WsBroadcastMessage` → `applyEvent()` merges affected projections
- Canvas render loop reads from Zustand store (non-reactive, reads on each frame via `getState()`)
- React components use Zustand selectors for reactive updates (re-render only when their slice changes)

## Agent Identity & Role Model

### Identity (persistent)
- Each primary agent has a fixed identity: `claude`, `codex`, `gemini`
- Identity determines sprite color and visual appearance
- Identity persists across workflows and sessions

### Role (dynamic)
- Roles are assigned per-workflow via `role.assigned` events
- Any agent can play any role: planner, implementer, reviewer, designer, researcher, etc.
- Role changes are first-class events, not implicit
- MVP: one active role per agent. Future: `currentAssignments: RoleAssignment[]`

### Sub-agents
- Spawned via `agent.spawned` with `kind: "sub"` and `parentId`
- Appear immediately in the office as smaller sprites
- Inherit parent's color (lighter shade) with visual connection line
- Have their own role and task assignments
- Archived when work completes (move to `archived` in projection)
- Parent-child relationship always derivable from event log (`agent.spawned` includes `parentId`)

## Simulation Mode

A demo/test mode that replays scripted workflows without requiring CLI setup.

### Scenario File Format

```json
{
  "name": "feature-auth-demo",
  "description": "Demo: auth feature with 3 agents + 1 sub-agent",
  "events": [
    { "delay": 0, "type": "workflow.started", "payload": { "id": "wf-1", "name": "feature-auth" } },
    { "delay": 500, "type": "agent.spawned", "payload": { "id": "claude", "name": "Claude", "kind": "primary" } },
    { "delay": 1000, "type": "role.assigned", "payload": { "agentId": "claude", "role": "planner", "workflowId": "wf-1" } },
    { "delay": 1500, "type": "task.created", "payload": { "id": "t-1", "title": "Plan auth system", "workflowId": "wf-1" } },
    { "delay": 2000, "type": "task.assigned", "payload": { "taskId": "t-1", "agentId": "claude" } },
    { "delay": 2500, "type": "agent.spawned", "payload": { "id": "codex", "name": "Codex", "kind": "primary" } },
    { "delay": 3000, "type": "role.assigned", "payload": { "agentId": "codex", "role": "implementer", "workflowId": "wf-1" } },
    { "delay": 3500, "type": "agent.spawned", "payload": { "id": "gemini", "name": "Gemini", "kind": "primary" } },
    { "delay": 4000, "type": "role.assigned", "payload": { "agentId": "gemini", "role": "designer", "workflowId": "wf-1" } },
    { "delay": 5000, "type": "task.status_changed", "payload": { "taskId": "t-1", "status": "done" } },
    { "delay": 5500, "type": "agent.spawned", "payload": { "id": "sub-1", "name": "researcher", "kind": "sub", "parentId": "claude" } },
    { "delay": 6000, "type": "task.created", "payload": { "id": "t-2", "title": "Implement auth middleware", "workflowId": "wf-1" } },
    { "delay": 6500, "type": "task.assigned", "payload": { "taskId": "t-2", "agentId": "codex" } },
    { "delay": 7000, "type": "agent.status_changed", "payload": { "id": "codex", "status": "typing" } },
    { "delay": 9000, "type": "agent.archived", "payload": { "id": "sub-1", "reason": "research complete" } },
    { "delay": 10000, "type": "task.status_changed", "payload": { "taskId": "t-2", "status": "done" } },
    { "delay": 10500, "type": "role.assigned", "payload": { "agentId": "claude", "role": "reviewer", "workflowId": "wf-1" } },
    { "delay": 11000, "type": "task.created", "payload": { "id": "t-3", "title": "Review auth implementation", "workflowId": "wf-1" } },
    { "delay": 11200, "type": "task.assigned", "payload": { "taskId": "t-3", "agentId": "codex" } },
    { "delay": 11500, "type": "handoff.initiated", "payload": { "fromAgentId": "codex", "toAgentId": "claude", "taskId": "t-3", "reason": "implementation complete, needs review" } },
    { "delay": 11800, "type": "handoff.accepted", "payload": { "fromAgentId": "codex", "toAgentId": "claude", "taskId": "t-3" } },
    { "delay": 12500, "type": "task.status_changed", "payload": { "taskId": "t-3", "status": "done" } },
    { "delay": 13000, "type": "workflow.completed", "payload": { "id": "wf-1" } }
  ]
}
```

- Events injected at specified delays via `POST /ingest/simulate`
- Uses the same pipeline as real events
- Ships with a default scenario demonstrating the full MVP workflow

## CLI Integration — Hook/Adapter Design

### Claude CLI Hook

Claude Code supports hooks that fire on specific lifecycle events. The Agent Office uses these hooks:

| Claude Hook Event | Canonical Events Produced |
|-------------------|--------------------------|
| `SessionStart` | `agent.spawned`, `workflow.started` |
| `PostToolUse` | `agent.status_changed` (typing/reading based on tool type) |
| `Notification` | `agent.status_changed` (waiting), task status updates |
| `SessionEnd` (if available) | `agent.archived` or `workflow.completed` |

Configured in `~/.claude/settings.json`:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "command": "curl -s -X POST http://localhost:3001/ingest/claude -H 'Content-Type: application/json' -d \"$(echo $CLAUDE_HOOK_PAYLOAD)\""
      }
    ]
  }
}
```

The `claude-normalizer.ts` inspects the hook payload fields (session ID, tool name, event type) and maps them to canonical events. The exact available environment variables depend on Claude Code's hook API — the normalizer handles whatever payload structure Claude provides.

### Codex / Gemini Adapters (MVP: Stubs)

For MVP, `codex-normalizer.ts` and `gemini-normalizer.ts` are functional stubs that:
- Accept any JSON payload via `POST /ingest/codex` or `POST /ingest/gemini`
- Require at minimum `{ agentId, eventType }` in the payload
- Map `eventType` to canonical events using a simple lookup table
- Return a validation error if required fields are missing
- Log a "stub normalizer" warning to help future implementers

This allows the simulation engine and manual injection to exercise Codex/Gemini agents through the same pipeline. Real adapter implementations will be added when those CLIs' hook/event APIs are integrated.

## Project Structure (MVP)

```
agent-office/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── server/
│   ├── index.ts              # Express + WebSocket server entry
│   ├── routes/
│   │   ├── ingest.ts         # POST /ingest/:source endpoints
│   │   └── api.ts            # GET /api/* query endpoints
│   ├── normalizers/
│   │   ├── types.ts          # Raw payload types per source
│   │   ├── claude.ts         # Claude hook → canonical events
│   │   ├── codex.ts          # Codex adapter → canonical events
│   │   ├── gemini.ts         # Gemini adapter → canonical events
│   │   └── index.ts          # Normalizer registry
│   ├── events/
│   │   ├── types.ts          # CanonicalEvent interface
│   │   ├── store.ts          # Append-only event store
│   │   └── validator.ts      # Event validation
│   ├── projections/
│   │   ├── agent.ts          # Agent projection
│   │   ├── task.ts           # Task projection
│   │   ├── workflow.ts       # Workflow projection
│   │   ├── timeline.ts       # Timeline projection
│   │   └── engine.ts         # Projection engine (applies events)
│   ├── broadcast/
│   │   └── websocket.ts      # WebSocket broadcast logic
│   └── simulation/
│       ├── engine.ts         # Simulation runner
│       └── scenarios/
│           └── demo-auth.json # Default demo scenario
├── client/
│   ├── index.html
│   ├── main.tsx              # React entry
│   ├── App.tsx               # Layout: canvas + panels
│   ├── store/
│   │   ├── connection.ts     # WebSocket connection manager
│   │   └── state.ts          # Local state from projections
│   ├── canvas/
│   │   ├── OfficeCanvas.tsx  # Canvas component
│   │   ├── renderer.ts      # Canvas rendering logic
│   │   ├── sprites.ts       # Geometric sprite drawing
│   │   ├── animation.ts     # Animation state machine
│   │   └── layout.ts        # Office furniture/desk layout
│   └── components/
│       ├── TopBar.tsx        # Workflow info, agent counts
│       ├── AgentDetail.tsx   # Selected agent panel
│       ├── TaskBoard.tsx     # Task list with status
│       └── EventLog.tsx      # Scrollable event timeline
└── shared/
    └── types.ts              # Shared TypeScript types
```

## MVP Scope

### In scope
- 3 primary agents (Claude, Codex, Gemini) with distinct colors
- Dynamic role assignment and unassignment
- Sub-agent spawning with parent link and visual representation
- Task board with status tracking
- Workflow lifecycle (start → active → completed)
- Handoff visibility (first-class events)
- Agent detail panel on click
- Event log timeline
- Simulation mode with demo scenario + play/pause/reset/step controls
- Manual event injection endpoint
- Dead-letter buffer and raw ingress log for debugging
- Developer event inspector (accessible via `/api/errors` and `/api/raw-ingress`)
- Hook template for Claude CLI
- Codex/Gemini as explicitly simulated identities (stubs accept events for simulation/manual injection only)

### Out of scope (future)
- Actual Codex/Gemini CLI adapter implementation (stubs only for MVP)
- SQLite persistence (in-memory only for MVP)
- Office layout editor
- Sound notifications
- Multiple simultaneous workflows
- Token usage analytics
- Agent configuration UI
- Asset/sprite customization
- Multiple role assignments per agent

## Verification Plan

1. **Start the app**: `npm run dev` → backend on port 3001, frontend on port 5173
2. **Open browser**: Navigate to `http://localhost:5173`
3. **Run demo simulation**: Click "Start Demo" or `POST /ingest/simulate` with demo scenario
4. **Verify the full MVP flow**:
   - Workflow starts → top bar updates
   - Claude spawns → appears in office as blue sprite
   - Claude assigned "planner" role → role badge visible
   - Codex spawns → green sprite appears
   - Gemini spawns → yellow sprite appears
   - Task created and assigned → task board updates
   - Claude spawns sub-agent "researcher" → smaller sprite appears with parent link
   - Agent status changes → animation changes (typing, reading, etc.)
   - Handoff from Claude to Codex → event in log, task reassignment visible
   - Sub-agent archived → sprite fades/disappears
   - Workflow completes → status updates
5. **Click agents** → detail panel shows correct info
6. **Event log** → all events visible with timestamps and color coding
7. **Manual injection**: `curl -X POST localhost:3001/ingest/manual -d '...'` → event appears in UI
