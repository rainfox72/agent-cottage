// Compact Companion — 300×160 mini-view for ambient monitoring
// Glanceable-only: agent dots, attention count, token rate, workflow ticker
// NOT for deep inspection or workflow manipulation

import { useEffect } from 'react';
import { useOfficeStore } from '../store/state';
import { connectWebSocket, disconnectWebSocket } from '../store/connection';
import { useAttentionCount } from './AttentionQueue';

const IDENTITY_COLORS: Record<string, string> = {
  claude: '#b070d0',
  codex: '#34d399',
  gemini: '#f0b028',
};

function getModeDot(mode: 'live' | 'demo' | 'idle'): { color: string; label: string } {
  switch (mode) {
    case 'live': return { color: '#34d399', label: 'Live' };
    case 'demo': return { color: '#f0b028', label: 'Demo' };
    case 'idle': return { color: '#605848', label: 'Idle' };
  }
}

export function CompactCompanion() {
  const agents = useOfficeStore(s => s.agents);
  const session = useOfficeStore(s => s.session);
  const connected = useOfficeStore(s => s.connected);
  const timeline = useOfficeStore(s => s.timeline);
  const attentionCount = useAttentionCount();

  useEffect(() => {
    connectWebSocket();
    return () => disconnectWebSocket();
  }, []);

  const activeAgents = Object.values(agents.active).filter(a => a.kind === 'primary');
  const mode = getModeDot(session.mode);

  // Latest workflow event for ticker
  const latestWorkflow = [...timeline]
    .reverse()
    .find(e => e.channel === 'workflow');
  const tickerText = latestWorkflow
    ? `${new Date(latestWorkflow.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${latestWorkflow.type}`
    : 'No workflow events';

  return (
    <div className="compact-container">
      {/* Top bar */}
      <div className="compact-header">
        <span className="compact-mode" style={{ color: mode.color }}>● {mode.label}</span>
        {attentionCount > 0 && (
          <span className="compact-attention">⚠ {attentionCount}</span>
        )}
        {!connected && <span className="compact-disconnected">○</span>}
      </div>

      {/* Agent dots */}
      <div className="compact-map">
        {activeAgents.map((agent, i) => {
          const color = IDENTITY_COLORS[agent.identity] ?? '#888';
          const isWorking = ['typing', 'reading', 'waiting'].includes(agent.status);
          return (
            <div
              key={agent.id}
              className={`compact-dot ${isWorking ? 'compact-dot-active' : ''}`}
              style={{
                backgroundColor: color,
                boxShadow: isWorking ? `0 0 8px ${color}` : 'none',
                left: `${30 + i * 80}px`,
                top: '50px',
              }}
              title={`${agent.name}: ${agent.displayActivity ?? agent.status}`}
            />
          );
        })}
        {activeAgents.length === 0 && (
          <div className="compact-empty">No agents</div>
        )}
      </div>

      {/* Ticker */}
      <div className="compact-ticker">{tickerText}</div>

      {/* Double-click to open full view */}
      <div
        className="compact-expand-hint"
        onDoubleClick={() => window.open('/', '_blank')}
        title="Double-click to open full view"
      />
    </div>
  );
}
