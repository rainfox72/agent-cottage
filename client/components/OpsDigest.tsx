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

    // 1. Completed tasks (count + names) — tasks where completedAt is within window
    const completedTasks = Object.values(tasks.tasks).filter(
      t => t.completedAt && t.completedAt >= cutoff
    );
    const completedNames = completedTasks.map(t => t.title).slice(0, 3);

    // 2. New blockers — agents that became blocked within window
    //    Check timeline for agent.status_changed to blocked
    const newBlockerIds = new Set(
      timeline
        .filter(e =>
          e.type === 'agent.status_changed' &&
          e.timestamp >= cutoff &&
          (e.payload as { status?: string }).status === 'blocked'
        )
        .map(e => (e.payload as { id?: string }).id)
        .filter((id): id is string => !!id)
    );
    const newBlockerNames = [...newBlockerIds]
      .map(id => agents.active[id]?.name ?? id)
      .slice(0, 3);

    // 3. Cost delta by agent — not available without token polling
    // Placeholder: show "---" in the bullet

    // 4. Handoffs initiated/accepted
    const handoffsInitiated = timeline.filter(
      e => e.type === 'handoff.initiated' && e.timestamp >= cutoff
    ).length;
    const handoffsAccepted = timeline.filter(
      e => e.type === 'handoff.accepted' && e.timestamp >= cutoff
    ).length;

    return {
      completedCount: completedTasks.length,
      completedNames,
      newBlockerCount: newBlockerIds.size,
      newBlockerNames,
      handoffsInitiated,
      handoffsAccepted,
    };
  }, [timeline, tasks, agents, window]);

  // Build spec-aligned bullet points (max 8)
  type Bullet = { label: string; value: string; color: string };
  const bullets: Bullet[] = [];

  // 1. Completed tasks
  const completedLabel = digest.completedCount > 0
    ? `${digest.completedCount} completed: ${digest.completedNames.join(', ')}${digest.completedCount > 3 ? '...' : ''}`
    : '0 tasks completed';
  bullets.push({ label: completedLabel, value: '', color: 'var(--codex-primary)' });

  // 2. New blockers
  if (digest.newBlockerCount > 0) {
    bullets.push({
      label: `${digest.newBlockerCount} new blocker${digest.newBlockerCount > 1 ? 's' : ''}: ${digest.newBlockerNames.join(', ')}`,
      value: '',
      color: 'var(--status-blocked)',
    });
  } else {
    bullets.push({ label: 'No new blockers', value: '', color: 'var(--codex-primary)' });
  }

  // 3. Cost delta (unavailable without token polling)
  bullets.push({ label: 'Cost delta by agent', value: '\u2014', color: 'var(--text-muted)' });

  // 4. Handoffs
  bullets.push({
    label: `Handoffs: ${digest.handoffsInitiated} initiated, ${digest.handoffsAccepted} accepted`,
    value: '',
    color: 'var(--gemini-primary)',
  });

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
                    {b.label}{b.value ? <>{' '}<span style={styles.bulletValue}>{b.value}</span></> : null}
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
