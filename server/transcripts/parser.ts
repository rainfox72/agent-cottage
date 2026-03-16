// Transcript parser — source-of-truth for reading Claude JSONL transcript lines
// Extracts TranscriptEntry objects with 200-char content previews

import type { TranscriptEntry } from './types.js';

const MAX_PREVIEW = 200;

export function parseTranscriptLine(
  line: string, lineNumber: number, fallbackSessionId: string,
): TranscriptEntry | null {
  try {
    const raw = JSON.parse(line);
    if (!raw.type) return null;

    const sessionId = raw.sessionId ?? raw.session_id ?? fallbackSessionId;
    const parsedTs = raw.timestamp ? new Date(raw.timestamp).getTime() : NaN;
    const timestamp = Number.isNaN(parsedTs) ? Date.now() : parsedTs;
    const id = `${sessionId}:${lineNumber}`;

    const msg = raw.message;
    if (!msg && raw.type !== 'progress') return null;

    let type: TranscriptEntry['type'];
    let content = '';
    let toolName: string | undefined;
    let tokenUsage: { input: number; output: number } | undefined;
    let model: string | undefined;

    if (raw.type === 'user') {
      type = 'user';
      content = extractContent(msg.content);
    } else if (raw.type === 'assistant') {
      const contentArr = Array.isArray(msg.content) ? msg.content : [];
      const toolUse = contentArr.find((c: Record<string, unknown>) => c.type === 'tool_use');
      const textBlock = contentArr.find((c: Record<string, unknown>) => c.type === 'text');

      const toolResult = contentArr.find((c: Record<string, unknown>) => c.type === 'tool_result');

      if (toolUse) {
        type = 'tool_use';
        toolName = toolUse.name as string;
        content = `${toolUse.name}: ${JSON.stringify(toolUse.input ?? {}).slice(0, 150)}`;
      } else if (toolResult) {
        type = 'tool_result';
        content = typeof toolResult.content === 'string'
          ? toolResult.content
          : JSON.stringify(toolResult.content ?? '').slice(0, 200);
      } else {
        type = 'assistant';
        content = (textBlock?.text as string) ?? extractContent(msg.content);
      }

      if (msg.usage) {
        const u = msg.usage as Record<string, number>;
        tokenUsage = {
          input: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
          output: u.output_tokens ?? 0,
        };
      }
      model = (msg.model as string) ?? undefined;
    } else if (raw.type === 'progress') {
      type = 'progress';
      content = (raw.data as Record<string, unknown>)?.type as string ?? 'progress';
    } else {
      return null;
    }

    if (content.length > MAX_PREVIEW) {
      content = content.slice(0, MAX_PREVIEW) + '...';
    }

    return { id, type, timestamp, sessionId, lineNumber, content, toolName, tokenUsage, model };
  } catch {
    return null;
  }
}

export function extractContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((c: Record<string, unknown>) => (c.text as string) ?? (c.name as string) ?? '')
      .filter(Boolean)
      .join(' ');
  }
  return '';
}
