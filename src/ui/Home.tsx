import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { savePlanningNotes, setRsvp, updateTrip } from '../data/actions.ts';
import { answeredShare, blockPresence } from '../domain/availability.ts';
import { diffDays, fmt, fmtRange, today } from '../domain/dates.ts';
import { openCards } from '../domain/deck.ts';
import { progress } from '../domain/results.ts';
import { reportError } from '../data/sync.ts';
import { stopColor, type Member, type RouteBlock, type Rsvp } from '../domain/types.ts';
import { Icon, Modal } from './bits.tsx';
import { Person } from './Person.tsx';
import { Markdown } from './Markdown.tsx';
import { useAutosave } from './useAutosave.ts';
import { RichEditor } from './RichEditor.tsx';
import { phone, useInstall } from './native.ts';

const RSVP_LABEL: Record<Rsvp, string> = { coming: 'Coming', maybe: 'Maybe', no: 'Not coming', none: 'No answer yet' };

/** Pressing your current answer again takes it back. */
function RsvpControl() {
  const { trip, me } = useTrip();
  return (
    <div className="segment" role="group" aria-label="Are you coming?">
      {(['coming', 'maybe', 'no'] as const).map((r) => (
        <button key={r} aria-pressed={me.rsvp === r} onClick={() => setRsvp(trip.id, me, me.rsvp === r ? 'none' : r)}>{RSVP_LABEL[r]}</button>
      ))}
    </div>
  );
}

/** Grows into place and folds away again, so a to-do never jumps. */
const Unfold = ({ open, children }: { open: boolean; children: ReactNode }) => (
  <div className={`unfold ${open ? 'open' : ''}`} inert={!open}><div>{children}</div></div>
);

const STEPS = [
  { icon: 'people', label: 'Signed in' },
  { icon: 'ticket', label: 'Coming?' },
  { icon: 'calendar', label: 'Days' },
  { icon: 'cards', label: 'Swiped' },
] as const;

/** One note for the whole group; anyone who may edit can rewrite it. */
function PlanningNotes() {
  const { planningNotes, canEdit } = useTrip();
  const [editing, setEditing] = useState(false);
  const [all, setAll] = useState(false);
  const long = phone() && planningNotes.length > 320;
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>Planning notes</h2>
        {canEdit && <button className="btn quiet small" onClick={() => setEditing(true)}><Icon name="pen" size={18} />{planningNotes ? 'Edit' : 'Write'}</button>}
      </div>
      {planningNotes && (long && !all
        ? <div className="clipped"><Markdown text={planningNotes} /></div>
        : <Markdown text={planningNotes} />)}
      {long && <button type="button" className="link small" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show all'}</button>}
      {editing && (
        <Modal label="Planning notes" focus="textarea" onClose={() => setEditing(false)}
          footer={<button type="button" className="btn solid block" onClick={() => setEditing(false)}>Done</button>}>
          <h2>Planning notes</h2>
          <PlanningEditor />
        </Modal>
      )}
    </section>
  );
}

function PlanningEditor() {
  const { trip, planningNotes } = useTrip();
  const { text, setText, saved, flush } = useAutosave(planningNotes, (next, before) => savePlanningNotes(trip.id, next, before));
  // Someone else saved while this was open. Ask before writing over it.
  const theirs = planningNotes !== saved.current && planningNotes !== text.trim();
  const [loaded, setLoaded] = useState(0);
  return (
    <div className="note-editor">
      {theirs && (
        <div className="notice stack tight">
          <p>Someone else just changed these notes. Yours replace theirs if you keep typing.</p>
          <button type="button" className="btn quiet small" onClick={() => { saved.current = planningNotes; setText(planningNotes); setLoaded((n) => n + 1); }}>Load theirs</button>
        </div>
      )}
      <RichEditor key={loaded} label="Planning notes" initial={text} max={4000} onChange={setText} onBlur={flush} />
    </div>
  );
}

/** The stops in order. Anyone on the trip can change them. */
function Route() {
  const { trip, members, availability, canEdit } = useTrip();
  const [draft, setDraft] = useState<RouteBlock[] | null>(null);
  const [before, setBefore] = useState('');
  const set = (id: string, patch: Partial<RouteBlock>) => setDraft((d) => d!.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const open = () => { setBefore(JSON.stringify(trip.route)); setDraft(trip.route.map((b, i) => ({ ...b, color: stopColor(b, i) }))); };
  const discard = () => {
    const untouched = JSON.stringify(draft) === JSON.stringify((JSON.parse(before) as RouteBlock[]).map((b, i) => ({ ...b, color: stopColor(b, i) })));
    if (untouched || confirm('Discard your changes to the route?')) setDraft(null);
  };
  const add = () => setDraft((d) => {
    const day = d!.at(-1)?.end ?? trip.windowStart;
    return [...d!, { id: crypto.randomUUID(), name: '', start: day, end: day, color: stopColor({} as RouteBlock, d!.length) }];
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft!.some((b) => !b.name.trim() || !b.start || !b.end || b.start > b.end)) return reportError('Each stop needs a name and dates in order.');
    const route = [...draft!].sort((a, b) => a.start.localeCompare(b.start));
    // The route is what sets the trip's dates: first arrival to last departure.
    const dates = route.length ? { windowStart: route[0].start, windowEnd: route.map((b) => b.end).sort().at(-1)! } : {};
    if (dates.windowStart && diffDays(dates.windowStart, dates.windowEnd!) > 180) return reportError('These stops span more than six months. Check the years.');
    if (JSON.stringify(trip.route) !== before && !confirm('Someone else changed the route while you were editing. Replace it with yours?')) return;
    updateTrip(trip, { route, ...dates });
    setDraft(null);
  };
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>The route so far</h2>
        {canEdit && <button className="btn quiet small" onClick={open}><Icon name="pen" size={18} />Edit</button>}
      </div>
      <ol className="rail">
        {trip.route.map((b, i) => {
          const p = blockPresence(b, members.map((m) => m.id), availability);
          const nights = diffDays(b.start, b.end);
          return (
            <li key={b.id} style={{ '--stop': stopColor(b, i) } as React.CSSProperties}>
              <h3>{b.name}</h3>
              <p className="small">{fmt(b.start)} to {fmt(b.end)}, {nights} night{nights === 1 ? '' : 's'}</p>
              <ul className="there">
                {members.map((m) => {
                  const there = p.present.some((f) => f.memberId === m.id);
                  if (!there && !p.unknown.some((f) => f.memberId === m.id)) return null;
                  const text = `${m.name}: ${there ? 'can be there' : 'not known yet'}`;
                  return <li key={m.id} className={there ? '' : 'unknown'}><Person id={m.id} size={24} fact={{ label: b.name, value: there ? 'Can be there' : 'Not known yet', tone: there ? 'coming' : 'none' }} label={text} /></li>;
                })}
              </ul>
            </li>
          );
        })}
      </ol>
      {draft && (
        <Modal label="Edit the route" onClose={discard}
          footer={<button className="btn solid block" form="route-form">Save route</button>}>
          <h2>Edit the route</h2>
          <form id="route-form" className="form" onSubmit={submit}>
          {draft.map((b) => (
            <fieldset key={b.id} className="stop">
              <div className="stop-name">
                <input type="color" aria-label={`${b.name || 'Stop'} colour`} title="Colour in the calendar" value={b.color} onChange={(e) => set(b.id, { color: e.target.value })} />
                <input aria-label="Stop name" placeholder="City or area" value={b.name} maxLength={60} onChange={(e) => set(b.id, { name: e.target.value })} />
                <button type="button" className="icon-btn" aria-label={`Remove ${b.name || 'stop'}`} title="Remove stop" onClick={() => setDraft(draft.filter((x) => x.id !== b.id))}><Icon name="x" size={18} /></button>
              </div>
              <div className="grid2">
                <input type="date" aria-label={`${b.name} arrive`} value={b.start} onChange={(e) => set(b.id, { start: e.target.value })} />
                <input type="date" aria-label={`${b.name} leave`} value={b.end} onChange={(e) => set(b.id, { end: e.target.value })} />
              </div>
            </fieldset>
          ))}
          <button type="button" className="btn quiet" onClick={add}><Icon name="plus" size={18} />Add a stop</button>
          </form>
        </Modal>
      )}
    </section>
  );
}

/** Installed, it opens full screen from the home screen. Offered once, here, and always in the account menu. */
function InstallCard() {
  const { how, install } = useInstall();
  const [hidden, setHidden] = useState(() => !!localStorage.getItem('install-hidden'));
  if (!how || hidden || !phone()) return null;
  return (
    <section className="panel install">
      <img src="/icon.svg" alt="" width={48} height={48} />
      <div>
        <h3>Install the app</h3>
        {how === 'share' && <p className="small soft">Share, then Add to Home Screen</p>}
      </div>
      {how === 'prompt' && <button type="button" className="btn solid small" onClick={install}>Install</button>}
      <button type="button" className="icon-btn" aria-label="Not now" onClick={() => { localStorage.setItem('install-hidden', '1'); setHidden(true); }}><Icon name="x" size={18} /></button>
    </section>
  );
}

export function Home() {
  const { trip, me, takesPart, roster, availability, cards, ballots, now } = useTrip();
  const start = trip.confirmedStart ?? trip.windowStart, end = trip.confirmedEnd ?? trip.windowEnd;
  const daysToGo = diffDays(today(trip.timezone, now), start);
  const mine = answeredShare(availability[me.id], trip.windowStart, trip.windowEnd);
  const open = openCards(cards, `${trip.id}:${me.id}`, ballots[me.id]).length;
  const base = `/t/${trip.id}`;

  // What this traveller still has to do, in the order the group needs it.
  const total = Object.keys(cards).length;
  const todo = [
    { id: 'rsvp', title: 'Are you coming?', done: me.rsvp !== 'none', status: RSVP_LABEL[me.rsvp], to: '', cta: '' },
    { id: 'days', title: 'Mark your days', done: mine.missing === 0, to: 'calendar', cta: 'Open my calendar',
      status: mine.answered === 0 ? `Between ${fmtRange(trip.windowStart, trip.windowEnd)}` : mine.missing ? `${mine.missing} day${mine.missing === 1 ? '' : 's'} still blank` : 'All days marked' },
    { id: 'swipe', title: 'Swipe the ideas', done: total > 0 && open === 0, to: 'discover', cta: 'Start swiping',
      status: open ? `${open} of ${total} left to look at` : total ? 'All answered' : 'No ideas yet' },
    { id: 'results', title: 'See what the group wants', done: false, status: 'Favourites rise as people answer', to: 'results', cta: 'See results' },
  ];
  const away = me.rsvp === 'no';
  const unsaid = me.rsvp === 'none';
  const current = away ? -1 : todo.findIndex((t) => !t.done);

  // Same order as STEPS.
  const waiting: ((m: Member) => boolean)[] = [
    (m) => m.joined,
    (m) => m.rsvp !== 'none',
    (m) => answeredShare(availability[m.id], trip.windowStart, trip.windowEnd).missing === 0,
    (m) => { const p = progress(cards, ballots, m.id); return p.answered >= p.total; },
  ];

  return (
    <div className="stack">
      <section className="cover" style={{ backgroundImage: trip.cover.image ? `url("${trip.cover.image}")` : undefined, backgroundColor: trip.cover.accent }}>
        {trip.cover.credit && <a className="credit" href={trip.cover.creditUrl || undefined} target="_blank" rel="noreferrer">{trip.cover.credit}</a>}
        <div>
          <h1>{trip.name}</h1>
          <p>{fmtRange(start, end)} {end.slice(0, 4)}{trip.confirmedStart ? '' : ' (tentative)'}{daysToGo > 0 ? `, ${daysToGo} days to go` : ''}</p>
        </div>
      </section>

      <InstallCard />

      {takesPart && <section className="todo">
        <h2>Your to-dos</h2>
        <ol className={away ? 'away' : ''}>
          {todo.map((t, i) => (
            // Not coming folds every later step away; they stay mounted so they can slide back.
            <li key={t.id} inert={(away || unsaid) && i > 0} data-rest={i > 0 || undefined} className={unsaid && i > 0 ? 'waits' : t.done ? 'done' : i === current ? 'current' : ''} aria-current={i === current ? 'step' : undefined}>
              <div className="fold">
              <span className="node" aria-hidden="true">{t.done && !(unsaid && i > 0) ? <Icon name="check" size={16} /> : i + 1}</span>
              <div className="step">
                <div>
                  <div className="step-head">
                    <h3>{t.title}{t.done && !(unsaid && i > 0) && <span className="sr"> (done)</span>}</h3>
                    {t.to && t.id !== 'results' && <Link className={`link small ${i === current || (unsaid && i > 0) ? 'off' : ''}`} inert={i === current || (unsaid && i > 0)} to={`${base}/${t.to}`}>{t.done ? 'Change' : 'Open'}</Link>}
                  </div>
                  {t.id !== 'rsvp' ? <Unfold open={!(unsaid && i > 0)}><p className="small soft">{t.status}</p></Unfold>
                    : <Unfold open={me.rsvp === 'no'}><p className="small soft">Your days, votes and notes are hidden and paused. Change this to bring them back.</p></Unfold>}
                </div>
                {t.id === 'rsvp' && <RsvpControl />}
                {t.to && <Unfold open={i === current}><Link className="btn solid" to={`${base}/${t.to}`}>{t.cta}</Link></Unfold>}
              </div>
              </div>
            </li>
          ))}
        </ol>
      </section>}

      <section className="panel stack">
        <h2>People</h2>
        <table className="waiting">
          <thead>
            <tr>
              <th scope="col"><span className="sr">Traveller</span></th>
              {STEPS.map((c) => <th key={c.label} scope="col"><Icon name={c.icon} size={20} /><span>{c.label}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {roster.map((m) => (
              <tr key={m.id}>
                <th scope="row"><div className="who-cell"><Person id={m.id} size={28} /><span>{m.name}</span></div></th>
                {waiting.map((done, i) => {
                  // Their days and swipes are hidden while they are not coming.
                  if (i > 1 && m.rsvp === 'no') return <td key={STEPS[i].label}><span className="soft" aria-label="hidden">–</span></td>;
                  const ok = done(m);
                  // The coming column says what they answered, not just that they did.
                  if (i === 1) return <td key={STEPS[i].label}><span className={`rsvp ${m.rsvp}`}>{m.rsvp === 'none' ? 'Not said' : RSVP_LABEL[m.rsvp]}</span></td>;
                  return <td key={STEPS[i].label}><span className={ok ? 'tick done' : 'tick'} title={`${m.name}, ${STEPS[i].label}: ${ok ? 'done' : 'waiting'}`}>{ok && <Icon name="check" size={16} />}<span className="sr">{ok ? 'done' : 'waiting'}</span></span></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Route />

      <PlanningNotes />
    </div>
  );
}
