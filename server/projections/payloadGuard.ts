/**
 * Runtime payload guard — validates required fields exist before casting.
 * Throws descriptive error instead of silently destructuring undefined.
 */
export function assertPayload<T>(
  payload: Record<string, unknown>,
  requiredFields: string[],
  eventType: string,
): T {
  for (const field of requiredFields) {
    if (!(field in payload)) {
      throw new Error(`[${eventType}] Missing required payload field: ${field}`);
    }
  }
  return payload as unknown as T;
}
