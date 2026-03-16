// Token scanner — reads Claude Code transcript JSONL to extract cumulative token usage
// Runs periodically on the server, not per-event

import { readFileSync } from 'fs';
import type { TokenState, TokenTotals } from './token.js';

let lastTranscriptPath: string | null = null;
let lastLineCount = 0;
let cachedState: TokenState = {
  byAgent: {},
  sessionTotal: { input: 0, output: 0, total: 0 },
};

/** Set the transcript path (called when we receive a hook with transcript_path) */
export function setTranscriptPath(path: string): void {
  if (path !== lastTranscriptPath) {
    lastTranscriptPath = path;
    lastLineCount = 0; // Reset scan position for new transcript
  }
}

/** Get the current transcript path */
export function getTranscriptPath(): string | null {
  return lastTranscriptPath;
}

/** Scan the transcript file for token usage. Call periodically (every 5-10s). */
export function scanTranscriptTokens(): TokenState {
  if (!lastTranscriptPath) return cachedState;

  try {
    const content = readFileSync(lastTranscriptPath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());

    // Only process new lines since last scan
    if (lines.length <= lastLineCount) return cachedState;

    const totals: TokenTotals = { input: 0, output: 0, total: 0 };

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

        totals.input += input;
        totals.output += output;
        totals.total += input + output;
      } catch {
        // Skip malformed lines
      }
    }

    lastLineCount = lines.length;
    cachedState = {
      byAgent: { claude: { ...totals } },
      sessionTotal: { ...totals },
    };

    return cachedState;
  } catch {
    // File not found or read error — return cached state
    return cachedState;
  }
}

/** Reset scanner state (new session) */
export function resetTokenScanner(): void {
  lastTranscriptPath = null;
  lastLineCount = 0;
  cachedState = {
    byAgent: {},
    sessionTotal: { input: 0, output: 0, total: 0 },
  };
}
