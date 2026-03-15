import { create } from 'zustand';
import type {
  AgentProjection,
  TaskProjection,
  WorkflowProjection,
  CanonicalEvent,
  WsBroadcastMessage,
  FullStateSnapshot,
} from '@shared/types';

interface OfficeStore {
  agents: AgentProjection;
  tasks: TaskProjection;
  workflows: WorkflowProjection;
  timeline: CanonicalEvent[];
  selectedAgentId: string | null;
  snapshotVersion: number;
  connected: boolean;

  applyEvent: (msg: WsBroadcastMessage) => void;
  setFullState: (snapshot: FullStateSnapshot) => void;
  selectAgent: (id: string | null) => void;
  setConnected: (connected: boolean) => void;
}

export const useOfficeStore = create<OfficeStore>((set, get) => ({
  agents: { active: {}, archived: {} },
  tasks: { tasks: {} },
  workflows: { workflows: {} },
  timeline: [],
  selectedAgentId: null,
  snapshotVersion: 0,
  connected: false,

  applyEvent: (msg) => {
    const state = get();
    // Ignore stale messages
    if (msg.snapshotVersion <= state.snapshotVersion) return;

    set({
      snapshotVersion: msg.snapshotVersion,
      timeline: [...state.timeline, msg.event].slice(-500),
      ...(msg.projections.agents && { agents: msg.projections.agents }),
      ...(msg.projections.tasks && { tasks: msg.projections.tasks }),
      ...(msg.projections.workflows && { workflows: msg.projections.workflows }),
    });
  },

  setFullState: (snapshot) => {
    set({
      snapshotVersion: snapshot.snapshotVersion,
      agents: snapshot.agents,
      tasks: snapshot.tasks,
      workflows: snapshot.workflows,
      timeline: snapshot.timeline,
    });
  },

  selectAgent: (id) => set({ selectedAgentId: id }),
  setConnected: (connected) => set({ connected }),
}));
