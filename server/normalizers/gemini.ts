import { v4 as uuid } from 'uuid';
import type { CanonicalEvent, EventType, EventChannel } from '../../shared/types.js';
import type { Normalizer } from './types.js';

const EVENT_TYPE_MAP: Record<string, EventType> = {
  spawned: 'agent.spawned',
  status_changed: 'agent.status_changed',
  archived: 'agent.archived',
  role_assigned: 'role.assigned',
  role_unassigned: 'role.unassigned',
  task_created: 'task.created',
  task_assigned: 'task.assigned',
  task_status_changed: 'task.status_changed',
  task_reassigned: 'task.reassigned',
  task_completed: 'task.completed',
  workflow_started: 'workflow.started',
  workflow_status_changed: 'workflow.status_changed',
  workflow_completed: 'workflow.completed',
  handoff_initiated: 'handoff.initiated',
  handoff_accepted: 'handoff.accepted',
};

function detectChannel(canonicalType: EventType): EventChannel {
  if (canonicalType.startsWith('agent.') || canonicalType.startsWith('role.')) {
    return 'activity';
  }
  return 'workflow';
}

export class GeminiNormalizer implements Normalizer {
  normalize(rawPayload: unknown): CanonicalEvent[] {
    const payload = rawPayload as Record<string, unknown>;
    const eventType = payload.eventType as string | undefined;

    if (!eventType) return [];

    const canonicalType = EVENT_TYPE_MAP[eventType];
    if (!canonicalType) return [];

    const agentId = (payload.agentId as string) || 'gemini';
    const data = (payload.data as Record<string, unknown>) || {};
    const sessionId = (payload.sessionId as string) || undefined;
    const workflowId = (payload.workflowId as string) || undefined;
    const taskId = (payload.taskId as string) || undefined;
    const now = Date.now();
    const timestamp = (typeof payload.timestamp === 'number') ? payload.timestamp : now;

    return [{
      eventId: uuid(),
      type: canonicalType,
      timestamp,
      ingestedAt: now,
      source: 'gemini',
      sourceEventType: (payload.sourceEventType as string) || undefined,
      sourceEventId: (payload.sourceEventId as string) || undefined,
      channel: detectChannel(canonicalType),
      sessionId,
      workflowId,
      taskId,
      schemaVersion: 1,
      payload: { ...data, id: agentId },
      tokenUsage: (payload.tokenUsage as any) || undefined,
    }];
  }
}
