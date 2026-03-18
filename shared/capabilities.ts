import type { EventSource } from './types.js';

export interface SourceCapabilities {
  source: EventSource;
  toolCalls: 'exact' | 'inferred' | 'none';
  tokens: 'exact' | 'estimated' | 'none';
  sessionLifecycle: 'exact' | 'partial';
}

export const SOURCE_CAPABILITIES: Record<EventSource, SourceCapabilities> = {
  claude:   { source: 'claude',   toolCalls: 'exact',    tokens: 'exact',     sessionLifecycle: 'exact' },
  codex:    { source: 'codex',    toolCalls: 'inferred', tokens: 'estimated', sessionLifecycle: 'partial' },
  gemini:   { source: 'gemini',   toolCalls: 'inferred', tokens: 'estimated', sessionLifecycle: 'partial' },
  simulate: { source: 'simulate', toolCalls: 'exact',    tokens: 'none',      sessionLifecycle: 'exact' },
  manual:   { source: 'manual',   toolCalls: 'none',     tokens: 'none',      sessionLifecycle: 'partial' },
};

export function getCapabilities(source: EventSource): SourceCapabilities {
  return SOURCE_CAPABILITIES[source];
}
