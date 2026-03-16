import { describe, it, expect } from 'vitest';
import { WorkflowProjectionHandler } from '../workflow.js';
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

describe('WorkflowProjectionHandler', () => {
  it('starts a workflow', () => {
    const h = new WorkflowProjectionHandler();
    h.apply(makeEvent('workflow.started', { id: 'wf1', name: 'Auth refactor' }));
    const wf = h.getState().workflows['wf1'];
    expect(wf).toBeDefined();
    expect(wf.name).toBe('Auth refactor');
    expect(wf.status).toBe('active');
  });

  it('changes workflow status', () => {
    const h = new WorkflowProjectionHandler();
    h.apply(makeEvent('workflow.started', { id: 'wf1', name: 'Test' }));
    h.apply(makeEvent('workflow.status_changed', { id: 'wf1', status: 'paused' }));
    expect(h.getState().workflows['wf1'].status).toBe('paused');
  });

  it('completes a workflow with completedAt', () => {
    const h = new WorkflowProjectionHandler();
    h.apply(makeEvent('workflow.started', { id: 'wf1', name: 'Test' }));
    h.apply(makeEvent('workflow.completed', { id: 'wf1' }));
    const wf = h.getState().workflows['wf1'];
    expect(wf.status).toBe('completed');
    expect(wf.completedAt).toBeDefined();
  });

  it('tracks agents spawned in workflow', () => {
    const h = new WorkflowProjectionHandler();
    h.apply(makeEvent('workflow.started', { id: 'wf1', name: 'Test' }));
    h.apply(makeEvent('agent.spawned', { id: 'claude', name: 'Claude', kind: 'primary' }, { workflowId: 'wf1' }));
    h.apply(makeEvent('agent.spawned', { id: 'codex', name: 'Codex', kind: 'primary' }, { workflowId: 'wf1' }));
    const wf = h.getState().workflows['wf1'];
    expect(wf.agentIds).toContain('claude');
    expect(wf.agentIds).toContain('codex');
    expect(wf.agentIds).toHaveLength(2);
  });

  it('does not duplicate agent ids', () => {
    const h = new WorkflowProjectionHandler();
    h.apply(makeEvent('workflow.started', { id: 'wf1', name: 'Test' }));
    h.apply(makeEvent('agent.spawned', { id: 'claude', name: 'Claude', kind: 'primary' }, { workflowId: 'wf1' }));
    h.apply(makeEvent('agent.spawned', { id: 'claude', name: 'Claude', kind: 'primary' }, { workflowId: 'wf1' }));
    expect(h.getState().workflows['wf1'].agentIds).toHaveLength(1);
  });

  it('tracks tasks created in workflow', () => {
    const h = new WorkflowProjectionHandler();
    h.apply(makeEvent('workflow.started', { id: 'wf1', name: 'Test' }));
    h.apply(makeEvent('task.created', { id: 't1', title: 'Fix', workflowId: 'wf1' }));
    expect(h.getState().workflows['wf1'].taskIds).toContain('t1');
  });

  it('returns false for unknown workflow', () => {
    const h = new WorkflowProjectionHandler();
    const result = h.apply(makeEvent('workflow.completed', { id: 'nonexistent' }));
    expect(result).toBe(false);
  });
});
