// Event→Transcript linker — confidence-based mapping
// Links canonical events to nearby transcript entries using timestamp proximity + type heuristics

import type { TranscriptEntry, TranscriptEventLink, LinkConfidence } from './types.js';
import type { CanonicalEvent } from '../../shared/types.js';
import type { TranscriptIndexer } from './indexer.js';

const EXACT_WINDOW_MS = 2_000;
const LIKELY_WINDOW_MS = 5_000;
const NEARBY_WINDOW_MS = 30_000;

export function linkEventToTranscript(
  event: CanonicalEvent,
  indexer: TranscriptIndexer,
): { entries: TranscriptEntry[]; link: TranscriptEventLink | null } {
  const allEntries = indexer.getAllEntries();

  if (allEntries.length === 0) {
    return { entries: [], link: null };
  }

  const eventTs = event.timestamp;
  let bestEntry: TranscriptEntry | null = null;
  let bestConfidence: LinkConfidence = 'nearby';
  let bestDelta = Infinity;

  for (const entry of allEntries) {
    const delta = Math.abs(entry.timestamp - eventTs);
    if (delta > NEARBY_WINDOW_MS) continue;

    // Exact: tool_use with matching tool name within ±2s
    if (entry.type === 'tool_use' && delta <= EXACT_WINDOW_MS) {
      const activity = (event.payload as Record<string, unknown>)?.displayActivity as string | undefined;
      const toolName = activity?.replace('Using ', '').replace('...', '');
      if (toolName && entry.toolName === toolName) {
        if (delta < bestDelta || bestConfidence !== 'exact') {
          bestEntry = entry;
          bestConfidence = 'exact';
          bestDelta = delta;
        }
        continue;
      }
    }

    // Likely: nearest assistant entry within ±5s
    if (entry.type === 'assistant' && delta <= LIKELY_WINDOW_MS) {
      if (bestConfidence !== 'exact' && delta < bestDelta) {
        bestEntry = entry;
        bestConfidence = 'likely';
        bestDelta = delta;
      }
      continue;
    }

    // Nearby: any entry within ±30s (fallback)
    if (bestConfidence === 'nearby' && delta < bestDelta) {
      bestEntry = entry;
      bestDelta = delta;
    }
  }

  if (!bestEntry) {
    return { entries: [], link: null };
  }

  // Get surrounding context (5 entries)
  const entryIdx = allEntries.findIndex(e => e.id === bestEntry!.id);
  const contextStart = Math.max(0, entryIdx - 2);
  const contextEnd = Math.min(allEntries.length, entryIdx + 3);
  const contextEntries = allEntries.slice(contextStart, contextEnd);

  return {
    entries: contextEntries,
    link: {
      eventId: event.eventId,
      entryId: bestEntry.id,
      confidence: bestConfidence,
    },
  };
}
