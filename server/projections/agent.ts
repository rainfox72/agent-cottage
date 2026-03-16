import type { CanonicalEvent, AgentProjection, AgentState, ArchivedAgentState } from '../../shared/types.js';
import type { AgentSpawnedPayload, AgentStatusChangedPayload, AgentArchivedPayload, RoleAssignedPayload, RoleUnassignedPayload, TaskAssignedPayload, TaskReassignedPayload, TaskCompletedPayload, HandoffAcceptedPayload } from '../events/types.js';
import { assertPayload } from './payloadGuard.js';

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
        const p = assertPayload<AgentSpawnedPayload>(payload as Record<string, unknown>, ['id', 'name', 'kind'], type);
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
        const p = assertPayload<AgentStatusChangedPayload>(payload as Record<string, unknown>, ['id', 'status'], type);
        const agent = this.state.active[p.id];
        if (!agent) return false;
        agent.status = p.status;
        agent.displayActivity = p.displayActivity;
        agent.blockedReason = p.blockedReason;
        agent.lastEventAt = timestamp;
        return true;
      }

      case 'agent.archived': {
        const p = assertPayload<AgentArchivedPayload>(payload as Record<string, unknown>, ['id', 'reason'], type);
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
        const p = assertPayload<RoleAssignedPayload>(payload as Record<string, unknown>, ['agentId', 'role'], type);
        const agent = this.state.active[p.agentId];
        if (!agent) return false;
        agent.currentRole = p.role;
        agent.workflowId = p.workflowId;
        agent.lastEventAt = timestamp;
        return true;
      }

      case 'role.unassigned': {
        const p = assertPayload<RoleUnassignedPayload>(payload as Record<string, unknown>, ['agentId'], type);
        const agent = this.state.active[p.agentId];
        if (!agent) return false;
        agent.currentRole = undefined;
        agent.lastEventAt = timestamp;
        return true;
      }

      case 'task.assigned': {
        const p = assertPayload<TaskAssignedPayload>(payload as Record<string, unknown>, ['taskId', 'agentId'], type);
        const agent = this.state.active[p.agentId];
        if (!agent) return false;
        agent.currentTaskId = p.taskId;
        agent.lastEventAt = timestamp;
        return true;
      }

      case 'task.reassigned': {
        const p = assertPayload<TaskReassignedPayload>(payload as Record<string, unknown>, ['taskId', 'fromAgentId', 'toAgentId'], type);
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
        const p = assertPayload<HandoffAcceptedPayload>(payload as Record<string, unknown>, ['fromAgentId', 'toAgentId', 'taskId'], type);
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
        const p = assertPayload<TaskCompletedPayload>(payload as Record<string, unknown>, ['taskId', 'agentId'], type);
        const agent = this.state.active[p.agentId];
        if (agent && agent.currentTaskId === p.taskId) {
          agent.currentTaskId = undefined;
          agent.lastEventAt = timestamp;
          // Auto-idle primary agents without direct hooks (codex/gemini)
          // when their task completes — prevents stale working status.
          // Claude has hooks so its status updates naturally.
          const HOOKLESS_PRIMARIES = ['codex', 'gemini'];
          if (agent.kind === 'primary' && HOOKLESS_PRIMARIES.includes(agent.id)) {
            agent.status = 'idle';
            agent.displayActivity = undefined;
          }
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
