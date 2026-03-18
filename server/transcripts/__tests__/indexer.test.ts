import { describe, it, expect, beforeEach } from 'vitest';
import { TranscriptIndexer } from '../indexer';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

const TEST_DIR = '/tmp/agent-cottage-test-transcripts';
const TEST_FILE = join(TEST_DIR, 'test.jsonl');

function line(obj: object): string {
  return JSON.stringify(obj);
}

const SAMPLE_LINES = [
  line({ type: 'user', timestamp: '2026-03-16T01:00:00Z', sessionId: 's1', message: { role: 'user', content: 'Fix the auth bug' } }),
  line({ type: 'assistant', timestamp: '2026-03-16T01:00:05Z', sessionId: 's1', message: { role: 'assistant', content: [{ type: 'text', text: 'I will fix the authentication issue in auth.ts' }], usage: { input_tokens: 100, output_tokens: 50 } } }),
  line({ type: 'assistant', timestamp: '2026-03-16T01:00:10Z', sessionId: 's1', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'auth.ts' } }] } }),
  line({ type: 'user', timestamp: '2026-03-16T01:01:00Z', sessionId: 's1', message: { role: 'user', content: 'Now fix the database connection' } }),
  line({ type: 'assistant', timestamp: '2026-03-16T01:01:05Z', sessionId: 's1', message: { role: 'assistant', content: [{ type: 'text', text: 'I will check the database configuration next.' }] } }),
].join('\n') + '\n';

describe('TranscriptIndexer', () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
    writeFileSync(TEST_FILE, SAMPLE_LINES);
  });

  it('indexes a transcript file', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const result = indexer.browse({ limit: 10 });
    expect(result.entries.length).toBe(5);
    expect(result.total).toBe(5);
  });

  it('searches by substring', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const result = indexer.search({ q: 'auth', limit: 10 });
    expect(result.entries.length).toBeGreaterThanOrEqual(2);
  });

  it('filters by type', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const result = indexer.search({ q: 'fix', type: 'user', limit: 10 });
    for (const entry of result.entries) {
      expect(entry.type).toBe('user');
    }
  });

  it('paginates with cursor', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const page1 = indexer.browse({ limit: 2 });
    expect(page1.entries.length).toBe(2);
    expect(page1.cursor).toBeDefined();

    const page2 = indexer.browse({ limit: 2, cursor: page1.cursor });
    expect(page2.entries.length).toBe(2);
  });

  it('returns full content for a specific entry', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const full = indexer.getFullContent(0);
    expect(full).toContain('Fix the auth bug');
  });

  it('handles empty file gracefully', () => {
    writeFileSync(TEST_FILE, '');
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const result = indexer.browse({ limit: 10 });
    expect(result.entries.length).toBe(0);
    expect(result.total).toBe(0);
  });

  it('uses durable IDs with sessionId:lineNumber', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();

    const result = indexer.browse({ limit: 1 });
    expect(result.entries[0].id).toBe('s1:0');
  });

  it('incrementally scans new lines', () => {
    const indexer = new TranscriptIndexer();
    indexer.setPath(TEST_FILE);
    indexer.scan();
    expect(indexer.getEntryCount()).toBe(5);

    // Append a new line
    const newLine = line({ type: 'user', timestamp: '2026-03-16T02:00:00Z', sessionId: 's1', message: { role: 'user', content: 'New message' } });
    writeFileSync(TEST_FILE, SAMPLE_LINES + newLine + '\n');

    indexer.scan();
    expect(indexer.getEntryCount()).toBe(6);
  });
});
