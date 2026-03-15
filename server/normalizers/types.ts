import type { CanonicalEvent } from '../../shared/types.js';

export interface Normalizer {
  normalize(rawPayload: unknown): CanonicalEvent[];
}
