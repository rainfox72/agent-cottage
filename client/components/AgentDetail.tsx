import { useEffect, useState } from 'react';
import { useOfficeStore } from '../store/state';
import { eventInvolvesAgent, getEventSummary, getIdentityClass } from '../utils/events';
import { formatDuration, formatRelativeTime } from '../utils/time';

interface TokenTotals { input: number; output: number; total: number }
interface TokenState { byAgent: Record<string, TokenTotals>; sessionTotal: TokenTotals }

function useAgentTokens(agentId: string | null): TokenTotals | null {
  const [tokens, setTokens] = useState<TokenTotals | null>(null);
  const mode = useOfficeStore(s => s.session.mode);

  useEffect(() => {
    if (!agentId || mode !== 'live') { setTokens(null); return; }
    const poll = () => {
      fetch('/api/tokens')
        .then(r => r.json())
        .then((data: TokenState) => setTokens(data.byAgent[agentId] ?? null))
        .catch(() => {});
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => clearInterval(id);
  }, [agentId, mode]);

  return tokens;
}

function formatTokenCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toString();
}

function getInitial(identity: string): string {
  return identity.charAt(0).toUpperCase();
}

export function AgentDetail() {
  const selectedId = useOfficeStore(s => s.selectedAgentId);
  const agents = useOfficeStore(s => s.agents);
  const tasks = useOfficeStore(s => s.tasks);
  const timeline = useOfficeStore(s => s.timeline);
  const session = useOfficeStore(s => s.session);
  const [, setTick] = useState(0);

  const agentTokens = useAgentTokens(selectedId);

  // Tick every second for time-in-status
  useEffect(() => {
    if (!selectedId) return;
    const interval = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, [selectedId]);

  if (!selectedId) {
    return (
      <div className="panel" style={{ flex: '0 0 auto' }}>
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
      <div className="panel" style={{ flex: '0 0 auto' }}>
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

  // Find last completed task
  const agentTasks = Object.values(tasks.tasks).filter(t => t.assigneeId === selectedId);
  const lastCompleted = agentTasks.find(t => t.status === 'done');

  // Handoff chain for current task
  const handoffChain = currentTask?.handoffHistory || [];

  // Recent events (last 10)
  const recentEvents = timeline
    .filter(e => eventInvolvesAgent(e, selectedId))
    .slice(-10);

  // Freshness: last workflow event involving this agent
  const lastWorkflowEvent = [...timeline]
    .reverse()
    .find(e => e.channel === 'workflow' && eventInvolvesAgent(e, selectedId));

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

          {/* Status with time-in-status + focus button */}
          <div className="agent-status-row">
            <span className={`status-badge ${agent.status}`}>{agent.status}</span>
            <span className="time-in-status">{formatDuration(agent.lastEventAt)}</span>
            {agent.kind === 'primary' && !isArchived && (
              <button
                className="focus-terminal-btn"
                title="Focus terminal (macOS)"
                onClick={(e) => {
                  e.stopPropagation();
                  fetch(`/api/focus/${agent.id}`, { method: 'POST' })
                    .then(r => r.json())
                    .then(d => { if (d.error) console.warn(`[focus] ${d.error}`); })
                    .catch(() => {});
                }}
              >
                ⌨
              </button>
            )}
          </div>

          {/* Hero: Active task */}
          {currentTask && (
            <div className="agent-hero-task">
              <div className="hero-task-label">ACTIVE TASK</div>
              <div className="hero-task-title">{currentTask.title}</div>
              {currentTask.status && (
                <span className="hero-task-status">{currentTask.status}</span>
              )}
            </div>
          )}

          {/* Handoff chain */}
          {handoffChain.length > 0 && (
            <div className="handoff-chain">
              <div className="handoff-chain-label">HANDOFF CHAIN</div>
              <div className="handoff-chain-avatars">
                {handoffChain.map((h, i) => (
                  <span key={i} className="handoff-step">
                    <span className={`mini-avatar ${getIdentityClass(h.from.includes('claude') ? 'claude' : h.from.includes('codex') ? 'codex' : 'gemini')}`}>
                      {h.from.charAt(0).toUpperCase()}
                    </span>
                    <span className="handoff-arrow">→</span>
                    <span className={`mini-avatar ${getIdentityClass(h.to.includes('claude') ? 'claude' : h.to.includes('codex') ? 'codex' : 'gemini')}`}>
                      {h.to.charAt(0).toUpperCase()}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="agent-fields">
            {agent.currentRole && (
              <>
                <span className="agent-field-label">Role</span>
                <span className="agent-field-value">{agent.currentRole}</span>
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

          {/* Last completed task */}
          {lastCompleted && !currentTask && (
            <div className="agent-last-task">
              <span className="agent-field-label">Last task</span>
              <span className="agent-field-value" style={{ color: 'var(--task-done)' }}>{lastCompleted.title}</span>
            </div>
          )}

          {/* Recent events */}
          {agentTokens && agentTokens.total > 0 && (
            <div className="agent-tokens">
              <div className="agent-recent-title">TOKENS</div>
              <div className="agent-token-row">
                <span className="agent-token-label">Input</span>
                <span className="agent-token-value">{formatTokenCount(agentTokens.input)}</span>
              </div>
              <div className="agent-token-row">
                <span className="agent-token-label">Output</span>
                <span className="agent-token-value">{formatTokenCount(agentTokens.output)}</span>
              </div>
              <div className="agent-token-row">
                <span className="agent-token-label">Est. cost</span>
                <span className="agent-token-value">
                  ${((agentTokens.input * 15 + agentTokens.output * 75) / 1_000_000).toFixed(2)}
                </span>
              </div>
            </div>
          )}

          {recentEvents.length > 0 && (
            <div className="agent-recent-events">
              <div className="agent-recent-title">RECENT</div>
              {recentEvents.map((e, i) => (
                <div key={i} className="agent-recent-item">
                  <span className="agent-recent-time">{formatRelativeTime(e.timestamp)}</span>
                  <span className="agent-recent-text">{getEventSummary(e)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Freshness indicator */}
          {lastWorkflowEvent && (
            <div className="agent-freshness">
              last workflow event {formatRelativeTime(lastWorkflowEvent.timestamp)}
            </div>
          )}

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
