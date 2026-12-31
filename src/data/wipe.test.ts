import { describe, expect, it } from 'vitest';
import { clearStore, FORGET_SAVED, keepsCache } from './wipe.ts';

describe('signing out', () => {
  it('keeps the app and nothing anybody saved', () => {
    for (const name of ['workbox-precache-v2-https://x/', 'theme-fonts', 'update-asks']) expect(keepsCache(name), name).toBe(true);
    for (const name of ['photos', 'other-images', 'something-added-later']) expect(keepsCache(name), name).toBe(false);
  });

  it('empties storage, whatever the keys, apart from the note for the next start', () => {
    const kept = new Map([['theme', 'retro'], ['draft:a', 'x'], ['added-later', '1'], [FORGET_SAVED, '1']]);
    clearStore({
      key: (i) => [...kept.keys()][i] ?? null,
      removeItem: (k) => void kept.delete(k),
      get length() {
        return kept.size;
      },
    }, [FORGET_SAVED]);
    expect([...kept.keys()]).toEqual([FORGET_SAVED]);
  });
});
