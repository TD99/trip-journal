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

/** Where a form lives, what to call it, and the window it is in, or nothing for a form this version does not have. */
export function draftPage(trip: string, form: string): { path: string; what: string; sheet?: string } | null {
  const base = `/t/${trip}`;
  const [kind, idea] = form.split('.');
  if (kind === 'idea') return idea ? { path: `${base}/idea/${idea}/edit`, what: 'Changes to an idea' } : { path: `${base}/idea/new`, what: 'New idea' };
  const sheet = (page: string, name: string, what: string) => ({ path: `${page}${page.includes('?') ? '&' : '?'}sheet=${name}`, what, sheet: name });
  const pages: Record<string, ReturnType<typeof draftPage>> = {
    'new-trip': sheet('/', 'new-trip', 'New trip'),
    invite: sheet('/admin', 'invite', 'Invitations'),
    announcement: { path: '/admin/settings', what: 'Announcement' },
    route: sheet(base, 'route', 'Route'),
    notes: sheet(base, 'notes', 'Notes'),
    folders: sheet(`${base}/files`, 'folders', 'Drive folders'),
    person: sheet(`${base}/organise?tab=people`, 'person', 'New person'),
    trip: { path: `${base}/organise?tab=trip`, what: 'Trip details' },
    import: { path: `${base}/organise?tab=ideas`, what: 'Idea import' },
  };
  return Object.hasOwn(pages, form) ? pages[form] : null;
}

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
