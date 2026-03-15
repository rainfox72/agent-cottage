import { v4 as uuid } from 'uuid';
import type { CanonicalEvent } from '../../shared/types.js';
import type { Normalizer } from './types.js';

const TOOL_STATUS_MAP: Record<string, string> = {
  Read: 'reading',
  Write: 'typing',
  Edit: 'typing',
  Bash: 'typing',
  Grep: 'reading',
  Glob: 'reading',
};

export class ClaudeNormalizer implements Normalizer {
  normalize(rawPayload: unknown): CanonicalEvent[] {
    const payload = rawPayload as Record<string, unknown>;
    const events: CanonicalEvent[] = [];
    const now = Date.now();
    const sessionId = (payload.session_id as string) || undefined;

    // Detect hook event type from payload shape
    const hookEvent = payload.event as string | undefined;

    if (hookEvent === 'SessionStart' || payload.type === 'SessionStart') {
      events.push({
        eventId: uuid(),
        type: 'agent.spawned',
        timestamp: now,
        ingestedAt: now,
        source: 'claude',
        channel: 'activity',
        sourceEventId: `claude-${sessionId}-spawn`,
        sessionId,
        schemaVersion: 1,
        payload: {
          id: 'claude',
          name: 'Claude',
          kind: 'primary',
        },
      });
    }

    if (hookEvent === 'PostToolUse' || payload.type === 'PostToolUse') {
      const toolName = (payload.tool_name as string) || (payload.tool as string) || '';
      const status = TOOL_STATUS_MAP[toolName] || 'typing';
      events.push({
        eventId: uuid(),
        type: 'agent.status_changed',
        timestamp: now,
        ingestedAt: now,
        source: 'claude',
        channel: 'activity',
        sessionId,
        schemaVersion: 1,
        payload: {
          id: 'claude',
          status,
          displayActivity: `Using ${toolName}...`,
        },
      });
    }

    if (hookEvent === 'Notification' || payload.type === 'Notification') {
      events.push({
        eventId: uuid(),
        type: 'agent.status_changed',
        timestamp: now,
        ingestedAt: now,
        source: 'claude',
        channel: 'activity',
        sessionId,
        schemaVersion: 1,
        payload: {
          id: 'claude',
          status: 'waiting',
          displayActivity: (payload.message as string) || 'Waiting...',
        },
      });
    }

    if (hookEvent === 'SessionEnd' || payload.type === 'SessionEnd') {
      events.push({
        eventId: uuid(),
        type: 'agent.archived',
        timestamp: now,
        ingestedAt: now,
        source: 'claude',
        channel: 'activity',
        sessionId,
        schemaVersion: 1,
        payload: {
          id: 'claude',
          reason: 'Session ended',
        },
      });
    }

    // If no recognized event, return empty (will be handled gracefully)
    return events;
  }
}
