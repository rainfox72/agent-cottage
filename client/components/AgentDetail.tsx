import { useOfficeStore } from '../store/state';

function getIdentityClass(identity: string): string {
  if (identity === 'claude') return 'claude';
  if (identity === 'codex') return 'codex';
  if (identity === 'gemini') return 'gemini';
  return 'claude';
}

function getInitial(identity: string): string {
  return identity.charAt(0).toUpperCase();
}

export function AgentDetail() {
  const selectedId = useOfficeStore(s => s.selectedAgentId);
  const agents = useOfficeStore(s => s.agents);
  const tasks = useOfficeStore(s => s.tasks);

  if (!selectedId) {
    return (
      <div className="panel" style={{ flex: '0 0 200px' }}>
        <div className="panel-header">
          <div className="dot" style={{ background: 'var(--claude-primary)' }} />
          Agent Detail
        </div>
        <div className="panel-body">
          <div className="agent-detail-empty">Click an agent to inspect</div>
        </div>
      </div>
    );
  }

  const agent = agents.active[selectedId] || agents.archived[selectedId];
  if (!agent) {
    return (
      <div className="panel" style={{ flex: '0 0 200px' }}>
        <div className="panel-header">
          <div className="dot" style={{ background: 'var(--claude-primary)' }} />
          Agent Detail
        </div>
        <div className="panel-body">
          <div className="agent-detail-empty">Agent not found</div>
        </div>
      </div>
    );
  }

  const isArchived = selectedId in agents.archived;
  const currentTask = agent.currentTaskId ? tasks.tasks[agent.currentTaskId] : null;
  const identityClass = getIdentityClass(agent.identity);

  return (
    <div className="panel" style={{ flex: '0 0 auto' }}>
      <div className="panel-header">
        <div className="dot" style={{ background: `var(--${identityClass}-primary)` }} />
        Agent Detail
        {isArchived && <span style={{ color: 'var(--status-blocked)', marginLeft: 'auto' }}>ARCHIVED</span>}
      </div>
      <div className="panel-body">
        <div className="agent-card">
          <div className="agent-identity">
            <div className={`agent-avatar ${identityClass}`}>
              {getInitial(agent.identity)}
            </div>
            <div>
              <div className="agent-name">{agent.name}</div>
              <div className="agent-kind">{agent.kind} · {agent.identity}</div>
            </div>
          </div>

          <div className="agent-fields">
            <span className="agent-field-label">Status</span>
            <span className="agent-field-value">
              <span className={`status-badge ${agent.status}`}>{agent.status}</span>
            </span>

            {agent.currentRole && (
              <>
                <span className="agent-field-label">Role</span>
                <span className="agent-field-value">{agent.currentRole}</span>
              </>
            )}

            {currentTask && (
              <>
                <span className="agent-field-label">Task</span>
                <span className="agent-field-value">{currentTask.title}</span>
              </>
            )}

            {agent.displayActivity && (
              <>
                <span className="agent-field-label">Activity</span>
                <span className="agent-field-value" style={{ color: `var(--${identityClass}-glow)` }}>
                  {agent.displayActivity}
                </span>
              </>
            )}

            {agent.parentId && (
              <>
                <span className="agent-field-label">Parent</span>
                <span className="agent-field-value">{agent.parentId}</span>
              </>
            )}
          </div>

          {agent.childIds.length > 0 && (
            <div className="agent-children">
              <div className="agent-children-title">Sub-agents ({agent.childIds.length})</div>
              {agent.childIds.map(childId => {
                const child = agents.active[childId] || agents.archived[childId];
                return (
                  <div key={childId} className="child-agent">
                    {child ? `${child.name} (${child.status})` : `${childId} (unknown)`}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
