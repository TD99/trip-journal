import { useState } from 'react';
import { useAutosave } from './useAutosave.ts';
import { useTrip } from '../data/trip.tsx';
import { saveNote } from '../data/actions.ts';
import { fmt, fmtRange } from '../domain/dates.ts';
import type { Note } from '../domain/types.ts';
import { Icon } from './bits.tsx';
import { Person } from './Person.tsx';
import { Markdown } from './Markdown.tsx';
import { useSittingOut } from './Away.tsx';

export const targetLabel = (t: string) => {
  const [kind, x, y] = t.split(':');
  return kind === 'day' ? fmt(x) : kind === 'range' ? fmtRange(x, y) : 'Whole trip';
};

/** Your own note on one thing, edited in place and saved as you write. Escape or leaving the box closes it. */
export function NoteEditor({ target, onDone, autoFocus, placeholder = 'Add a note for the group' }: { target: string; onDone?: () => void; autoFocus?: boolean; placeholder?: string }) {
  const away = useSittingOut();
  const { trip, me, notes } = useTrip();
  const stored = notes.find((n) => n.memberId === me.id && n.target === target)?.text ?? '';
  const { text, setText, flush } = useAutosave(stored, (next, before) => saveNote(trip.id, me.id, target, next, before));
  if (away) return null;
  return (
    <div className="note-editor">
      <textarea
        aria-label="Your note"
        rows={3}
        value={text}
        maxLength={2000}
        autoFocus={autoFocus}
        onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          flush();
          onDone?.();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && onDone) {
            e.preventDefault();
            flush();
            onDone();
          }
        }}
      />
    </div>
  );
}

/** Notes with their authors. Yours can be opened and edited where they are. */
export function NoteList({ notes, showTarget = true }: { notes: Note[]; showTarget?: boolean }) {
  const { me, names } = useTrip();
  const away = useSittingOut();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <ul className="notes">
      {notes.map((n) => (
        <li key={n.id}>
          <Person id={n.memberId} />
          <div>
            <p className="small">
              <strong>{names[n.memberId] ?? 'Former member'}</strong>
              {showTarget && <span className="soft"> on {targetLabel(n.target)}</span>}
            </p>
            {editing === n.id ? (
              <NoteEditor target={n.target} autoFocus onDone={() => setEditing(null)} />
            ) : (
              <>
                <Markdown text={n.text} />
                {!away && n.memberId === me.id && (
                  <button className="link small" onClick={() => setEditing(n.id)}>
                    Edit
                  </button>
                )}
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Calendar notes as dated rows. Yours can be edited in place. */
export function NoteTimeline({ notes }: { notes: Note[] }) {
  const { me, names } = useTrip();
  const away = useSittingOut();
  const [editing, setEditing] = useState<string | null>(null);
  const start = (n: Note) => n.target.split(':')[1] ?? '';
  if (!notes.length) return null;
  return (
    <ul className="timeline">
      {[...notes]
        .sort((a, b) => start(a).localeCompare(start(b)))
        .map((n) => {
          const [kind, x, y] = n.target.split(':');
          const name = names[n.memberId] ?? 'Former member';
          return (
            <li key={n.id}>
              <span className="when">
                {kind === 'trip' ? (
                  'Whole trip'
                ) : (
                  <>
                    {fmt(x)}
                    {kind === 'range' && (
                      <>
                        <br />
                        to {fmt(y)}
                      </>
                    )}
                  </>
                )}
              </span>
              {editing === n.id ? (
                <NoteEditor target={n.target} autoFocus onDone={() => setEditing(null)} />
              ) : (
                <div className="said">
                  <Person id={n.memberId} size={24} />
                  <div className="said-text">
                    <span className="sr">{name}: </span>
                    <Markdown text={n.text} />
                  </div>
                  {!away && n.memberId === me.id && (
                    <button className="said-edit" aria-label="Edit your note" title="Edit your note" onClick={() => setEditing(n.id)}>
                      <Icon name="pen" size={16} />
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
    </ul>
  );
}
