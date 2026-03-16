import { describe, it, expect } from 'vitest';
import { TokenProjectionHandler } from '../token';
import type { CanonicalEvent } from '../../../shared/types';

function makeEvent(overrides: Partial<CanonicalEvent> = {}): CanonicalEvent {
  return {
    eventId: Math.random().toString(),
    type: 'agent.status_changed',
    timestamp: Date.now(),
    ingestedAt: Date.now(),
    source: 'claude',
    schemaVersion: 1,
    payload: { id: 'claude', status: 'typing' },
    ...overrides,
  };
}

describe('TokenProjectionHandler', () => {
  it('accumulates tokens per agent', () => {
    const handler = new TokenProjectionHandler();
    handler.apply(makeEvent({
      tokenUsage: { inputTokens: 100, outputTokens: 50 },
    }));
    handler.apply(makeEvent({
      tokenUsage: { inputTokens: 200, outputTokens: 100 },
    }));

    const state = handler.getState();
    expect(state.byAgent.claude).toEqual({ input: 300, output: 150, total: 450 });
    expect(state.sessionTotal).toEqual({ input: 300, output: 150, total: 450 });
  });

  it('handles events without token data gracefully', () => {
    const handler = new TokenProjectionHandler();
    handler.apply(makeEvent());

    const state = handler.getState();
    expect(state.byAgent.claude).toBeUndefined();
    expect(state.sessionTotal).toEqual({ input: 0, output: 0, total: 0 });
  });

  it('separates tokens by agent', () => {
    const handler = new TokenProjectionHandler();
    handler.apply(makeEvent({
      source: 'claude',
      payload: { id: 'claude', status: 'typing' },
      tokenUsage: { inputTokens: 100, outputTokens: 50 },
    }));
    handler.apply(makeEvent({
      source: 'codex',
      payload: { id: 'codex', status: 'typing' },
      tokenUsage: { inputTokens: 200, outputTokens: 75 },
    }));

    const state = handler.getState();
    expect(state.byAgent.claude).toEqual({ input: 100, output: 50, total: 150 });
    expect(state.byAgent.codex).toEqual({ input: 200, output: 75, total: 275 });
    expect(state.sessionTotal).toEqual({ input: 300, output: 125, total: 425 });
  });

  it('ignores zero token events', () => {
    const handler = new TokenProjectionHandler();
    handler.apply(makeEvent({
      tokenUsage: { inputTokens: 0, outputTokens: 0 },
    }));

    const state = handler.getState();
    expect(state.sessionTotal.total).toBe(0);
  });

  it('resets state cleanly', () => {
    const handler = new TokenProjectionHandler();
    handler.apply(makeEvent({
      tokenUsage: { inputTokens: 100, outputTokens: 50 },
    }));
    handler.reset();

    const state = handler.getState();
    expect(state.byAgent).toEqual({});
    expect(state.sessionTotal).toEqual({ input: 0, output: 0, total: 0 });
  });
});
