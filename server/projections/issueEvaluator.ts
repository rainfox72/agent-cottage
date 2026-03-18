import type {
  AttentionItem,
  AttentionAction,
  AttentionKind,
} from '../../shared/attention.js';
import type {
  CanonicalEvent,
  AgentProjection,
  TaskProjection,
  WorkflowProjection,
  AgentIdentity,
} from '../../shared/types.js';
import { SOURCE_CAPABILITIES } from '../../shared/capabilities.js';
import type { AttentionConfig } from './attentionConfig.js';

export interface EvaluationContext {
  agents: AgentProjection;
  tasks: TaskProjection;
  workflows: WorkflowProjection;
  timeline: CanonicalEvent[];
}

function agentConfidence(identity: AgentIdentity): 'exact' | 'inferred' {
  const caps = SOURCE_CAPABILITIES[identity as keyof typeof SOURCE_CAPABILITIES];
  return caps?.sessionLifecycle === 'exact' ? 'exact' : 'inferred';
}

let idCounter = 0;
function nextId(kind: AttentionKind): string {
  return `attn-${kind}-${++idCounter}`;
}

export class IssueEvaluator {
  private items: AttentionItem[] = [];

  constructor(private config: AttentionConfig) {}

  evaluate(ctx: EvaluationContext, now?: number): void {
    const ts = now ?? Date.now();
    this.items = [];

    this.checkBlockedAgents(ctx, ts);
    this.checkWaitingOnUser(ctx, ts);
    this.checkOrphanedTasks(ctx, ts);
    this.checkStalledHandoffs(ctx, ts);
    this.checkSilentCostBurn(ctx, ts);
    this.checkStuckSwarm(ctx, ts);
    this.checkSessionDrift(ctx, ts);
    this.checkStalledWorkflows(ctx, ts);
  }

  getState(): AttentionItem[] {
    return this.items;
  }

  reset(): void {
    this.items = [];
  }

  // ── 1. blocked_agent (critical) ──
  private checkBlockedAgents(ctx: EvaluationContext, now: number): void {
    const threshold = this.config.blocked_agent_timeout_ms;
    for (const agent of Object.values(ctx.agents.active)) {
      if (agent.status !== 'blocked') continue;
      const elapsed = now - agent.lastEventAt;
      if (elapsed <= threshold) continue;

      const actions: AttentionAction[] = [
        { label: 'Focus Terminal', actionType: 'focus_terminal', targetId: agent.id },
        { label: 'Open Transcript', actionType: 'open_transcript', targetId: agent.id },
      ];

      this.items.push({
        id: nextId('blocked_agent'),
        kind: 'blocked_agent',
        severity: 'critical',
        agentId: agent.id,
        summary: `${agent.name} has been blocked for ${Math.round(elapsed / 1000)}s`,
        evidence: agent.blockedReason ?? 'No reason provided',
        firstSeenAt: agent.lastEventAt,
        sourceConfidence: agentConfidence(agent.identity),
        actions,
      });
    }
  }

  // ── 2. waiting_on_user (warning) ──
  private checkWaitingOnUser(ctx: EvaluationContext, now: number): void {
    const threshold = this.config.waiting_on_user_timeout_ms;
    for (const agent of Object.values(ctx.agents.active)) {
      if (agent.status !== 'waiting') continue;
      // Only fire when displayActivity is set — evidence of a Notification event.
      // A generic wait without displayActivity is not a user notification.
      if (!agent.displayActivity) continue;
      const elapsed = now - agent.lastEventAt;
      if (elapsed <= threshold) continue;

      this.items.push({
        id: nextId('waiting_on_user'),
        kind: 'waiting_on_user',
        severity: 'warning',
        agentId: agent.id,
        summary: `${agent.name} is waiting for user input (${Math.round(elapsed / 1000)}s)`,
        evidence: agent.displayActivity ?? 'Waiting for input',
        firstSeenAt: agent.lastEventAt,
        sourceConfidence: agentConfidence(agent.identity),
        actions: [
          { label: 'Focus Terminal', actionType: 'focus_terminal', targetId: agent.id },
        ],
      });
    }
  }

  // ── 3. orphaned_task (warning) ──
  private checkOrphanedTasks(ctx: EvaluationContext, now: number): void {
    const threshold = this.config.orphaned_task_timeout_ms;
    for (const task of Object.values(ctx.tasks.tasks)) {
      if (task.status !== 'in_progress') continue;
      if (!task.assigneeId) continue;

      // Check if assignee is active
      const assignee = ctx.agents.active[task.assigneeId];
      if (assignee) continue; // Agent exists and is active — not orphaned

      const elapsed = now - task.updatedAt;
      if (elapsed <= threshold) continue;

      this.items.push({
        id: nextId('orphaned_task'),
        kind: 'orphaned_task',
        severity: 'warning',
        taskId: task.id,
        summary: `Task "${task.title}" is in-progress but assignee is gone`,
        evidence: `Assigned to ${task.assigneeId} who is no longer active`,
        firstSeenAt: task.updatedAt,
        sourceConfidence: 'inferred',
        actions: [
          { label: 'Select Task', actionType: 'select_task', targetId: task.id },
        ],
      });
    }
  }

  // ── 4. stalled_handoff (warning) ──
  private checkStalledHandoffs(ctx: EvaluationContext, now: number): void {
    const threshold = this.config.stalled_handoff_timeout_ms;

    // Collect all handoff.initiated events
    const initiated = ctx.timeline.filter(e => e.type === 'handoff.initiated');
    const accepted = new Set(
      ctx.timeline
        .filter(e => e.type === 'handoff.accepted')
        .map(e => {
          const p = e.payload as { fromAgentId?: string; toAgentId?: string; taskId?: string };
          return `${p.fromAgentId}:${p.toAgentId}:${p.taskId}`;
        }),
    );

    for (const event of initiated) {
      const p = event.payload as { fromAgentId?: string; toAgentId?: string; taskId?: string };
      const key = `${p.fromAgentId}:${p.toAgentId}:${p.taskId}`;
      if (accepted.has(key)) continue;

      const elapsed = now - event.timestamp;
      if (elapsed <= threshold) continue;

      this.items.push({
        id: nextId('stalled_handoff'),
        kind: 'stalled_handoff',
        severity: 'warning',
        taskId: p.taskId,
        summary: `Handoff from ${p.fromAgentId} to ${p.toAgentId} stalled (${Math.round(elapsed / 1000)}s)`,
        evidence: `handoff.initiated at ${new Date(event.timestamp).toISOString()} with no matching acceptance`,
        firstSeenAt: event.timestamp,
        sourceConfidence: 'inferred',
        actions: [
          { label: 'Select Task', actionType: 'select_task', targetId: p.taskId ?? '' },
        ],
      });
    }
  }

  // ── 5. silent_cost_burn (warning) ──
  private checkSilentCostBurn(ctx: EvaluationContext, now: number): void {
    const window = this.config.silent_cost_burn_window_ms;
    const minRate = this.config.silent_cost_burn_min_rate;
    const cutoff = now - window;

    const recentEvents = ctx.timeline.filter(e => e.timestamp >= cutoff);

    // Sum token usage in the window
    const tokenEvents = recentEvents.filter(e => e.tokenUsage?.totalTokens);
    if (tokenEvents.length === 0) return; // No token data — skip to avoid false alerts

    const totalTokens = tokenEvents.reduce(
      (sum, e) => sum + (e.tokenUsage?.totalTokens ?? 0),
      0,
    );

    // Compute rate as tok/min (spec threshold is >500 tok/min)
    const windowMinutes = window / 60_000;
    const ratePerMinute = totalTokens / windowMinutes;

    if (ratePerMinute <= minRate) return;

    // Check if any tasks were completed in the same window
    const hasCompletions = recentEvents.some(e => e.type === 'task.completed');
    if (hasCompletions) return;

    this.items.push({
      id: nextId('silent_cost_burn'),
      kind: 'silent_cost_burn',
      severity: 'warning',
      summary: `High token burn with no task completions (${Math.round(ratePerMinute)} tok/min)`,
      evidence: `${totalTokens} tokens in last ${Math.round(window / 1000)}s, no task.completed events`,
      firstSeenAt: tokenEvents[0].timestamp,
      sourceConfidence: 'inferred',
      actions: [
        { label: 'Select Workflow', actionType: 'select_workflow', targetId: '' },
      ],
    });
  }

  // ── 6. stuck_swarm (warning) ──
  private checkStuckSwarm(ctx: EvaluationContext, now: number): void {
    const minSubs = this.config.stuck_swarm_min_subs;
    const timeout = this.config.stuck_swarm_timeout_ms;
    const cutoff = now - timeout;

    const activeSubs = Object.values(ctx.agents.active).filter(a => a.kind === 'sub');
    if (activeSubs.length < minSubs) return;

    // Check if any tasks completed in the window
    const hasCompletions = ctx.timeline.some(
      e => e.type === 'task.completed' && e.timestamp >= cutoff,
    );
    if (hasCompletions) return;

    // Find parent agents for the sub-agents
    const parentIds = new Set(
      activeSubs.map(a => a.parentId).filter((p): p is string => !!p),
    );
    const primaryTarget = parentIds.size > 0 ? [...parentIds][0] : activeSubs[0].id;

    const actions: AttentionAction[] = [
      { label: 'Focus Terminal', actionType: 'focus_terminal', targetId: primaryTarget },
    ];

    // Add archive_agent only for stale sub-agents (>10min idle, no active task, not blocked)
    const STALE_SUB_THRESHOLD = 10 * 60 * 1000; // 10 minutes
    for (const sub of activeSubs) {
      const idle = now - sub.lastEventAt;
      if (
        idle > STALE_SUB_THRESHOLD &&
        !sub.currentTaskId &&
        sub.status !== 'blocked'
      ) {
        actions.push({
          label: `Archive ${sub.name}`,
          actionType: 'archive_agent',
          targetId: sub.id,
        });
      }
    }

    this.items.push({
      id: nextId('stuck_swarm'),
      kind: 'stuck_swarm',
      severity: 'warning',
      agentId: primaryTarget,
      summary: `${activeSubs.length} sub-agents active with no task completions`,
      evidence: `No task.completed events in last ${timeout / 1000}s`,
      firstSeenAt: cutoff,
      sourceConfidence: agentConfidence(
        ctx.agents.active[primaryTarget]?.identity ?? 'manual',
      ),
      actions,
    });
  }

  // ── 7. session_drift (info) ──
  private checkSessionDrift(ctx: EvaluationContext, now: number): void {
    const threshold = this.config.session_drift_timeout_ms;

    // Need at least one active agent
    const activeAgents = Object.values(ctx.agents.active);
    if (activeAgents.length === 0) return;

    // Find the most recent workflow event in the timeline
    const workflowEventTypes = [
      'workflow.started',
      'workflow.status_changed',
      'workflow.completed',
    ];
    const lastWorkflowEvent = [...ctx.timeline]
      .reverse()
      .find(e => workflowEventTypes.includes(e.type));

    const lastWorkflowTime = lastWorkflowEvent?.timestamp ?? 0;
    const elapsed = now - lastWorkflowTime;
    if (lastWorkflowTime > 0 && elapsed <= threshold) return;
    // If no workflow events at all but agents are active, also check
    if (lastWorkflowTime === 0) {
      // Use oldest agent spawn time as reference
      const oldestSpawn = Math.min(...activeAgents.map(a => a.spawnedAt));
      const sinceSpawn = now - oldestSpawn;
      if (sinceSpawn <= threshold) return;
    }

    this.items.push({
      id: nextId('session_drift'),
      kind: 'session_drift',
      severity: 'info',
      summary: `Active agents but no workflow activity in ${Math.round(elapsed / 1000)}s`,
      evidence: lastWorkflowEvent
        ? `Last workflow event at ${new Date(lastWorkflowTime).toISOString()}`
        : 'No workflow events in timeline',
      firstSeenAt: lastWorkflowTime || now,
      sourceConfidence: 'inferred',
      actions: [],
    });
  }

  // ── 8. stalled_workflow (info) ──
  private checkStalledWorkflows(ctx: EvaluationContext, now: number): void {
    const threshold = this.config.stalled_workflow_timeout_ms;

    for (const wf of Object.values(ctx.workflows.workflows)) {
      if (wf.status !== 'active') continue;

      // Find most recent event for this workflow in the timeline
      const lastEvent = [...ctx.timeline]
        .reverse()
        .find(e => e.workflowId === wf.id);

      const lastTime = lastEvent?.timestamp ?? wf.startedAt;
      const elapsed = now - lastTime;
      if (elapsed <= threshold) continue;

      this.items.push({
        id: nextId('stalled_workflow'),
        kind: 'stalled_workflow',
        severity: 'info',
        workflowId: wf.id,
        summary: `Workflow "${wf.name}" has no activity for ${Math.round(elapsed / 1000)}s`,
        evidence: lastEvent
          ? `Last event at ${new Date(lastTime).toISOString()}`
          : `Started at ${new Date(wf.startedAt).toISOString()} with no events since`,
        firstSeenAt: lastTime,
        sourceConfidence: 'inferred',
        actions: [
          { label: 'Select Workflow', actionType: 'select_workflow', targetId: wf.id },
        ],
      });
    }
  }
}
