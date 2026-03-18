import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { EventStore } from '../store.js';
import type { CanonicalEvent } from '../../../shared/types.js';

function makeEvent(id: string, source: string = 'claude'): CanonicalEvent {
  return {
    eventId: id,
    type: 'agent.status_changed',
    timestamp: Date.now(),
    ingestedAt: Date.now(),
    source: source as CanonicalEvent['source'],
    schemaVersion: 1,
    payload: { id: 'claude', status: 'typing' },
  };
}

describe('EventStore persistence', () => {
  let dataDir: string;

  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), 'agent-cottage-test-'));
  });

  afterEach(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('creates data directory if it does not exist', () => {
    const nested = join(dataDir, 'sub', 'dir');
    const store = new EventStore({ dataDir: nested });
    store.append(makeEvent('e1'), { persist: true });
    expect(existsSync(join(nested, 'events.jsonl'))).toBe(true);
  });

  it('appends events to JSONL file when persist is true', () => {
    const store = new EventStore({ dataDir });
    store.append(makeEvent('e1'), { persist: true });
    store.append(makeEvent('e2'), { persist: true });
    const lines = readFileSync(join(dataDir, 'events.jsonl'), 'utf-8').trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]).eventId).toBe('e1');
    expect(JSON.parse(lines[1]).eventId).toBe('e2');
  });

  it('does NOT write to disk when persist is false', () => {
    const store = new EventStore({ dataDir });
    store.append(makeEvent('e1'), { persist: false });
    const filePath = join(dataDir, 'events.jsonl');
    expect(existsSync(filePath)).toBe(false);
  });

  it('does NOT write to disk when no options passed (default)', () => {
    const store = new EventStore({ dataDir });
    store.append(makeEvent('e1'));
    const filePath = join(dataDir, 'events.jsonl');
    expect(existsSync(filePath)).toBe(false);
  });

  it('loads persisted events from JSONL on getPersistedEvents()', () => {
    const events = [makeEvent('e1'), makeEvent('e2'), makeEvent('e3')];
    writeFileSync(
      join(dataDir, 'events.jsonl'),
      events.map(e => JSON.stringify(e)).join('\n') + '\n',
    );
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(3);
    expect(store.getPersistedEvents()[0].eventId).toBe('e1');
  });

  it('skips malformed trailing line without crashing', () => {
    writeFileSync(
      join(dataDir, 'events.jsonl'),
      JSON.stringify(makeEvent('e1')) + '\n' + '{"truncated',
    );
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(1);
    expect(store.getPersistedEvents()[0].eventId).toBe('e1');
  });

  it('skips malformed middle line and continues', () => {
    const lines = [
      JSON.stringify(makeEvent('e1')),
      'not-valid-json',
      JSON.stringify(makeEvent('e3')),
    ];
    writeFileSync(join(dataDir, 'events.jsonl'), lines.join('\n') + '\n');
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(2);
    expect(store.getPersistedEvents()[0].eventId).toBe('e1');
    expect(store.getPersistedEvents()[1].eventId).toBe('e3');
  });

  it('handles empty JSONL file', () => {
    writeFileSync(join(dataDir, 'events.jsonl'), '');
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(0);
  });

  it('handles missing JSONL file', () => {
    const store = new EventStore({ dataDir });
    expect(store.getPersistedEvents()).toHaveLength(0);
  });

  it('compacts when persisted count exceeds cap', () => {
    const store = new EventStore({ dataDir, maxPersistedEvents: 5 });
    for (let i = 0; i < 8; i++) {
      store.append(makeEvent(`e${i}`), { persist: true });
    }
    const lines = readFileSync(join(dataDir, 'events.jsonl'), 'utf-8').trim().split('\n');
    expect(lines.length).toBeLessThanOrEqual(5);
    expect(JSON.parse(lines[0]).eventId).toBe('e3');
  });

  it('works without dataDir (in-memory only, backward compatible)', () => {
    const store = new EventStore();
    store.append(makeEvent('e1'));
    store.append(makeEvent('e2'));
    expect(store.count()).toBe(2);
    expect(store.getPersistedEvents()).toHaveLength(0);
  });
});
