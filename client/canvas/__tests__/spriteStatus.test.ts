import { describe, it, expect } from 'vitest';
import { extractToolHint } from '../spriteStatus';

describe('extractToolHint', () => {
  it('returns read for Claude using Read', () => {
    expect(extractToolHint('Using Read on file.ts', 'claude')).toBe('read');
  });
  it('returns read for Claude using Grep', () => {
    expect(extractToolHint('Using Grep to search', 'claude')).toBe('read');
  });
  it('returns read for Claude using Glob', () => {
    expect(extractToolHint('Using Glob pattern', 'claude')).toBe('read');
  });
  it('returns write for Claude using Edit', () => {
    expect(extractToolHint('Using Edit on main.ts', 'claude')).toBe('write');
  });
  it('returns write for Claude using Write', () => {
    expect(extractToolHint('Using Write to create', 'claude')).toBe('write');
  });
  it('returns write for Claude using Bash', () => {
    expect(extractToolHint('Using Bash to run tests', 'claude')).toBe('write');
  });
  it('returns active for Codex with displayActivity', () => {
    expect(extractToolHint('Working on task', 'codex')).toBe('active');
  });
  it('returns active for Gemini with displayActivity', () => {
    expect(extractToolHint('Reviewing code', 'gemini')).toBe('active');
  });
  it('returns null for undefined displayActivity', () => {
    expect(extractToolHint(undefined, 'claude')).toBeNull();
  });
  it('returns null for empty string displayActivity', () => {
    expect(extractToolHint('', 'claude')).toBeNull();
  });
  it('returns null for idle agents', () => {
    expect(extractToolHint(undefined, 'codex')).toBeNull();
  });
});
