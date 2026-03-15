import { v4 as uuid } from 'uuid';
import type { CanonicalEvent, EventType } from '../../shared/types.js';
import type { Normalizer } from './types.js';

const EVENT_TYPE_MAP: Record<string, EventType> = {
  spawned: 'agent.spawned',
  status_changed: 'agent.status_changed',
  archived: 'agent.archived',
  role_assigned: 'role.assigned',
  task_created: 'task.created',
  task_assigned: 'task.assigned',
  task_status_changed: 'task.status_changed',
};

export class GeminiNormalizer implements Normalizer {
  normalize(rawPayload: unknown): CanonicalEvent[] {
    console.warn('[stub] Gemini normalizer — using simplified mapping');
    const payload = rawPayload as Record<string, unknown>;
    const agentId = (payload.agentId as string) || 'gemini';
    const eventType = payload.eventType as string;

    if (!eventType) return [];

    const canonicalType = EVENT_TYPE_MAP[eventType] || (eventType as EventType);
    const now = Date.now();

    return [{
      eventId: uuid(),
      type: canonicalType,
      timestamp: now,
      ingestedAt: now,
      source: 'gemini',
      schemaVersion: 1,
      payload: { ...(payload.data as Record<string, unknown> || {}), id: agentId, agentId },
    }];
  }
}
