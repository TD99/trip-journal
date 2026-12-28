import { describe, expect, it } from 'vitest';
import pkg from '../../package.json' with { type: 'json' };
import { RELEASES, type Release } from '../releases.ts';
import { compare, required, unseen } from './releases.ts';

const release = (version: string): Release => ({ version, items: [] });

describe('what’s new', () => {
  it('covers this major or minor release', () => {
    const needed = required(pkg.version);
    if (needed)
      expect(
        RELEASES.map((r) => r.version),
        `Add a ${needed} entry to src/releases.ts`,
      ).toContain(needed);
  });

  it('has complete entries, once per version', () => {
    expect(new Set(RELEASES.map((r) => r.version)).size).toBe(RELEASES.length);
    for (const r of RELEASES) {
      expect(r.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(r.items.length).toBeGreaterThan(0);
      for (const item of r.items) expect(item.title && item.text).toBeTruthy();
    }
  });

  it('asks for x.y.0 whatever the fix number', () => {
    expect(required('1.0.3')).toBeNull();
    expect(required('1.2.4')).toBe('1.2.0');
    expect(required('2.0.0')).toBe('2.0.0');
  });

  it('shows everything missed, newest first, and nothing not yet released', () => {
    const all = ['1.1.0', '1.10.0', '1.2.0', '1.2.1', '2.0.0'].map(release);
    expect(unseen(all, '1.1.0', '1.10.0').map((r) => r.version)).toEqual(['1.10.0', '1.2.1', '1.2.0']);
    expect(unseen(all, '2.0.0', '2.0.0')).toEqual([]);
    expect(compare('1.10.0', '1.9.0')).toBeGreaterThan(0);
  });
});
