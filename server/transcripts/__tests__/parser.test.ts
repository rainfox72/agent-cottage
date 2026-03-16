import { describe, it, expect } from 'vitest';
import { parseTranscriptLine } from '../parser';

describe('parseTranscriptLine', () => {
  it('parses an assistant message', () => {
    const line = JSON.stringify({
      type: 'assistant',
      timestamp: '2026-03-16T01:00:00Z',
      sessionId: 'sess-123',
      message: {
        role: 'assistant',
        content: [{ type: 'text', text: 'Hello, I will help you fix the bug.' }],
        usage: { input_tokens: 100, output_tokens: 50 },
        model: 'claude-opus-4-6',
      },
    });

    const entry = parseTranscriptLine(line, 0, 'sess-123');
    expect(entry).not.toBeNull();
    expect(entry!.type).toBe('assistant');
    expect(entry!.content).toContain('Hello');
    expect(entry!.tokenUsage).toEqual({ input: 100, output: 50 });
    expect(entry!.model).toBe('claude-opus-4-6');
    expect(entry!.id).toBe('sess-123:0');
    expect(entry!.lineNumber).toBe(0);
  });

  it('parses a user message', () => {
    const line = JSON.stringify({
      type: 'user',
      timestamp: '2026-03-16T01:01:00Z',
      sessionId: 'sess-123',
      message: { role: 'user', content: 'Fix the bug in auth.ts' },
    });

    const entry = parseTranscriptLine(line, 1, 'sess-123');
    expect(entry!.type).toBe('user');
    expect(entry!.content).toContain('Fix the bug');
  });

  it('parses a tool_use message', () => {
    const line = JSON.stringify({
      type: 'assistant',
      timestamp: '2026-03-16T01:02:00Z',
      sessionId: 'sess-123',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'auth.ts' } }],
      },
    });

    const entry = parseTranscriptLine(line, 2, 'sess-123');
    expect(entry!.type).toBe('tool_use');
    expect(entry!.toolName).toBe('Read');
  });

  it('returns null for malformed lines', () => {
    expect(parseTranscriptLine('not json', 0, 'x')).toBeNull();
    expect(parseTranscriptLine('{}', 1, 'x')).toBeNull();
  });

  it('truncates content to 200 chars', () => {
    const longText = 'A'.repeat(500);
    const line = JSON.stringify({
      type: 'user',
      timestamp: '2026-03-16T01:00:00Z',
      message: { role: 'user', content: longText },
    });

    const entry = parseTranscriptLine(line, 0, 'sess');
    expect(entry!.content.length).toBeLessThanOrEqual(203);
  });

  it('uses durable ID format sessionId:lineNumber', () => {
    const line = JSON.stringify({
      type: 'user',
      timestamp: '2026-03-16T01:00:00Z',
      sessionId: 'abc-def',
      message: { role: 'user', content: 'test' },
    });

    const entry = parseTranscriptLine(line, 42, 'fallback');
    expect(entry!.id).toBe('abc-def:42');
  });

  it('uses fallback sessionId when not in payload', () => {
    const line = JSON.stringify({
      type: 'user',
      timestamp: '2026-03-16T01:00:00Z',
      message: { role: 'user', content: 'test' },
    });

    const entry = parseTranscriptLine(line, 5, 'my-fallback');
    expect(entry!.id).toBe('my-fallback:5');
  });
});
