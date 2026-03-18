import type { CanonicalEvent, SessionState, EventSource } from '../../shared/types.js';

const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

export class SessionProjectionHandler {
  private state: SessionState = {
    sessionId: null,
    mode: 'idle',
    lastActivityEventAt: null,
    lastWorkflowEventAt: null,
    activeAgentSources: {},
    startedAt: null,
  };

  apply(event: CanonicalEvent): boolean {
    let sessionReset = false;

    if (event.source === 'claude' && event.sessionId && event.sessionId !== this.state.sessionId) {
      if (this.state.sessionId !== null) {
        sessionReset = true;
      }
      this.state.sessionId = event.sessionId;
      this.state.startedAt = event.timestamp;
      this.state.activeAgentSources = {};
    }

    if (event.source === 'manual' && event.sessionId && this.state.sessionId === null) {
      this.state.sessionId = event.sessionId;
      this.state.startedAt = event.timestamp;
    }

    if (event.channel === 'activity') {
      this.state.lastActivityEventAt = event.timestamp;
    } else if (event.channel === 'workflow') {
      this.state.lastWorkflowEventAt = event.timestamp;
    }

    if (event.type === 'agent.spawned') {
      const agentId = (event.payload as { id: string }).id;
      this.state.activeAgentSources[agentId] = event.source;
    }

    if (event.type === 'agent.archived') {
      const agentId = (event.payload as { id: string }).id;
      delete this.state.activeAgentSources[agentId];
    }

    this.state.mode = this.deriveMode(event.timestamp, event.source);

    return sessionReset;
  }

  /**
   * Re-derive mode using the given wall-clock time.
   * Call after replay to sync mode with current time, or periodically
   * to age live→idle without requiring a new event.
   */
  refreshMode(now: number = Date.now()): void {
    this.state.mode = this.deriveMode(now);
  }

  private deriveMode(now: number, latestSource?: EventSource): 'live' | 'demo' | 'idle' {
    const lastActivity = this.state.lastActivityEventAt || 0;
    const lastWorkflow = this.state.lastWorkflowEventAt || 0;
    const mostRecent = Math.max(lastActivity, lastWorkflow);
    if (mostRecent > 0 && (now - mostRecent) > IDLE_TIMEOUT_MS) {
      return 'idle';
    }

    const hasLiveTimestamps = this.state.lastActivityEventAt !== null || (
      this.state.lastWorkflowEventAt !== null &&
      latestSource !== 'simulate'
    );

    // Session is live if we have a Claude sessionId with live timestamps
    if (hasLiveTimestamps && this.state.sessionId !== null) {
      return 'live';
    }

    // Non-Claude sources (codex, gemini) can also make the session live
    // when they have active agents, even without a Claude sessionId
    const hasLiveAgents = Object.values(this.state.activeAgentSources).some(
      s => s !== 'simulate'
    );
    if (hasLiveAgents) {
      return 'live';
    }

    const hasDemoOnly = latestSource === 'simulate' || (
      this.state.lastActivityEventAt === null &&
      this.state.lastWorkflowEventAt === null &&
      Object.values(this.state.activeAgentSources).some(s => s === 'simulate')
    );

    if (hasDemoOnly) {
      return 'demo';
    }

    return this.state.mode === 'idle' ? 'idle' : this.state.mode;
  }

  hasLiveEvents(): boolean {
    // Use deriveMode with current time instead of sticky field logic.
    // This fixes the permanent demo lock where hasLiveEvents() returned
    // true forever because lastActivityEventAt was never cleared.
    return this.deriveMode(Date.now()) === 'live';
  }

  getState(): SessionState {
    return { ...this.state, activeAgentSources: { ...this.state.activeAgentSources } };
  }

  reset(): void {
    this.state = {
      sessionId: null,
      mode: 'idle',
      lastActivityEventAt: null,
      lastWorkflowEventAt: null,
      activeAgentSources: {},
      startedAt: null,
    };
  }
}
