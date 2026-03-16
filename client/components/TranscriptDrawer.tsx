import { useEffect, useState, useRef, useCallback } from 'react';
import { useOfficeStore } from '../store/state';
import { TranscriptTurn } from './TranscriptTurn';
import { TranscriptSearch } from './TranscriptSearch';

interface TranscriptEntry {
  id: string;
  type: 'user' | 'assistant' | 'tool_use' | 'tool_result' | 'progress';
  timestamp: number;
  content: string;
  toolName?: string;
  tokenUsage?: { input: number; output: number };
  model?: string;
  lineNumber: number;
}

interface SearchResult {
  entries: TranscriptEntry[];
  total: number;
  cursor?: string;
}

interface EventContext {
  entries: TranscriptEntry[];
  link: { eventId: string; entryId: string; confidence: 'exact' | 'likely' | 'nearby' } | null;
}

export function TranscriptDrawer() {
  const inspectorOpen = useOfficeStore(s => s.inspectorOpen);
  const inspectorEventId = useOfficeStore(s => s.inspectorEventId);
  const closeInspector = useOfficeStore(s => s.closeInspector);

  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [cursor, setCursor] = useState<string | undefined>();
  const [searchMode, setSearchMode] = useState(false);
  const [lastSearchQuery, setLastSearchQuery] = useState('');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [linkConfidence, setLinkConfidence] = useState<'exact' | 'likely' | 'nearby' | null>(null);
  const [fullContents, setFullContents] = useState<Record<number, string>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  // Fetch transcript entries
  const fetchEntries = useCallback(async (cursorParam?: string) => {
    try {
      const url = cursorParam
        ? `/api/inspector/transcript?limit=30&cursor=${cursorParam}`
        : '/api/inspector/transcript?limit=30';
      const res = await fetch(url);
      const data: SearchResult = await res.json();
      if (cursorParam) {
        setEntries(prev => [...prev, ...data.entries]);
      } else {
        setEntries(data.entries);
      }
      setTotal(data.total);
      setCursor(data.cursor);
    } catch { /* ignore */ }
  }, []);

  // Search
  const handleSearch = useCallback(async (query: string) => {
    if (!query.trim()) {
      setSearchMode(false);
      fetchEntries();
      return;
    }
    setSearchMode(true);
    setLastSearchQuery(query);
    try {
      const res = await fetch(`/api/inspector/search?q=${encodeURIComponent(query)}&limit=30`);
      const data: SearchResult = await res.json();
      setEntries(data.entries);
      setTotal(data.total);
      setCursor(data.cursor);
    } catch { /* ignore */ }
  }, [fetchEntries]);

  // Fetch full content for expansion
  const handleRequestFull = useCallback(async (lineNumber: number) => {
    if (fullContents[lineNumber]) return;
    try {
      const res = await fetch(`/api/inspector/entry/${lineNumber}`);
      const data = await res.json();
      setFullContents(prev => ({ ...prev, [lineNumber]: data.fullContent }));
    } catch { /* ignore */ }
  }, [fullContents]);

  // Load on open
  useEffect(() => {
    if (inspectorOpen) {
      fetchEntries();
    }
  }, [inspectorOpen, fetchEntries]);

  // Handle event context linking
  useEffect(() => {
    if (!inspectorOpen || !inspectorEventId) return;

    (async () => {
      try {
        const res = await fetch(`/api/inspector/event/${inspectorEventId}/context`);
        const data: EventContext = await res.json();
        if (data.link) {
          // Replace entries with context entries so the linked turn is visible
          if (data.entries.length > 0) {
            setEntries(data.entries);
            setTotal(data.entries.length);
            setCursor(undefined);
            setSearchMode(false);
          }
          setHighlightedId(data.link.entryId);
          setLinkConfidence(data.link.confidence);
          // Scroll to highlighted entry after render
          setTimeout(() => {
            const el = document.getElementById(`turn-${data.link!.entryId}`);
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 300);
          // Clear highlight after 3s
          setTimeout(() => setHighlightedId(null), 3000);
        } else {
          // No link found — show message
          setEntries([]);
          setTotal(0);
        }
      } catch { /* ignore */ }
    })();
  }, [inspectorOpen, inspectorEventId]);

  if (!inspectorOpen) return null;

  return (
    <div className="inspector-drawer">
      <div className="inspector-header">
        <span className="inspector-title">Transcript Inspector</span>
        <span className="inspector-count">{total} entries</span>
        <button className="inspector-close" onClick={closeInspector}>×</button>
      </div>

      <TranscriptSearch
        onSearch={handleSearch}
        resultCount={entries.length}
        total={total}
      />

      <div className="inspector-entries" ref={scrollRef}>
        {entries.length === 0 ? (
          <div className="inspector-empty">
            {total === 0 ? 'Transcript not available for this session.' : 'No matches found.'}
          </div>
        ) : (
          entries.map(entry => (
            <div key={entry.id} id={`turn-${entry.id}`}>
              <TranscriptTurn
                entry={entry}
                highlighted={entry.id === highlightedId}
                confidence={entry.id === highlightedId ? linkConfidence ?? undefined : undefined}
                fullContent={fullContents[entry.lineNumber] ?? null}
                onRequestFull={handleRequestFull}
              />
            </div>
          ))
        )}
        {cursor && (
          <button className="inspector-load-more" onClick={() => {
            if (searchMode && lastSearchQuery) {
              // Continue search pagination
              fetch(`/api/inspector/search?q=${encodeURIComponent(lastSearchQuery)}&limit=30&cursor=${cursor}`)
                .then(r => r.json())
                .then((data: SearchResult) => {
                  setEntries(prev => [...prev, ...data.entries]);
                  setTotal(data.total);
                  setCursor(data.cursor);
                })
                .catch(() => {});
            } else {
              fetchEntries(cursor);
            }
          }}>
            Load more...
          </button>
        )}
      </div>
    </div>
  );
}
