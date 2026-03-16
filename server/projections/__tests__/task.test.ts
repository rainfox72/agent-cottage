import { describe, it, expect } from 'vitest';
import { TaskProjectionHandler } from '../task.js';
import type { CanonicalEvent } from '../../../shared/types.js';

function makeEvent(type: string, payload: Record<string, unknown>, overrides?: Partial<CanonicalEvent>): CanonicalEvent {
  return {
    eventId: `test-${Math.random().toString(36).slice(2)}`,
    type: type as CanonicalEvent['type'],
    timestamp: Date.now(),
    ingestedAt: Date.now(),
    source: 'manual',
    schemaVersion: 1,
    payload,
    ...overrides,
  };
}

describe('TaskProjectionHandler', () => {
  it('creates a task', () => {
    const h = new TaskProjectionHandler();
    h.apply(makeEvent('task.created', { id: 't1', title: 'Fix bug', workflowId: 'wf1' }));
    const t = h.getState().tasks['t1'];
    expect(t).toBeDefined();
    expect(t.title).toBe('Fix bug');
    expect(t.status).toBe('pending');
    expect(t.workflowId).toBe('wf1');
  });

  it('assigns a task and sets in_progress', () => {
    const h = new TaskProjectionHandler();
    h.apply(makeEvent('task.created', { id: 't1', title: 'Test', workflowId: 'wf1' }));
    h.apply(makeEvent('task.assigned', { taskId: 't1', agentId: 'claude' }));
    const t = h.getState().tasks['t1'];
    expect(t.assigneeId).toBe('claude');
    expect(t.status).toBe('in_progress');
  });

  it('changes task status', () => {
    const h = new TaskProjectionHandler();
    h.apply(makeEvent('task.created', { id: 't1', title: 'Test', workflowId: 'wf1' }));
    h.apply(makeEvent('task.status_changed', { taskId: 't1', status: 'blocked' }));
    expect(h.getState().tasks['t1'].status).toBe('blocked');
  });

  it('completes a task with completedAt', () => {
    const h = new TaskProjectionHandler();
    h.apply(makeEvent('task.created', { id: 't1', title: 'Test', workflowId: 'wf1' }));
    h.apply(makeEvent('task.completed', { taskId: 't1', agentId: 'claude' }));
    const t = h.getState().tasks['t1'];
    expect(t.status).toBe('done');
    expect(t.completedAt).toBeDefined();
  });

  it('reassigns a task and records handoff history', () => {
    const h = new TaskProjectionHandler();
    h.apply(makeEvent('task.created', { id: 't1', title: 'Review', workflowId: 'wf1' }));
    h.apply(makeEvent('task.assigned', { taskId: 't1', agentId: 'claude' }));
    h.apply(makeEvent('task.reassigned', { taskId: 't1', fromAgentId: 'claude', toAgentId: 'codex' }));
    const t = h.getState().tasks['t1'];
    expect(t.assigneeId).toBe('codex');
    expect(t.handoffHistory).toHaveLength(1);
    expect(t.handoffHistory[0].from).toBe('claude');
    expect(t.handoffHistory[0].to).toBe('codex');
  });

  it('handoff.accepted updates assignee and history', () => {
    const h = new TaskProjectionHandler();
    h.apply(makeEvent('task.created', { id: 't1', title: 'Design', workflowId: 'wf1' }));
    h.apply(makeEvent('task.assigned', { taskId: 't1', agentId: 'claude' }));
    h.apply(makeEvent('handoff.accepted', { taskId: 't1', fromAgentId: 'claude', toAgentId: 'gemini' }));
    const t = h.getState().tasks['t1'];
    expect(t.assigneeId).toBe('gemini');
    expect(t.handoffHistory).toHaveLength(1);
  });

  it('returns false for unknown task', () => {
    const h = new TaskProjectionHandler();
    const result = h.apply(makeEvent('task.assigned', { taskId: 'nonexistent', agentId: 'claude' }));
    expect(result).toBe(false);
  });
});
