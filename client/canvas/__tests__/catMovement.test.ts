import { describe, it, expect } from 'vitest';
import { getCatTargetForPhase, CAT_POSITIONS } from '../pet';

describe('cat movement', () => {
  it('returns correct position for dawn', () => {
    const pos = getCatTargetForPhase('dawn');
    const expected = CAT_POSITIONS.find(p => p.phases.includes('dawn'));
    expect(pos).toEqual(expected);
  });

  it('returns correct position for day', () => {
    const pos = getCatTargetForPhase('day');
    const expected = CAT_POSITIONS.find(p => p.phases.includes('day'));
    expect(pos).toEqual(expected);
  });

  it('returns correct position for night', () => {
    const pos = getCatTargetForPhase('night');
    const expected = CAT_POSITIONS.find(p => p.phases.includes('night'));
    expect(pos).toEqual(expected);
  });

  it('returns correct position for golden hour', () => {
    const pos = getCatTargetForPhase('golden');
    const expected = CAT_POSITIONS.find(p => p.phases.includes('golden'));
    expect(pos).toEqual(expected);
  });

  it('returns different positions for different phases', () => {
    const dawn = getCatTargetForPhase('dawn');
    const night = getCatTargetForPhase('night');
    expect(dawn).not.toEqual(night);
  });

  it('dawn and day share the same position (window sunbeam)', () => {
    const dawn = getCatTargetForPhase('dawn');
    const day = getCatTargetForPhase('day');
    expect(dawn).toEqual(day);
  });

  it('golden and evening share the same position (arc lamp)', () => {
    const golden = getCatTargetForPhase('golden');
    const evening = getCatTargetForPhase('evening');
    expect(golden).toEqual(evening);
  });

  it('falls back to first position for unknown phase', () => {
    const pos = getCatTargetForPhase('unknown_phase');
    expect(pos).toEqual(CAT_POSITIONS[0]);
  });

  it('CAT_POSITIONS covers all expected phases', () => {
    const allPhases = CAT_POSITIONS.flatMap(p => p.phases);
    expect(allPhases).toContain('dawn');
    expect(allPhases).toContain('day');
    expect(allPhases).toContain('golden');
    expect(allPhases).toContain('evening');
    expect(allPhases).toContain('night');
  });
});
