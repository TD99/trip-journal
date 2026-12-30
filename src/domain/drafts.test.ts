import { describe, expect, it } from 'vitest';
import { draftKey, draftPage, dropAllDrafts, dropDraft, listDrafts, MAX_AGE, readDraft, stable, writeDraft, type Store } from './drafts.ts';

function memory(): Store {
  const kept = new Map<string, string>();
  return {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, v),
    removeItem: (k) => void kept.delete(k),
    key: (i) => [...kept.keys()][i] ?? null,
    get length() {
      return kept.size;
    },
  };
}

const key = draftKey('ann@example.com', 'trip1', 'route');
const draft = { value: 'typed', base: stable('before'), at: 1000 };

describe('drafts', () => {
  it('brings back what was typed, for that account, trip and form only', () => {
    const store = memory();
    writeDraft(key, draft, store);
    expect(readDraft(key, 2000, store)).toEqual(draft);
    for (const other of [draftKey('bo@example.com', 'trip1', 'route'), draftKey('ann@example.com', 'trip2', 'route'), draftKey('ann@example.com', 'trip1', 'notes')])
      expect(readDraft(other, 2000, store)).toBeNull();
    expect(listDrafts('ann@example.com', 2000, store)).toMatchObject([{ trip: 'trip1', form: 'route', value: 'typed' }]);
    expect(listDrafts('bo@example.com', 2000, store)).toEqual([]);
  });

  it('deletes a draft past the maximum age', () => {
    const store = memory();
    writeDraft(key, draft, store);
    expect(readDraft(key, draft.at + MAX_AGE, store)).not.toBeNull();
    expect(readDraft(key, draft.at + MAX_AGE + 1, store)).toBeNull();
    expect(store.length).toBe(0);
  });

  it('forgets a discarded draft, and all of them on signing out', () => {
    const store = memory();
    store.setItem('waiting', '[]');
    writeDraft(key, draft, store);
    dropDraft(key, store);
    expect(readDraft(key, 2000, store)).toBeNull();
    writeDraft(key, draft, store);
    writeDraft(draftKey('bo@example.com', '-', 'new-trip'), draft, store);
    dropAllDrafts(store);
    expect(store.length).toBe(1);
  });

  it('knows the address of every form', () => {
    expect(draftPage('t1', 'route')).toMatchObject({ path: '/t/t1?sheet=route', sheet: 'route' });
    expect(draftPage('t1', 'person')?.path).toBe('/t/t1/organise?tab=people&sheet=person');
    expect(draftPage('-', 'new-trip')?.path).toBe('/?sheet=new-trip');
    expect(draftPage('t1', 'idea')?.path).toBe('/t/t1/idea/new');
    expect(draftPage('t1', 'idea.abc')?.path).toBe('/t/t1/idea/abc/edit');
    expect(draftPage('t1', 'import')).toEqual({ path: '/t/t1/organise?tab=ideas', what: 'Idea import' });
    expect(draftPage('t1', 'constructor')).toBeNull();
  });

  it('notices that the original changed, not that its keys moved', () => {
    const base = stable({ name: 'Kyoto', days: 3 });
    expect(stable({ days: 3, name: 'Kyoto' })).toBe(base);
    expect(stable({ name: 'Osaka', days: 3 })).not.toBe(base);
  });

  it('never breaks the form when storage is full or blocked', () => {
    const fail = () => {
      throw new Error('blocked');
    };
    const store: Store = { getItem: fail, setItem: fail, removeItem: fail, key: fail, length: 1 };
    expect(() => writeDraft(key, draft, store)).not.toThrow();
    expect(readDraft(key, 2000, store)).toBeNull();
    expect(listDrafts('ann@example.com', 2000, store)).toEqual([]);
    expect(() => dropAllDrafts(store)).not.toThrow();
  });
});
