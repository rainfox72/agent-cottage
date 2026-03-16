import type { CanonicalEvent, TaskProjection, TaskState } from '../../shared/types.js';
import type { TaskCreatedPayload, TaskAssignedPayload, TaskStatusChangedPayload, TaskReassignedPayload, TaskCompletedPayload, HandoffAcceptedPayload } from '../events/types.js';
import { assertPayload } from './payloadGuard.js';

export class TaskProjectionHandler {
  private state: TaskProjection = { tasks: {} };

  apply(event: CanonicalEvent): boolean {
    const { type, payload, timestamp } = event;

    switch (type) {
      case 'task.created': {
        const p = assertPayload<TaskCreatedPayload>(payload as Record<string, unknown>, ['id', 'title', 'workflowId'], type);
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
        const p = assertPayload<TaskAssignedPayload>(payload as Record<string, unknown>, ['taskId', 'agentId'], type);
        const task = this.state.tasks[p.taskId];
        if (!task) return false;
        task.assigneeId = p.agentId;
        task.status = 'in_progress';
        task.updatedAt = timestamp;
        return true;
      }

      case 'task.status_changed': {
        const p = assertPayload<TaskStatusChangedPayload>(payload as Record<string, unknown>, ['taskId', 'status'], type);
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
        const p = assertPayload<TaskReassignedPayload>(payload as Record<string, unknown>, ['taskId', 'fromAgentId', 'toAgentId'], type);
        const task = this.state.tasks[p.taskId];
        if (!task) return false;
        task.handoffHistory.push({ from: p.fromAgentId, to: p.toAgentId, at: timestamp });
        task.assigneeId = p.toAgentId;
        task.updatedAt = timestamp;
        return true;
      }

      case 'task.completed': {
        const p = assertPayload<TaskCompletedPayload>(payload as Record<string, unknown>, ['taskId', 'agentId'], type);
        const task = this.state.tasks[p.taskId];
        if (!task) return false;
        task.status = 'done';
        task.completedAt = timestamp;
        task.updatedAt = timestamp;
        return true;
      }

      case 'handoff.accepted': {
        const p = assertPayload<HandoffAcceptedPayload>(payload as Record<string, unknown>, ['fromAgentId', 'toAgentId', 'taskId'], type);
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
