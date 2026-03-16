import { useEffect, useRef, useCallback, useState } from 'react';
import { useOfficeStore } from '../store/state';
import type { CanonicalEvent } from '@shared/types';
import {
  EVENT_CATEGORIES,
  getEventAgentId,
  getEventIdentity,
  getEventSummary,
  eventInvolvesAgent,
  eventInvolvesTask,
} from '../utils/events';
import { formatTime } from '../utils/time';

type ChannelFilter = 'all' | 'activity' | 'workflow';
const FILTER_BUTTONS = ['agent', 'task', 'workflow', 'handoff', 'role'] as const;

export function EventLog() {
  const timeline = useOfficeStore(s => s.timeline);
  const eventTypeFilter = useOfficeStore(s => s.eventTypeFilter);
  const setEventTypeFilter = useOfficeStore(s => s.setEventTypeFilter);
  const selectedAgentId = useOfficeStore(s => s.selectedAgentId);
  const selectedTaskId = useOfficeStore(s => s.selectedTaskId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScroll = useRef(true);
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');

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
      setEventTypeFilter(new Set(types));
    } else {
      const hasAll = types.every(t => eventTypeFilter.has(t));
      const next = new Set(eventTypeFilter);
      if (hasAll) {
        types.forEach(t => next.delete(t));
        setEventTypeFilter(next.size > 0 ? next : null);
      } else {
        types.forEach(t => next.add(t));
        setEventTypeFilter(next);
      }
    }
  }, [eventTypeFilter, setEventTypeFilter]);

  // Apply filters: channel → category → selection (gray-out, don't hide)
  const filteredTimeline = timeline.filter(e => {
    // Channel filter
    if (channelFilter !== 'all' && e.channel !== channelFilter) return false;
    // Category filter
    if (eventTypeFilter && !eventTypeFilter.has(e.type)) return false;
    return true;
  });

  // Selection-aware relevance check (for gray-out)
  const isRelevant = (event: CanonicalEvent): boolean => {
    if (!selectedAgentId && !selectedTaskId) return true;
    if (selectedAgentId && eventInvolvesAgent(event, selectedAgentId)) return true;
    if (selectedTaskId && eventInvolvesTask(event, selectedTaskId)) return true;
    return false;
  };

  // Selection context label
  const selectionLabel = selectedAgentId
    ? selectedAgentId
    : selectedTaskId
      ? `task ${selectedTaskId}`
      : null;
  const selectionIdentity = selectedAgentId ? getEventIdentity(selectedAgentId) : null;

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
        <span className="filter-separator" />
        {(['all', 'workflow', 'activity'] as const).map(ch => (
          <button
            key={ch}
            className={`filter-btn channel-btn ${channelFilter === ch ? 'active' : ''}`}
            onClick={() => setChannelFilter(ch)}
          >
            {ch === 'all' ? 'all' : ch === 'workflow' ? 'wf' : 'act'}
          </button>
        ))}
      </div>
      {selectionLabel && (
        <div className={`filter-indicator ${selectionIdentity || ''}`}>
          Showing: {selectionLabel} events
          <button className="filter-clear" onClick={() => {
            useOfficeStore.getState().selectAgent(null);
            useOfficeStore.getState().selectTask(null);
          }}>✕</button>
        </div>
      )}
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
              const relevant = isRelevant(event);
              return (
                <div
                  key={event.eventId || i}
                  className={`event-item ${relevant ? '' : 'dimmed'}`}
                >
                  <span className="event-time">{formatTime(event.timestamp)}</span>
                  <div className={`event-dot ${identity}`} />
                  <div className="event-body">
                    <span className="event-type">{event.type}</span>
                    <div className="event-detail">{getEventSummary(event)}</div>
                  </div>
                  <button
                    className="event-inspect-btn"
                    title="View in transcript"
                    onClick={(e) => {
                      e.stopPropagation();
                      useOfficeStore.getState().openInspector(event.eventId);
                    }}
                  >
                    🔍
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
