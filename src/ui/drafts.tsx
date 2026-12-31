// How the forms use domain/drafts.ts: bring a draft back, keep it while typing, say that it
// was picked up, and point to the ones that are waiting.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../data/firebase.ts';
import { ask, type Question } from '../data/ask.ts';
import { useMyTrips } from '../data/trip.tsx';
import { draftKey, draftPage, dropDraft, listDrafts, readDraft, stable, writeDraft } from '../domain/drafts.ts';
import { Icon, Popover, type IconName } from './bits.tsx';
import { ago } from './NetStatus.tsx';

/** The same spelling of the address that the app itself uses. */
const account = () => (auth.currentUser?.email ?? '').toLowerCase();

/* Which forms are on screen, so that only the others are pointed to. */
const onScreen = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/**
 * The draft of one form. Read once, when the form opens; `original` is what it edits.
 * The form starts from `value` where there is one, and hands what is typed to `useKeepDraft`.
 */
export function useDraft<T>(trip: string, form: string, original: unknown = null) {
  const key = draftKey(account(), trip, form);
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
    keep: (value: T) => {
      base.current ??= now;
      writeDraft(key, { value, base: base.current, at: Date.now() });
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

/** Keeps what is typed, as it is typed; `null` when there is nothing that differs from the original. */
export function useKeepDraft<T>(draft: Kept<T>, value: T | null) {
  const latest = useRef(draft);
  latest.current = draft;
  const text = value === null ? null : JSON.stringify(value);
  useEffect(() => {
    if (text === null) dropDraft(latest.current.key);
    else latest.current.keep(JSON.parse(text) as T);
  }, [text]);
  useEffect(() => {
    const { key } = latest.current;
    onScreen.add(key);
    changed();
    return () => {
      onScreen.delete(key);
      changed();
    };
  }, []);
}

/** What closing a form with typing in it asks, and starting it over too. */
export const discardQuestion = (title = 'Discard your changes?', text?: string): Question => ({ title, text, yes: 'Discard', no: 'Keep editing', danger: true });

/** The strip on a form that was brought back: says so, and offers to throw the draft away. */
export function PickedUp<T>({ draft, question = discardQuestion(), onStartOver }: { draft: Kept<T>; question?: Question; onStartOver?: () => void }) {
  if (draft.value === undefined) return null;
  const stale = draft.changed();
  const startOver = async () => {
    if (!(await ask(question))) return;
    draft.startOver();
    onStartOver?.();
  };
  return (
    <div className={`picked-up ${stale ? 'stale' : ''}`} role="status">
      <Icon name={stale ? 'alert' : 'clock'} size={18} />
      <span>
        Picked up where you left off
        {stale && <small>Someone else has changed this since.</small>}
      </span>
      <button type="button" className="link small" onClick={startOver}>
        Start over
      </button>
    </div>
  );
}

/**
 * Beside the connection chip: typing that was never saved and is not on screen. It stays until
 * each one is carried on with or dismissed.
 */
export function DraftNotice({ className = 'right' }: { className?: string }) {
  useSyncExternalStore(subscribe, () => version);
  const waiting = listDrafts(account(), Date.now()).flatMap((d) => {
    const page = onScreen.has(d.key) ? null : draftPage(d.trip, d.form);
    return page ? [{ ...d, ...page }] : [];
  });
  if (!waiting.length) return null;
  const label = `${waiting.length} unsaved draft${waiting.length === 1 ? '' : 's'}`;
  return (
    <Popover
      className={`drafts ${className}`}
      label={label}
      button={
        <>
          <Icon name="pen" size={17} />
          <span>Drafts</span>
          <b>{waiting.length}</b>
        </>
      }
    >
      <DraftList waiting={waiting} />
    </Popover>
  );
}

const DRAFT_ICON: Record<string, IconName> = {
  'new-trip': 'plus',
  invite: 'people',
  announcement: 'info',
  route: 'pin',
  notes: 'pen',
  folders: 'folder',
  person: 'people',
  idea: 'cards',
  trip: 'gear',
  import: 'share',
};

function DraftList({ waiting }: { waiting: (ReturnType<typeof listDrafts>[number] & NonNullable<ReturnType<typeof draftPage>>)[] }) {
  const navigate = useNavigate();
  const trips = useMyTrips(account());
  const dismiss = async (key: string, what: string) => {
    if (!(await ask({ title: 'Dismiss this draft?', text: `What you typed under “${what}” is deleted.`, yes: 'Dismiss', no: 'Keep it', danger: true }))) return;
    dropDraft(key);
    changed();
  };
  return (
    <>
      <p className="net-head">
        <strong>Unsaved drafts</strong>
      </p>
      <ul className="draft-list">
        {waiting.map((d) => (
          <li key={d.key}>
            {/* Marked as opened from here, so that closing it comes back. */}
            <button type="button" className="draft-open" onClick={() => navigate(d.path, { state: { opened: d.sheet } })}>
              <i>
                <Icon name={DRAFT_ICON[d.form.split('.')[0]]} size={18} />
              </i>
              <span>
                <b>{d.what}</b>
                <small>{[trips?.find((t) => t.trip.id === d.trip)?.trip.name, ago(d.at)].filter(Boolean).join(' · ')}</small>
              </span>
            </button>
            <button type="button" className="draft-drop" aria-label={`Dismiss ${d.what}`} title="Dismiss" onClick={() => dismiss(d.key, d.what)}>
              <Icon name="x" size={16} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
