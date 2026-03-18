import type { CanonicalEvent, AgentProjection, TaskProjection, WorkflowProjection, TimelineProjection, SessionState } from '../../shared/types.js';
import type { AttentionItem } from '../../shared/attention.js';
import { AgentProjectionHandler } from './agent.js';
import { TaskProjectionHandler } from './task.js';
import { WorkflowProjectionHandler } from './workflow.js';
import { TimelineProjectionHandler } from './timeline.js';
import { SessionProjectionHandler } from './session.js';
import { TokenProjectionHandler } from './token.js';
import type { TokenState } from './token.js';
import { IssueEvaluator } from './issueEvaluator.js';
import { loadAttentionConfig } from './attentionConfig.js';

export interface ProjectionResult {
  affected: {
    agents: boolean;
    tasks: boolean;
    workflows: boolean;
  };
  projections: {
    agents?: AgentProjection;
    tasks?: TaskProjection;
    workflows?: WorkflowProjection;
  };
  session?: SessionState;
  sessionReset?: boolean;
  attention?: AttentionItem[];
}

export class ProjectionEngine {
  readonly agents = new AgentProjectionHandler();
  readonly tasks = new TaskProjectionHandler();
  readonly workflows = new WorkflowProjectionHandler();
  readonly timeline = new TimelineProjectionHandler();
  readonly session = new SessionProjectionHandler();
  readonly tokens = new TokenProjectionHandler();
  readonly attention = new IssueEvaluator(loadAttentionConfig());

  apply(event: CanonicalEvent): ProjectionResult {
    // Snapshot agent sources before session.apply clears them on reset
    const prevAgentSources = { ...this.session.getState().activeAgentSources };
    const sessionReset = this.session.apply(event);

    if (sessionReset) {
      this.archiveCurrentSession(event, prevAgentSources);
      this.tokens.reset();  // Reset token totals per session
    }

    const agentsAffected = this.agents.apply(event);
    const tasksAffected = this.tasks.apply(event);
    const workflowsAffected = this.workflows.apply(event);
    this.timeline.apply(event);
    this.tokens.apply(event);

    const result: ProjectionResult = {
      affected: { agents: agentsAffected, tasks: tasksAffected, workflows: workflowsAffected },
      projections: {},
      session: this.session.getState(),
      sessionReset,
    };

    if (agentsAffected) result.projections.agents = this.agents.getState();
    if (tasksAffected) result.projections.tasks = this.tasks.getState();
    if (workflowsAffected) result.projections.workflows = this.workflows.getState();

    // Evaluate attention issues after all projections are updated
    this.attention.evaluate({
      agents: this.agents.getState(),
      tasks: this.tasks.getState(),
      workflows: this.workflows.getState(),
      timeline: this.timeline.getState().events,
    });
    const attentionItems = this.attention.getState();
    if (attentionItems.length > 0) result.attention = attentionItems;

    return result;
  }

  getFullState() {
    return {
      agents: this.agents.getState(),
      tasks: this.tasks.getState(),
      workflows: this.workflows.getState(),
      timeline: this.timeline.getState().events,
      session: this.session.getState(),
      tokens: this.tokens.getState(),
      attention: this.attention.getState(),
    };
  }

  getTokenState(): TokenState {
    return this.tokens.getState();
  }

  reset(): void {
    this.agents.reset();
    this.tasks.reset();
    this.workflows.reset();
    this.timeline.reset();
    this.session.reset();
    this.tokens.reset();
    this.attention.reset();
  }

  hasLiveEvents(): boolean {
    return this.session.hasLiveEvents();
  }

  private archiveCurrentSession(triggeringEvent: CanonicalEvent, prevAgentSources: Record<string, string>): void {
    const activeAgents = this.agents.getState().active;
    for (const agentId of Object.keys(activeAgents)) {
      // Preserve sub-agents spawned by manual events — they won't be
      // re-created by hooks and should survive session resets.
      const agent = activeAgents[agentId];
      if (agent.kind === 'sub' && prevAgentSources[agentId] === 'manual') {
        continue;
      }
      this.agents.apply({
        eventId: `session-reset-archive-${agentId}`,
        type: 'agent.archived',
        timestamp: Date.now(),
        ingestedAt: Date.now(),
        source: triggeringEvent.source,
        schemaVersion: 1,
        payload: { id: agentId, reason: 'Session reset' },
      });
    }

    const workflows = this.workflows.getState().workflows;
    for (const [wfId, wf] of Object.entries(workflows)) {
      if (wf.status === 'active') {
        this.workflows.apply({
          eventId: `session-reset-wf-${wfId}`,
          type: 'workflow.completed',
          timestamp: Date.now(),
          ingestedAt: Date.now(),
          source: triggeringEvent.source,
          schemaVersion: 1,
          payload: { id: wfId },
        });
      }
    }

    this.timeline.reset();
    this.session.reset();
    this.session.apply(triggeringEvent);
    this.attention.reset();
  }
}
