import type { CanonicalEvent } from './types.js';

const MAX_EVENTS = 10_000;

export class EventStore {
  private events: CanonicalEvent[] = [];

  append(event: CanonicalEvent): void {
    this.events.push(event);
    if (this.events.length > MAX_EVENTS) {
      this.events = this.events.slice(this.events.length - MAX_EVENTS);
    }
  }

  getAll(): CanonicalEvent[] {
    return this.events;
  }

  getRecent(limit: number): CanonicalEvent[] {
    return this.events.slice(-limit);
  }

  count(): number {
    return this.events.length;
  }

  clear(): void {
    this.events = [];
  }
}
