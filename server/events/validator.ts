import type { CanonicalEvent } from './types.js';
import { VALID_EVENT_TYPES, REQUIRED_PAYLOAD_FIELDS } from './types.js';

const MAX_DEDUPE_IDS = 10_000;
const MAX_DEAD_LETTERS = 100;

export interface ValidationResult {
  valid: boolean;
  errors?: string[];
}

export interface DeadLetterEntry {
  event: Partial<CanonicalEvent>;
  errors: string[];
  rejectedAt: number;
}

export class EventValidator {
  private seenIds = new Set<string>();
  private seenIdsOrder: string[] = [];
  private deadLetters: DeadLetterEntry[] = [];

  validate(event: Partial<CanonicalEvent>): ValidationResult {
    const errors: string[] = [];

    if (!event.type) {
      errors.push('Missing event type');
    } else if (!VALID_EVENT_TYPES.has(event.type)) {
      errors.push(`Unknown event type: ${event.type}`);
    }

    if (!event.eventId) {
      errors.push('Missing eventId');
    }

    if (!event.payload || typeof event.payload !== 'object') {
      errors.push('Missing or invalid payload');
    } else if (event.type && REQUIRED_PAYLOAD_FIELDS[event.type]) {
      for (const field of REQUIRED_PAYLOAD_FIELDS[event.type]) {
        if (!(field in event.payload)) {
          errors.push(`Missing payload field: ${field}`);
        }
      }
    }

    // Dedupe by sourceEventId
    if (event.sourceEventId) {
      if (this.seenIds.has(event.sourceEventId)) {
        errors.push(`Duplicate sourceEventId: ${event.sourceEventId}`);
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }
    return { valid: true };
  }

  markSeen(event: CanonicalEvent): void {
    if (event.sourceEventId) {
      this.seenIds.add(event.sourceEventId);
      this.seenIdsOrder.push(event.sourceEventId);
      while (this.seenIdsOrder.length > MAX_DEDUPE_IDS) {
        const oldest = this.seenIdsOrder.shift()!;
        this.seenIds.delete(oldest);
      }
    }
  }

  addDeadLetter(event: Partial<CanonicalEvent>, errors: string[]): void {
    this.deadLetters.push({ event, errors, rejectedAt: Date.now() });
    if (this.deadLetters.length > MAX_DEAD_LETTERS) {
      this.deadLetters.shift();
    }
  }

  getDeadLetters(): DeadLetterEntry[] {
    return this.deadLetters;
  }

  clearDedupeSet(): void {
    this.seenIds.clear();
    this.seenIdsOrder = [];
  }
}
