import type { CanonicalEvent, TimelineProjection } from '../../shared/types.js';

const MAX_TIMELINE_EVENTS = 500;

export class TimelineProjectionHandler {
  private state: TimelineProjection = { events: [] };

  apply(event: CanonicalEvent): boolean {
    this.state.events.push(event);
    if (this.state.events.length > MAX_TIMELINE_EVENTS) {
      this.state.events = this.state.events.slice(-MAX_TIMELINE_EVENTS);
    }
    return true;
  }

  getState(): TimelineProjection {
    return this.state;
  }

  reset(): void {
    this.state = { events: [] };
  }
}
