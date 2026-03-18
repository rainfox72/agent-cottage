import { useState, useEffect } from 'react';
import { useOfficeStore } from '../store/state';
import type { AttentionItem, AttentionAction } from '@shared/attention';
import { SOURCE_CAPABILITIES } from '@shared/capabilities';
import { formatRelativeTime } from '../utils/time';

// ── Severity indicators ──
const SEVERITY_ICON: Record<AttentionItem['severity'], { symbol: string; color: string }> = {
  critical: { symbol: '\u25CF', color: '#f43f5e' },  // red filled circle
  warning:  { symbol: '\u25B2', color: '#f0b028' },   // amber triangle
  info:     { symbol: '\u25CF', color: '#38bdf8' },    // blue filled circle
};

function handleAction(action: AttentionAction) {
  const store = useOfficeStore.getState();
  switch (action.actionType) {
    case 'focus_terminal':
      fetch(`/api/focus/${action.targetId}`, { method: 'POST' }).catch(() => {});
      break;
    case 'open_transcript':
      store.openInspector(action.targetId);
      break;
    case 'select_task':
      store.selectTask(action.targetId);
      break;
    case 'select_workflow': {
      // Find the first agent in the workflow and select it
      const agents = store.agents?.active ?? {};
      const wfAgent = Object.values(agents).find(
        (a: { workflowId?: string }) => a.workflowId === action.targetId,
      );
      if (wfAgent && 'id' in wfAgent) {
        store.selectAgent((wfAgent as { id: string }).id);
      }
      break;
    }
    case 'archive_agent':
      fetch('/ingest/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'agent.archived',
          payload: { id: action.targetId, reason: 'Archived from attention queue' },
        }),
      }).catch(() => {});
      break;
  }
}

// ── Styles (inline, matching warm dark theme) ──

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
  },
  headerDot: (active: boolean) => ({
    width: '6px',
    height: '6px',
    borderRadius: '1px',
    flexShrink: 0,
    background: active ? '#f0b028' : 'var(--codex-primary)',
  }),
  badge: {
    marginLeft: 'auto',
    fontSize: '9px',
    padding: '1px 6px',
    borderRadius: '2px',
    background: 'rgba(244, 63, 94, 0.2)',
    color: '#f43f5e',
    fontFamily: 'var(--font-mono)',
  },
  list: {
    overflowY: 'auto' as const,
    maxHeight: '240px',
    padding: '4px',
  },
  allClear: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px',
    color: 'var(--text-muted)',
    fontSize: '11px',
  },
  allClearDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    background: 'var(--codex-primary)',
    boxShadow: '0 0 6px var(--codex-primary)',
  },
  item: (severity: AttentionItem['severity']) => ({
    display: 'flex',
    flexDirection: 'column' as const,
    padding: '6px 8px',
    marginBottom: '2px',
    background: severity === 'critical' ? 'rgba(244, 63, 94, 0.06)' : 'var(--bg-surface)',
    border: '1px solid var(--border-dim)',
    borderRadius: '2px',
    borderLeft: `3px solid ${SEVERITY_ICON[severity].color}`,
    fontSize: '11px',
    cursor: 'pointer',
    transition: 'border-color 0.15s',
  }),
  itemRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },
  severityIcon: (severity: AttentionItem['severity']) => ({
    color: SEVERITY_ICON[severity].color,
    fontSize: '8px',
    flexShrink: 0,
    width: '12px',
    textAlign: 'center' as const,
  }),
  summary: {
    flex: 1,
    color: 'var(--text-primary)',
    fontSize: '11px',
    whiteSpace: 'nowrap' as const,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  meta: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    flexShrink: 0,
  },
  timeAgo: {
    fontSize: '9px',
    color: 'var(--text-muted)',
    fontVariantNumeric: 'tabular-nums' as const,
  },
  inferred: {
    fontSize: '8px',
    padding: '1px 4px',
    borderRadius: '3px',
    background: 'rgba(240, 176, 40, 0.15)',
    color: '#f0b028',
    letterSpacing: '0.3px',
  },
  evidence: {
    padding: '4px 0 2px 18px',
    fontSize: '10px',
    color: 'var(--text-muted)',
    lineHeight: 1.4,
  },
  actions: {
    display: 'flex',
    gap: '4px',
    paddingTop: '4px',
    paddingLeft: '18px',
  },
  actionBtn: {
    fontFamily: 'var(--font-mono)',
    fontSize: '9px',
    letterSpacing: '0.5px',
    padding: '2px 8px',
    border: '1px solid var(--border-glow)',
    background: 'var(--bg-elevated)',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    textTransform: 'uppercase' as const,
    transition: 'all 0.15s',
    borderRadius: '2px',
  },
} as const;

function AttentionItemRow({ item }: { item: AttentionItem }) {
  const [expanded, setExpanded] = useState(false);
  const selectAgent = useOfficeStore(s => s.selectAgent);
  const selectTask = useOfficeStore(s => s.selectTask);
  const [, setTick] = useState(0);

  // Re-render periodically to update "time ago" display
  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 15000);
    return () => clearInterval(interval);
  }, []);

  const handleClick = () => {
    if (item.agentId) selectAgent(item.agentId);
    if (item.taskId) selectTask(item.taskId);
    setExpanded(prev => !prev);
  };

  const severity = SEVERITY_ICON[item.severity];

  return (
    <div style={styles.item(item.severity)} onClick={handleClick}>
      <div style={styles.itemRow}>
        <span style={styles.severityIcon(item.severity)}>{severity.symbol}</span>
        <span style={styles.summary}>{item.summary}</span>
        <div style={styles.meta}>
          <span style={styles.timeAgo}>{formatRelativeTime(item.firstSeenAt)}</span>
          {item.sourceConfidence === 'inferred' && (
            <span style={styles.inferred}>(estimated)</span>
          )}
        </div>
      </div>
      {expanded && (
        <>
          <div style={styles.evidence}>{item.evidence}</div>
          {item.actions.length > 0 && (
            <div style={styles.actions}>
              {item.actions
              .filter(action =>
                // Only show "Open Transcript" when transcript data is available (exact confidence)
                action.actionType !== 'open_transcript' || item.sourceConfidence === 'exact',
              )
              .map((action, i) => (
                <button
                  key={i}
                  style={styles.actionBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAction(action);
                  }}
                  onMouseOver={(e) => {
                    (e.target as HTMLElement).style.background = 'var(--bg-hover)';
                    (e.target as HTMLElement).style.color = 'var(--text-primary)';
                  }}
                  onMouseOut={(e) => {
                    (e.target as HTMLElement).style.background = 'var(--bg-elevated)';
                    (e.target as HTMLElement).style.color = 'var(--text-secondary)';
                  }}
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function AttentionQueue() {
  const attention = useOfficeStore(s => s.attention);

  if (attention.length === 0) {
    return (
      <div style={styles.container}>
        <div style={styles.header}>
          <div style={styles.headerDot(false)} />
          Attention
          <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>0</span>
        </div>
        <div style={styles.allClear}>
          <div style={styles.allClearDot} />
          <span>All clear</span>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div style={styles.headerDot(true)} />
        Attention
        <span style={styles.badge}>{attention.length}</span>
      </div>
      <div style={styles.list}>
        {attention.map(item => (
          <AttentionItemRow key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}

/** Get current attention count (for TopBar badge) */
export function useAttentionCount(): number {
  return useOfficeStore(s => s.attention.length);
}
