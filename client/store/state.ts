import { create } from 'zustand';
import type {
  AgentProjection,
  AgentState,
  AgentStatus,
  TaskProjection,
  WorkflowProjection,
  CanonicalEvent,
  WsBroadcastMessage,
  FullStateSnapshot,
  SessionState,
} from '@shared/types';
import type { AttentionItem } from '@shared/attention';
import type { Facing } from '../canvas/facing';
import { assignSubAgentSeat, releaseSeat, resetSeats, reconcileIdlePrimary, reconcileHuddle, releaseHuddle, getSeatForAgent, getAllSeats } from '../canvas/seats';
import { cancelAllWalks } from '../canvas/movement';
import { resetIdleLife } from '../canvas/idleLife';
import { emitSpawnBurst, emitDespawnBurst, emitCompletionRing, resetParticles } from '../canvas/particles';
import { resetPropStates } from '../canvas/propState';
import { resetCat } from '../canvas/pet';
import { getColors, getSubAgentColors } from '../canvas/sprites';
import { WORKSTATIONS } from '../canvas/layout';

export interface TransitionAgent {
  type: 'spawn' | 'archive';
  startTime: number;
  agentSnapshot: AgentState;
  /** Snapshotted render position (scene-space) for archive fade-out */
  renderPos?: { x: number; y: number; facing?: Facing };
}

export interface HandoffTransition {
  fromAgentId: string;
  toAgentId: string;
  startTime: number;
}

interface OfficeStore {
  agents: AgentProjection;
  tasks: TaskProjection;
  workflows: WorkflowProjection;
  timeline: CanonicalEvent[];
  attention: AttentionItem[];
  selectedAgentId: string | null;
  selectedTaskId: string | null;
  hoveredAgentId: string | null;
  eventTypeFilter: Set<string> | null;
  transitionAgents: Record<string, TransitionAgent>;
  handoffTransitions: HandoffTransition[];
  snapshotVersion: number;
  connected: boolean;
  session: SessionState;
  // Phase 11: Inspector state
  inspectorOpen: boolean;
  inspectorEventId: string | null;

  applyEvent: (msg: WsBroadcastMessage) => void;
  setFullState: (snapshot: FullStateSnapshot) => void;
  selectAgent: (id: string | null) => void;
  selectTask: (id: string | null) => void;
  setHoveredAgent: (id: string | null) => void;
  setEventTypeFilter: (filter: Set<string> | null) => void;
  setConnected: (connected: boolean) => void;
  cleanupTransitions: () => void;
  snapshotRenderPos: (positions: Record<string, { x: number; y: number; facing?: Facing }>) => void;
  openInspector: (eventId?: string) => void;
  closeInspector: () => void;
}

const TRANSITION_DURATION = 500; // ms

let batchTimer: ReturnType<typeof setTimeout> | null = null;
let pendingMessages: WsBroadcastMessage[] = [];
const BATCH_WINDOW_MS = 100;

// ── Status Debouncing ──
// Suppress rapid working↔working transitions to prevent sprite flickering.
// Server projections remain immediate; only render-state is debounced.
const STATUS_DEBOUNCE_MS = 500;
const WORKING_STATUSES: Set<AgentStatus> = new Set(['typing', 'reading', 'waiting']);
const lastStatusChange = new Map<string, { status: AgentStatus; at: number }>();

function shouldDebounceStatus(agentId: string, newStatus: AgentStatus, prevStatus: AgentStatus | undefined): boolean {
  // Never debounce blocked — must show immediately
  if (newStatus === 'blocked') return false;
  // Only debounce working↔working transitions
  if (!prevStatus || !WORKING_STATUSES.has(prevStatus) || !WORKING_STATUSES.has(newStatus)) return false;
  const last = lastStatusChange.get(agentId);
  if (!last) return false;
  return (Date.now() - last.at) < STATUS_DEBOUNCE_MS;
}

function recordStatusChange(agentId: string, status: AgentStatus): void {
  lastStatusChange.set(agentId, { status, at: Date.now() });
}

export const useOfficeStore = create<OfficeStore>((set, get) => ({
  agents: { active: {}, archived: {} },
  tasks: { tasks: {} },
  workflows: { workflows: {} },
  timeline: [],
  attention: [],
  selectedAgentId: null,
  selectedTaskId: null,
  hoveredAgentId: null,
  eventTypeFilter: null,
  transitionAgents: {},
  handoffTransitions: [],
  snapshotVersion: 0,
  connected: false,
  inspectorOpen: false,
  inspectorEventId: null,
  session: {
    sessionId: null,
    mode: 'idle',
    lastActivityEventAt: null,
    lastWorkflowEventAt: null,
    activeAgentSources: {},
    startedAt: null,
  },

  applyEvent: (msg) => {
    const state = get();
    if (msg.snapshotVersion <= state.snapshotVersion) return;

    pendingMessages.push(msg);

    if (!batchTimer) {
      batchTimer = setTimeout(() => {
        const store = get();
        const batch = pendingMessages;
        pendingMessages = [];
        batchTimer = null;

        if (batch.length === 0) return;

        // If a full snapshot arrived since enqueue, discard stale batch
        if (batch[batch.length - 1].snapshotVersion <= store.snapshotVersion) return;

        let agents = store.agents;
        let tasks = store.tasks;
        let workflows = store.workflows;
        let session = store.session;
        let attention = store.attention;
        let timeline = [...store.timeline];
        let snapshotVersion = store.snapshotVersion;
        const newTransitions = { ...store.transitionAgents };
        const now = Date.now();
        // Keep recent handoffs for arc animation, but only NEW handoffs trigger huddle relocation
        const existingHandoffs: HandoffTransition[] = store.handoffTransitions.filter(h => now - h.startTime < 600);
        const freshHandoffs: HandoffTransition[] = [];

        for (const m of batch) {
          if (m.snapshotVersion <= snapshotVersion) continue;
          snapshotVersion = m.snapshotVersion;
          timeline.push(m.event);

          // Detect spawn events
          if (m.event.type === 'agent.spawned') {
            const agentId = (m.event.payload as { id: string }).id;
            if (m.projections.agents) {
              const agent = m.projections.agents.active[agentId];
              if (agent) {
                newTransitions[agentId] = { type: 'spawn', startTime: now, agentSnapshot: agent };
                // Emit spawn particle burst
                const spawnColors = agent.kind === 'sub' ? getSubAgentColors(agent.identity) : getColors(agent.identity);
                if (agent.kind === 'primary') {
                  const ws = WORKSTATIONS[agentId];
                  if (ws) emitSpawnBurst(ws.agentX, ws.agentY, spawnColors.body);
                }
                if (agent.kind === 'sub') {
                  assignSubAgentSeat(agentId);
                }
                // Re-spawn of an existing primary: release couch seat so they
                // return to their workstation desk (fixes couch-stuck bug)
                if (agent.kind === 'primary') {
                  reconcileIdlePrimary(agentId, agent.status, agent.lastEventAt);
                }
              }
            }
          }

          // Detect archive events
          if (m.event.type === 'agent.archived') {
            const agentId = (m.event.payload as { id: string }).id;
            const postEventAgents = m.projections.agents || agents;
            // Only create archive transition if agent was actually removed from active
            // (primary agents convert archive → idle, staying in active)
            if (!postEventAgents.active[agentId]) {
              const existingAgent = agents.active[agentId];
              if (existingAgent) {
                newTransitions[agentId] = { type: 'archive', startTime: now, agentSnapshot: existingAgent };
                // Despawn particle burst for sub-agents only
                if (existingAgent.kind === 'sub') {
                  const archiveColors = getSubAgentColors(existingAgent.identity);
                  // Use agent's last known position from seat system
                  const seatPos = getSeatForAgent(agentId);
                  if (seatPos) {
                    emitDespawnBurst(seatPos.x, seatPos.y, archiveColors.body);
                  }
                }
              }
              releaseSeat(agentId);
            }
          }

          // Detect handoff events for animation
          if (m.event.type === 'handoff.accepted') {
            const payload = m.event.payload as { fromAgentId: string; toAgentId: string };
            freshHandoffs.push({
              fromAgentId: payload.fromAgentId,
              toAgentId: payload.toAgentId,
              startTime: now,
            });
          }

          // Emit completion ring on task completion
          if (m.event.type === 'task.completed') {
            const taskPayload = m.event.payload as { taskId: string; agentId: string };
            const assignee = agents.active[taskPayload.agentId];
            if (assignee) {
              const ringColors = assignee.kind === 'sub' ? getSubAgentColors(assignee.identity) : getColors(assignee.identity);
              const ws = WORKSTATIONS[taskPayload.agentId];
              if (ws) {
                emitCompletionRing(ws.agentX, ws.agentY, ringColors.body);
              }
            }
          }

          // Reconcile idle primaries + debounce status on status change
          if (m.event.type === 'agent.status_changed') {
            const payload = m.event.payload as { id: string; status: AgentStatus };
            const updatedAgents = m.projections.agents || agents;
            const agent = updatedAgents.active[payload.id];

            if (agent) {
              // Debounce rapid working↔working transitions (render-state only)
              const prevStatus = agents.active[payload.id]?.status;
              if (shouldDebounceStatus(payload.id, payload.status, prevStatus) && m.projections.agents) {
                // Revert the projected agent's status to previous for this render cycle
                const projected = m.projections.agents.active[payload.id];
                if (projected && prevStatus) {
                  projected.status = prevStatus;
                  projected.displayActivity = agents.active[payload.id]?.displayActivity;
                }
              }
              recordStatusChange(payload.id, payload.status);

              if (agent.kind === 'primary') {
                reconcileIdlePrimary(payload.id, payload.status, agent.lastEventAt);
              }
            }
          }

          if (m.projections.agents) agents = m.projections.agents;
          if (m.projections.tasks) tasks = m.projections.tasks;
          if (m.projections.workflows) workflows = m.projections.workflows;
          if (m.session) session = m.session;
          if (m.attention) attention = m.attention;
        }

        // Huddle relocation: only on FRESH handoff events (not carried-over from previous batches)
        for (const handoff of freshHandoffs) {
          const fromAgent = agents.active[handoff.fromAgentId];
          const toAgent = agents.active[handoff.toAgentId];
          if (fromAgent && toAgent && fromAgent.workflowId && fromAgent.workflowId === toAgent.workflowId) {
            reconcileHuddle([handoff.fromAgentId, handoff.toAgentId]);
          }
        }

        // Huddle release: check for workflow completion or workflowId divergence
        // Only applies to PRIMARY agents — sub-agents at table/round seats are there
        // via normal assignSubAgentSeat, not huddle relocation
        const huddleOccupants = (getAllSeats() as ReadonlyArray<{ type: string; occupantId: string | null }>)
          .filter(s => (s.type === 'table' || s.type === 'round') && s.occupantId)
          .map(s => s.occupantId!)
          .filter(id => agents.active[id]?.kind === 'primary');  // Skip sub-agents
        if (huddleOccupants.length > 0) {
          // Group by workflowId
          const wfGroups = new Map<string, string[]>();
          for (const id of huddleOccupants) {
            const agent = agents.active[id];
            const wf = agent?.workflowId ?? '__none__';
            const group = wfGroups.get(wf) ?? [];
            group.push(id);
            wfGroups.set(wf, group);
          }
          // Release primary agents that are alone in their workflowId group
          for (const [, group] of wfGroups) {
            if (group.length < 2) {
              releaseHuddle(group);
            }
          }
        }

        set({
          snapshotVersion,
          timeline: timeline.slice(-200),
          transitionAgents: newTransitions,
          handoffTransitions: [...existingHandoffs, ...freshHandoffs],
          agents,
          tasks,
          workflows,
          session,
          attention,
        });
      }, BATCH_WINDOW_MS);
    }
  },

  setFullState: (snapshot) => {
    // Clear any pending batch to avoid stale events overwriting this snapshot
    if (batchTimer) {
      clearTimeout(batchTimer);
      batchTimer = null;
    }
    pendingMessages = [];
    resetSeats();
    cancelAllWalks();
    resetIdleLife();
    resetParticles();
    resetPropStates();
    resetCat();
    lastStatusChange.clear();
    // Hydrate seat assignments from snapshot state
    for (const agent of Object.values(snapshot.agents.active)) {
      if (agent.kind === 'sub') {
        assignSubAgentSeat(agent.id);
      }
      if (agent.kind === 'primary' && agent.status === 'idle') {
        reconcileIdlePrimary(agent.id, agent.status, agent.lastEventAt);
      }
    }
    set({
      snapshotVersion: snapshot.snapshotVersion,
      agents: snapshot.agents,
      tasks: snapshot.tasks,
      workflows: snapshot.workflows,
      timeline: snapshot.timeline,
      session: snapshot.session,
      attention: snapshot.attention || [],
      transitionAgents: {},
      handoffTransitions: [],
    });
  },

  selectAgent: (id) => set({ selectedAgentId: id }),
  selectTask: (id) => set({ selectedTaskId: id }),
  openInspector: (eventId) => set({ inspectorOpen: true, inspectorEventId: eventId ?? null }),
  closeInspector: () => set({ inspectorOpen: false, inspectorEventId: null }),
  setHoveredAgent: (id) => set({ hoveredAgentId: id }),
  setEventTypeFilter: (filter) => set({ eventTypeFilter: filter }),
  setConnected: (connected) => set({ connected }),

  cleanupTransitions: () => {
    const now = Date.now();
    const transitions = get().transitionAgents;
    const remaining: Record<string, TransitionAgent> = {};
    for (const [id, t] of Object.entries(transitions)) {
      if (now - t.startTime < TRANSITION_DURATION + 100) {
        remaining[id] = t;
      }
    }
    if (Object.keys(remaining).length !== Object.keys(transitions).length) {
      set({ transitionAgents: remaining });
    }
  },

  snapshotRenderPos: (positions) => {
    const transitions = get().transitionAgents;
    let changed = false;
    const updated = { ...transitions };
    for (const [id, t] of Object.entries(updated)) {
      if (t.type === 'archive' && !t.renderPos && positions[id]) {
        updated[id] = { ...t, renderPos: positions[id] };
        changed = true;
      }
    }
    if (changed) {
      set({ transitionAgents: updated });
    }
  },
}));
