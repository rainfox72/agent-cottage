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
import { assignSubAgentSeat, releaseSeat, resetSeats, reconcileIdlePrimary } from '../canvas/seats';

export interface TransitionAgent {
  type: 'spawn' | 'archive';
  startTime: number;
  agentSnapshot: AgentState;
  /** Snapshotted render position (scene-space) for archive fade-out */
  renderPos?: { x: number; y: number };
}

interface OfficeStore {
  agents: AgentProjection;
  tasks: TaskProjection;
  workflows: WorkflowProjection;
  timeline: CanonicalEvent[];
  selectedAgentId: string | null;
  selectedTaskId: string | null;
  hoveredAgentId: string | null;
  eventTypeFilter: Set<string> | null;
  transitionAgents: Record<string, TransitionAgent>;
  snapshotVersion: number;
  connected: boolean;
  session: SessionState;

  applyEvent: (msg: WsBroadcastMessage) => void;
  setFullState: (snapshot: FullStateSnapshot) => void;
  selectAgent: (id: string | null) => void;
  selectTask: (id: string | null) => void;
  setHoveredAgent: (id: string | null) => void;
  setEventTypeFilter: (filter: Set<string> | null) => void;
  setConnected: (connected: boolean) => void;
  cleanupTransitions: () => void;
  snapshotRenderPos: (positions: Record<string, { x: number; y: number }>) => void;
}

const TRANSITION_DURATION = 500; // ms

export const useOfficeStore = create<OfficeStore>((set, get) => ({
  agents: { active: {}, archived: {} },
  tasks: { tasks: {} },
  workflows: { workflows: {} },
  timeline: [],
  selectedAgentId: null,
  selectedTaskId: null,
  hoveredAgentId: null,
  eventTypeFilter: null,
  transitionAgents: {},
  snapshotVersion: 0,
  connected: false,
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
    // Ignore stale messages
    if (msg.snapshotVersion <= state.snapshotVersion) return;

    const now = Date.now();
    const newTransitions = { ...state.transitionAgents };

    // Detect spawn events
    if (msg.event.type === 'agent.spawned') {
      const agentId = (msg.event.payload as { id: string }).id;
      // Agent will appear in the new projection — snapshot it for the fade-in
      if (msg.projections.agents) {
        const agent = msg.projections.agents.active[agentId];
        if (agent) {
          newTransitions[agentId] = { type: 'spawn', startTime: now, agentSnapshot: agent };
          // Assign seat for sub-agents (in store, not render — per spec)
          if (agent.kind === 'sub') {
            assignSubAgentSeat(agentId);
          }
        }
      }
    }

    // Detect archive events — snapshot agent BEFORE projection removes it
    if (msg.event.type === 'agent.archived') {
      const agentId = (msg.event.payload as { id: string }).id;
      const existingAgent = state.agents.active[agentId];
      if (existingAgent) {
        newTransitions[agentId] = { type: 'archive', startTime: now, agentSnapshot: existingAgent };
      }
      // Release seat on archive
      releaseSeat(agentId);
    }

    // Reconcile idle primaries on status change
    if (msg.event.type === 'agent.status_changed') {
      const payload = msg.event.payload as { id: string; status: AgentStatus };
      const updatedAgents = msg.projections.agents || state.agents;
      const agent = updatedAgents.active[payload.id];
      if (agent && agent.kind === 'primary') {
        reconcileIdlePrimary(payload.id, payload.status);
      }
    }

    set({
      snapshotVersion: msg.snapshotVersion,
      timeline: [...state.timeline, msg.event].slice(-500),
      transitionAgents: newTransitions,
      ...(msg.projections.agents && { agents: msg.projections.agents }),
      ...(msg.projections.tasks && { tasks: msg.projections.tasks }),
      ...(msg.projections.workflows && { workflows: msg.projections.workflows }),
      ...(msg.session && { session: msg.session }),
    });
  },

  setFullState: (snapshot) => {
    resetSeats();
    set({
      snapshotVersion: snapshot.snapshotVersion,
      agents: snapshot.agents,
      tasks: snapshot.tasks,
      workflows: snapshot.workflows,
      timeline: snapshot.timeline,
      session: snapshot.session,
      transitionAgents: {},
    });
  },

  selectAgent: (id) => set({ selectedAgentId: id }),
  selectTask: (id) => set({ selectedTaskId: id }),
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
