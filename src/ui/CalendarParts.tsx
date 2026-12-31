import { Fragment } from 'react';
import { useTrip } from '../data/trip.tsx';
import { addDays, fmt, range, travelWindow, weekday } from '../domain/dates.ts';
import { stopColor, type Day, type Note, type RouteBlock } from '../domain/types.ts';
import { NoteTimeline } from './Notes.tsx';

export const STATUS: Record<string, { label: string; mark: string }> = {
  yes: { label: 'Free', mark: '✓' },
  maybe: { label: 'Tentative', mark: '?' },
  no: { label: 'Can’t', mark: '✕' },
  unknown: { label: 'Not answered', mark: '' },
};

/** At least this many days either side of the trip, for early arrivals and late departures. */
export function useCalendarDays() {
  const { trip } = useTrip();
  const { first: from, last: to } = travelWindow(trip);
  // Out to whole weeks, so the calendar starts on a Monday and ends on a Sunday.
  return range(addDays(from, -weekday(from)), addDays(to, 6 - weekday(to)));
}

/** The planned stop on a day. On a travel day the place you arrive in wins. */
export function useStops() {
  const { trip } = useTrip();
  return (d: Day): (RouteBlock & { color: string }) | undefined => {
    let found;
    for (const [i, b] of trip.route.entries()) if (d >= b.start && d <= b.end) found = { ...b, color: stopColor(b, i) };
    return found;
  };
}

/** Ink on light stop colours, white on dark ones. */
const readable = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? 'var(--on-gold)' : 'var(--on-tone)';
};

export function City({ stop }: { stop: ReturnType<ReturnType<typeof useStops>> }) {
  if (!stop) return <span className="city" aria-hidden="true" />;
  const name = stop.name.split(/[\s&,]+/)[0];
  return (
    <span className={name.length > 7 ? 'city long' : 'city'} aria-hidden="true" title={stop.name} style={{ '--stop': stop.color, '--on-stop': readable(stop.color) } as React.CSSProperties}>
      {name}
    </span>
  );
}

/** Month grids covering the trip's possible range, weeks starting Monday. */
export function Months({ days, cell }: { days: Day[]; cell: (d: Day) => React.ReactNode }) {
  const months = [...new Set(days.map((d) => d.slice(0, 7)))];
  return (
    <>
      {months.map((m) => {
        const inMonth = days.filter((d) => d.startsWith(m));
        return (
          <Fragment key={m}>
            <section className="month">
              <h3>{fmt(inMonth[0], { month: 'long', year: 'numeric' })}</h3>
              <div className="week head" aria-hidden="true">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>
              <div className="week">
                {Array.from({ length: weekday(inMonth[0]) }, (_, i) => (
                  <span key={i} />
                ))}
                {inMonth.map(cell)}
              </div>
            </section>
          </Fragment>
        );
      })}
    </>
  );
}

export const within = (d: Day, from: Day | null, to: Day | null) => {
  const a = from ?? to,
    b = to ?? from;
  return !!a && !!b && d >= a && d <= b;
};

export const noteDays = (n: Note) => {
  const [kind, x, y] = n.target.split(':');
  return kind === 'day' ? [x] : kind === 'range' ? range(x, y) : [];
};

/** Calendar notes in date order. New ones are written by tapping a day here, under Everyone. */
export function Notes({ notes, title }: { notes: Note[]; title: string }) {
  if (!notes.length) return null;
  return (
    <section className="panel stack">
      <h2>{title}</h2>
      <NoteTimeline notes={notes} />
    </section>
  );
}
