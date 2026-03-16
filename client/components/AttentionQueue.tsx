import { useOfficeStore } from '../store/state';

interface AttentionItem {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  label: string;
  detail: string;
  agentId?: string;
  taskId?: string;
  action?: { label: string; handler: () => void };
}

function computeAttentionItems(): AttentionItem[] {
  const store = useOfficeStore.getState();
  const items: AttentionItem[] = [];
  const now = Date.now();

  // 1. Blocked agents (critical)
  for (const agent of Object.values(store.agents.active)) {
    if (agent.status === 'blocked') {
      items.push({
        id: `blocked-${agent.id}`,
        severity: 'critical',
        label: `${agent.name || agent.id} is blocked`,
        detail: agent.blockedReason || 'Waiting for user input',
        agentId: agent.id,
        action: agent.kind === 'primary' ? {
          label: 'Focus Terminal',
          handler: () => {
            fetch(`/api/focus/${agent.id}`, { method: 'POST' }).catch(() => {});
          },
        } : undefined,
      });
    }
  }

  // 2. Unassigned tasks (warning)
  for (const task of Object.values(store.tasks.tasks)) {
    if (task.status !== 'done' && !task.assigneeId) {
      items.push({
        id: `unassigned-${task.id}`,
        severity: 'warning',
        label: `Unassigned: ${task.title}`,
        detail: 'No agent owns this task',
        taskId: task.id,
      });
    }
  }

  // 3. Stale sub-agents (warning — pre-cleanup alert at 5min)
  for (const agent of Object.values(store.agents.active)) {
    if (agent.kind === 'sub') {
      const age = now - agent.lastEventAt;
      if (age > 5 * 60 * 1000) {
        const staleAgentId = agent.id;
        items.push({
          id: `stale-${agent.id}`,
          severity: 'warning',
          label: `Stale: ${agent.name || agent.id}`,
          detail: `No events for ${Math.round(age / 60000)}min`,
          agentId: agent.id,
          action: {
            label: 'Archive',
            handler: () => {
              fetch('/ingest/manual', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  type: 'agent.archived',
                  payload: { id: staleAgentId, reason: 'Manual cleanup from attention queue' },
                }),
              }).catch(() => {});
            },
          },
        });
      }
    }
  }

  // 4. Stalled workflows (info — no activity for 10min)
  for (const wf of Object.values(store.workflows.workflows)) {
    if (wf.status === 'active') {
      const age = now - wf.lastEventAt;
      if (age > 10 * 60 * 1000) {
        items.push({
          id: `stalled-${wf.id}`,
          severity: 'info',
          label: `Stalled: ${wf.name}`,
          detail: `No activity for ${Math.round(age / 60000)}min`,
        });
      }
    }
  }

  return items;
}

export function AttentionQueue() {
  const agents = useOfficeStore(s => s.agents);
  const tasks = useOfficeStore(s => s.tasks);
  const workflows = useOfficeStore(s => s.workflows);
  const selectAgent = useOfficeStore(s => s.selectAgent);
  const selectTask = useOfficeStore(s => s.selectTask);

  // Re-compute on state changes
  void agents; void tasks; void workflows;
  const items = computeAttentionItems();

  if (items.length === 0) {
    return (
      <div className="attention-queue">
        <div className="panel-header">
          <span className="panel-icon attention-clear">■</span>
          <span>Attention</span>
          <span className="panel-count">0</span>
        </div>
        <div className="panel-empty">
          <span className="panel-empty-icon">✓</span>
          <span>All clear</span>
        </div>
      </div>
    );
  }

  return (
    <div className="attention-queue">
      <div className="panel-header">
        <span className="panel-icon attention-active">■</span>
        <span>Attention</span>
        <span className="panel-count attention-badge">{items.length}</span>
      </div>
      <div className="attention-list">
        {items.map(item => (
          <div
            key={item.id}
            className={`attention-item attention-${item.severity}`}
            onClick={() => {
              if (item.agentId) selectAgent(item.agentId);
              if (item.taskId) selectTask(item.taskId);
            }}
            style={{ cursor: item.agentId || item.taskId ? 'pointer' : 'default' }}
          >
            <span className="attention-severity">
              {item.severity === 'critical' ? '!' : item.severity === 'warning' ? '△' : '○'}
            </span>
            <div className="attention-content">
              <div className="attention-label">{item.label}</div>
              <div className="attention-detail">
                {item.detail}
                {item.action && (
                  <button
                    className="attention-action-btn"
                    onClick={(e) => { e.stopPropagation(); item.action!.handler(); }}
                  >
                    {item.action.label}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Get current attention count (for TopBar badge) */
export function useAttentionCount(): number {
  const agents = useOfficeStore(s => s.agents);
  const tasks = useOfficeStore(s => s.tasks);
  void agents; void tasks;
  return computeAttentionItems().length;
}
