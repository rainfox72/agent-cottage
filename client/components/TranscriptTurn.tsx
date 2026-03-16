import { useState } from 'react';

// Inline type to avoid client→server import boundary violation
type LinkConfidence = 'exact' | 'likely' | 'nearby';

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

interface Props {
  entry: TranscriptEntry;
  highlighted?: boolean;
  confidence?: LinkConfidence;
  fullContent?: string | null;
  onRequestFull?: (lineNumber: number) => void;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

export function TranscriptTurn({ entry, highlighted, confidence, fullContent, onRequestFull }: Props) {
  const [expanded, setExpanded] = useState(false);

  const typeClass = `turn-${entry.type}`;
  const highlightClass = highlighted ? 'turn-highlighted' : '';
  const confidenceLabel = confidence ? ` · ${confidence}` : '';

  return (
    <div className={`transcript-turn ${typeClass} ${highlightClass}`}>
      <div className="turn-header">
        <span className="turn-type">{entry.type === 'tool_use' ? `Tool: ${entry.toolName}` : entry.type}</span>
        <span className="turn-time">{formatTime(entry.timestamp)}</span>
        {entry.tokenUsage && (
          <span className="turn-tokens">{formatTokens(entry.tokenUsage.input + entry.tokenUsage.output)} tok</span>
        )}
        {confidence && <span className={`turn-confidence confidence-${confidence}`}>{confidenceLabel}</span>}
      </div>
      <div className="turn-content">
        {expanded && fullContent ? (
          <pre className="turn-full">{fullContent}</pre>
        ) : (
          <span className="turn-preview">{entry.content}</span>
        )}
      </div>
      {entry.type === 'tool_use' || entry.type === 'assistant' ? (
        <button
          className="turn-expand"
          onClick={() => {
            if (!expanded && !fullContent && onRequestFull) {
              onRequestFull(entry.lineNumber);
            }
            setExpanded(!expanded);
          }}
        >
          {expanded ? '▲ Collapse' : '▼ Expand'}
        </button>
      ) : null}
    </div>
  );
}
