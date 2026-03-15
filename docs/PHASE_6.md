# Phase 6 — Live Workflow Companion ✅ COMPLETE

**Goal:** Push Agent Office from "good simulated agent workspace" to "live workflow companion for real Claude / Codex / Gemini collaboration."

**Success condition:** Agent Office is useful while Claude, Codex, and Gemini are actually working — live session monitoring with meaningful workflow context, not just demo playback.

**Design principle (Codex):** "Trustworthy current ownership and workflow state, not rich live telemetry."

**Status:** Plan approved — ready for implementation.

---

## Architecture: Two-Channel Event Emission

### Activity Channel (automatic, zero tokens)

Claude Code hooks configured in `.claude/hooks.json` fire shell scripts that POST to `/ingest/claude`:

| Hook Event     | Canonical Event          | Channel    | Notes                          |
|----------------|--------------------------|------------|--------------------------------|
| SessionStart   | `agent.spawned`          | activity   | Claude primary agent appears   |
| PostToolUse    | `agent.status_changed`   | activity   | Activity: "Using Read..."      |
| Notification   | `agent.status_changed`   | activity   | Waiting state                  |
| SessionEnd     | `agent.archived`         | activity   | Session cleanup                |

Implementation: shell script, fail-fast (`curl --max-time 1 ... || exit 0`), no output, no retries.

### Workflow Event Channel (intentional, minimal tokens)

Claude uses `office-emit.sh` bash helper to POST structured events to `/ingest/manual` at workflow milestones:

```bash
# Session setup (sets env vars for subsequent calls)
eval $(office-emit session-start "Phase 6 Implementation")
# → emits workflow.started, exports OFFICE_SESSION_ID + OFFICE_WORKFLOW_ID

# Simple events
office-emit task-created "Auth middleware"
# → emits task.created with auto-generated ID

# Compound events (emit 2+ canonical events atomically)
office-emit task-created "Auth middleware" --assignee claude
# → emits task.created + task.assigned

office-emit agent-spawned codex --kind sub --parent claude --role "code reviewer"
# → emits agent.spawned + role.assigned

office-emit handoff --from claude --to codex --task auth-middleware --reason "review"
# → emits handoff.initiated + handoff.accepted + task.reassigned

office-emit task-completed auth-middleware
# → emits task.completed
```

**Compound event rules:**
- `--assignee` flag on `task-created` → also emits `task.assigned`
- `--role` flag on `agent-spawned` → also emits `role.assigned`
- `handoff` command → emits `handoff.initiated` + `handoff.accepted` + `task.reassigned` (full ownership transfer)
- All events share the same `correlationId` within a compound emission

**ID generation:** `$type-$(date +%s%N | cut -c1-13)-$RANDOM` (millisecond timestamp + random)

**Session/workflow propagation:** `OFFICE_SESSION_ID` and `OFFICE_WORKFLOW_ID` env vars set by `session-start` command, read by all subsequent commands. If unset, events still emit but without session/workflow context.

Minimal tokens: one short Bash call per milestone. No verbose output.

### Schema Changes

**New field on `CanonicalEvent`:**
```typescript
channel?: 'activity' | 'workflow';
```

Set by:
- Claude normalizer → `activity`
- Manual/simulate ingest → `workflow`
- Used by client-side Workflow/Activity toggle filter

### Locked Minimal Event Set (Phase 6)

**Activity channel (3 auto):** `agent.spawned`, `agent.status_changed`, `agent.archived`

**Workflow channel (9 intentional):**
- `workflow.started`, `workflow.completed`
- `task.created`, `task.assigned`, `task.completed`
- `handoff.initiated`, `handoff.accepted`
- `role.assigned`
- `agent.spawned` (sub-agents), `agent.archived` (sub-agents)

No expansion without explicit decision.

### Agent Representation Model

| Agent  | Telemetry Source         | Visibility Level         |
|--------|--------------------------|--------------------------|
| Claude | Direct (hooks + helper)  | Full                     |
| Codex  | Via Claude orchestration | Orchestration-level      |
| Gemini | Via Claude orchestration | Orchestration-level      |

Codex/Gemini appear as real participants (seated, assigned tasks, receiving handoffs) but are represented through Claude's orchestration events. No direct CLI instrumentation in Phase 6.

### Session Tracking — SessionProjection (new)

**Server-side projection** added to the projection engine:

```typescript
interface SessionState {
  sessionId: string | null;
  mode: 'live' | 'demo' | 'idle';
  lastActivityEventAt: number | null;   // last event from activity channel
  lastWorkflowEventAt: number | null;   // last event from workflow channel
  activeAgentSources: Record<string, EventSource>; // agentId → source
  startedAt: number | null;
}
```

**Mode derivation:**
- `live` = events from `claude`/`manual` source exist with `sessionId` matching current session
- `demo` = only `simulate` source events exist
- `idle` = no events in last N minutes (configurable, default 5m)

**Session reset policy (server-side):**
When a new `agent.spawned` arrives from `claude` source with a different `sessionId` than the current session:
1. Archive all active agents from the previous session
2. Mark previous session's active workflows as `completed`
3. Clear timeline events from the previous session
4. Update SessionProjection with new sessionId
5. Broadcast full snapshot to all clients

**Demo/live mutual exclusion:**
- Demo controls disabled when live events exist (TopBar shows "Demo unavailable during live session")
- Demo reset only available when no live session is active
- Full source isolation deferred to Phase 7+

**Included in `FullStateSnapshot`:** SessionState added alongside agents/tasks/workflows/timeline.

### Offline Behavior

If Agent Office server is unreachable: fail fast, exit 0, no output. No retry loops. No error narration. No extra tokens spent on monitoring when offline.

---

## Implementation Plan

### Pre-M1: Schema & Projection Foundation

Before any feature work:
- Add `channel?: 'activity' | 'workflow'` to `CanonicalEvent` in `shared/types.ts`
- Add `SessionState` to `shared/types.ts`, include in `FullStateSnapshot`
- Create `SessionProjectionHandler` in `server/projections/session.ts`
- Register SessionProjection in `ProjectionEngine`
- Update `WsBroadcaster` to include session state in snapshots
- Update Claude normalizer to set `channel: 'activity'`
- Update manual/simulate ingest to set `channel: 'workflow'`
- Capture real Claude Code hook payloads as JSON fixtures
- Write normalizer unit tests against fixtures
- Update `client/store/state.ts` to receive and store session state

**Files changed:** `shared/types.ts`, `server/events/types.ts`, `server/projections/session.ts` (new), `server/projections/engine.ts`, `server/broadcast/websocket.ts`, `server/normalizers/claude.ts`, `server/routes/ingest.ts`, `client/store/state.ts`

### Milestone 1 — Foundation + First Proof of Life

**Tier 0: Event Emission Infrastructure**
- 0a. Hook shell scripts — POST to `/ingest/claude` on SessionStart, PostToolUse, Notification, SessionEnd. Fail-fast, no output.
- 0b. `office-emit.sh` workflow helper — compound event emitter with ID generation, session/workflow env var propagation, 9 semantic event types
- 0c. Hook registration — `.claude/hooks.json` wiring for this project
- 0d. Session reset policy — new SessionStart archives old session state server-side
- 0e. Demo/live mutual exclusion — disable demo controls when live events exist

**Tier 1: TopBar Live Mode Indicator**
- 1a. Mode badge: ● Live (pulsing, slows during idle) / ▶ Demo (simulation) / ○ Idle (no activity)
- 1b. Session context: active agent names (colored), workflow name, session duration / "last event Xm ago"
- 1c. Idle/stale state: "Awaiting telemetry..." when connected but no recent events
- 1d. Demo controls: available in demo/idle mode, disabled during live session
- 1e. Freshness derived from event timestamps (SessionProjection), not socket status alone

**Tier 1.5: WebSocket Reliability**
- Server-side ping every 30s
- Client-side: if no events in 60s + socket "connected", show "Connected · No activity"

**Files changed:** `scripts/office-hook.sh` (new), `scripts/office-emit.sh` (new), `.claude/hooks.json` (new), `server/simulation/engine.ts`, `client/components/TopBar.tsx`, `client/store/connection.ts`, `server/broadcast/websocket.ts`

**Validation:** Start a Claude session → open Agent Office in browser → see ● Live with session context → use tools → see status updates in real time. Demo button disabled during live.

### Milestone 1.5 — End-to-End Real Session Gate ⛔

**This is a hard gate. Milestone 2 panel work does NOT begin until M1.5 passes.**

Prove one real working session end-to-end:
- 1 session (hook-driven spawn + activity)
- 1 workflow (semantic emission via office-emit.sh)
- 1 task created + assigned (compound event)
- 1 handoff initiated + accepted (compound event, ownership transfers correctly)
- Agent selection works with real session data
- SessionProjection correctly tracks mode, freshness, session transitions
- **Degraded behavior validated:** app remains useful when semantic events are sparse or missing
- **Freshness validated:** stale workflow state visually distinguishable from fresh
- **Session reset validated:** new session correctly archives old state

**Extract shared utilities (M2 prerequisite):**
- `client/utils/events.ts` — event-to-agent/task resolution, identity display mapping, "recent events for X" selectors, channel classification
- `client/utils/time.ts` — relative time formatting, time-in-status calculation, freshness derivation

**Files created:** `client/utils/events.ts` (new), `client/utils/time.ts` (new)

### Milestone 2 — Interaction Clarity (parallel tracks)

Three co-equal work items (code-independent, sharing utilities from M1.5):

**Tier 2: EventLog Improvements**
- 2a. Selection-aware filtering: agent selected → gray out non-matching events (70% opacity, maintain temporal context); task selected → same treatment
- 2b. Filter indicator bar: "Showing: Claude events [✕ clear]" in identity color
- 2c. Workflow/Activity toggle — filters on `channel` field, separating semantic events from raw activity noise
- 2d. Category filters compose with selection filter and channel toggle
- 2e. Event coalescing: batch store updates within 100ms window to prevent render thrashing under high PostToolUse frequency
- 2f. Tighter live-event cap (200 vs current 500) with derived selectors for filtered views

**Files changed:** `client/components/EventLog.tsx`, `client/store/state.ts`

**Tier 3: AgentDetail Enrichment**
- 3a. Active task as hero element (large, high-contrast title)
- 3b. Time-in-status: ticking timer next to status ("typing 2m 15s") — critical for detecting stuck agents
- 3c. Handoff summary: horizontal avatar chain [C] → [X] → [G] with compact labels
- 3d. Focused task view: current task + last completed + pending handoff (not full history by default)
- 3e. Recent activity: last 3 events involving agent, inline with timestamps
- 3f. Freshness indicator: "last workflow event Xm ago" when activity is fresh but workflow state is stale

**Files changed:** `client/components/AgentDetail.tsx`

**Tier 4: TaskBoard Enrichment**
- 4a. Assignee avatar: colored initial circle (prominent, right side of card)
- 4b. Handoff chain: pill-shaped relay badge "C → X → C"
- 4c. Time in current status
- 4d. Active task accent: 4px left-border in assignee identity color, done tasks dimmed
- 4e. TaskBoard gets more vertical space than EventLog (flex ratio adjustment in App.tsx)

**Files changed:** `client/components/TaskBoard.tsx`, `client/App.tsx`, `client/styles.css`

**Validation:** Select agent on canvas → see filtered events (grayed non-matching) + rich focused detail. Glance at TaskBoard → see who owns what, handoff history, status duration. Workflow/Activity toggle cuts noise effectively.

### Stretch — Canvas Task Badges

Small colored pip near agent sprite when they have an active task. Pulses when task selected in TaskBoard. Only if Milestones 1–2 are solid. Non-blocking.

**Files changed:** `client/canvas/renderer.ts`, `client/canvas/layout.ts`

### Deferred (Post-Phase 6)

- Canvas handoff/delegation animated lines
- Direct Codex/Gemini CLI instrumentation
- Session replay / time-travel mode
- Automatic workflow detection (vs intentional emission)
- Full task history in AgentDetail (expand/click for full list)
- Full demo/live source isolation (separate projection namespaces)

---

## Full File Manifest

| Milestone | New Files | Modified Files |
|-----------|-----------|----------------|
| Pre-M1 | `server/projections/session.ts` | `shared/types.ts`, `server/events/types.ts`, `server/projections/engine.ts`, `server/broadcast/websocket.ts`, `server/normalizers/claude.ts`, `server/routes/ingest.ts`, `client/store/state.ts` |
| M1 | `scripts/office-hook.sh`, `scripts/office-emit.sh`, `.claude/hooks.json` | `server/simulation/engine.ts`, `client/components/TopBar.tsx`, `client/store/connection.ts`, `server/broadcast/websocket.ts` |
| M1.5 | `client/utils/events.ts`, `client/utils/time.ts` | — |
| M2-Tier2 | — | `client/components/EventLog.tsx`, `client/store/state.ts` |
| M2-Tier3 | — | `client/components/AgentDetail.tsx` |
| M2-Tier4 | — | `client/components/TaskBoard.tsx`, `client/App.tsx`, `client/styles.css` |

---

## Scope Boundaries

**In scope:**
- Hook-based automatic activity emission (zero tokens)
- Helper-assisted semantic workflow emission (minimal tokens, 9 event types, compound rules)
- `channel` field on CanonicalEvent for Workflow/Activity classification
- SessionProjection for session tracking, mode derivation, freshness
- Session reset policy (server-side archive on new session)
- Demo/live mutual exclusion (demo disabled during live)
- Live mode indicator with pulsing state, session context, freshness signals
- Selection-aware event filtering (gray-out, not hide)
- Workflow/Activity channel toggle in EventLog
- Focused inspection panels (AgentDetail + TaskBoard), not exhaustive history
- Codex/Gemini representation via orchestration events
- Split-brain mitigation: freshness indicators on workflow state
- Panel proportion adjustment (TaskBoard > EventLog)
- Event coalescing for performance
- WebSocket heartbeat for connection trust
- Hook payload fixture tests

**Out of scope:**
- Deep Codex/Gemini CLI auto-instrumentation
- Canvas handoff lines
- Session replay / time-travel
- Room layout changes or visual redesign
- New furniture or sprite work
- Automatic workflow detection
- Charts, data visualizations, settings panels
- Full demo/live source isolation

---

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Hook scripts add latency to Claude Code | Slows tool use | Fail-fast (1s timeout), async fire-and-forget |
| Workflow helper adds token overhead | Cost creep | Milestone-only emission, short commands, no output |
| Split-brain: activity alive, workflow stale | Trust erosion | Freshness indicators, channel field, visual distinction |
| Semantic events emitted inconsistently | Sparse workflow data | UI degrades gracefully; validated in M1.5 gate |
| Session tracking edge cases | Stale/mixed state | SessionProjection, server-side reset policy, demo mutex |
| Compound event semantics drift | Inconsistent state | Explicit rules documented in office-emit.sh, fixture tests |
| High PostToolUse event frequency | Render thrashing | Event coalescing (100ms batch), tighter cap (200), derived selectors |
| Half-open WebSocket | False "connected" | Server ping 30s, freshness from event timestamps not socket status |
| Demo reset destroys live state | Data loss | Demo disabled during live session, full isolation deferred |

---

## Design & Engineering Review Summary

### Three-Agent Design Review (Complete)

**Gemini (lead designer):** Pulsing live indicator, active task hero in AgentDetail, time-in-status P0, gray-out filtering, TaskBoard > EventLog proportion, panel sync highlight.

**Codex (design reviewer):** Split-brain risk is biggest threat, M1.5 gate needed, Workflow/Activity toggle > colored chips, focused AgentDetail not full history, "trustworthy ownership not rich telemetry."

### Codex Engineering Review (Complete)

**4 High findings resolved:**
1. `handoff.accepted` restored (projection layer requires it)
2. Demo/live mutual exclusion (demo disabled during live, full isolation deferred)
3. SessionProjection added (new server-side state for session tracking)
4. office-emit.sh compound event rules specified (multi-event emission, ID generation, env var propagation)

**2 Medium-High resolved:**
5. `channel` field added to CanonicalEvent (explicit classification)
6. Session reset policy specified (server-side archive on new session)

**4 Medium addressed in plan:**
7. Shared utilities extracted as M1.5 prerequisite
8. Event coalescing for Zustand performance
9. WebSocket heartbeat for trust model
10. Hook payload fixture tests for normalizer

---

## Review Status

- [x] Initial plan drafted (Claude)
- [x] Gemini design review (lead designer)
- [x] Codex design review
- [x] Three-agent design discussion resolved
- [x] Claude + Codex engineering review — 11 findings, all resolved
- [x] Plan approved — ready for implementation
