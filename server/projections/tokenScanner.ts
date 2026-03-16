// Token scanner — reads Claude Code transcript JSONL to extract token usage
// Supports time-windowed views (session, 5h, 24h, 7d)

import { readFileSync } from 'fs';
import type { TokenTotals } from './token.js';

export interface TimedTokenEntry {
  timestamp: number;  // ms epoch
  input: number;
  output: number;
}

export interface TokenScanResult {
  byAgent: Record<string, TokenTotals>;
  sessionTotal: TokenTotals;
  /** Token totals for different time windows */
  windows: {
    '5h': TokenTotals;
    '24h': TokenTotals;
    '7d': TokenTotals;
  };
  /** Tokens per hour for the last 5 hours (for sparkline/trend) */
  hourlyRate: number[];
}

let lastTranscriptPath: string | null = null;
let lastLineCount = 0;
let entries: TimedTokenEntry[] = [];
let cachedResult: TokenScanResult = emptyResult();

function emptyTotals(): TokenTotals {
  return { input: 0, output: 0, total: 0 };
}

function emptyResult(): TokenScanResult {
  return {
    byAgent: {},
    sessionTotal: emptyTotals(),
    windows: { '5h': emptyTotals(), '24h': emptyTotals(), '7d': emptyTotals() },
    hourlyRate: [],
  };
}

function sumEntries(filtered: TimedTokenEntry[]): TokenTotals {
  const t = emptyTotals();
  for (const e of filtered) {
    t.input += e.input;
    t.output += e.output;
    t.total += e.input + e.output;
  }
  return t;
}

export function setTranscriptPath(path: string): void {
  if (path !== lastTranscriptPath) {
    lastTranscriptPath = path;
    lastLineCount = 0;
    entries = [];
  }
}

export function getTranscriptPath(): string | null {
  return lastTranscriptPath;
}

export function scanTranscriptTokens(): TokenScanResult {
  if (!lastTranscriptPath) return cachedResult;

  try {
    const content = readFileSync(lastTranscriptPath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());

    if (lines.length <= lastLineCount) return cachedResult;

    // Re-scan all lines (entries are lightweight — just timestamp + two numbers)
    entries = [];
    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        if (entry.type !== 'assistant') continue;
        const usage = entry.message?.usage;
        if (!usage) continue;

        const input = (usage.input_tokens ?? 0)
          + (usage.cache_creation_input_tokens ?? 0)
          + (usage.cache_read_input_tokens ?? 0);
        const output = usage.output_tokens ?? 0;
        if (input === 0 && output === 0) continue;

        // Parse timestamp from the entry
        const ts = entry.timestamp
          ? new Date(entry.timestamp).getTime()
          : Date.now();

        entries.push({ timestamp: ts, input, output });
      } catch {
        // Skip malformed lines
      }
    }

    lastLineCount = lines.length;

    // Compute windowed totals
    const now = Date.now();
    const h5 = now - 5 * 60 * 60 * 1000;
    const h24 = now - 24 * 60 * 60 * 1000;
    const d7 = now - 7 * 24 * 60 * 60 * 1000;

    const sessionTotal = sumEntries(entries);
    const win5h = sumEntries(entries.filter(e => e.timestamp >= h5));
    const win24h = sumEntries(entries.filter(e => e.timestamp >= h24));
    const win7d = sumEntries(entries.filter(e => e.timestamp >= d7));

    // Compute hourly rate for last 5 hours (5 buckets)
    const hourlyRate: number[] = [];
    for (let i = 4; i >= 0; i--) {
      const bucketStart = now - (i + 1) * 60 * 60 * 1000;
      const bucketEnd = now - i * 60 * 60 * 1000;
      const bucket = entries.filter(e => e.timestamp >= bucketStart && e.timestamp < bucketEnd);
      const total = bucket.reduce((sum, e) => sum + e.input + e.output, 0);
      hourlyRate.push(total);
    }

    cachedResult = {
      byAgent: { claude: { ...sessionTotal } },
      sessionTotal,
      windows: { '5h': win5h, '24h': win24h, '7d': win7d },
      hourlyRate,
    };

    return cachedResult;
  } catch {
    return cachedResult;
  }
}

export function resetTokenScanner(): void {
  lastTranscriptPath = null;
  lastLineCount = 0;
  entries = [];
  cachedResult = emptyResult();
}
