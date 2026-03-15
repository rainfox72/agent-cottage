import { useEffect, useState } from 'react';
import { useOfficeStore } from '../store/state';
import { formatDuration } from '../utils/time';

function getAgentColor(agentId: string | undefined): string {
  if (!agentId) return 'var(--text-muted)';
  if (agentId.startsWith('claude') || agentId === 'claude') return 'var(--claude-primary)';
  if (agentId.startsWith('codex') || agentId === 'codex') return 'var(--codex-primary)';
  if (agentId.startsWith('gemini') || agentId === 'gemini') return 'var(--gemini-primary)';
  return 'var(--text-secondary)';
}

function getIdentityClass(agentId: string | undefined): string {
  if (!agentId) return '';
  if (agentId.startsWith('claude') || agentId === 'claude') return 'claude';
  if (agentId.startsWith('codex') || agentId === 'codex') return 'codex';
  if (agentId.startsWith('gemini') || agentId === 'gemini') return 'gemini';
  return 'claude';
}

function getInitial(agentId: string | undefined): string {
  if (!agentId) return '?';
  return agentId.charAt(0).toUpperCase();
}

function getHandoffChainLabel(history: Array<{ from: string; to: string }>): string {
  if (history.length === 0) return '';
  const agents = [history[0].from];
  for (const h of history) {
    agents.push(h.to);
  }
  return agents.map(a => a.charAt(0).toUpperCase()).join(' → ');
}

export function TaskBoard() {
  const tasks = useOfficeStore(s => s.tasks);
  const selectedAgentId = useOfficeStore(s => s.selectedAgentId);
  const selectedTaskId = useOfficeStore(s => s.selectedTaskId);
  const selectTask = useOfficeStore(s => s.selectTask);
  const selectAgent = useOfficeStore(s => s.selectAgent);
  const taskList = Object.values(tasks.tasks).sort((a, b) => a.createdAt - b.createdAt);
  const [, setTick] = useState(0);

  // Tick every second for time-in-status
  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const handleTaskClick = (taskId: string, assigneeId?: string) => {
    if (selectedTaskId === taskId) {
      selectTask(null);
      selectAgent(null);
    } else {
      selectTask(taskId);
      if (assigneeId) {
        selectAgent(assigneeId);
      }
    }
  };

  return (
    <div className="panel" style={{ flex: '1.5 1 0', minHeight: 0 }}>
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
            {taskList.map(task => {
              const isHighlighted = selectedTaskId === task.id
                || (selectedAgentId != null && task.assigneeId === selectedAgentId);
              const isDone = task.status === 'done';
              const identityClass = getIdentityClass(task.assigneeId);
              const accentColor = isDone ? 'var(--text-muted)' : getAgentColor(task.assigneeId);
              const chainLabel = getHandoffChainLabel(task.handoffHistory);

              return (
                <div
                  key={task.id}
                  className={`task-item ${isHighlighted ? 'highlighted' : ''} ${isDone ? 'task-done' : ''}`}
                  onClick={() => handleTaskClick(task.id, task.assigneeId)}
                  style={{ cursor: 'pointer', borderLeftColor: accentColor, borderLeftWidth: '4px' }}
                >
                  <div className={`task-status-dot ${task.status}`} title={task.status} />
                  <div className="task-info">
                    <div className="task-title">{task.title}</div>
                    <div className="task-meta">
                      <span>{task.status}</span>
                      <span className="task-time-status">{formatDuration(task.updatedAt)}</span>
                      {chainLabel && (
                        <span className="handoff-chain-pill">{chainLabel}</span>
                      )}
                    </div>
                  </div>
                  {task.assigneeId && (
                    <div className={`task-assignee-avatar ${identityClass}`}>
                      {getInitial(task.assigneeId)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
