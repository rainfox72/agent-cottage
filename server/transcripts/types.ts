// Transcript types — shared between indexer, linker, and API

export interface TranscriptEntry {
  id: string;              // `${sessionId}:${lineNumber}` — durable across rescans
  type: 'user' | 'assistant' | 'tool_use' | 'tool_result' | 'progress';
  timestamp: number;
  sessionId?: string;
  lineNumber: number;      // 0-based line offset in JSONL file
  content: string;         // 200-char preview (full text loaded on-demand)
  toolName?: string;
  tokenUsage?: { input: number; output: number };
  model?: string;
}

export interface TranscriptSearchResult {
  entries: TranscriptEntry[];
  total: number;
  cursor?: string;
}

export type LinkConfidence = 'exact' | 'likely' | 'nearby';

export interface TranscriptEventLink {
  eventId: string;
  entryId: string;
  confidence: LinkConfidence;
}

export interface TranscriptSearchQuery {
  q?: string;
  type?: TranscriptEntry['type'];
  cursor?: string;
  limit?: number;
}
