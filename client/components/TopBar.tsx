import { useOfficeStore } from '../store/state';

export function TopBar() {
  const agents = useOfficeStore(s => s.agents);
  const workflows = useOfficeStore(s => s.workflows);
  const connected = useOfficeStore(s => s.connected);

  const activeAgents = Object.values(agents.active);
  const primaryCount = activeAgents.filter(a => a.kind === 'primary').length;
  const subCount = activeAgents.filter(a => a.kind === 'sub').length;

  const activeWorkflow = Object.values(workflows.workflows).find(w => w.status === 'active');
  const workflowName = activeWorkflow?.name
    || Object.values(workflows.workflows).find(w => w.status === 'completed')?.name
    || 'No workflow';

  const simFetch = (path: string, opts?: RequestInit) => {
    fetch(path, { method: 'POST', ...opts }).catch(() => {
      // Silently ignore — connection dot already shows WS status
    });
  };

  const handleStart = () => simFetch('/api/simulate/start', { headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const handlePause = () => simFetch('/api/simulate/pause');
  const handleResume = () => simFetch('/api/simulate/resume');
  const handleReset = () => simFetch('/api/simulate/reset');
  const handleStep = () => simFetch('/api/simulate/step');

  return (
    <div className="top-bar">
      <div className="top-bar-left">
        <span className="top-bar-title">AGENT OFFICE</span>
        <div className="top-bar-stats">
          <div className="stat">
            <div className="stat-dot" style={{ background: 'var(--claude-primary)' }} />
            <span className="stat-value">{primaryCount}</span>
            <span>agents</span>
          </div>
          <div className="stat">
            <div className="stat-dot" style={{ background: 'var(--text-muted)' }} />
            <span className="stat-value">{subCount}</span>
            <span>sub</span>
          </div>
          <div className="stat" style={{ borderLeft: '1px solid var(--border-dim)', paddingLeft: 'var(--gap-lg)' }}>
            <span style={{ color: 'var(--text-muted)' }}>wf:</span>
            <span className="stat-value">{workflowName}</span>
          </div>
        </div>
      </div>
      <div className="top-bar-right">
        <button className="sim-btn primary" onClick={handleStart}>Start Demo</button>
        <button className="sim-btn" onClick={handlePause}>Pause</button>
        <button className="sim-btn" onClick={handleResume}>Resume</button>
        <button className="sim-btn" onClick={handleStep}>Step</button>
        <button className="sim-btn danger" onClick={handleReset}>Reset</button>
        <div className={`connection-dot ${connected ? 'connected' : 'disconnected'}`}
          title={connected ? 'Connected' : 'Disconnected'} />
      </div>
    </div>
  );
}
