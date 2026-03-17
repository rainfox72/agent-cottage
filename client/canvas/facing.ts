// Facing types — client-only directional types for agent rendering
// ArrivalFacing: static per-seat (north/south only)
// Facing: dynamic per-tick (includes east/west for walking sprites)

export type ArrivalFacing = 'north' | 'south';
export type Facing = ArrivalFacing | 'east' | 'west';

/** Compute walk-direction facing from tile movement */
export function getWalkFacing(fromCol: number, fromRow: number, toCol: number, toRow: number): Facing {
  const dx = toCol - fromCol;
  const dy = toRow - fromRow;
  if (dx > 0) return 'east';
  if (dx < 0) return 'west';
  if (dy < 0) return 'north';
  return 'south';
}
