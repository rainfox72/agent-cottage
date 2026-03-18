import { useState, useEffect, useMemo } from 'react';
import { useOfficeStore } from '../store/state';

type TimeWindow = '5m' | '15m' | 'session';

const WINDOW_MS: Record<TimeWindow, number | null> = {
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  session: null,
};

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column' as const,
    borderBottom: '1px solid var(--border-dim)',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 12px',
    background: 'var(--bg-surface)',
    borderBottom: '1px solid var(--border-dim)',
    fontFamily: 'var(--font-pixel)',
    fontSize: '8px',
    letterSpacing: '1px',
    textTransform: 'uppercase' as const,
    color: 'var(--text-secondary)',
    flexShrink: 0,
    cursor: 'pointer',
    userSelect: 'none' as const,
  },
  headerDot: {
    width: '6px',
    height: '6px',
    borderRadius: '1px',
    flexShrink: 0,
    background: 'var(--text-muted)',
  },
  toggleArrow: (collapsed: boolean) => ({
    marginLeft: 'auto',
    fontSize: '10px',
    color: 'var(--text-muted)',
    transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
    transition: 'transform 0.15s',
  }),
  windowBar: {
    display: 'flex',
    gap: '2px',
    padding: '4px 8px',
    background: 'var(--bg-panel)',
    borderBottom: '1px solid var(--border-dim)',
    flexShrink: 0,
  },
  windowBtn: (active: boolean) => ({
    fontFamily: 'var(--font-mono)',
    fontSize: '9px',
    letterSpacing: '0.5px',
    padding: '2px 8px',
    border: `1px solid ${active ? 'var(--claude-dim)' : 'var(--border-dim)'}`,
    background: active ? 'var(--bg-surface)' : 'transparent',
    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
    cursor: 'pointer',
    textTransform: 'uppercase' as const,
    transition: 'all 0.15s',
  }),
  body: {
    padding: '8px 12px',
    fontSize: '11px',
    lineHeight: 1.6,
  },
  bullet: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '6px',
    padding: '1px 0',
  },
  bulletDot: (color: string) => ({
    width: '4px',
    height: '4px',
    borderRadius: '1px',
    background: color,
    flexShrink: 0,
    marginTop: '6px',
  }),
  bulletText: {
    color: 'var(--text-secondary)',
    fontSize: '11px',
  },
  bulletValue: {
    color: 'var(--text-primary)',
    fontWeight: 600 as const,
  },
  emptyText: {
    color: 'var(--text-muted)',
    fontSize: '10px',
    fontStyle: 'italic' as const,
    padding: '8px 0',
  },
};

export function OpsDigest() {
  const [collapsed, setCollapsed] = useState(true);
  const [window, setWindow] = useState<TimeWindow>('5m');
  const [, setTick] = useState(0);

  const timeline = useOfficeStore(s => s.timeline);
  const tasks = useOfficeStore(s => s.tasks);
  const agents = useOfficeStore(s => s.agents);

  // Refresh every 10s so counts stay current
  useEffect(() => {
    if (collapsed) return;
    const interval = setInterval(() => setTick(t => t + 1), 10000);
    return () => clearInterval(interval);
  }, [collapsed]);

  const digest = useMemo(() => {
    const now = Date.now();
    const windowMs = WINDOW_MS[window];
    const cutoff = windowMs ? now - windowMs : 0;

    // Completed tasks within window
    const completedTasks = Object.values(tasks.tasks).filter(
      t => t.completedAt && t.completedAt >= cutoff
    );

    // Active blockers
    const blockedAgents = Object.values(agents.active).filter(
      a => a.status === 'blocked'
    );

    // Handoff events within window
    const handoffEvents = timeline.filter(
      e => (e.type === 'handoff.initiated' || e.type === 'handoff.accepted')
        && e.timestamp >= cutoff
    );

    // Active agents count
    const activeAgents = Object.values(agents.active).filter(
      a => a.status !== 'idle'
    );

    // Tasks in progress
    const inProgressTasks = Object.values(tasks.tasks).filter(
      t => t.status === 'in_progress'
    );

    // Total events in window
    const windowEvents = timeline.filter(e => e.timestamp >= cutoff);

    // Spawns in window
    const spawnEvents = timeline.filter(
      e => e.type === 'agent.spawned' && e.timestamp >= cutoff
    );

    // Archives in window
    const archiveEvents = timeline.filter(
      e => e.type === 'agent.archived' && e.timestamp >= cutoff
    );

    return {
      completedTasks: completedTasks.length,
      blockedAgents: blockedAgents.length,
      handoffs: handoffEvents.length,
      activeAgents: activeAgents.length,
      inProgressTasks: inProgressTasks.length,
      totalEvents: windowEvents.length,
      spawns: spawnEvents.length,
      archives: archiveEvents.length,
    };
  }, [timeline, tasks, agents, window]);

  // Build bullet points (max 8)
  const bullets: Array<{ label: string; value: number; color: string }> = [];

  if (digest.completedTasks > 0) {
    bullets.push({ label: 'Tasks completed', value: digest.completedTasks, color: 'var(--codex-primary)' });
  }
  if (digest.inProgressTasks > 0) {
    bullets.push({ label: 'Tasks in progress', value: digest.inProgressTasks, color: 'var(--task-in-progress)' });
  }
  if (digest.blockedAgents > 0) {
    bullets.push({ label: 'Active blockers', value: digest.blockedAgents, color: 'var(--status-blocked)' });
  }
  if (digest.handoffs > 0) {
    bullets.push({ label: 'Handoffs', value: digest.handoffs, color: 'var(--gemini-primary)' });
  }
  if (digest.activeAgents > 0) {
    bullets.push({ label: 'Active agents', value: digest.activeAgents, color: 'var(--claude-primary)' });
  }
  if (digest.spawns > 0) {
    bullets.push({ label: 'Agents spawned', value: digest.spawns, color: 'var(--codex-primary)' });
  }
  if (digest.archives > 0) {
    bullets.push({ label: 'Agents archived', value: digest.archives, color: 'var(--text-muted)' });
  }
  if (digest.totalEvents > 0) {
    bullets.push({ label: 'Total events', value: digest.totalEvents, color: 'var(--text-secondary)' });
  }

  const displayBullets = bullets.slice(0, 8);

  return (
    <div style={styles.container}>
      <div style={styles.header} onClick={() => setCollapsed(c => !c)}>
        <div style={styles.headerDot} />
        Digest
        <span style={styles.toggleArrow(collapsed)}>{'\u25BC'}</span>
      </div>
      {!collapsed && (
        <>
          <div style={styles.windowBar}>
            {(['5m', '15m', 'session'] as const).map(w => (
              <button
                key={w}
                style={styles.windowBtn(window === w)}
                onClick={() => setWindow(w)}
              >
                {w}
              </button>
            ))}
          </div>
          <div style={styles.body}>
            {displayBullets.length === 0 ? (
              <div style={styles.emptyText}>No activity in this window</div>
            ) : (
              displayBullets.map((b, i) => (
                <div key={i} style={styles.bullet}>
                  <div style={styles.bulletDot(b.color)} />
                  <span style={styles.bulletText}>
                    <span style={styles.bulletValue}>{b.value}</span> {b.label}
                  </span>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
