// How the forms use domain/drafts.ts: bring a draft back, keep it while typing, say that it
// was picked up, and offer to carry on where the app went away under an open sheet.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../data/firebase.ts';
import { ask } from '../data/ask.ts';
import { closeDraft, draftKey, dropDraft, listDrafts, readDraft, stable, writeDraft } from '../domain/drafts.ts';

/**
 * The draft of one form. Read once, when the form opens; `original` is what it edits.
 * The form starts from `value` where there is one, and hands what is typed to `useKeepDraft`.
 */
export function useDraft<T>(trip: string, form: string, original: unknown = null) {
  const key = draftKey((auth.currentUser?.email ?? '').toLowerCase(), trip, form);
  const [found, setFound] = useState(() => readDraft<T>(key, Date.now()));
  const [round, setRound] = useState(0);
  const now = stable(original);
  const base = useRef<string | null>(found?.base ?? now);
  const clear = () => {
    dropDraft(key);
    base.current = null;
    setFound(null);
  };
  return {
    key,
    value: found?.value,
    /** Changes on starting over, to remount fields that only read their first value. */
    round,
    /** What the typing started from. */
    base: () => base.current ?? now,
    /** Someone else has changed the original since the typing started. */
    changed: () => base.current !== null && base.current !== now,
    keep: (value: T, sheet: boolean) => {
      base.current ??= now;
      writeDraft(key, { value, base: base.current, at: Date.now(), open: sheet });
    },
    /** After saving or discarding. */
    clear,
    startOver: () => {
      clear();
      setRound((r) => r + 1);
    },
  };
}
type Kept<T> = ReturnType<typeof useDraft<T>>;

/**
 * Keeps what is typed, as it is typed; `null` when there is nothing that differs from the original.
 * `sheet` is for forms that open over the app, which the next start can offer to open again.
 */
export function useKeepDraft<T>(draft: Kept<T>, value: T | null, sheet = true) {
  const latest = useRef(draft);
  latest.current = draft;
  const text = value === null ? null : JSON.stringify(value);
  useEffect(() => {
    if (text === null) dropDraft(latest.current.key);
    else latest.current.keep(JSON.parse(text) as T, sheet);
  }, [text, sheet]);
  useEffect(() => () => closeDraft(latest.current.key, Date.now()), []);
}

export function PickedUp<T>({ draft, onStartOver }: { draft: Kept<T>; onStartOver?: () => void }) {
  if (draft.value === undefined) return null;
  const changed = draft.changed();
  return (
    <p className={changed ? 'notice' : 'small soft'} role="status">
      {changed ? 'Picked up where you left off, but someone else has changed this since. ' : 'Picked up where you left off. '}
      <button
        type="button"
        className="link small"
        onClick={() => {
          draft.startOver();
          onStartOver?.();
        }}
      >
        Start over
      </button>
    </p>
  );
}

/* Carrying on: the question at start names the sheet, and the page that has it opens it. */
let wanted: string | null = null;
const listeners = new Set<() => void>();
const want = (next: string | null) => {
  wanted = next;
  listeners.forEach((l) => l());
};
const useWanted = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => wanted,
  );

/** The sheet of this trip that is to be opened again, if any. */
export function useResumeWanted(trip: string) {
  const next = useWanted();
  return next?.startsWith(`${trip}/`) ? next.slice(trip.length + 1) : null;
}

/** Calls `open` when the person asked to carry on with this sheet. */
export function useResume(trip: string, form: string, open: () => void) {
  const asked = useResumeWanted(trip) === form;
  useEffect(() => {
    if (!asked) return;
    want(null);
    open();
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
}

const PAGES: Record<string, [page: string, doing: string]> = {
  'new-trip': ['/', 'starting a new trip'],
  route: ['', 'editing the route'],
  notes: ['', 'writing the notes'],
  folders: ['/files', 'editing the folders'],
  person: ['/organise', 'adding a person'],
  idea: ['/idea/new', 'adding an idea'],
};

/** At start: offers to carry on with the newest sheet the app went away under. */
export function Resume({ email }: { email: string }) {
  const navigate = useNavigate();
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const [latest, ...older] = listDrafts(email, Date.now()).filter((d) => d.open);
    // Only the newest is offered; the others wait in their forms.
    for (const d of older) closeDraft(d.key, Date.now());
    if (!latest) return;
    const [kind, ideaId] = latest.form.split('.');
    const [page, doing] = ideaId ? [`/idea/${ideaId}/edit`, 'editing an idea'] : (PAGES[kind] ?? []);
    if (page === undefined) return;
    const path = latest.form === 'new-trip' ? page : `/t/${latest.trip}${page}`;
    // An idea has an address of its own, so after a reload its sheet is already there.
    if (location.pathname === path && kind === 'idea') return;
    closeDraft(latest.key, Date.now());
    void ask({ title: 'Continue where you left off?', text: `You were ${doing}.`, yes: 'Continue', no: 'Not now' }).then((yes) => {
      if (!yes) return;
      want(`${latest.trip}/${latest.form}`);
      navigate(path);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
