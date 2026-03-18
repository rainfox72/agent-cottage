import { describe, it, expect, beforeEach } from 'vitest';
import { IssueEvaluator } from '../issueEvaluator.js';
import type { EvaluationContext } from '../issueEvaluator.js';
import type { AttentionConfig } from '../attentionConfig.js';
import type {
  CanonicalEvent,
  AgentProjection,
  TaskProjection,
  WorkflowProjection,
  AgentState,
  TaskState,
  WorkflowState,
} from '../../../shared/types.js';

// ── Test Helpers ──

const BASE_CONFIG: AttentionConfig = {
  blocked_agent_timeout_ms: 30_000,
  waiting_on_user_timeout_ms: 60_000,
  orphaned_task_timeout_ms: 120_000,
  stalled_handoff_timeout_ms: 180_000,
  silent_cost_burn_window_ms: 300_000,
  silent_cost_burn_min_rate: 500,
  stuck_swarm_min_subs: 3,
  stuck_swarm_timeout_ms: 300_000,
  session_drift_timeout_ms: 600_000,
  stalled_workflow_timeout_ms: 900_000,
};

const NOW = 1_000_000;

function makeAgent(overrides: Partial<AgentState> & { id: string }): AgentState {
  return {
    name: overrides.id,
    kind: 'primary',
    identity: 'claude',
    status: 'idle',
    childIds: [],
    spawnedAt: NOW - 500_000,
    lastEventAt: NOW - 10_000,
    ...overrides,
  };
}

function makeTask(overrides: Partial<TaskState> & { id: string }): TaskState {
  return {
    title: `Task ${overrides.id}`,
    status: 'pending',
    handoffHistory: [],
    createdAt: NOW - 200_000,
    updatedAt: NOW - 100_000,
    ...overrides,
  };
}

function makeWorkflow(overrides: Partial<WorkflowState> & { id: string }): WorkflowState {
  return {
    name: `Workflow ${overrides.id}`,
    status: 'active',
    agentIds: [],
    taskIds: [],
    startedAt: NOW - 500_000,
    lastEventAt: NOW - 100_000,
    ...overrides,
  };
}

function makeEvent(
  type: string,
  timestamp: number,
  overrides?: Partial<CanonicalEvent>,
): CanonicalEvent {
  return {
    eventId: `evt-${Math.random().toString(36).slice(2)}`,
    type: type as CanonicalEvent['type'],
    timestamp,
    ingestedAt: timestamp,
    source: 'manual',
    schemaVersion: 1,
    payload: {},
    ...overrides,
  };
}

function emptyCtx(): EvaluationContext {
  return {
    agents: { active: {}, archived: {} },
    tasks: { tasks: {} },
    workflows: { workflows: {} },
    timeline: [],
  };
}

// ── Tests ──

describe('IssueEvaluator', () => {
  let evaluator: IssueEvaluator;

  beforeEach(() => {
    evaluator = new IssueEvaluator(BASE_CONFIG);
  });

  // ─── 1. blocked_agent ───

  describe('blocked_agent', () => {
    it('fires when agent is blocked beyond threshold', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'blocked',
        blockedReason: 'Permission denied',
        lastEventAt: NOW - 50_000, // 50s ago, threshold is 30s
      });

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();

      expect(items).toHaveLength(1);
      expect(items[0].kind).toBe('blocked_agent');
      expect(items[0].severity).toBe('critical');
      expect(items[0].agentId).toBe('claude');
      expect(items[0].evidence).toBe('Permission denied');
      expect(items[0].actions).toHaveLength(2);
      expect(items[0].actions[0].actionType).toBe('focus_terminal');
      expect(items[0].actions[1].actionType).toBe('open_transcript');
    });

    it('does NOT fire when blocked but within threshold', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'blocked',
        lastEventAt: NOW - 10_000, // 10s ago, threshold is 30s
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when agent is not blocked', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'typing',
        lastEventAt: NOW - 50_000,
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('uses exact confidence for claude agent', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        identity: 'claude',
        status: 'blocked',
        lastEventAt: NOW - 50_000,
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()[0].sourceConfidence).toBe('exact');
    });

    it('uses inferred confidence for codex agent', () => {
      const ctx = emptyCtx();
      ctx.agents.active['codex'] = makeAgent({
        id: 'codex',
        identity: 'codex',
        status: 'blocked',
        lastEventAt: NOW - 50_000,
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()[0].sourceConfidence).toBe('inferred');
    });
  });

  // ─── 2. waiting_on_user ───

  describe('waiting_on_user', () => {
    it('fires when agent is waiting beyond threshold', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'waiting',
        displayActivity: 'Asking for API key',
        lastEventAt: NOW - 120_000, // 120s, threshold is 60s
      });

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();

      expect(items).toHaveLength(1);
      expect(items[0].kind).toBe('waiting_on_user');
      expect(items[0].severity).toBe('warning');
      expect(items[0].agentId).toBe('claude');
      expect(items[0].actions).toHaveLength(1);
      expect(items[0].actions[0].actionType).toBe('focus_terminal');
    });

    it('does NOT fire when waiting but within threshold', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'waiting',
        displayActivity: 'Asking for API key',
        lastEventAt: NOW - 30_000, // 30s, threshold is 60s
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when waiting without displayActivity (generic wait, not a notification)', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'waiting',
        lastEventAt: NOW - 120_000, // past threshold, but no displayActivity
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when agent is not waiting', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'reading',
        lastEventAt: NOW - 120_000,
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });
  });

  // ─── 3. orphaned_task ───

  describe('orphaned_task', () => {
    it('fires when in-progress task has no active assignee', () => {
      const ctx = emptyCtx();
      ctx.tasks.tasks['t1'] = makeTask({
        id: 't1',
        title: 'Build feature',
        status: 'in_progress',
        assigneeId: 'codex',
        updatedAt: NOW - 200_000, // 200s, threshold is 120s
      });
      // No active agent with id 'codex'

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();

      expect(items).toHaveLength(1);
      expect(items[0].kind).toBe('orphaned_task');
      expect(items[0].severity).toBe('warning');
      expect(items[0].taskId).toBe('t1');
      expect(items[0].actions[0].actionType).toBe('select_task');
    });

    it('does NOT fire when assignee is still active', () => {
      const ctx = emptyCtx();
      ctx.agents.active['codex'] = makeAgent({ id: 'codex', status: 'typing' });
      ctx.tasks.tasks['t1'] = makeTask({
        id: 't1',
        status: 'in_progress',
        assigneeId: 'codex',
        updatedAt: NOW - 200_000,
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when within threshold', () => {
      const ctx = emptyCtx();
      ctx.tasks.tasks['t1'] = makeTask({
        id: 't1',
        status: 'in_progress',
        assigneeId: 'codex',
        updatedAt: NOW - 60_000, // 60s, threshold is 120s
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire for tasks not in_progress', () => {
      const ctx = emptyCtx();
      ctx.tasks.tasks['t1'] = makeTask({
        id: 't1',
        status: 'done',
        assigneeId: 'codex',
        updatedAt: NOW - 200_000,
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });
  });

  // ─── 4. stalled_handoff ───

  describe('stalled_handoff', () => {
    it('fires when handoff.initiated has no matching accepted', () => {
      const ctx = emptyCtx();
      ctx.timeline = [
        makeEvent('handoff.initiated', NOW - 200_000, {
          payload: { fromAgentId: 'claude', toAgentId: 'codex', taskId: 't1', reason: 'review' },
        }),
      ];

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();

      expect(items).toHaveLength(1);
      expect(items[0].kind).toBe('stalled_handoff');
      expect(items[0].severity).toBe('warning');
      expect(items[0].taskId).toBe('t1');
      expect(items[0].actions[0].actionType).toBe('select_task');
    });

    it('does NOT fire when handoff was accepted', () => {
      const ctx = emptyCtx();
      ctx.timeline = [
        makeEvent('handoff.initiated', NOW - 200_000, {
          payload: { fromAgentId: 'claude', toAgentId: 'codex', taskId: 't1', reason: 'review' },
        }),
        makeEvent('handoff.accepted', NOW - 190_000, {
          payload: { fromAgentId: 'claude', toAgentId: 'codex', taskId: 't1' },
        }),
      ];

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when within threshold', () => {
      const ctx = emptyCtx();
      ctx.timeline = [
        makeEvent('handoff.initiated', NOW - 60_000, { // 60s, threshold is 180s
          payload: { fromAgentId: 'claude', toAgentId: 'codex', taskId: 't1', reason: 'review' },
        }),
      ];

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });
  });

  // ─── 5. silent_cost_burn ───

  describe('silent_cost_burn', () => {
    it('fires when high token rate with no task completions', () => {
      const ctx = emptyCtx();
      // 200_000 tokens in 5min window = 40_000 tok/min, above 500 tok/min threshold
      ctx.timeline = [
        makeEvent('agent.status_changed', NOW - 100_000, {
          tokenUsage: { totalTokens: 100_000, inputTokens: 80_000, outputTokens: 20_000 },
        }),
        makeEvent('agent.status_changed', NOW - 50_000, {
          tokenUsage: { totalTokens: 100_000, inputTokens: 80_000, outputTokens: 20_000 },
        }),
      ];

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();

      expect(items).toHaveLength(1);
      expect(items[0].kind).toBe('silent_cost_burn');
      expect(items[0].severity).toBe('warning');
      expect(items[0].actions[0].actionType).toBe('select_workflow');
    });

    it('does NOT fire when no token usage events exist', () => {
      const ctx = emptyCtx();
      ctx.timeline = [
        makeEvent('agent.status_changed', NOW - 100_000),
      ];

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when rate is below threshold', () => {
      const ctx = emptyCtx();
      // 100 tokens in 5min = 20 tok/min, well below 500 tok/min threshold
      ctx.timeline = [
        makeEvent('agent.status_changed', NOW - 100_000, {
          tokenUsage: { totalTokens: 100 },
        }),
      ];

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when task completions exist in window', () => {
      const ctx = emptyCtx();
      ctx.timeline = [
        makeEvent('agent.status_changed', NOW - 100_000, {
          tokenUsage: { totalTokens: 200_000 },
        }),
        makeEvent('task.completed', NOW - 50_000, {
          payload: { taskId: 't1', agentId: 'claude' },
        }),
      ];

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });
  });

  // ─── 6. stuck_swarm ───

  describe('stuck_swarm', () => {
    it('fires when enough sub-agents active with no task completions', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({ id: 'claude', kind: 'primary' });
      ctx.agents.active['sub-1'] = makeAgent({ id: 'sub-1', kind: 'sub', parentId: 'claude', lastEventAt: NOW - 10_000 });
      ctx.agents.active['sub-2'] = makeAgent({ id: 'sub-2', kind: 'sub', parentId: 'claude', lastEventAt: NOW - 10_000 });
      ctx.agents.active['sub-3'] = makeAgent({ id: 'sub-3', kind: 'sub', parentId: 'claude', lastEventAt: NOW - 10_000 });

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();

      expect(items).toHaveLength(1);
      expect(items[0].kind).toBe('stuck_swarm');
      expect(items[0].severity).toBe('warning');
      expect(items[0].agentId).toBe('claude'); // parent
      expect(items[0].actions[0].actionType).toBe('focus_terminal');
      expect(items[0].actions[0].targetId).toBe('claude');
    });

    it('does NOT fire when fewer than min_subs active', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({ id: 'claude', kind: 'primary' });
      ctx.agents.active['sub-1'] = makeAgent({ id: 'sub-1', kind: 'sub', parentId: 'claude' });
      ctx.agents.active['sub-2'] = makeAgent({ id: 'sub-2', kind: 'sub', parentId: 'claude' });
      // Only 2 subs, threshold is 3

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when task completions exist in window', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({ id: 'claude', kind: 'primary' });
      ctx.agents.active['sub-1'] = makeAgent({ id: 'sub-1', kind: 'sub', parentId: 'claude' });
      ctx.agents.active['sub-2'] = makeAgent({ id: 'sub-2', kind: 'sub', parentId: 'claude' });
      ctx.agents.active['sub-3'] = makeAgent({ id: 'sub-3', kind: 'sub', parentId: 'claude' });

      ctx.timeline = [
        makeEvent('task.completed', NOW - 10_000, {
          payload: { taskId: 't1', agentId: 'sub-1' },
        }),
      ];

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('adds archive_agent action only for stale sub-agents', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({ id: 'claude', kind: 'primary' });
      // sub-1: stale (>10min idle, no task, not blocked)
      ctx.agents.active['sub-1'] = makeAgent({
        id: 'sub-1',
        kind: 'sub',
        parentId: 'claude',
        lastEventAt: NOW - 700_000, // 11+ minutes
        currentTaskId: undefined,
        status: 'idle',
      });
      // sub-2: active (has a task)
      ctx.agents.active['sub-2'] = makeAgent({
        id: 'sub-2',
        kind: 'sub',
        parentId: 'claude',
        lastEventAt: NOW - 700_000,
        currentTaskId: 't1',
      });
      // sub-3: blocked (should not get archive action)
      ctx.agents.active['sub-3'] = makeAgent({
        id: 'sub-3',
        kind: 'sub',
        parentId: 'claude',
        lastEventAt: NOW - 700_000,
        status: 'blocked',
      });

      evaluator.evaluate(ctx, NOW);
      const swarmItems = evaluator.getState().filter(i => i.kind === 'stuck_swarm');
      expect(swarmItems).toHaveLength(1);

      const archiveActions = swarmItems[0].actions.filter(a => a.actionType === 'archive_agent');
      expect(archiveActions).toHaveLength(1);
      expect(archiveActions[0].targetId).toBe('sub-1');
    });

    it('never adds archive_agent for primary agents', () => {
      const ctx = emptyCtx();
      // All primary agents
      ctx.agents.active['claude'] = makeAgent({ id: 'claude', kind: 'primary' });
      // 3 subs but none are stale (recently active)
      ctx.agents.active['sub-1'] = makeAgent({ id: 'sub-1', kind: 'sub', parentId: 'claude', lastEventAt: NOW - 5_000 });
      ctx.agents.active['sub-2'] = makeAgent({ id: 'sub-2', kind: 'sub', parentId: 'claude', lastEventAt: NOW - 5_000 });
      ctx.agents.active['sub-3'] = makeAgent({ id: 'sub-3', kind: 'sub', parentId: 'claude', lastEventAt: NOW - 5_000 });

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();
      expect(items).toHaveLength(1);

      const archiveActions = items[0].actions.filter(a => a.actionType === 'archive_agent');
      expect(archiveActions).toHaveLength(0);
    });
  });

  // ─── 7. session_drift ───

  describe('session_drift', () => {
    it('fires when active agents but no workflow events in threshold', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'typing',
        spawnedAt: NOW - 800_000, // 800s ago
      });
      // No workflow events in timeline

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();

      expect(items).toHaveLength(1);
      expect(items[0].kind).toBe('session_drift');
      expect(items[0].severity).toBe('info');
      expect(items[0].actions).toHaveLength(0);
    });

    it('does NOT fire when no active agents', () => {
      const ctx = emptyCtx();
      // No agents at all

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when workflow events are within threshold', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({ id: 'claude', status: 'typing' });
      ctx.timeline = [
        makeEvent('workflow.started', NOW - 100_000, {
          payload: { id: 'wf1', name: 'Build' },
        }),
      ];

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when agent spawned recently (within threshold)', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'typing',
        spawnedAt: NOW - 100_000, // 100s ago, threshold is 600s
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });
  });

  // ─── 8. stalled_workflow ───

  describe('stalled_workflow', () => {
    it('fires when active workflow has no events beyond threshold', () => {
      const ctx = emptyCtx();
      ctx.workflows.workflows['wf1'] = makeWorkflow({
        id: 'wf1',
        name: 'Feature Build',
        status: 'active',
        startedAt: NOW - 1_200_000, // 1200s ago
      });
      // No timeline events with workflowId 'wf1'

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();

      expect(items).toHaveLength(1);
      expect(items[0].kind).toBe('stalled_workflow');
      expect(items[0].severity).toBe('info');
      expect(items[0].workflowId).toBe('wf1');
      expect(items[0].actions[0].actionType).toBe('select_workflow');
    });

    it('does NOT fire when workflow has recent events', () => {
      const ctx = emptyCtx();
      ctx.workflows.workflows['wf1'] = makeWorkflow({
        id: 'wf1',
        status: 'active',
        startedAt: NOW - 1_200_000,
      });
      ctx.timeline = [
        makeEvent('task.created', NOW - 100_000, {
          workflowId: 'wf1',
          payload: { id: 't1', title: 'New task', workflowId: 'wf1' },
        }),
      ];

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when workflow is not active', () => {
      const ctx = emptyCtx();
      ctx.workflows.workflows['wf1'] = makeWorkflow({
        id: 'wf1',
        status: 'completed',
        startedAt: NOW - 1_200_000,
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });

    it('does NOT fire when within threshold (using startedAt)', () => {
      const ctx = emptyCtx();
      ctx.workflows.workflows['wf1'] = makeWorkflow({
        id: 'wf1',
        status: 'active',
        startedAt: NOW - 500_000, // 500s, threshold is 900s
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(0);
    });
  });

  // ─── General ───

  describe('reset', () => {
    it('clears all items', () => {
      const ctx = emptyCtx();
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'blocked',
        lastEventAt: NOW - 50_000,
      });

      evaluator.evaluate(ctx, NOW);
      expect(evaluator.getState()).toHaveLength(1);

      evaluator.reset();
      expect(evaluator.getState()).toHaveLength(0);
    });
  });

  describe('multiple issues', () => {
    it('detects multiple issue types simultaneously', () => {
      const ctx = emptyCtx();
      // blocked_agent
      ctx.agents.active['claude'] = makeAgent({
        id: 'claude',
        status: 'blocked',
        lastEventAt: NOW - 50_000,
        spawnedAt: NOW - 50_000,
      });
      // orphaned_task
      ctx.tasks.tasks['t1'] = makeTask({
        id: 't1',
        status: 'in_progress',
        assigneeId: 'codex', // no active codex agent
        updatedAt: NOW - 200_000,
      });

      evaluator.evaluate(ctx, NOW);
      const items = evaluator.getState();
      const kinds = items.map(i => i.kind);

      expect(kinds).toContain('blocked_agent');
      expect(kinds).toContain('orphaned_task');
    });
  });
});
