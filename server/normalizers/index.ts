import type { CanonicalEvent, EventSource } from '../../shared/types.js';
import type { Normalizer } from './types.js';
import { ClaudeNormalizer } from './claude.js';
import { CodexNormalizer } from './codex.js';
import { GeminiNormalizer } from './gemini.js';

export class NormalizerRegistry {
  private normalizers: Record<string, Normalizer> = {
    claude: new ClaudeNormalizer(),
    codex: new CodexNormalizer(),
    gemini: new GeminiNormalizer(),
  };

  normalize(source: EventSource, rawPayload: unknown): CanonicalEvent[] {
    const normalizer = this.normalizers[source];
    if (!normalizer) {
      console.warn(`No normalizer for source: ${source}`);
      return [];
    }
    return normalizer.normalize(rawPayload);
  }
}
