import type { CanonicalEvent, TaskProjection, TaskState } from '../../shared/types.js';
import type { TaskCreatedPayload, TaskAssignedPayload, TaskStatusChangedPayload, TaskReassignedPayload, TaskCompletedPayload, HandoffAcceptedPayload } from '../events/types.js';

export class TaskProjectionHandler {
  private state: TaskProjection = { tasks: {} };

  apply(event: CanonicalEvent): boolean {
    const { type, payload, timestamp } = event;

    switch (type) {
      case 'task.created': {
        const p = payload as unknown as TaskCreatedPayload;
        const task: TaskState = {
          id: p.id,
          title: p.title,
          status: 'pending',
          workflowId: p.workflowId,
          handoffHistory: [],
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        this.state.tasks[p.id] = task;
        return true;
      }

      case 'task.assigned': {
        const p = payload as unknown as TaskAssignedPayload;
        const task = this.state.tasks[p.taskId];
        if (!task) return false;
        task.assigneeId = p.agentId;
        task.status = 'in_progress';
        task.updatedAt = timestamp;
        return true;
      }

      case 'task.status_changed': {
        const p = payload as unknown as TaskStatusChangedPayload;
        const task = this.state.tasks[p.taskId];
        if (!task) return false;
        task.status = p.status;
        task.updatedAt = timestamp;
        if (p.status === 'done') {
          task.completedAt = timestamp;
        }
        return true;
      }

      case 'task.reassigned': {
        const p = payload as unknown as TaskReassignedPayload;
        const task = this.state.tasks[p.taskId];
        if (!task) return false;
        task.handoffHistory.push({ from: p.fromAgentId, to: p.toAgentId, at: timestamp });
        task.assigneeId = p.toAgentId;
        task.updatedAt = timestamp;
        return true;
      }

      case 'task.completed': {
        const p = payload as unknown as TaskCompletedPayload;
        const task = this.state.tasks[p.taskId];
        if (!task) return false;
        task.status = 'done';
        task.completedAt = timestamp;
        task.updatedAt = timestamp;
        return true;
      }

      case 'handoff.accepted': {
        const p = payload as unknown as HandoffAcceptedPayload;
        const task = this.state.tasks[p.taskId];
        if (!task) return false;
        task.handoffHistory.push({ from: p.fromAgentId, to: p.toAgentId, at: timestamp });
        task.assigneeId = p.toAgentId;
        task.updatedAt = timestamp;
        return true;
      }

      default:
        return false;
    }
  }

  getState(): TaskProjection {
    return this.state;
  }

  reset(): void {
    this.state = { tasks: {} };
  }
}
