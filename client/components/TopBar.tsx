import { useOfficeStore } from '../store/state';

function getModeBadge(mode: 'live' | 'demo' | 'idle') {
  switch (mode) {
    case 'live': return { symbol: '●', label: 'Live', className: 'mode-live' };
    case 'demo': return { symbol: '▶', label: 'Demo', className: 'mode-demo' };
    case 'idle': return { symbol: '○', label: 'Idle', className: 'mode-idle' };
  }
}

function formatDuration(startMs: number | null): string {
  if (!startMs) return '';
  const elapsed = Math.floor((Date.now() - startMs) / 1000);
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatLastEvent(timestamp: number | null): string {
  if (!timestamp) return '';
  const ago = Math.floor((Date.now() - timestamp) / 1000);
  if (ago < 5) return 'just now';
  if (ago < 60) return `${ago}s ago`;
  const m = Math.floor(ago / 60);
  return `${m}m ago`;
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
  const lastEvent = session.lastActivityEventAt || session.lastWorkflowEventAt;
  const sessionDuration = session.startedAt ? formatDuration(session.startedAt) : null;
  const lastEventStr = lastEvent ? formatLastEvent(lastEvent) : null;

  // Agent identity chips
  const agentChips = activeAgents
    .filter(a => a.kind === 'primary')
    .map(a => ({ id: a.id, identity: a.identity }));

  return (
    <div className="top-bar">
      <div className="top-bar-left">
        <span className="top-bar-title">AGENT OFFICE</span>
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
          <span className="stat-separator" />
          <span className="stat-text">{workflowName}</span>
          {sessionDuration && mode === 'live' && (
            <>
              <span className="stat-separator" />
              <span className="stat-text stat-dim">{sessionDuration}</span>
            </>
          )}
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
        <div className={`connection-dot ${connected ? 'connected' : 'disconnected'}`}
          title={connected ? 'Connected' : 'Disconnected'} />
      </div>
    </div>
  );
}
