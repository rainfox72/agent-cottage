import { useState, useEffect } from 'react';
import { useOfficeStore } from '../store/state';
import { formatDuration, formatRelativeTime } from '../utils/time';
import { useAttentionCount } from './AttentionQueue';

interface TokenTotals { input: number; output: number; total: number }
interface TokenScanResult {
  byAgent: Record<string, TokenTotals>;
  sessionTotal: TokenTotals;
  windows: { '5h': TokenTotals; '24h': TokenTotals; '7d': TokenTotals };
  hourlyRate: number[];
}

type TokenWindow = 'session' | '5h' | '24h' | '7d';

function formatTokens(total: number): string {
  if (total === 0) return '—';
  if (total >= 1_000_000_000) return `${(total / 1_000_000_000).toFixed(1)}B`;
  if (total >= 1_000_000) return `${(total / 1_000_000).toFixed(1)}M`;
  if (total >= 1_000) return `${(total / 1_000).toFixed(1)}K`;
  return total.toString();
}

function useTokenState(): TokenScanResult | null {
  const [tokens, setTokens] = useState<TokenScanResult | null>(null);

  useEffect(() => {
    const poll = () => {
      fetch('/api/tokens')
        .then(r => r.json())
        .then(setTokens)
        .catch(() => {});
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => clearInterval(id);
  }, []);

  return tokens;
}

function getModeBadge(mode: 'live' | 'demo' | 'idle') {
  switch (mode) {
    case 'live': return { symbol: '●', label: 'Live', className: 'mode-live' };
    case 'demo': return { symbol: '▶', label: 'Demo', className: 'mode-demo' };
    case 'idle': return { symbol: '○', label: 'Idle', className: 'mode-idle' };
  }
}

export function TopBar() {
  const agents = useOfficeStore(s => s.agents);
  const workflows = useOfficeStore(s => s.workflows);
  const session = useOfficeStore(s => s.session);
  const connected = useOfficeStore(s => s.connected);

  const activeAgents = Object.values(agents.active);
  const subCount = activeAgents.filter(a => a.kind === 'sub').length;

  const activeWorkflow = Object.values(workflows.workflows).find(w => w.status === 'active');
  const workflowName = activeWorkflow?.name
    || Object.values(workflows.workflows).find(w => w.status === 'completed')?.name
    || 'No workflow';

  const attentionCount = useAttentionCount();
  const tokenState = useTokenState();
  const [tokenWindow, setTokenWindow] = useState<TokenWindow>('5h');

  const mode = session.mode;
  const badge = getModeBadge(mode);
  const isLive = mode === 'live';
  const isDemoDisabled = isLive;

  const simFetch = (path: string, opts?: RequestInit) => {
    fetch(path, { method: 'POST', ...opts }).catch(() => {});
  };

  const handleStart = () => simFetch('/api/simulate/start', { headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const handlePause = () => simFetch('/api/simulate/pause');
  const handleResume = () => simFetch('/api/simulate/resume');
  const handleReset = () => simFetch('/api/simulate/reset');
  const handleStep = () => simFetch('/api/simulate/step');

  // Session context info
  const lastEvent = Math.max(session.lastActivityEventAt ?? 0, session.lastWorkflowEventAt ?? 0) || null;
  const sessionDuration = session.startedAt ? formatDuration(session.startedAt) : null;
  const lastEventStr = lastEvent ? formatRelativeTime(lastEvent) : null;

  // Agent identity chips
  const agentChips = activeAgents
    .filter(a => a.kind === 'primary')
    .map(a => ({ id: a.id, identity: a.identity }));

  return (
    <div className="top-bar">
      <div className="top-bar-left">
        <span className="top-bar-title">AGENT COTTAGE</span>
        <div className={`mode-badge ${badge.className}`}>
          <span className="mode-symbol">{badge.symbol}</span>
          <span className="mode-label">{badge.label}</span>
        </div>
        <div className="top-bar-stats">
          {agentChips.map(a => (
            <span key={a.id} className={`agent-chip ${a.identity}`}>
              {a.identity.charAt(0).toUpperCase()}
            </span>
          ))}
          {subCount > 0 && (
            <span className="stat-text">+{subCount} sub</span>
          )}
          {attentionCount > 0 && (
            <span className="attention-badge" title="Items need attention">⚠ {attentionCount}</span>
          )}
          <span className="stat-separator" />
          <span className="stat-text">{workflowName}</span>
          {sessionDuration && mode === 'live' && (
            <>
              <span className="stat-separator" />
              <span className="stat-text stat-dim">{sessionDuration}</span>
            </>
          )}
          {tokenState && (() => {
            const winTokens = tokenWindow === 'session'
              ? tokenState.sessionTotal
              : tokenState.windows?.[tokenWindow];
            const label = tokenWindow === 'session' ? 'all' : tokenWindow;
            const formatted = formatTokens(winTokens?.total ?? 0);
            if (formatted === '—') return null;
            return (
              <>
                <span className="stat-separator" />
                <span
                  className="stat-text stat-dim token-badge"
                  title={`Tokens used (${label}). Click to cycle window.`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    const order: TokenWindow[] = ['5h', '24h', '7d', 'session'];
                    const idx = order.indexOf(tokenWindow);
                    setTokenWindow(order[(idx + 1) % order.length]);
                  }}
                >
                  {formatted} tok · {label}
                </span>
              </>
            );
          })()}
          {lastEventStr && mode !== 'idle' && (
            <>
              <span className="stat-separator" />
              <span className="stat-text stat-dim">last: {lastEventStr}</span>
            </>
          )}
        </div>
      </div>
      <div className="top-bar-right">
        {isDemoDisabled ? (
          <span className="demo-unavailable">Demo unavailable during live session</span>
        ) : (
          <>
            <button className="sim-btn primary" onClick={handleStart}>Start Demo</button>
            <button className="sim-btn" onClick={handlePause}>Pause</button>
            <button className="sim-btn" onClick={handleResume}>Resume</button>
            <button className="sim-btn" onClick={handleStep}>Step</button>
            <button className="sim-btn danger" onClick={handleReset}>Reset</button>
          </>
        )}
        <button className="sim-btn" onClick={() => {
          window.open('/?view=compact', 'agent-cottage-compact',
            'width=320,height=180,toolbar=no,menubar=no,resizable=yes');
        }} title="Open compact companion view">Mini</button>
        <div className={`connection-dot ${connected ? 'connected' : 'disconnected'}`}
          title={connected ? 'Connected' : 'Disconnected'} />
      </div>
    </div>
  );
}
