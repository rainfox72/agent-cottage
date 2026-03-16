import { describe, it, expect } from 'vitest';
import { AgentProjectionHandler } from '../agent.js';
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

describe('AgentProjectionHandler', () => {
  it('spawns a primary agent', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'claude', name: 'Claude', kind: 'primary' }));
    const state = handler.getState();
    expect(state.active['claude']).toBeDefined();
    expect(state.active['claude'].kind).toBe('primary');
    expect(state.active['claude'].identity).toBe('claude');
  });

  it('spawns a sub-agent with parent link', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'claude', name: 'Claude', kind: 'primary' }));
    handler.apply(makeEvent('agent.spawned', { id: 'sub-123', name: 'helper', kind: 'sub', parentId: 'claude' }));
    const state = handler.getState();
    expect(state.active['sub-123']).toBeDefined();
    expect(state.active['sub-123'].parentId).toBe('claude');
    expect(state.active['claude'].childIds).toContain('sub-123');
  });

  it('converts primary agent archive to idle instead of removing', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'claude', name: 'Claude', kind: 'primary' }));
    handler.apply(makeEvent('agent.status_changed', { id: 'claude', status: 'typing' }));
    handler.apply(makeEvent('agent.archived', { id: 'claude', reason: 'Session ended' }));
    const state = handler.getState();
    expect(state.active['claude']).toBeDefined();
    expect(state.active['claude'].status).toBe('idle');
    expect(state.active['claude'].displayActivity).toBeUndefined();
    expect(state.archived['claude']).toBeUndefined();
  });

  it('converts codex primary archive to idle', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'codex', name: 'Codex', kind: 'primary' }));
    handler.apply(makeEvent('agent.archived', { id: 'codex', reason: 'CLI finished' }));
    const state = handler.getState();
    expect(state.active['codex']).toBeDefined();
    expect(state.active['codex'].status).toBe('idle');
    expect(state.archived['codex']).toBeUndefined();
  });

  it('converts gemini primary archive to idle', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'gemini', name: 'Gemini', kind: 'primary' }));
    handler.apply(makeEvent('agent.archived', { id: 'gemini', reason: 'CLI finished' }));
    const state = handler.getState();
    expect(state.active['gemini']).toBeDefined();
    expect(state.active['gemini'].status).toBe('idle');
  });

  it('fully archives sub-agents', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'claude', name: 'Claude', kind: 'primary' }));
    handler.apply(makeEvent('agent.spawned', { id: 'sub-123', name: 'helper', kind: 'sub', parentId: 'claude' }));
    handler.apply(makeEvent('agent.archived', { id: 'sub-123', reason: 'done' }));
    const state = handler.getState();
    expect(state.active['sub-123']).toBeUndefined();
    expect(state.archived['sub-123']).toBeDefined();
    expect(state.active['claude'].childIds).not.toContain('sub-123');
  });

  it('fully archives non-canonical primary agents', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'custom-agent', name: 'Custom', kind: 'primary' }));
    handler.apply(makeEvent('agent.archived', { id: 'custom-agent', reason: 'done' }));
    const state = handler.getState();
    expect(state.active['custom-agent']).toBeUndefined();
    expect(state.archived['custom-agent']).toBeDefined();
  });

  it('auto-idles codex on task completion (hookless primary)', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'codex', name: 'Codex', kind: 'primary' }));
    handler.apply(makeEvent('agent.status_changed', { id: 'codex', status: 'typing' }));
    handler.apply(makeEvent('task.assigned', { taskId: 't1', agentId: 'codex' }));
    handler.apply(makeEvent('task.completed', { taskId: 't1', agentId: 'codex' }));
    const state = handler.getState();
    expect(state.active['codex'].status).toBe('idle');
    expect(state.active['codex'].currentTaskId).toBeUndefined();
  });

  it('does NOT auto-idle claude on task completion (has hooks)', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'claude', name: 'Claude', kind: 'primary' }));
    handler.apply(makeEvent('agent.status_changed', { id: 'claude', status: 'typing' }));
    handler.apply(makeEvent('task.assigned', { taskId: 't1', agentId: 'claude' }));
    handler.apply(makeEvent('task.completed', { taskId: 't1', agentId: 'claude' }));
    const state = handler.getState();
    expect(state.active['claude'].status).toBe('typing'); // unchanged — hooks will update
  });

  it('infers identity from agent id', () => {
    const handler = new AgentProjectionHandler();
    handler.apply(makeEvent('agent.spawned', { id: 'claude-sub-1234', name: 'Sub', kind: 'sub', parentId: 'claude' }));
    expect(handler.getState().active['claude-sub-1234'].identity).toBe('claude');
  });
});
