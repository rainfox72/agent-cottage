import type { CanonicalEvent, WorkflowProjection } from '../../shared/types.js';
import type { WorkflowStartedPayload, WorkflowStatusChangedPayload, WorkflowCompletedPayload } from '../events/types.js';
import { assertPayload } from './payloadGuard.js';

export class WorkflowProjectionHandler {
  private state: WorkflowProjection = { workflows: {} };

  apply(event: CanonicalEvent): boolean {
    const { type, payload, timestamp } = event;

    switch (type) {
      case 'workflow.started': {
        const p = assertPayload<WorkflowStartedPayload>(payload as Record<string, unknown>, ['id', 'name'], type);
        this.state.workflows[p.id] = {
          id: p.id,
          name: p.name,
          status: 'active',
          agentIds: [],
          taskIds: [],
          startedAt: timestamp,
          lastEventAt: timestamp,
        };
        return true;
      }

      case 'workflow.status_changed': {
        const p = assertPayload<WorkflowStatusChangedPayload>(payload as Record<string, unknown>, ['id', 'status'], type);
        const wf = this.state.workflows[p.id];
        if (!wf) return false;
        wf.status = p.status;
        wf.lastEventAt = timestamp;
        if (p.status === 'completed') {
          wf.completedAt = timestamp;
        }
        return true;
      }

      case 'workflow.completed': {
        const p = assertPayload<WorkflowCompletedPayload>(payload as Record<string, unknown>, ['id'], type);
        const wf = this.state.workflows[p.id];
        if (!wf) return false;
        wf.status = 'completed';
        wf.completedAt = timestamp;
        wf.lastEventAt = timestamp;
        return true;
      }

      case 'agent.spawned': {
        const agentId = (payload as Record<string, unknown>).id as string;
        const wfId = event.workflowId;
        if (wfId && this.state.workflows[wfId]) {
          const wf = this.state.workflows[wfId];
          if (!wf.agentIds.includes(agentId)) {
            wf.agentIds.push(agentId);
          }
          wf.lastEventAt = timestamp;
          return true;
        }
        return false;
      }

      case 'task.created': {
        const taskId = (payload as Record<string, unknown>).id as string;
        const wfId = (payload as Record<string, unknown>).workflowId as string;
        if (wfId && this.state.workflows[wfId]) {
          const wf = this.state.workflows[wfId];
          if (!wf.taskIds.includes(taskId)) {
            wf.taskIds.push(taskId);
          }
          wf.lastEventAt = timestamp;
          return true;
        }
        return false;
      }

      default:
        return false;
    }
  }

  getState(): WorkflowProjection {
    return this.state;
  }

  reset(): void {
    this.state = { workflows: {} };
  }
}
