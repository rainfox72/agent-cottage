import { describe, it, expect, beforeEach } from 'vitest';
import { SessionProjectionHandler } from '../session.js';
import type { CanonicalEvent } from '../../../shared/types.js';

function makeEvent(overrides: Partial<CanonicalEvent>): CanonicalEvent {
  return {
    eventId: `test-${Date.now()}-${Math.random()}`,
    type: 'agent.spawned',
    timestamp: Date.now(),
    ingestedAt: Date.now(),
    source: 'claude',
    schemaVersion: 1,
    payload: { id: 'claude', name: 'Claude', kind: 'primary' },
    ...overrides,
  };
}

describe('SessionProjectionHandler', () => {
  let handler: SessionProjectionHandler;

  beforeEach(() => {
    handler = new SessionProjectionHandler();
  });

  it('starts in idle mode', () => {
    const state = handler.getState();
    expect(state.mode).toBe('idle');
    expect(state.sessionId).toBeNull();
  });

  it('transitions to live mode on claude source event with sessionId', () => {
    handler.apply(makeEvent({
      source: 'claude',
      sessionId: 'session-1',
      channel: 'activity',
    }));
    const state = handler.getState();
    expect(state.mode).toBe('live');
    expect(state.sessionId).toBe('session-1');
    expect(state.lastActivityEventAt).not.toBeNull();
  });

  it('transitions to demo mode on simulate source event', () => {
    handler.apply(makeEvent({
      source: 'simulate',
      channel: 'workflow',
    }));
    const state = handler.getState();
    expect(state.mode).toBe('demo');
  });

  it('tracks workflow channel timestamps separately', () => {
    handler.apply(makeEvent({
      source: 'manual',
      channel: 'workflow',
      sessionId: 'session-1',
    }));
    const state = handler.getState();
    expect(state.mode).toBe('live');
    expect(state.lastWorkflowEventAt).not.toBeNull();
  });

  it('detects session change and resets', () => {
    handler.apply(makeEvent({ source: 'claude', sessionId: 'session-1', channel: 'activity' }));
    expect(handler.getState().sessionId).toBe('session-1');

    const needsReset = handler.apply(makeEvent({
      source: 'claude',
      sessionId: 'session-2',
      type: 'agent.spawned',
      channel: 'activity',
    }));
    expect(needsReset).toBe(true);
    expect(handler.getState().sessionId).toBe('session-2');
  });

  it('tracks active agent sources', () => {
    handler.apply(makeEvent({
      source: 'claude',
      sessionId: 'session-1',
      type: 'agent.spawned',
      channel: 'activity',
      payload: { id: 'claude', name: 'Claude', kind: 'primary' },
    }));
    const state = handler.getState();
    expect(state.activeAgentSources['claude']).toBe('claude');
  });

  it('returns idle after reset', () => {
    handler.apply(makeEvent({ source: 'claude', sessionId: 'session-1', channel: 'activity' }));
    handler.reset();
    expect(handler.getState().mode).toBe('idle');
  });

  it('hasLiveEvents returns true when live events exist', () => {
    handler.apply(makeEvent({ source: 'claude', sessionId: 'session-1', channel: 'activity' }));
    expect(handler.hasLiveEvents()).toBe(true);
  });

  it('hasLiveEvents returns false for demo-only', () => {
    handler.apply(makeEvent({ source: 'simulate', channel: 'workflow' }));
    expect(handler.hasLiveEvents()).toBe(false);
  });

  // ── Session Participation Parity ──

  it('activates session on codex agent.spawned event', () => {
    handler.apply(makeEvent({
      type: 'agent.spawned',
      source: 'codex',
      payload: { id: 'codex', name: 'Codex', kind: 'primary' },
    }));
    const state = handler.getState();
    expect(state.mode).toBe('live');
    expect(state.activeAgentSources['codex']).toBe('codex');
  });

  it('activates session on gemini agent.spawned event', () => {
    handler.apply(makeEvent({
      type: 'agent.spawned',
      source: 'gemini',
      payload: { id: 'gemini', name: 'Gemini', kind: 'primary' },
    }));
    const state = handler.getState();
    expect(state.mode).toBe('live');
    expect(state.activeAgentSources['gemini']).toBe('gemini');
  });

  it('non-Claude session does NOT trigger full session reset', () => {
    // First establish a Claude session
    handler.apply(makeEvent({
      type: 'agent.spawned',
      source: 'claude',
      sessionId: 'session-1',
      payload: { id: 'claude', name: 'Claude', kind: 'primary' },
    }));
    // Then Codex joins — should NOT reset Claude's session
    const reset = handler.apply(makeEvent({
      type: 'agent.spawned',
      source: 'codex',
      payload: { id: 'codex', name: 'Codex', kind: 'primary' },
    }));
    expect(reset).toBe(false);
    const state = handler.getState();
    expect(state.sessionId).toBe('session-1');
    expect(state.activeAgentSources['claude']).toBe('claude');
    expect(state.activeAgentSources['codex']).toBe('codex');
  });
});
