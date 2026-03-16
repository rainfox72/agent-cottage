// Transcript indexer — incremental scan, search, pagination
// Source-of-truth for transcript reading (tokenScanner should consume this)

import { readFileSync } from 'fs';
import { parseTranscriptLine } from './parser.js';
import type { TranscriptEntry, TranscriptSearchResult, TranscriptSearchQuery } from './types.js';

const MAX_INDEXED_ENTRIES = 50_000;

export class TranscriptIndexer {
  private path: string | null = null;
  private entries: TranscriptEntry[] = [];
  private lastLineCount = 0;
  private lineCount = 0;  // total lines in file (don't store raw content in memory)

  setPath(path: string): void {
    if (path !== this.path) {
      this.path = path;
      this.entries = [];
      this.lastLineCount = 0;
      this.lineCount = 0;
    }
  }

  getPath(): string | null {
    return this.path;
  }

  scan(): void {
    if (!this.path) return;

    try {
      const content = readFileSync(this.path, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      this.lineCount = lines.length;

      if (lines.length <= this.lastLineCount) return;

      const sessionId = this.extractSessionId(lines);
      for (let i = this.lastLineCount; i < lines.length; i++) {
        const entry = parseTranscriptLine(lines[i], i, sessionId);
        if (entry) this.entries.push(entry);
      }

      this.lastLineCount = lines.length;
      // lines are NOT stored — only entries (previews) kept in memory

      if (this.entries.length > MAX_INDEXED_ENTRIES) {
        this.entries = this.entries.slice(-MAX_INDEXED_ENTRIES);
      }
    } catch {
      // File not found or read error
    }
  }

  browse(query: { limit?: number; cursor?: string }): TranscriptSearchResult {
    this.scan();
    const limit = Math.min(query.limit ?? 20, 100);
    const startIdx = query.cursor ? parseInt(query.cursor, 10) : 0;

    const entries = this.entries.slice(startIdx, startIdx + limit);
    const hasMore = startIdx + limit < this.entries.length;

    return {
      entries,
      total: this.entries.length,
      cursor: hasMore ? String(startIdx + limit) : undefined,
    };
  }

  search(query: TranscriptSearchQuery): TranscriptSearchResult {
    this.scan();
    if (!query.q) return this.browse({ limit: query.limit, cursor: query.cursor });

    const q = query.q.toLowerCase();
    const limit = Math.min(query.limit ?? 20, 100);
    const startIdx = query.cursor ? parseInt(query.cursor, 10) : 0;

    const matches: TranscriptEntry[] = [];
    let skipped = 0;

    for (const entry of this.entries) {
      if (query.type && entry.type !== query.type) continue;

      // Check preview first (fast)
      let matched = entry.content.toLowerCase().includes(q);

      // If not in preview, check full content (slower, on-demand)
      if (!matched) {
        const full = this.getFullContent(entry.lineNumber);
        if (full && full.toLowerCase().includes(q)) matched = true;
      }

      if (matched) {
        if (skipped < startIdx) { skipped++; continue; }
        matches.push(entry);
        if (matches.length >= limit) break;
      }
    }

    return {
      entries: matches,
      total: matches.length + (matches.length >= limit ? 1 : 0),
      cursor: matches.length >= limit ? String(startIdx + limit) : undefined,
    };
  }

  getFullContent(lineNumber: number): string | null {
    if (!this.path || lineNumber < 0 || lineNumber >= this.lineCount) return null;
    try {
      // Read file on-demand — don't keep raw lines in memory
      const content = readFileSync(this.path, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      if (lineNumber >= lines.length) return null;
      const raw = JSON.parse(lines[lineNumber]);
      const msg = raw.message;
      if (!msg) return JSON.stringify(raw).slice(0, 2000);

      if (typeof msg.content === 'string') return msg.content;
      if (Array.isArray(msg.content)) {
        return msg.content.map((c: Record<string, unknown>) => {
          if (c.type === 'text') return c.text as string;
          if (c.type === 'tool_use') return `[Tool: ${c.name}]\n${JSON.stringify(c.input, null, 2)}`;
          if (c.type === 'tool_result') return `[Result]\n${typeof c.content === 'string' ? c.content : JSON.stringify(c.content)}`;
          return JSON.stringify(c);
        }).join('\n\n');
      }
      return JSON.stringify(msg.content).slice(0, 2000);
    } catch {
      return null;
    }
  }

  getEntryById(id: string): TranscriptEntry | null {
    return this.entries.find(e => e.id === id) ?? null;
  }

  getEntryCount(): number {
    return this.entries.length;
  }

  getAllEntries(): TranscriptEntry[] {
    this.scan();
    return this.entries;
  }

  private extractSessionId(lines?: string[]): string {
    const source = lines ?? [];
    for (const line of source.slice(0, 5)) {
      try {
        const raw = JSON.parse(line);
        if (raw.sessionId) return raw.sessionId;
        if (raw.session_id) return raw.session_id;
      } catch { /* skip */ }
    }
    return this.path ? `path:${simpleHash(this.path)}` : 'unknown';
  }
}

function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}
