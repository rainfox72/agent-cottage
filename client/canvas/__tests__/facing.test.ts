import { describe, it, expect } from 'vitest';
import { getWalkFacing } from '../facing';

describe('getWalkFacing', () => {
  it('returns east when moving right', () => {
    expect(getWalkFacing(5, 5, 6, 5)).toBe('east');
  });
  it('returns west when moving left', () => {
    expect(getWalkFacing(5, 5, 4, 5)).toBe('west');
  });
  it('returns north when moving up', () => {
    expect(getWalkFacing(5, 5, 5, 4)).toBe('north');
  });
  it('returns south when moving down', () => {
    expect(getWalkFacing(5, 5, 5, 6)).toBe('south');
  });
  it('returns south for same tile (fallback)', () => {
    expect(getWalkFacing(5, 5, 5, 5)).toBe('south');
  });
  it('prefers horizontal when diagonal', () => {
    expect(getWalkFacing(5, 5, 6, 4)).toBe('east');
    expect(getWalkFacing(5, 5, 4, 6)).toBe('west');
  });
});
