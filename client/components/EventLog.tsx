import { useEffect, useRef, useCallback } from 'react';
import { useOfficeStore } from '../store/state';
import type { CanonicalEvent } from '@shared/types';

const EVENT_CATEGORIES: Record<string, string[]> = {
  agent: ['agent.spawned', 'agent.status_changed', 'agent.archived'],
  task: ['task.created', 'task.assigned', 'task.status_changed', 'task.reassigned', 'task.completed'],
  workflow: ['workflow.started', 'workflow.status_changed', 'workflow.completed'],
  handoff: ['handoff.initiated', 'handoff.accepted'],
  role: ['role.assigned', 'role.unassigned'],
};

function getEventCategory(type: string): string {
  for (const [cat, types] of Object.entries(EVENT_CATEGORIES)) {
    if (types.includes(type)) return cat;
  }
  return 'other';
}

function getEventAgentId(event: CanonicalEvent): string | null {
  const p = event.payload as Record<string, unknown>;
  return (p.id as string) || (p.agentId as string) || (p.fromAgentId as string) || null;
}

function getEventIdentity(agentId: string | null): string {
  if (!agentId) return 'system';
  if (agentId.startsWith('claude') || agentId === 'claude') return 'claude';
  if (agentId.startsWith('codex') || agentId === 'codex') return 'codex';
  if (agentId.startsWith('gemini') || agentId === 'gemini') return 'gemini';
  return 'claude';
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getEventSummary(event: CanonicalEvent): string {
  const p = event.payload as Record<string, unknown>;
  switch (event.type) {
    case 'agent.spawned': return `${p.name} spawned${p.parentId ? ` (sub of ${p.parentId})` : ''}`;
    case 'agent.status_changed': return `${p.id} → ${p.status}${p.displayActivity ? `: ${p.displayActivity}` : ''}`;
    case 'agent.archived': return `${p.id} archived: ${p.reason}`;
    case 'role.assigned': return `${p.agentId} assigned role: ${p.role}`;
    case 'role.unassigned': return `${p.agentId} unassigned from ${p.previousRole}`;
    case 'task.created': return `Task "${p.title}" created`;
    case 'task.assigned': return `Task ${p.taskId} → ${p.agentId}`;
    case 'task.status_changed': return `Task ${p.taskId} → ${p.status}`;
    case 'task.reassigned': return `Task ${p.taskId}: ${p.fromAgentId} → ${p.toAgentId}`;
    case 'task.completed': return `Task ${p.taskId} completed by ${p.agentId}`;
    case 'workflow.started': return `Workflow "${p.name}" started`;
    case 'workflow.completed': return `Workflow ${p.id} completed`;
    case 'workflow.status_changed': return `Workflow ${p.id} → ${p.status}`;
    case 'handoff.initiated': return `Handoff: ${p.fromAgentId} → ${p.toAgentId} (${p.reason})`;
    case 'handoff.accepted': return `Handoff accepted: ${p.fromAgentId} → ${p.toAgentId}`;
    default: return event.type;
  }
}

const FILTER_BUTTONS = ['agent', 'task', 'workflow', 'handoff', 'role'] as const;

export function EventLog() {
  const timeline = useOfficeStore(s => s.timeline);
  const eventTypeFilter = useOfficeStore(s => s.eventTypeFilter);
  const setEventTypeFilter = useOfficeStore(s => s.setEventTypeFilter);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScroll = useRef(true);

  useEffect(() => {
    if (shouldAutoScroll.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [timeline.length]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    shouldAutoScroll.current = scrollHeight - scrollTop - clientHeight < 40;
  };

  const toggleFilter = useCallback((category: string) => {
    const types = EVENT_CATEGORIES[category] || [];
    if (!eventTypeFilter) {
      // No filter → enable only this category
      setEventTypeFilter(new Set(types));
    } else {
      const hasAll = types.every(t => eventTypeFilter.has(t));
      const next = new Set(eventTypeFilter);
      if (hasAll) {
        // Remove this category
        types.forEach(t => next.delete(t));
        setEventTypeFilter(next.size > 0 ? next : null);
      } else {
        // Add this category
        types.forEach(t => next.add(t));
        setEventTypeFilter(next);
      }
    }
  }, [eventTypeFilter, setEventTypeFilter]);

  const filteredTimeline = eventTypeFilter
    ? timeline.filter(e => eventTypeFilter.has(e.type))
    : timeline;

  return (
    <div className="panel" style={{ flex: '1 1 0', minHeight: 0 }}>
      <div className="panel-header">
        <div className="dot" style={{ background: 'var(--text-secondary)' }} />
        Event Log
        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>{filteredTimeline.length}</span>
      </div>
      <div className="event-filters">
        {FILTER_BUTTONS.map(cat => {
          const types = EVENT_CATEGORIES[cat] || [];
          const isActive = !eventTypeFilter || types.every(t => eventTypeFilter.has(t));
          return (
            <button
              key={cat}
              className={`filter-btn ${isActive ? 'active' : ''}`}
              onClick={() => toggleFilter(cat)}
            >
              {cat}
            </button>
          );
        })}
      </div>
      <div className="panel-body" ref={scrollRef} onScroll={handleScroll}>
        {filteredTimeline.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">~</div>
            Waiting for events...
          </div>
        ) : (
          <div className="event-list">
            {filteredTimeline.map((event, i) => {
              const agentId = getEventAgentId(event);
              const identity = getEventIdentity(agentId);
              return (
                <div key={event.eventId || i} className="event-item">
                  <span className="event-time">{formatTime(event.timestamp)}</span>
                  <div className={`event-dot ${identity}`} />
                  <div className="event-body">
                    <span className="event-type">{event.type}</span>
                    <div className="event-detail">{getEventSummary(event)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
