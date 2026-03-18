import { describe, it, expect } from 'vitest';
import { GeminiNormalizer } from '../gemini.js';

describe('GeminiNormalizer', () => {
  const normalizer = new GeminiNormalizer();

  // 1. Maps spawned → agent.spawned
  it('maps eventType "spawned" to agent.spawned with correct payload', () => {
    const events = normalizer.normalize({
      eventType: 'spawned',
      agentId: 'gemini-1',
      data: { name: 'Gemini', kind: 'primary' },
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.spawned');
    expect(events[0].channel).toBe('activity');
    expect(events[0].source).toBe('gemini');
    expect(events[0].payload).toMatchObject({
      id: 'gemini-1',
      name: 'Gemini',
      kind: 'primary',
    });
  });

  // 2. Maps status_changed with displayActivity
  it('maps eventType "status_changed" with displayActivity', () => {
    const events = normalizer.normalize({
      eventType: 'status_changed',
      agentId: 'gemini-1',
      data: { status: 'typing', displayActivity: 'Generating code...' },
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.status_changed');
    expect(events[0].channel).toBe('activity');
    expect(events[0].source).toBe('gemini');
    expect(events[0].payload).toMatchObject({
      id: 'gemini-1',
      status: 'typing',
      displayActivity: 'Generating code...',
    });
  });

  // 3. Maps blocked status with blockedReason
  it('maps blocked status with blockedReason', () => {
    const events = normalizer.normalize({
      eventType: 'status_changed',
      agentId: 'gemini-1',
      data: { status: 'blocked', blockedReason: 'Rate limited' },
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.status_changed');
    expect(events[0].payload).toMatchObject({
      id: 'gemini-1',
      status: 'blocked',
      blockedReason: 'Rate limited',
    });
  });

  // 4. Maps archived → agent.archived
  it('maps eventType "archived" to agent.archived', () => {
    const events = normalizer.normalize({
      eventType: 'archived',
      agentId: 'gemini-1',
      data: { reason: 'Session ended' },
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('agent.archived');
    expect(events[0].channel).toBe('activity');
    expect(events[0].source).toBe('gemini');
    expect(events[0].payload).toMatchObject({
      id: 'gemini-1',
      reason: 'Session ended',
    });
  });

  // 5. Returns empty for unknown eventType
  it('returns empty array for unknown eventType', () => {
    const events = normalizer.normalize({
      eventType: 'some_unknown_type',
      agentId: 'gemini-1',
    });
    expect(events).toHaveLength(0);
  });

  // 6. Returns empty for missing eventType
  it('returns empty array for missing eventType', () => {
    const events = normalizer.normalize({
      agentId: 'gemini-1',
      data: { foo: 'bar' },
    });
    expect(events).toHaveLength(0);
  });

  // 7. Channel detection: activity for agent events, workflow for task/workflow events
  it('sets channel to "activity" for agent events', () => {
    const events = normalizer.normalize({
      eventType: 'spawned',
      agentId: 'gemini-1',
      data: { name: 'Gemini', kind: 'primary' },
    });
    expect(events[0].channel).toBe('activity');
  });

  it('sets channel to "workflow" for task events', () => {
    const events = normalizer.normalize({
      eventType: 'task_created',
      data: { id: 'task-1', title: 'Do stuff', workflowId: 'wf-1' },
    });
    expect(events[0].channel).toBe('workflow');
  });

  it('sets channel to "workflow" for workflow events', () => {
    const events = normalizer.normalize({
      eventType: 'workflow_started',
      data: { id: 'wf-1', name: 'Main workflow' },
    });
    expect(events[0].channel).toBe('workflow');
  });

  it('sets channel to "workflow" for handoff events', () => {
    const events = normalizer.normalize({
      eventType: 'handoff_initiated',
      data: { fromAgentId: 'gemini', toAgentId: 'claude', taskId: 't-1', reason: 'review' },
    });
    expect(events[0].channel).toBe('workflow');
  });

  // 8. Passes through workflowId and taskId
  it('passes through workflowId and taskId when provided', () => {
    const events = normalizer.normalize({
      eventType: 'task_assigned',
      workflowId: 'wf-42',
      taskId: 'task-99',
      data: { taskId: 'task-99', agentId: 'gemini-1' },
    });
    expect(events[0].workflowId).toBe('wf-42');
    expect(events[0].taskId).toBe('task-99');
  });

  // 9. Passes through sessionId
  it('passes through sessionId when provided', () => {
    const events = normalizer.normalize({
      eventType: 'spawned',
      agentId: 'gemini-1',
      sessionId: 'sess-gemini-1',
      data: { name: 'Gemini', kind: 'primary' },
    });
    expect(events[0].sessionId).toBe('sess-gemini-1');
  });

  // Default agentId
  it('defaults agentId to "gemini" when not provided', () => {
    const events = normalizer.normalize({
      eventType: 'spawned',
      data: { name: 'Gemini', kind: 'primary' },
    });
    expect(events[0].payload).toMatchObject({ id: 'gemini' });
  });

  // Token passthrough
  it('passes through tokenUsage when present', () => {
    const events = normalizer.normalize({
      eventType: 'status_changed',
      agentId: 'gemini',
      data: { id: 'gemini', status: 'typing' },
      tokenUsage: { inputTokens: 100, outputTokens: 50, totalTokens: 150 },
    });
    expect(events[0].tokenUsage).toEqual({ inputTokens: 100, outputTokens: 50, totalTokens: 150 });
  });

  // All 15 event types map correctly
  it('maps all 15 event types', () => {
    const mappings: Array<[string, string]> = [
      ['spawned', 'agent.spawned'],
      ['status_changed', 'agent.status_changed'],
      ['archived', 'agent.archived'],
      ['role_assigned', 'role.assigned'],
      ['role_unassigned', 'role.unassigned'],
      ['task_created', 'task.created'],
      ['task_assigned', 'task.assigned'],
      ['task_status_changed', 'task.status_changed'],
      ['task_reassigned', 'task.reassigned'],
      ['task_completed', 'task.completed'],
      ['workflow_started', 'workflow.started'],
      ['workflow_status_changed', 'workflow.status_changed'],
      ['workflow_completed', 'workflow.completed'],
      ['handoff_initiated', 'handoff.initiated'],
      ['handoff_accepted', 'handoff.accepted'],
    ];
    for (const [raw, canonical] of mappings) {
      const events = normalizer.normalize({ eventType: raw, data: {} });
      expect(events).toHaveLength(1);
      expect(events[0].type).toBe(canonical);
    }
  });
});
