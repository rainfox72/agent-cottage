// Prop visual state system — lightweight mutable state for interactive props
// e.g., fridge open/closed, coffee machine brewing

interface PropVisualState {
  state: 'default' | 'active';
  activeUntil: number;
}

const propStates = new Map<string, PropVisualState>();

export function setPropActive(propId: string, durationMs: number): void {
  propStates.set(propId, {
    state: 'active',
    activeUntil: Date.now() + durationMs,
  });
}

export function isPropActive(propId: string): boolean {
  const state = propStates.get(propId);
  if (!state) return false;
  if (Date.now() > state.activeUntil) {
    propStates.delete(propId);
    return false;
  }
  return state.state === 'active';
}

/** Clean up expired entries — call periodically (e.g., every 60 frames) */
export function cleanupPropStates(): void {
  const now = Date.now();
  for (const [id, state] of propStates) {
    if (now > state.activeUntil) {
      propStates.delete(id);
    }
  }
}

export function resetPropStates(): void {
  propStates.clear();
}
