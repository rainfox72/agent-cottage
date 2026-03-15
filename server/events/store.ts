import { appendFileSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import type { CanonicalEvent } from './types.js';

const MAX_EVENTS = 10_000;
const DEFAULT_MAX_PERSISTED = 10_000;
const JSONL_FILENAME = 'events.jsonl';

export interface EventStoreOptions {
  dataDir?: string;
  maxPersistedEvents?: number;
}

export class EventStore {
  private events: CanonicalEvent[] = [];
  private readonly dataDir: string | null;
  private readonly jsonlPath: string | null;
  private readonly maxPersisted: number;
  private persistedCount = 0;

  constructor(options?: EventStoreOptions) {
    this.dataDir = options?.dataDir ?? null;
    this.maxPersisted = options?.maxPersistedEvents ?? DEFAULT_MAX_PERSISTED;

    if (this.dataDir) {
      if (!existsSync(this.dataDir)) {
        mkdirSync(this.dataDir, { recursive: true });
      }
      this.jsonlPath = join(this.dataDir, JSONL_FILENAME);
      this.persistedCount = this.countPersistedLines();
    } else {
      this.jsonlPath = null;
    }
  }

  append(event: CanonicalEvent, options?: { persist?: boolean }): void {
    this.events.push(event);
    if (this.events.length > MAX_EVENTS) {
      this.events = this.events.slice(this.events.length - MAX_EVENTS);
    }

    if (options?.persist && this.jsonlPath) {
      this.appendToDisk(event);
      this.persistedCount++;

      if (this.persistedCount > this.maxPersisted) {
        this.compact();
      }
    }
  }

  getAll(): CanonicalEvent[] {
    return this.events;
  }

  /** Load persisted events from disk. Called once at startup for replay. */
  getPersistedEvents(): CanonicalEvent[] {
    return this.loadFromDisk();
  }

  getRecent(limit: number): CanonicalEvent[] {
    return this.events.slice(-limit);
  }

  count(): number {
    return this.events.length;
  }

  clear(): void {
    this.events = [];
    // Note: clear() does NOT truncate persisted events on disk.
    // This is intentional — demo reset (which calls clear()) must not
    // affect live persistence. Only compact() rewrites the file.
  }

  private countPersistedLines(): number {
    if (!this.jsonlPath || !existsSync(this.jsonlPath)) return 0;
    const content = readFileSync(this.jsonlPath, 'utf-8');
    if (!content.trim()) return 0;
    return content.trim().split('\n').length;
  }

  private loadFromDisk(): CanonicalEvent[] {
    if (!this.jsonlPath || !existsSync(this.jsonlPath)) {
      return [];
    }

    const content = readFileSync(this.jsonlPath, 'utf-8');
    if (!content.trim()) return [];

    const lines = content.split('\n');
    const events: CanonicalEvent[] = [];
    let skipped = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      try {
        events.push(JSON.parse(line) as CanonicalEvent);
      } catch {
        skipped++;
        console.warn(`[persistence] Skipping malformed line ${i + 1} in ${this.jsonlPath}`);
      }
    }

    if (skipped > 0 || events.length > 0) {
      console.log(`[persistence] Loaded ${events.length} events (${skipped} skipped) from ${this.jsonlPath}`);
    }

    return events;
  }

  private appendToDisk(event: CanonicalEvent): void {
    if (!this.jsonlPath) return;
    appendFileSync(this.jsonlPath, JSON.stringify(event) + '\n', 'utf-8');
  }

  private compact(): void {
    if (!this.jsonlPath) return;

    // Re-read and keep last maxPersisted events
    // Note: not crash-safe (in-place rewrite). Acceptable for v1.
    const events = this.loadFromDisk();
    const kept = events.slice(-this.maxPersisted);
    writeFileSync(
      this.jsonlPath,
      kept.map(e => JSON.stringify(e)).join('\n') + (kept.length > 0 ? '\n' : ''),
      'utf-8',
    );
    this.persistedCount = kept.length;
    console.log(`[persistence] Compacted to ${kept.length} events`);
  }
}
