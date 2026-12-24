import { useState, type FormEvent } from 'react';
import { useTrip } from '../data/trip.tsx';
import { saveNote } from '../data/actions.ts';
import { fmt, fmtRange } from '../domain/dates.ts';
import type { Note } from '../domain/types.ts';
import { Avatar, Icon } from './bits.tsx';
import { useAway } from './Away.tsx';

export const targetLabel = (t: string) => {
  const [kind, x, y] = t.split(':');
  return kind === 'day' ? fmt(x) : kind === 'range' ? fmtRange(x, y) : 'Whole trip';
};

/** Your own note on one thing, edited in place. Enter saves, Shift+Enter starts a new line. */
export function NoteEditor({ target, onDone, autoFocus, placeholder = 'Add a note for the group' }: {
  target: string; onDone?: () => void; autoFocus?: boolean; placeholder?: string;
}) {
  const away = useAway();
  const { trip, me, notes } = useTrip();
  const existing = notes.find((n) => n.memberId === me.id && n.target === target);
  const [text, setText] = useState(existing?.text ?? '');
  const changed = text.trim() !== (existing?.text ?? '');
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    // Offline the write stays queued, so the editor does not wait for the server.
    if (changed) saveNote(trip.id, me.id, target, text, !!existing);
    onDone?.();
  };
  if (away) return null;
  return (
    <form className="note-editor" onSubmit={submit}>
      <textarea aria-label="Your note" rows={2} value={text} maxLength={2000} autoFocus={autoFocus} placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) submit(e); if (e.key === 'Escape') onDone?.(); }} />
      <div className="row">
        <button className="btn solid small" disabled={!changed}>Save note</button>
        {onDone && <button type="button" className="btn quiet small" onClick={onDone}>Cancel</button>}
        {existing && <button type="button" className="link small danger" onClick={() => { saveNote(trip.id, me.id, target, '', true); setText(''); onDone?.(); }}>Delete</button>}
      </div>
    </form>
  );
}

/** Notes with their authors. Yours can be opened and edited where they are. */
export function NoteList({ notes, showTarget = true }: { notes: Note[]; showTarget?: boolean }) {
  const { me, names, allMembers } = useTrip();
  const away = useAway();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <ul className="notes">
      {notes.map((n) => (
        <li key={n.id}>
          <Avatar name={names[n.memberId] ?? '?'} photo={allMembers[n.memberId]?.photo} />
          <div>
            <p className="small"><strong>{names[n.memberId] ?? 'Former member'}</strong>{showTarget && <span className="soft"> on {targetLabel(n.target)}</span>}</p>
            {editing === n.id
              ? <NoteEditor target={n.target} autoFocus onDone={() => setEditing(null)} />
              : <><p>{n.text}</p>{!away && n.memberId === me.id && <button className="link small" onClick={() => setEditing(n.id)}>Edit</button>}</>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Calendar notes as dated rows. Tapping one of yours edits it in place. */
export function NoteTimeline({ notes }: { notes: Note[] }) {
  const { me, names, allMembers } = useTrip();
  const away = useAway();
  const [editing, setEditing] = useState<string | null>(null);
  const start = (n: Note) => n.target.split(':')[1] ?? '';
  if (!notes.length) return null;
  return (
    <ul className="timeline">
      {[...notes].sort((a, b) => start(a).localeCompare(start(b))).map((n) => {
        const [kind, x, y] = n.target.split(':');
        const name = names[n.memberId] ?? 'Former member';
        const body = <><Avatar name={name} photo={allMembers[n.memberId]?.photo} size={24} /><span><span className="sr">{name}: </span>{n.text}</span></>;
        return (
          <li key={n.id}>
            <span className="when">{kind === 'trip' ? 'Whole trip' : <>{fmt(x)}{kind === 'range' && <><br />to {fmt(y)}</>}</>}</span>
            {editing === n.id ? <NoteEditor target={n.target} autoFocus onDone={() => setEditing(null)} />
              : !away && n.memberId === me.id ? <button className="said mine" title="Edit your note" onClick={() => setEditing(n.id)}>{body}<Icon name="pen" size={16} /></button>
              : <p className="said" title={name}>{body}</p>}
          </li>
        );
      })}
    </ul>
  );
}
