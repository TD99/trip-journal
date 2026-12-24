import { Link } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { setRsvp } from '../data/actions.ts';
import { answeredShare, blockPresence, statusOn } from '../domain/availability.ts';
import { diffDays, fmt, fmtRange, range, today } from '../domain/dates.ts';
import { openCards } from '../domain/deck.ts';
import { progress } from '../domain/results.ts';
import type { Rsvp } from '../domain/types.ts';
import { Avatar } from './bits.tsx';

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

export function Home() {
  const { trip, me, members, availability, cards, ballots, isOrganizer, planningNotes, now } = useTrip();
  const start = trip.confirmedStart ?? trip.windowStart, end = trip.confirmedEnd ?? trip.windowEnd;
  const daysToGo = diffDays(today(trip.timezone, now), start);
  const mine = answeredShare(availability[me.id], trip.windowStart, trip.windowEnd);
  const open = openCards(cards, `${trip.id}:${me.id}`, ballots[me.id]).length;
  const base = `/t/${trip.id}`;

  // Exactly one thing to do next, in the order the group needs it.
  const next =
    me.rsvp === 'none' ? null :
    mine.answered === 0 ? { title: 'Mark when you can come', body: `Paint your days between ${fmtRange(trip.windowStart, trip.windowEnd)}.`, to: 'calendar', cta: 'Open my calendar' } :
    open ? { title: `${open} idea${open > 1 ? 's' : ''} to look at`, body: 'Swipe through as many as you like.', to: 'discover', cta: 'Start swiping' } :
    mine.missing ? { title: `${mine.missing} days still blank`, body: 'Blank days count as unknown, not as unavailable.', to: 'calendar', cta: 'Fill them in' } :
    { title: 'You’re all caught up', body: 'Know something the list is missing?', to: 'idea/new', cta: 'Add an idea' };

  const waiting = [
    { label: 'Have not signed in', who: members.filter((m) => !m.joined) },
    { label: 'No RSVP', who: members.filter((m) => m.rsvp === 'none') },
    { label: 'Calendar incomplete', who: members.filter((m) => answeredShare(availability[m.id], trip.windowStart, trip.windowEnd).missing > 0) },
    { label: 'Still swiping', who: members.filter((m) => { const p = progress(cards, ballots, m.id); return p.answered < p.total; }) },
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

      <section className="ticket">
        {next && (
          <div>
            <h2>{next.title}</h2>
            <p className="soft">{next.body}</p>
            <Link className="btn solid" to={`${base}/${next.to}`}>{next.cta}</Link>
          </div>
        )}
        <div>
          <h2>{next ? 'Who’s coming' : 'Are you coming?'}</h2>
          <RsvpControl />
          <ul className="people">
            {members.map((m) => (
              <li key={m.id} className={m.rsvp}>
                <Avatar name={m.name} photo={m.photo} size={40} />
                <span><strong>{m.name}</strong><small>{RSVP_LABEL[m.rsvp]}{m.joined ? '' : ', not signed in'}</small></span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {trip.route.length > 0 && (
        <section className="panel stack">
          <h2>The route so far</h2>
          <ol className="rail">
            {trip.route.map((b) => {
              const p = blockPresence(b, members.map((m) => m.id), availability);
              const myDays = range(b.start, b.end).filter((d) => ['yes', 'maybe'].includes(statusOn(availability[me.id], d))).length;
              const nights = diffDays(b.start, b.end);
              return (
                <li key={b.id}>
                  <h3>{b.name}</h3>
                  <p className="small">{fmt(b.start)} to {fmt(b.end)}, {nights} night{nights === 1 ? '' : 's'}</p>
                  <p className="small soft">{p.present.length} of {members.length} can be there{p.unknown.length ? `, ${p.unknown.length} unknown` : ''}{myDays ? '. Includes you' : ''}</p>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {planningNotes && (
        <section className="panel stack">
          <h2>Planning notes</h2>
          <p style={{ whiteSpace: 'pre-line' }}>{planningNotes}</p>
        </section>
      )}

      {isOrganizer && (
        <section className="panel stack">
          <h2>Still waiting on</h2>
          <ul className="list small">
            {waiting.map((w) => <li key={w.label}><strong>{w.label}: {w.who.length}</strong>{w.who.length > 0 && <div className="soft">{w.who.map((m) => m.name).join(', ')}</div>}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
