import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { savePlanningNotes, setRsvp, updateTrip } from '../data/actions.ts';
import { answeredShare, blockPresence } from '../domain/availability.ts';
import { diffDays, fmt, fmtRange, today } from '../domain/dates.ts';
import { openCards } from '../domain/deck.ts';
import { progress } from '../domain/results.ts';
import { reportError } from '../data/sync.ts';
import { stopColor, type Member, type RouteBlock, type Rsvp } from '../domain/types.ts';
import { Avatar, Icon } from './bits.tsx';

const RSVP_LABEL: Record<Rsvp, string> = { coming: 'Coming', maybe: 'Maybe', no: 'Not coming', none: 'No answer yet' };

/** Pressing your current answer again takes it back. */
function RsvpControl() {
  const { trip, me } = useTrip();
  return (
    <div className="segment" role="group" aria-label="Are you coming?">
      {(['coming', 'maybe', 'no'] as const).map((r) => (
        <button key={r} aria-pressed={me.rsvp === r} onClick={() => setRsvp(trip.id, me.id, me.rsvp === r ? 'none' : r)}>{RSVP_LABEL[r]}</button>
      ))}
    </div>
  );
}

const STEPS = [
  { icon: 'people', label: 'Signed in' },
  { icon: 'ticket', label: 'Coming?' },
  { icon: 'calendar', label: 'Days' },
  { icon: 'cards', label: 'Swiped' },
] as const;

/** One note for the whole group; anyone on the trip can rewrite it. */
function PlanningNotes() {
  const { trip, planningNotes } = useTrip();
  const [draft, setDraft] = useState<string | null>(null);
  const [before, setBefore] = useState('');
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>Planning notes</h2>
        {draft === null && <button className="btn quiet small" onClick={() => { setBefore(planningNotes); setDraft(planningNotes); }}><Icon name="pen" size={18} />{planningNotes ? 'Edit' : 'Write'}</button>}
      </div>
      {draft === null ? (planningNotes && <p style={{ whiteSpace: 'pre-line' }}>{planningNotes}</p>) : (
        <form className="form" onSubmit={(e) => {
          e.preventDefault();
          if (planningNotes !== before && !confirm('Someone else changed these notes while you were writing. Replace theirs with yours?')) return;
          savePlanningNotes(trip.id, draft.trim());
          setDraft(null);
        }}>
          <textarea autoFocus aria-label="Planning notes" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} style={{ minHeight: 180 }} />
          <div className="row">
            <button className="btn solid small">Save</button>
            <button type="button" className="btn quiet small" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}

/** The stops in order. Anyone on the trip can change them. */
function Route() {
  const { trip, members, availability } = useTrip();
  const [draft, setDraft] = useState<RouteBlock[] | null>(null);
  const [before, setBefore] = useState('');
  const set = (id: string, patch: Partial<RouteBlock>) => setDraft((d) => d!.map((b) => (b.id === id ? { ...b, ...patch } : b)));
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
    updateTrip(trip.id, { route, ...dates });
    setDraft(null);
  };
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>The route so far</h2>
        {!draft && <button className="btn quiet small" onClick={() => { setBefore(JSON.stringify(trip.route)); setDraft(trip.route.map((b, i) => ({ ...b, color: stopColor(b, i) }))); }}><Icon name="pen" size={18} />Edit</button>}
      </div>
      {draft ? (
        <form className="form" onSubmit={submit}>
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
          <div className="row">
            <button className="btn solid small">Save</button>
            <button type="button" className="btn quiet small" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </form>
      ) : (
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
                    return <li key={m.id} className={there ? '' : 'unknown'} title={text}><Avatar name={m.name} photo={m.photo} size={24} /><span className="sr">{text}</span></li>;
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export function Home() {
  const { trip, me, roster, availability, cards, ballots, now } = useTrip();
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

      <section className="todo">
        <h2>Your to-dos</h2>
        <ol className={away ? 'away' : ''}>
          {todo.map((t, i) => (
            // Not coming folds every later step away; they stay mounted so they can slide back.
            <li key={t.id} inert={away && i > 0} data-rest={i > 0 || undefined} className={t.done ? 'done' : i === current ? 'current' : ''} aria-current={i === current ? 'step' : undefined}>
              <div className="fold">
              <span className="node" aria-hidden="true">{t.done ? <Icon name="check" size={16} /> : i + 1}</span>
              <div className="step">
                <div>
                  <div className="step-head">
                    <h3>{t.title}{t.done && <span className="sr"> (done)</span>}</h3>
                    {i !== current && t.to && <Link className="link small" to={`${base}/${t.to}`}>{t.done ? 'Change' : 'Open'}</Link>}
                  </div>
                  {t.id !== 'rsvp' ? <p className="small soft">{t.status}</p>
                    : me.rsvp === 'no' && <p className="small soft">Your days, votes and notes are hidden and paused. Change this to bring them back.</p>}
                </div>
                {t.id === 'rsvp' && <RsvpControl />}
                {i === current && t.to && <Link className="btn solid" to={`${base}/${t.to}`}>{t.cta}</Link>}
              </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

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
                <th scope="row"><Avatar name={m.name} photo={m.photo} size={28} /><span>{m.name}</span></th>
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
