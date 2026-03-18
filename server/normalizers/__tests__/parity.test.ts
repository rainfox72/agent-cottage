import { describe, it, expect } from 'vitest';
import { ClaudeNormalizer } from '../claude.js';
import { CodexNormalizer } from '../codex.js';
import { GeminiNormalizer } from '../gemini.js';

describe('Cross-source canonical parity', () => {
  it('agent spawn produces comparable events across sources', () => {
    const claude = new ClaudeNormalizer().normalize({
      hook_event_name: 'SessionStart', session_id: 's1',
    });
    const codex = new CodexNormalizer().normalize({
      eventType: 'spawned', agentId: 'codex',
      data: { id: 'codex', name: 'Codex', kind: 'primary' },
    });
    const gemini = new GeminiNormalizer().normalize({
      eventType: 'spawned', agentId: 'gemini',
      data: { id: 'gemini', name: 'Gemini', kind: 'primary' },
    });

    // All produce exactly 1 agent.spawned event
    for (const events of [claude, codex, gemini]) {
      expect(events).toHaveLength(1);
      expect(events[0].type).toBe('agent.spawned');
      expect(events[0].schemaVersion).toBe(1);
      expect(events[0].payload).toHaveProperty('id');
      expect(events[0].payload).toHaveProperty('kind', 'primary');
    }
  });

  it('status change produces comparable events', () => {
    const claude = new ClaudeNormalizer().normalize({
      hook_event_name: 'PostToolUse', tool_name: 'Read', session_id: 's1',
    });
    const codex = new CodexNormalizer().normalize({
      eventType: 'status_changed', agentId: 'codex',
      data: { id: 'codex', status: 'reading', displayActivity: 'Reading file' },
    });

    for (const events of [claude, codex]) {
      expect(events).toHaveLength(1);
      expect(events[0].type).toBe('agent.status_changed');
      expect(events[0].channel).toBe('activity');
    }
  });

  it('full workflow sequence produces comparable event types', () => {
    const codex = new CodexNormalizer();
    const workflow = [
      { eventType: 'spawned', agentId: 'codex', data: { id: 'codex', name: 'Codex', kind: 'primary' } },
      { eventType: 'status_changed', agentId: 'codex', data: { id: 'codex', status: 'reading', displayActivity: 'Working' } },
      { eventType: 'task_completed', agentId: 'codex', data: { taskId: 't1', agentId: 'codex' } },
      { eventType: 'archived', agentId: 'codex', data: { id: 'codex', reason: 'Done' } },
    ];
    const events = workflow.flatMap(p => codex.normalize(p));
    expect(events.map(e => e.type)).toEqual([
      'agent.spawned', 'agent.status_changed', 'task.completed', 'agent.archived'
    ]);
  });

  it('archive produces comparable events', () => {
    const claude = new ClaudeNormalizer().normalize({
      hook_event_name: 'Stop', session_id: 's1',
    });
    const codex = new CodexNormalizer().normalize({
      eventType: 'archived', agentId: 'codex',
      data: { id: 'codex', reason: 'Session ended' },
    });
    const gemini = new GeminiNormalizer().normalize({
      eventType: 'archived', agentId: 'gemini',
      data: { id: 'gemini', reason: 'Session ended' },
    });

    for (const events of [claude, codex, gemini]) {
      expect(events).toHaveLength(1);
      expect(events[0].type).toBe('agent.archived');
    }
  });
});
