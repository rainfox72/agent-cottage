import type { CanonicalEvent, AgentProjection, TaskProjection, WorkflowProjection, TimelineProjection, SessionState } from '../../shared/types.js';
import { AgentProjectionHandler } from './agent.js';
import { TaskProjectionHandler } from './task.js';
import { WorkflowProjectionHandler } from './workflow.js';
import { TimelineProjectionHandler } from './timeline.js';
import { SessionProjectionHandler } from './session.js';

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
}

export class ProjectionEngine {
  readonly agents = new AgentProjectionHandler();
  readonly tasks = new TaskProjectionHandler();
  readonly workflows = new WorkflowProjectionHandler();
  readonly timeline = new TimelineProjectionHandler();
  readonly session = new SessionProjectionHandler();

  apply(event: CanonicalEvent): ProjectionResult {
    const sessionReset = this.session.apply(event);

    if (sessionReset) {
      this.archiveCurrentSession(event);
    }

    const agentsAffected = this.agents.apply(event);
    const tasksAffected = this.tasks.apply(event);
    const workflowsAffected = this.workflows.apply(event);
    this.timeline.apply(event);

    const result: ProjectionResult = {
      affected: { agents: agentsAffected, tasks: tasksAffected, workflows: workflowsAffected },
      projections: {},
      session: this.session.getState(),
      sessionReset,
    };

    if (agentsAffected) result.projections.agents = this.agents.getState();
    if (tasksAffected) result.projections.tasks = this.tasks.getState();
    if (workflowsAffected) result.projections.workflows = this.workflows.getState();

    return result;
  }

  getFullState() {
    return {
      agents: this.agents.getState(),
      tasks: this.tasks.getState(),
      workflows: this.workflows.getState(),
      timeline: this.timeline.getState().events,
      session: this.session.getState(),
    };
  }

  reset(): void {
    this.agents.reset();
    this.tasks.reset();
    this.workflows.reset();
    this.timeline.reset();
    this.session.reset();
  }

  hasLiveEvents(): boolean {
    return this.session.hasLiveEvents();
  }

  private archiveCurrentSession(triggeringEvent: CanonicalEvent): void {
    const activeAgents = this.agents.getState().active;
    for (const agentId of Object.keys(activeAgents)) {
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
  }
}
