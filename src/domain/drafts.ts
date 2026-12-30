// What is typed into a form and not yet saved, kept on this device so that closing the app loses
// nothing. Blocked or full storage is never an error: the form works, it just is not remembered.

/** Older drafts are deleted. */
export const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const PREFIX = 'draft:';

export interface Draft<T = unknown> {
  value: T;
  /** The original the typing started from, as `stable` writes it, to notice that someone else changed it. */
  base: string;
  /** When it was last typed in. */
  at: number;
  /** Its sheet was open when last written. Still true at the next start, the app went away under it. */
  open: boolean;
}

export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

function device(): Store | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** One per account, trip and form. */
export const draftKey = (account: string, trip: string, form: string) => PREFIX + [account, trip, form].map(encodeURIComponent).join(':');

export const draftPlace = (key: string) => {
  const [account, trip, form] = key.slice(PREFIX.length).split(':').map(decodeURIComponent);
  return { account, trip, form };
};

/** The same data gives the same text, whatever order its keys come in. */
export const stable = (value: unknown): string =>
  JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? '';

export function dropDraft(key: string, store = device()) {
  try {
    store?.removeItem(key);
  } catch {
    // Blocked storage holds nothing to remove.
  }
}

export function readDraft<T>(key: string, now: number, store = device()): Draft<T> | null {
  try {
    const found = JSON.parse(store?.getItem(key) ?? 'null') as Draft<T> | null;
    if (found && now - found.at <= MAX_AGE) return found;
    if (found) dropDraft(key, store);
  } catch {
    dropDraft(key, store);
  }
  return null;
}

export function writeDraft(key: string, draft: Draft, store = device()) {
  try {
    store?.setItem(key, JSON.stringify(draft));
  } catch {
    // Better nothing than the older text coming back later as if it were the newest.
    dropDraft(key, store);
  }
}

/** The sheet was closed, or the person does not want to be asked about it. The draft stays. */
export function closeDraft(key: string, now: number, store = device()) {
  const found = readDraft(key, now, store);
  if (found?.open) writeDraft(key, { ...found, open: false }, store);
}

const keys = (store: Store | null) => {
  try {
    return store ? Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((k) => k.startsWith(PREFIX)) : [];
  } catch {
    return [];
  }
};

/** The drafts of one account that are still young enough, newest first. Deletes the rest that are too old. */
export const listDrafts = (account: string, now: number, store = device()) =>
  keys(store)
    .flatMap((key) => {
      const draft = readDraft(key, now, store);
      return draft && draftPlace(key).account === account ? [{ key, ...draftPlace(key), ...draft }] : [];
    })
    .sort((a, b) => b.at - a.at);

/** For signing out: nothing typed stays readable on a shared device. */
export function dropAllDrafts(store = device()) {
  for (const key of keys(store)) dropDraft(key, store);
}
