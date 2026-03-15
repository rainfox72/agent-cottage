import type { CanonicalEvent, AgentProjection, TaskProjection, WorkflowProjection, TimelineProjection } from '../../shared/types.js';
import { AgentProjectionHandler } from './agent.js';
import { TaskProjectionHandler } from './task.js';
import { WorkflowProjectionHandler } from './workflow.js';
import { TimelineProjectionHandler } from './timeline.js';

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
}

export class ProjectionEngine {
  readonly agents = new AgentProjectionHandler();
  readonly tasks = new TaskProjectionHandler();
  readonly workflows = new WorkflowProjectionHandler();
  readonly timeline = new TimelineProjectionHandler();

  apply(event: CanonicalEvent): ProjectionResult {
    const agentsAffected = this.agents.apply(event);
    const tasksAffected = this.tasks.apply(event);
    const workflowsAffected = this.workflows.apply(event);
    this.timeline.apply(event);

    const result: ProjectionResult = {
      affected: { agents: agentsAffected, tasks: tasksAffected, workflows: workflowsAffected },
      projections: {},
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
    };
  }

  reset(): void {
    this.agents.reset();
    this.tasks.reset();
    this.workflows.reset();
    this.timeline.reset();
  }
}
