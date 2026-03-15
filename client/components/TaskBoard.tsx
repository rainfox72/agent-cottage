import { useOfficeStore } from '../store/state';

function getAgentColor(agentId: string | undefined): string {
  if (!agentId) return 'var(--text-muted)';
  if (agentId.startsWith('claude') || agentId === 'claude') return 'var(--claude-primary)';
  if (agentId.startsWith('codex') || agentId === 'codex') return 'var(--codex-primary)';
  if (agentId.startsWith('gemini') || agentId === 'gemini') return 'var(--gemini-primary)';
  return 'var(--text-secondary)';
}

export function TaskBoard() {
  const tasks = useOfficeStore(s => s.tasks);
  const taskList = Object.values(tasks.tasks).sort((a, b) => a.createdAt - b.createdAt);

  return (
    <div className="panel" style={{ flex: '1 1 0', minHeight: 0 }}>
      <div className="panel-header">
        <div className="dot" style={{ background: 'var(--task-in-progress)' }} />
        Tasks
        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>{taskList.length}</span>
      </div>
      <div className="panel-body">
        {taskList.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">□</div>
            No tasks yet
          </div>
        ) : (
          <div className="task-list">
            {taskList.map(task => (
              <div key={task.id} className="task-item">
                <div className={`task-status-dot ${task.status}`} title={task.status} />
                <div className="task-info">
                  <div className="task-title">{task.title}</div>
                  <div className="task-meta">
                    <span>{task.status}</span>
                    {task.handoffHistory.length > 0 && (
                      <span className="handoff-badge">
                        {task.handoffHistory.length} handoff{task.handoffHistory.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>
                {task.assigneeId && (
                  <span className="task-assignee" style={{ color: getAgentColor(task.assigneeId) }}>
                    {task.assigneeId}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
