import type { CanonicalEvent } from '../../shared/types.js';

export interface TokenTotals {
  input: number;
  output: number;
  total: number;
}

export interface TokenState {
  byAgent: Record<string, TokenTotals>;
  sessionTotal: TokenTotals;
}

export class TokenProjectionHandler {
  private state: TokenState = {
    byAgent: {},
    sessionTotal: { input: 0, output: 0, total: 0 },
  };

  apply(event: CanonicalEvent): boolean {
    if (!event.tokenUsage) return false;

    const { inputTokens = 0, outputTokens = 0 } = event.tokenUsage;
    if (inputTokens === 0 && outputTokens === 0) return false;

    const agentId = (event.payload?.id as string) ?? event.source;

    if (!this.state.byAgent[agentId]) {
      this.state.byAgent[agentId] = { input: 0, output: 0, total: 0 };
    }

    this.state.byAgent[agentId].input += inputTokens;
    this.state.byAgent[agentId].output += outputTokens;
    this.state.byAgent[agentId].total += inputTokens + outputTokens;

    this.state.sessionTotal.input += inputTokens;
    this.state.sessionTotal.output += outputTokens;
    this.state.sessionTotal.total += inputTokens + outputTokens;

    return true;
  }

  getState(): TokenState {
    return this.state;
  }

  reset(): void {
    this.state = { byAgent: {}, sessionTotal: { input: 0, output: 0, total: 0 } };
  }
}
