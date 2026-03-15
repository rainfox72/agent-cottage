import { describe, it, expect } from 'vitest';
import { ClaudeNormalizer } from '../claude.js';
import sessionStart from './fixtures/session-start.json';
import postToolUse from './fixtures/post-tool-use.json';
import notification from './fixtures/notification.json';
import sessionEnd from './fixtures/session-end.json';

describe('ClaudeNormalizer', () => {
  const normalizer = new ClaudeNormalizer();

  it('normalizes SessionStart to agent.spawned with activity channel', () => {
    const events = normalizer.normalize(sessionStart);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.spawned');
    expect(events[0].source).toBe('claude');
    expect(events[0].channel).toBe('activity');
    expect(events[0].sessionId).toBe('abc-123-session');
    expect(events[0].payload).toEqual({ id: 'claude', name: 'Claude', kind: 'primary' });
  });

  it('normalizes PostToolUse to agent.status_changed with correct status', () => {
    const events = normalizer.normalize(postToolUse);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.status_changed');
    expect(events[0].channel).toBe('activity');
    expect(events[0].payload).toMatchObject({ id: 'claude', status: 'reading' });
  });

  it('normalizes Notification to agent.status_changed waiting', () => {
    const events = normalizer.normalize(notification);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.status_changed');
    expect(events[0].channel).toBe('activity');
    expect(events[0].payload).toMatchObject({ id: 'claude', status: 'waiting' });
  });

  it('normalizes SessionEnd to agent.archived with activity channel', () => {
    const events = normalizer.normalize(sessionEnd);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.archived');
    expect(events[0].channel).toBe('activity');
    expect(events[0].payload).toMatchObject({ id: 'claude', reason: 'Session ended' });
  });

  it('returns empty array for unknown payloads', () => {
    const events = normalizer.normalize({ unknown: true });
    expect(events).toHaveLength(0);
  });

  it('maps Write tool to typing status', () => {
    const events = normalizer.normalize({ ...postToolUse, tool_name: 'Write' });
    expect(events[0].payload).toMatchObject({ status: 'typing' });
  });

  it('maps Grep tool to reading status', () => {
    const events = normalizer.normalize({ ...postToolUse, tool_name: 'Grep' });
    expect(events[0].payload).toMatchObject({ status: 'reading' });
  });

  it('normalizes SubagentStart into agent.spawned (sub)', () => {
    const events = normalizer.normalize({
      hook_event_name: 'SubagentStart',
      session_id: 'sess-1',
      subagent_id: 'sub-abc123',
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.spawned');
    expect(events[0].channel).toBe('activity');
    expect(events[0].payload).toMatchObject({
      id: 'sub-abc123',
      kind: 'sub',
      parentId: 'claude',
    });
    expect(events[0].sourceEventId).toBe('claude-subagent-sub-abc123-spawn');
  });

  it('normalizes SubagentStop into agent.archived', () => {
    const events = normalizer.normalize({
      hook_event_name: 'SubagentStop',
      session_id: 'sess-1',
      subagent_id: 'sub-abc123',
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.archived');
    expect(events[0].channel).toBe('activity');
    expect(events[0].payload).toMatchObject({ id: 'sub-abc123' });
  });

  it('SubagentStop falls back to agent_id field', () => {
    const events = normalizer.normalize({
      hook_event_name: 'SubagentStop',
      session_id: 'sess-1',
      agent_id: 'sub-xyz789',
    });
    expect(events).toHaveLength(1);
    expect(events[0].payload).toMatchObject({ id: 'sub-xyz789' });
  });
});
