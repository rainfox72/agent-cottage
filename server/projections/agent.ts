import type { CanonicalEvent, AgentProjection, AgentState, ArchivedAgentState } from '../../shared/types.js';
import type { AgentSpawnedPayload, AgentStatusChangedPayload, AgentArchivedPayload, RoleAssignedPayload, RoleUnassignedPayload, TaskAssignedPayload, TaskReassignedPayload, TaskCompletedPayload, HandoffAcceptedPayload } from '../events/types.js';

function inferIdentity(id: string): string {
  if (id === 'claude' || id.startsWith('claude-')) return 'claude';
  if (id === 'codex' || id.startsWith('codex-')) return 'codex';
  if (id === 'gemini' || id.startsWith('gemini-')) return 'gemini';
  return id;
}

export class AgentProjectionHandler {
  private state: AgentProjection = { active: {}, archived: {} };

  apply(event: CanonicalEvent): boolean {
    const { type, payload, timestamp } = event;

    switch (type) {
      case 'agent.spawned': {
        const p = payload as unknown as AgentSpawnedPayload;
        const agent: AgentState = {
          id: p.id,
          name: p.name,
          kind: p.kind,
          identity: inferIdentity(p.id),
          status: 'idle',
          parentId: p.parentId,
          childIds: [],
          spawnedAt: timestamp,
          lastEventAt: timestamp,
          workflowId: event.workflowId,
          sessionId: event.sessionId,
        };
        this.state.active[p.id] = agent;
        // Register as child of parent
        if (p.parentId && this.state.active[p.parentId]) {
          this.state.active[p.parentId].childIds.push(p.id);
        }
        return true;
      }

      case 'agent.status_changed': {
        const p = payload as unknown as AgentStatusChangedPayload;
        const agent = this.state.active[p.id];
        if (!agent) return false;
        agent.status = p.status;
        agent.displayActivity = p.displayActivity;
        agent.blockedReason = p.blockedReason;
        agent.lastEventAt = timestamp;
        return true;
      }

      case 'agent.archived': {
        const p = payload as unknown as AgentArchivedPayload;
        const agent = this.state.active[p.id];
        if (!agent) return false;

        // Primary identity agents (canonical desk holders) don't get archived — they go idle
        const PERSISTENT_AGENT_IDS = ['claude', 'codex', 'gemini'];
        if (agent.kind === 'primary' && PERSISTENT_AGENT_IDS.includes(agent.id)) {
          agent.status = 'idle';
          agent.displayActivity = undefined;
          agent.currentTaskId = undefined;
          agent.lastEventAt = timestamp;
          return true;
        }

        // Sub-agents and non-canonical primaries get fully archived
        const archived: ArchivedAgentState = {
          ...agent,
          archivedAt: timestamp,
          archiveReason: p.reason,
          lastEventAt: timestamp,
        };
        this.state.archived[p.id] = archived;
        delete this.state.active[p.id];
        // Remove from parent's childIds
        if (agent.parentId && this.state.active[agent.parentId]) {
          const parent = this.state.active[agent.parentId];
          parent.childIds = parent.childIds.filter(id => id !== p.id);
        }
        return true;
      }

      case 'role.assigned': {
        const p = payload as unknown as RoleAssignedPayload;
        const agent = this.state.active[p.agentId];
        if (!agent) return false;
        agent.currentRole = p.role;
        agent.workflowId = p.workflowId;
        agent.lastEventAt = timestamp;
        return true;
      }

      case 'role.unassigned': {
        const p = payload as unknown as RoleUnassignedPayload;
        const agent = this.state.active[p.agentId];
        if (!agent) return false;
        agent.currentRole = undefined;
        agent.lastEventAt = timestamp;
        return true;
      }

      case 'task.assigned': {
        const p = payload as unknown as TaskAssignedPayload;
        const agent = this.state.active[p.agentId];
        if (!agent) return false;
        agent.currentTaskId = p.taskId;
        agent.lastEventAt = timestamp;
        return true;
      }

      case 'task.reassigned': {
        const p = payload as unknown as TaskReassignedPayload;
        const from = this.state.active[p.fromAgentId];
        if (from && from.currentTaskId === p.taskId) {
          from.currentTaskId = undefined;
          from.lastEventAt = timestamp;
        }
        const to = this.state.active[p.toAgentId];
        if (to) {
          to.currentTaskId = p.taskId;
          to.lastEventAt = timestamp;
        }
        return true;
      }

      case 'handoff.accepted': {
        const p = payload as unknown as HandoffAcceptedPayload;
        const from = this.state.active[p.fromAgentId];
        if (from && from.currentTaskId === p.taskId) {
          from.currentTaskId = undefined;
          from.lastEventAt = timestamp;
        }
        const to = this.state.active[p.toAgentId];
        if (to) {
          to.currentTaskId = p.taskId;
          to.lastEventAt = timestamp;
        }
        return true;
      }

      case 'task.completed': {
        const p = payload as unknown as TaskCompletedPayload;
        const agent = this.state.active[p.agentId];
        if (agent && agent.currentTaskId === p.taskId) {
          agent.currentTaskId = undefined;
          agent.lastEventAt = timestamp;
        }
        return true;
      }

      default:
        return false;
    }
  }

  getState(): AgentProjection {
    return this.state;
  }

  reset(): void {
    this.state = { active: {}, archived: {} };
  }
}
