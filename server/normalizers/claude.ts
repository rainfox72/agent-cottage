import { v4 as uuid } from 'uuid';
import type { CanonicalEvent } from '../../shared/types.js';
import type { Normalizer } from './types.js';
import { setTranscriptPath } from '../projections/tokenScanner.js';

// Transcript path listeners — set by server/index.ts to notify indexer
const transcriptPathListeners: Array<(path: string) => void> = [];
export function onTranscriptPath(listener: (path: string) => void): void {
  transcriptPathListeners.push(listener);
}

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

    // Track transcript path for token scanning
    const transcriptPath = payload.transcript_path as string | undefined;
    if (transcriptPath) {
      setTranscriptPath(transcriptPath);
      for (const listener of transcriptPathListeners) {
        listener(transcriptPath);
      }
    }

    // Detect hook event type from payload shape
    // Claude Code sends hook_event_name; our test fixtures use event/type
    const hookEvent = (payload.hook_event_name as string)
      || (payload.event as string)
      || (payload.type as string)
      || undefined;

    if (hookEvent === 'SessionStart') {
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

    if (hookEvent === 'PostToolUse') {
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

    if (hookEvent === 'Notification') {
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

    if (hookEvent === 'SubagentStart') {
      const subagentId = (payload.subagent_id as string) || `sub-${uuid().slice(0, 8)}`;
      events.push({
        eventId: uuid(),
        type: 'agent.spawned',
        timestamp: now,
        ingestedAt: now,
        source: 'claude',
        channel: 'activity',
        sourceEventId: `claude-subagent-${subagentId}-spawn`,
        sessionId,
        schemaVersion: 1,
        payload: {
          id: subagentId,
          name: `Claude sub-${subagentId.slice(-4)}`,
          kind: 'sub',
          parentId: 'claude',
        },
      });
    }

    if (hookEvent === 'SubagentStop') {
      const subagentId = (payload.subagent_id as string) || (payload.agent_id as string) || '';
      if (subagentId) {
        events.push({
          eventId: uuid(),
          type: 'agent.archived',
          timestamp: now,
          ingestedAt: now,
          source: 'claude',
          channel: 'activity',
          sourceEventId: `claude-subagent-${subagentId}-stop`,
          sessionId,
          schemaVersion: 1,
          payload: {
            id: subagentId,
            reason: 'Sub-agent completed',
          },
        });
      }
    }

    if (hookEvent === 'SessionEnd' || hookEvent === 'Stop') {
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
