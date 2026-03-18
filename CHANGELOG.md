# Changelog

## [0.14.0] - 2026-03-17

### Features — Phase 14: The Operations Room

**Phase 14a — Signal Integrity:**
- **Source capability matrix** — `SourceCapabilities` interface declaring per-source fidelity (exact/inferred/none) for toolCalls, tokens, sessionLifecycle. Exposed via `/api/capabilities`
- **Enriched Codex normalizer** — Replaced `console.warn('[stub]')` stub with full event mapping (15 event types, channel detection, tokenUsage/provenance passthrough). 14 fixture tests
- **Enriched Gemini normalizer** — Same enrichment as Codex, 14 fixture tests
- **Dispatch wrapper enriched** — `office-dispatch.sh` now emits `agent.spawned` on session start, `agent.archived` on exit, `blocked` status with exit code on failure
- **Session participation parity** — Non-Claude sources (Codex/Gemini) activate live mode via `hasLiveAgents` check. Participation parity, not telemetry fidelity parity
- **Cross-source parity tests** — Verify comparable workflows normalize into comparable canonical event sequences across all three sources

**Phase 14b — Attention Ops Layer:**
- **Server-side IssueEvaluator** — Projection-like service (evaluate/getState/reset) with 8 issue classes: blocked_agent (critical), waiting_on_user, orphaned_task, stalled_handoff, silent_cost_burn, stuck_swarm, session_drift, stalled_workflow. 34 TDD tests
- **Configurable thresholds** — `config/attention.json` with conservative defaults. All thresholds configurable, file optional
- **Attention broadcast** — `AttentionItem[]` included in `WsBroadcastMessage` and `FullStateSnapshot`. Always sent (including empty array to clear stale items)
- **AttentionQueue 2.0** — Complete rewrite: server-driven only, no client-side heuristics. Severity icons, expandable evidence, source confidence badges, action buttons. "All clear" indicator when empty
- **OpsDigest panel** — Compact collapsible sidebar panel with 5m/15m/session toggle. Shows completed tasks, blockers, handoffs. Max ~8 bullets
- **Transcript-linked debugging** — "Inspect" button on attention items opens TranscriptDrawer. Only shown for exact-confidence sources
- **Action safety** — `archive_agent` server-side guard in ingest route: only stale sub-agents (idle >10min, no active task, not blocked, not primary)
- **Explainability** — Every attention item traceable to concrete projection state + threshold. No opaque scoring

**Phase 14c — Ambient Utility:**
- **Desk operational indicators** — Dynamic rendering (not bgCache): amber 2x1px warning LED, critical blinks at 2Hz, pending-task paper rectangles (3x1px), completed-task stack (max 4px)
- **Attention-severity ambient overlay** — Desk-local tint (~48x20px fillRect, alpha 0.06) in severity color. Room-wide secondary tint (alpha 0.03) only when >=2 agents have warning/critical items
- **All-clear LED** — 1px green `#40c040` indicator on server rack when attention queue is empty
- **Activity x attention matrix** — Coffee steam suppressed when attention items exist. Circadian cycle remains dominant

### Design Rationale
- Three-agent converged design (Claude synthesis + Codex engineering + Gemini art direction)
- "If you can't name the signal it encodes, it doesn't ship" — no decoration for its own sake
- Inferred data never presented as exact (sourceConfidence on AttentionItem, SourceCapabilities per source)
- Confidence semantic boundary: event truth on CanonicalEvent, fidelity on capabilities + attention items
- MAX_OPS_OVERLAY_ALPHA = 0.08 implementation constant — healthy busy work never feels stressful
- Localized desk cues primary, room-wide ambient secondary
- Server-side IssueEvaluator is sole source of truth — client renders only

### Tests
- 186 total tests passing (114 existing + 72 new)
- 0 type errors
- 3 review checkpoints (Codex + Gemini after each sub-phase): 16 issues found, all resolved

## [0.13.1] - 2026-03-17

### Features — Cat Interaction & Phase 12.5 Cleanup

**Phase 12.5 Cleanup:**
- **Visual idle fix** — Claude no longer moves to sofa while actively working (checks `lastEventAt`)
- **Marching ants animated** — `animFrame` now passed to `drawParentLink`
- **Heartbeat glow** — replaces disabled shimmer with subtle identity-color 2×2 pulse on working agents
- **Emote replaces text** — emote icons shown instead of text for generic status (no more simultaneous bubbles)
- **Reading head shift** — eye glint shifts +1px right on reading frame for scanning motion
- **North-facing accessory hints** — Claude halo edge, Codex visor band, Gemini scarf tail visible from behind
- **North sprites unified** — use `getIdleDy` + `animState` instead of separate sine fallback
- **Version fixed** — `package.json` `0.1.0` → `0.12.0`, Phase 12 docs status reconciled

**Cat Interaction:**
- **Click to scare** — clicking the cat makes it run away 3-5 tiles using BFS pathfinding at 200ms/tile
- **Mood cycle** — skittish (flee 2x) → friendly (allow 5 pets with tail flick) → annoyed (flee 2x) → repeat
- **Robust pathfinding** — tries 4 flee directions, uses `findNearestWalkable` for start/end tiles, handles blocked terrain
- **Generous hit box** — 3px margin around 7×5 sprite for easier clicking

## [0.13.0] - 2026-03-17

### Features — Phase 13: The Expressive Workspace

**Phase 13a — Sprites Decomposition + Facing Type:**
- **sprites.ts split** — 698-line monolith decomposed into 6 focused files (spriteColors, spriteStatus, spriteIdentity, spriteBody, spriteUI, sprites dispatcher)
- **drawStatusEffect decoupled** from identity sprites — enables independent composition for E/W facings
- **Facing type system** — `ArrivalFacing` (north/south, for seats) vs `Facing` (4-way, for rendering) in dedicated `facing.ts`
- **walkFacing** — dynamic walk direction computed per-tick via `getWalkFacing()`, distinct from seat `arrivalFacing`
- **Animation unification** — walk animation driven by `agentAnim.ts` (was separate `walkFrame` in movement.ts)

**Phase 13b — E/W Directional Sprites:**
- **East/west side profiles** — 10×16px shared body in `spriteBody.ts`, west via `ctx.scale(-1,1)` mirror
- **Per-agent E/W accessories** — Claude halo (symmetric), Codex visor (flips to face side), Gemini scarf (trails behind)
- **Selective outline flips** with facing direction (shadow on back edge)
- **Sub-agents retain south-facing** during E/W walks (too small for side profiles)
- **Archive transition facing** — fade-out preserves last facing direction

**Phase 13c — Tool-Specific Monitor VFX:**
- **Claude monitors** — blue scan beam for Read/Grep/Glob, green syntax scroll for Write/Edit/Bash
- **Codex/Gemini monitors** — generic active indicator (bouncing bar) — NOT tool-specific (no false precision)
- **`extractToolHint()`** — maps displayActivity to tool hint (Claude-specific, generic fallback for others)
- **Dynamic monitor glow** — ambient glow color shifts with tool hint (blue/green/identity)
- **Monitor glow moved to per-frame** — was in static bgCache, now dynamic for tool-hint color shifting

**Phase 13d — Renderer Decomposition:**
- **renderer.ts** — 990 lines → 104-line thin orchestrator
- **renderShared.ts** — RenderFrameContext, AgentLabelInfo, shared helpers
- **renderAgents.ts** — primary + sub-agent sprite rendering, archive transitions
- **renderOverlays.ts** — huddle zones, handoff arcs, furniture foreground
- **renderBackground.ts** — bgCache, dynamic background, monitor content/glow
- **renderEffects.ts** — dust motes, particles

**Phase 13e — Pixel Cat Movement:**
- **BFS walking** — cat walks between circadian positions (500ms/tile, slower than agents)
- **Personality animations** — stretch on arrival (800ms), random tail flick, pause-and-look mid-path (20% chance)
- **Walking sprite** — 2-frame leg alternation, tail-up pose
- **Drawable queue integration** — cat participates in Y-sort occlusion

### Design Rationale
- Sprites split before E/W to avoid doubling code in a monolith
- Facing is client-only — never in shared/types.ts or server projections
- Tool VFX only where trustworthy data exists (Claude hooks); generic fallback prevents false precision
- Renderer decomposition is pure code moves — zero behavior change per step
- Cat movement is self-contained in pet.ts — no coupling to agent movement pipeline

### Tests
- 114 total tests passing (88 → 114: +6 facing, +11 extractToolHint, +9 cat movement)
- 0 type errors
- Codex code review: APPROVED (Tasks 1, final)
- Gemini art review: 1 blocker found + fixed (E/W facing reversal), then APPROVED

## [0.11.0] - 2026-03-16

### Features — Phase 11: Inspector & Identity

**Phase 11a — Transcript Inspector + Search:**
- **Transcript module** (`server/transcripts/`) — source-of-truth for JSONL parsing. Parser, indexer, linker as separate files.
- **Incremental indexer** — scans Claude transcript JSONL, 50K entry cap, 200-char previews in memory, full text on-demand
- **Durable entry IDs** — `${sessionId}:${lineNumber}` format, stable across rescans
- **Server-side substring search** — no client-side indexing, privacy preserved
- **Confidence-based event→transcript linking** — `exact` (tool match ±2s), `likely` (assistant ±5s), `nearby` (any ±30s)
- **Inspector API** — `/api/inspector/transcript`, `/search`, `/entry/:lineNumber`, `/event/:eventId/context`
- **TranscriptDrawer** — 400px slide-out panel, warm terminal aesthetic (#1a1816), amber highlights
- **TranscriptTurn** — identity-colored borders, collapsible tool blocks, token badges, confidence labels
- **TranscriptSearch** — sticky search bar, result counter, mono font input
- **EventLog inspect button** — magnifying glass icon on hover, opens drawer with auto-scroll to linked entry

**Phase 11b — Compact Companion Mode:**
- **Compact route** — `?view=compact` renders 300×160 mini-view instead of full layout
- **Agent dots** — identity-colored 6px dots with glow shadow on dark grid
- **Attention count** — blinking warning when items need attention
- **Workflow ticker** — scrolling latest workflow event text
- **TopBar "Mini" button** — opens compact view in popup window (320×180)
- **Same store/WebSocket** — no second state model, shared connection

### Design Rationale
- Transcript module is source-of-truth; tokenScanner becomes consumer
- fullContent NOT stored in memory (on-demand file seek preserves memory)
- Server-side search (transcripts grow, privacy preserved, no external deps)
- Confidence labels prevent fake precision in event linking
- Compact mode explicitly glanceable-only (not for deep inspection)

**Post-implementation fixes (Codex review):**
- Parser: tool_result entry type detection (was misclassified as assistant)
- Drawer: event-context replaces entries with linked context (was scrolling to non-existent DOM node)
- Search pagination: "Load more" uses search endpoint in search mode (was falling back to browse)
- Memory: raw lines no longer stored in indexer (on-demand file read via readFileSync)
- Timestamp NaN guard (falls back to Date.now())
- Client→server type import replaced with inline type

### Tests
- 88 total tests passing (15 transcript parser/indexer + 73 existing)
- 0 type errors

## [0.10.0] - 2026-03-16

### Features — Phase 10: Hearth & Hardware

**Phase 10c — Circadian Glow:**
- **Time-of-day lighting** — 5 phases (dawn/day/golden/evening/night) synced to local clock with smooth 30min lerp transitions
- **Lamp intensity scaling** — desk lamps, floor lamps, arc lamp intensify 1.5-2x at evening/night (moved from bgCache to dynamic draw)
- **Window sky** — dynamic sky color changes with time, twinkling stars at night
- **Sunbeam strips** — warm amber light strips on floor during morning/golden hour

**Phase 10a — The Hearth:**
- **Kitchenette corner** — coffee machine (red LED), mini-fridge (cream body, openable), counter surface, floating snack shelf with colorful boxes
- **Sunbeam window** — white frame, cross bars, beige curtains with fabric folds, 3 herb pots on windowsill, dynamic sky
- **Reading nook** — dusty teal wingback chair, side table with book stack + tea cup, curved arc floor lamp with warm glow
- **TV** — wall-mounted near sofa, flickering blue content, TV glow at night
- **Environmental clutter** — photo frames on back wall, shoes by sofa rug, open book face-down on shared table, scattered papers near bin
- **Clock relocated** — x:170→x:120 (window overlap fix per Gemini/Codex review)

**Phase 10b — Little Moments:**
- **Prop state system** — lightweight mutable visual state (open/closed, active/default) with auto-cleanup
- **Enriched POIs** — per-prop dwell times, facing overrides, prop state triggers (replaces generic POI system)
- **Coffee making** — agent dwells at coffee machine, steam particles rise, mug appears on counter
- **Fridge opening** — fridge door opens with warm light spill on floor during agent dwell

**Phase 10d — Soul Details:**
- **Wandering mug** — coffee mug appears on a random desk each hour, never same location twice in a row
- **Pixel cat** (7×5px) — sleeping orange tabby that moves between warm spots: window sunbeam (day), arc lamp (evening), server rack (night). Breathing animation, 2s fade transitions.

**Post-implementation fixes (Codex review):**
- POI render anchors snapped to walkable tile centers (not original blocked coords)
- Ground shadows drawn before furniture (consistent with existing pattern)
- resetPropStates/resetCat added to setFullState
- Stale POI overrides cleared on seat ownership change
- Prop state duration tied to actual dwell time (not dwellMax)
- Coffee machine steam rendering added (was prop-active but not drawn)
- Arc lamp glow bumped 0.04→0.06 (Gemini: too subtle at night)
- Fridge + counter base shadows added (Gemini: prevent "floaty" feeling)

**Phase 10b — Polish & Zoning (5 user-reported issues):**
- **Zone separation** — Desks shifted right ~60px creating clear Kitchen/Work/Rest/Reading zones. Water cooler moved to kitchen. Bin relocated from mid-office to kitchen zone.
- **Visual idle for Claude** — New "visual idle" detection: if agent stays in same status >90s, treat as visually idle for sofa/wander even during active sessions. Prevents Claude from being permanently "working" during long hook streams.
- **POI occupancy** — One agent per POI at a time. If all POIs occupied, agent stays on sofa. Prevents agent overlap at water cooler/bookshelf.
- **Larger sofa** — Expanded 36→52px wide, 3 seats (was 2). Bigger rest zone.
- **Game console** — Media shelf under TV with Switch-like console (green power LED, controller). Agents can "play games" at this POI.
- **Extra plants** — Two new plants as zone dividers (bushy plant, snake plant).
- **Planter divider shifted right** — Accommodates larger sofa.

### Design Rationale
- Circadian lighting is the single highest-impact, lowest-cost atmosphere upgrade
- "Lived-in" aesthetic: forgotten mugs, open books, shoes — details that imply recent presence
- Pixel cat adds ambient life without pathfinding complexity (fade between spots, not walk)
- Enriched POI system enables prop-specific interactions without a full entity-component system
- All new furniture stays within 480×270 canvas (no expansion needed)

### Tests
- 73 total tests passing
- 0 type errors
- Gemini art review: "Looks good" with 3 minor polish items (all addressed)
- Codex code review: 1 blocker + 5 warnings (all fixed)

## [0.9.0] - 2026-03-16

### Features — Phase 9: The Living Office

**Phase 9a — Walking & Pathfinding:**
- **Collision grid** — Static 30×17 boolean grid derived from authoritative furniture collision rects (walls, desks, tables, sofa, props with padding)
- **BFS pathfinding** — 4-directional, max 50 tiles, <1ms on 510-cell grid
- **walkTargetTile / renderAnchor** — Dual-coordinate system solves blocked-destination problem (sofa seats inside sofa bounds)
- **Movement engine** — Per-agent walk state with priority system (P0 Working → P4 Wander), path cancellation, 300ms/tile speed
- **Walk animation** — 2-frame vertical bob (±1px), smooth lerp between tile centers
- **Y-sort depth** — Agent sortY updates to interpolated position during walks; foreground overlays (LAYER.FOREGROUND) handle occlusion
- **Movement priority** — Higher priority cancels lower; spawn/session-reset = P0, huddle = P2, idle = P3, wander = P4
- **POI destinations** — 6 pre-computed stand-near targets (water cooler, bookshelf, server rack, coffee table, round table, back wall)

**Phase 9b — Autonomous Idle Life:**
- **Two-stage idle system** — Stage 1: desk→sofa (60s threshold, existing). Stage 2: sofa→POI wander (30-90s dwell, new)
- **Primary agent wandering** — Idle primaries visit random POIs, dwell 15-45s, pick next or return to sofa
- **POI position override** — Agents stay at POI render anchor during dwell (not snapping back to sofa seat)
- **Sub-agent micro-fidget** — ±1-2px sine-based offset when idle (no pathfinding, local only)
- **Interruption** — Any working status cancels wander immediately, agent walks to desk
- **Social proximity bubbles** — "..." chat bubble when two idle primaries are within 3 tiles

**Phase 9c — Token & Cost Analytics:**
- **TokenUsage type** — Top-level optional field on CanonicalEvent (not in payload union, per Codex review)
- **TokenProjection** — Per-agent and session-total token accumulation, reset on session reset
- **API endpoint** — `/api/tokens` returns per-agent and session totals
- **TopBar cost display** — Session cost next to timer (`$X.XX` format), polled every 5s
- **AgentDetail tokens** — Input/Output/Cost section when data exists
- **Graceful degradation** — Shows "—" when no token data available; Codex/Gemini = "—" by design
- **Prerequisite noted** — Claude normalizer needs real hook payload capture to populate tokenUsage field

**Phase 9d — Particle Polish:**
- **Spawn burst** — 8-12 identity-colored pixels burst outward on agent spawn (300ms)
- **Despawn burst** — Inward converging particles on sub-agent archive only (300ms)
- **Completion ring** — Expanding arc on task completion (400ms)
- **Performance cap** — Max 3 concurrent effects
- **Visually secondary** — Rendered after agents, before foreground overlays

**Post-implementation fixes (Codex review round 1):**
- **POI dwell snap-back fix** — Added `poiPositionOverrides` map so agents stay at POI during dwell instead of snapping to sofa
- **Session reset completeness** — Clear lastStatusChange, handoffTransitions, walks, idle, particles on setFullState
- **Collision coverage** — Added bin, planter divider to collision rects
- **Despawn burst fix** — Use seat position fallback when renderPos unavailable
- **Huddle release** — Check for workflowId divergence after batch processing; release stranded huddle agents
- **Token reset on session** — Clear token totals on session reset in projection engine

### Design Rationale
- Competitive research (15 projects) confirmed walking is table stakes — every competitor has it
- Movement is a visual layer; workflow truth, seat ownership, task assignments unchanged during walks
- Primary agents get rich idle life; sub-agents stay constrained near assigned seat (per user requirement)
- Token analytics built optimistically — UI works when data exists, degrades to "—" when missing
- 300ms/tile speed chosen for cozy feel (Gemini: 200ms felt frantic)
- POI visits don't occupy seats, emit events, or affect workflow state

### Tests
- 73 total tests passing (14 pathfinding + 5 token + 54 existing)
- 0 type errors
- Codex review: 2 blockers found + fixed, 4 warnings found + fixed

## [0.8.0] - 2026-03-15

### Features — Phase 8: Workflow Truth & Companion Usefulness

**Phase 8a — Structural Health + Truth:**
- **layout.ts decomposition** — Split 1,060-line god file into constants/furniture/props/room modules
- **Projection tests** — 14 new tests for task + workflow handlers (54 total)
- **Payload guards** — 18 unsafe casts replaced with runtime `assertPayload` validation
- **Render safety** — Per-drawable error boundary + globalAlpha save/restore audit
- **Ghost auto-cleanup** — Server-side 60s sweep archives stale sub-agents (10min threshold)
- **Codex/Gemini stale-status** — Auto-idle hookless primaries on task completion
- **Attention Queue** — Intervention inbox: blocked agents, unassigned tasks, stale subs, stalled workflows

**Phase 8b — Companion Usefulness:**
- **Workflow Health Board** — Per-workflow status indicators (active/slowing/stalled) with agent+task counts
- **Deep Agent Inspection** — 10 recent events, terminal focus button, full operator panel
- **Quick Actions** — "Focus Terminal" for blocked agents, "Archive" for stale sub-agents

**Phase 8c — Spatial Life:**
- **Dynamic Huddle Relocation** — Agents sharing workflowId cluster at shared-table seats (symmetric facing)
- **Blocked Agent → Sofa** — Immediate sofa relocation with amber "!" blinking bubble
- **Task Handoff Animation** — 2x2 pixel paper arc from source to target (500ms)
- **Huddle Zone Refinement** — Dashed marching-ants outline replacing filled ellipse

**Post-8c Fixes:**
- **Couch-to-desk bug** — Huddle relocation was running every batch for shared workflowId, pulling agents off desks. Fixed: huddle only triggers on explicit `handoff.accepted` events.
- **TDZ runtime bug** — `now` variable used before initialization in handoff filter. Fixed variable ordering.
- **office-dispatch wrapper** — `scripts/office-dispatch.sh` auto-tracks Codex/Gemini status during CLI dispatches. Sets reading+activity before command, idle after completion. Zero LLM token cost.

**Phase 8d — Deferred:**
Daily Digest, Interactive Props, Circadian Lighting, Always-On Companion Mode, Layout Editor — all deferred.

### Design Rationale
- Trust + structure first, then companion usefulness, then spatial life
- No BFS pathfinding or game engine in Phase 8 — seat reassignment + fade transitions only
- Ghost cleanup is automatic (server-side), not manual-only
- Codex/Gemini status uses explicit event signals, not inference (per Codex review)
- Huddle zone toned down from filled ellipse to subtle dashed outline
- Dispatch wrapper solves hookless-primary stale status with zero token overhead

### Tests
- 54 total tests passing (14 new projection tests, 11 persistence tests)
- 0 unsafe payload casts in projection handlers
- Codex-validated: 2 rounds, all blockers resolved

## [0.7.0] - 2026-03-15

### Features — Phase 7: Session Resilience & Interactive Companion

**Phase 7a — Reliability (P0):**
- **JSONL event persistence** (7a.1a) — Append-only `data/events.jsonl` survives server restarts. Corruption-tolerant replay skips malformed lines. Compaction at 10K events. Demo events never persisted.
- **Session mode correctness** (7a.1b) — `deriveMode(now)` parameterized for replay determinism. `hasLiveEvents()` uses live mode check instead of sticky fields (fixes permanent demo lock). `refreshMode()` for periodic idle aging. TopBar freshness uses `Math.max()`. Primary agent couch→desk transition on re-activation.
- **Hook doctor** (7a.2) — `npm run doctor` checks 6 hook events, hook script, server reachability. `--fix` auto-repairs missing hooks.
- **Status debouncing** (7a.3) — 500ms suppression of rapid working↔working transitions. `blocked` status never delayed.

**Phase 7b — Interactivity (P1):**
- **Ghost management** (7b.1) — Stale sub-agents (10min+ no events) render at 40% opacity with broken-signal icon. `office-emit.sh agent-cleanup` archives stale sub-agents.
- **Terminal focus** (7b.2) — Double-click primary agent to bring terminal to foreground. macOS only (iTerm2/Terminal.app via osascript). Graceful fallback on unsupported platforms.
- **Collaborative huddle zones** (7b.3) — Agents sharing a `workflowId` get a soft breathing floor ellipse in primary agent color. Visual only, no seat reassignment.

**Phase 7c — Enrichment (P2):**
- **Ambient vitality** (7c.1) — Global activity scalar drives server rack LED speed and coffee steam particles. Performance-capped at 3 particles.

### Design Rationale
- Center of gravity: reliability (7a). Persistence + mode correctness are the foundation.
- Ghost management moved ahead of terminal focus because stale agents hurt trust.
- Huddle zones kept to visual-only v1 — no seat reassignment complexity.
- Transcript backfill (7c.2) deferred as optional/experimental — go/no-go after hook doctor validates coverage.

### Non-Regression Requirements
- Demo mode continues working; simulate events never hit disk
- Live/demo coexist cleanly; session reset doesn't corrupt state
- Restart recovery doesn't duplicate agents or projections
- Primary agents return from couch when reactivated
- Manual sub-agent preservation guard intact

### Tests
- 11 EventStore persistence tests (new)
- 8 agent projection tests
- 10 normalizer tests
- 9 session projection tests
- 38 total tests passing

## [0.6.1] - 2026-03-15

### Fix — Agent Identity & State Model
- **Codex/Gemini as primary agents** — Spawn at their own dedicated desks with full-size sprites instead of as tiny sub-agents at random seats. `office-emit.sh` auto-detects `--kind primary` for claude/codex/gemini.
- **Real sub-agent rendering** — Claude normalizer handles `SubagentStart`/`SubagentStop` hooks. Real sub-agents (from Agent tool) appear as small sprites at seats with parent links. Hook registration added to `.claude/settings.json`.
- **Primary agent persistence** — Claude/Codex/Gemini transition to idle on archive instead of disappearing. Manual sub-agents preserved during session resets via `prevAgentSources` guard.
- **Time-gated couch behavior** — Primary agents stay at desk during short idle gaps. Only move to couch after 60s of sustained idle (using server-side `lastEventAt`).
- **Snapshot seat hydration** — Sub-agent seats and idle primary positions reconstructed on page refresh/reconnect.
- **Client archive guard** — No false fade-out transitions for primary agents that convert archive→idle.

### Design Rationale
- Claude/Codex/Gemini = persistent primary identities that always occupy their desks
- Actual spawned helpers (Agent tool) = temporary sub-agents at shared seats
- Persistent identities can have ephemeral runtime sessions underneath
- Reviewed by Codex (2 rounds: 2 blockers, 6 warnings, 2 notes — all resolved)

### Tests
- 10 normalizer tests (3 new: SubagentStart, SubagentStop, agent_id fallback)
- 8 agent projection tests (new file: primary persistence, sub-agent archive, identity inference)
- 9 session projection tests (existing)

## [0.6.0] - 2026-03-15

### Features — Phase 6: Live Workflow Companion
- **Two-channel architecture** — Activity channel (automatic hooks, zero tokens) + Workflow channel (intentional `office-emit.sh` milestones)
- **SessionProjection** — Live/Demo/Idle mode derivation, session reset detection, agent source tracking
- **Claude Code hooks** — `office-hook.sh` POSTs to `/ingest/claude` on SessionStart, PostToolUse, Notification, Stop
- **Workflow emission** — `office-emit.sh` compound commands for task-created, agent-spawned, handoff, session lifecycle
- **TopBar live indicator** — Mode badge (Live/Demo/Idle), primary agent chips, sub-agent count, session timer, freshness
- **Event channel filtering** — WF/ACT toggle buttons in Event Log
- **TaskBoard enrichment** — Assignee avatar, handoff chain pill, time-in-status timer, accent border
- **Sub-agent seat system** — Biased random seat assignment, idle primary couch reconciliation
- **Session reset resilience** — Manual sub-agents preserved across Claude hook session resets

### Design Rationale
- Hook-driven activity is free (zero token cost); workflow milestones are intentional and cheap (~50-100 tokens each)
- Event-sourced projections allow full state reconstruction from event log
- Seat registry is client-only — no server events needed for occupancy

## [0.5.1] - 2026-03-15

### Features — Phase 5b: Warmth & Polish
- **Zone-defining rugs** — Terracotta rectangular rug (sofa nook), sage elliptical rug with cream border (collab area), central runner rug connecting desk zone to collab area
- **Floor lamps + glow pools** — Two floor lamps with warm radial glow pools (#d89040) baked into bg cache. Sofa nook lamp (18-20px radius), collab area lamp (12px radius)
- **Planter divider** — Visual boundary between sofa nook and work zone
- **Wall props** — Corkboard with colored post-its (relocated from whiteboard position), wall art replacement, large potted plant framing collab area, floor book
- **Per-desk personality** — Claude: notebook/paper stack, Codex: tech accent device, Gemini: sketch/reference card
- **Monitor visibility fix** — Raised monitor offset for better visibility behind seated agents
- **Furniture ground shadows** — 1px shadow pass on server rack, water cooler, floor lamps, planter
- **Agent contact shadows** — 1px opaque void-colored shadow at agent feet
- **Desk surface specular** — 2×1px highlight under lamp shade position
- **Wall texture noise** — Dithered aging via tileHash for patina feel
- **Material separation (Gemini R3)** — Darkened floor, cooled walls/void/shadows for warm-cool contrast
- **Identity monitor glows (Gemini R3)** — Per-agent ambient glow in identity screen color
- **Zzz animation** — Pixel-art floating z characters for idle agents on sofa
- **Clock hand animation** — Slowly rotating minute hand (fillRect pixel dots)
- **Sofa cushion tints** — Subtle identity-color tint under seated idle agents
- **UI panel redesign** — Canvas zoom/pan with aspect-ratio scaling, HTML agent label overlays, panel layout improvements

### Design Rationale
Phase 5b focused on emotional believability and zone identity — making each area feel intentional and lived-in rather than just occupied. The Gemini design review loop (4 rounds) drove material separation and warm-cool duality: cool void/shadows vs warm lamp light. Codex adversarial reviews (2 rounds, 3 reviewers each) caught rendering bugs (shadow draw order, clock anti-aliasing, alpha leaks) and dead code.

### Notes
- 4 Gemini design review rounds (R1: initial spec, R2: implementation polish, R3: material separation + identity glows, R4: runner rug + specular + contact shadows + wall noise)
- 2 Codex adversarial reviews (3 reviewers: Skeptic + Architect + Minimalist)
- Dead code cleanup: removed drawWhiteboard, drawRoleBadge, DeskLayout/DESK_POSITIONS, PropLayout, unused params
- No server/store/WebSocket changes — all rendering-only

## [0.5.0] - 2026-03-15

### Features — Phase 5a: Layout & Occupancy
- **Multi-station layout** — Auxiliary desk pairs (face-to-face), 6-seat shared table, 4-seat round table, 2-seat sofa
- **Seat registry** — Client-only occupancy system: biased random sub-agent assignment, idle-primary sofa reconciliation
- **North-facing sprites** — Agents facing away from camera at north-side seats
- **Laptop sprites** — Sub-agents at table/round/aux seats use laptops instead of desk monitors
- **Furniture foreground overlays** — Table/sofa/shelf front edges drawn after agents for proper occlusion
- **Perpendicular bookshelf** — Room divider separating desk zone from round table area
- **Sofa + coffee table** — Break area with actual seating behavior

### Design Rationale
Phase 5a restructured the room from single-desk-per-agent to a genuine multi-station shared studio. Sub-agents now occupy real seats at real furniture, creating visual evidence of team scale and collaboration.

### Notes
- 16 total seats (4 aux, 6 table, 4 round, 2 sofa)
- Seat weights: aux=3, table=2, round=2, sofa=0 (overflow only)
- Perpendicular shelf creates natural zone boundary

## [0.4.1] - 2026-03-15

### Features
- **Value rebalance** — Dramatically lifted floor/wall/furniture lightness values to match a cozy warm studio feel (inspired by Pixel Agents reference). Floor L~29-33%, furniture L~26-44%, walls L~22-40% (was all compressed in L~8-28%).
- **Claude identity: bright lavender** — Claude shifts from dark burgundy to bright lavender/purple (#b070d0). Pops clearly against warm wood floor instead of melting into shadows.
- **Gemini identity: clean gold/amber** — Gemini shifts from muted gold (#fbbf24) to brighter cleaner amber (#f0b028). Better contrast against warm wood while staying gold-family.
- All CSS variables and RGBA values updated to match new identity colors.

### Design Rationale
Phase 4.0 went too dark — floor, furniture, and agents were value-compressed in a narrow dark range, making the room feel dim rather than cozy. The rebalance lifts all room surfaces significantly while keeping the warm hue direction. Agent identity colors were adjusted for contrast against the now-lighter floor: Claude needed to be brighter (was melting into shadows), Gemini needed to shift away from wood-adjacent gold.

### Notes
- Codex green unchanged (already had good contrast)
- Server rack still cool/dark (warm-cool contrast preserved)
- Vignette RGBA updated to blend naturally with brighter floor

## [0.4.0] - 2026-03-15

### Features
- **Warm palette shift** — Room surfaces, walls, floor, and furniture shift from cool blue to warm brown/clay tones. Cool monitor glow preserved as contrast (warm-cool duality).
- **Claude identity color** — Claude sprite and UI accents shift from indigo (#7c6ff7) to wine/burgundy (#8c2848). Codex green and Gemini gold unchanged.
- **Room expansion** — Room fills ~96% of 480x270 canvas (was ~86%). Workstations and props repositioned for wider layout.
- **Desk lamps** — Procedural warm-glow desk lamp per workstation with varied emphasis (Claude strongest, Codex subtlest, Gemini moderate).
- **Monitor flicker** — Subtle desynchronized alpha animation on monitor screen content. Each monitor flickers at a slightly different speed so they never sync.
- **Label polish** — Default label opacity lowered to 0.5, font size reduced ~15%. Labels hide when speech bubble is active.
- **Selection glow** — Uses agent identity color with slightly larger radius for visibility against warm floor.
- **CSS warm shift** — All UI panel variables shifted to warm-neutral tones.

### Design Rationale
Phase 4 focused on emotional tone — shifting from "cyberpunk server room" to "cozy home workspace / evening studio." The warm-cool duality preserves tech identity through cool monitor glows and server rack contrast while making the room feel personal and lived-in.

### Notes
- Server rack intentionally stays cool/dark for warm-cool contrast
- Water cooler water stays blue (it's water)
- Whiteboard content area stays light (it's a whiteboard)
- Spec reviewed by Gemini (art direction) and Codex (engineering feasibility) before implementation

## [0.3.0] - 2026-03-14

### Features
- PNG asset pipeline with async preloading
- Expanded back wall (16px to 40px) with panel texture
- Wider desks (48px) with monitors, chairs, desk accessories
- Structured WorkstationConfig with depth-staggered layout
- Wall dressing: whiteboard, server rack with animated LEDs, plants, water cooler
- Floor props: bookshelf, painting, clock, bin, large plant, coffee table, hanging plant
- HTML overlay labels with hover/select states and role badges
- Floor vignette and edge gradients for depth
- Cable runs connecting desks to server rack

## [0.2.0] - 2026-03-13

### Features
- Canvas pixel office with geometric agent sprites
- Distinct silhouettes per agent (Claude/Codex/Gemini)
- Animation state machine (idle, typing, reading, waiting, blocked)
- 5x5 status micro-icons (gear, magnifier, warning, hourglass)
- Speech bubbles and parent-child dashed links
- Off-DOM scene buffer with HiDPI scaling
- Click hit-testing and agent selection
- Spawn/archive transitions with alpha fade

## [0.1.0] - 2026-03-12

### Features
- Initial project scaffolding (Vite + React + Express + TypeScript)
- Event-sourced backend with canonical event types
- Projection engine (agent, task, workflow, timeline)
- WebSocket real-time broadcast
- Simulation engine with demo scenario
- React UI panels (TopBar, AgentDetail, TaskBoard, EventLog)
- Zustand store with WebSocket connection manager
