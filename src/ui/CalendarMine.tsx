import { useRef, useState } from 'react';
import { useTrip } from '../data/trip.tsx';
import { saveAvailability } from '../data/actions.ts';
import { reportError } from '../data/sync.ts';
import { statusOn } from '../domain/availability.ts';
import { fmt, range, today, travelWindow } from '../domain/dates.ts';
import { type Day, type DayStatus } from '../domain/types.ts';
import { Icon } from './bits.tsx';
import { Afloat } from './Afloat.tsx';
import { AwayNotice, useAway } from './Away.tsx';
import { buzz } from './haptics.ts';
import { STATUS, useCalendarDays, useStops, City, Months, within } from './CalendarParts.tsx';

type Brush = DayStatus | 'erase';

const BRUSHES: Brush[] = ['yes', 'maybe', 'no', 'erase'];

export function Mine() {
  const away = useAway();
  const { trip, me, availability, now } = useTrip();
  const a = availability[me.id];
  const days = useCalendarDays();
  const stopOf = useStops();
  const [brush, setBrush] = useState<Brush>('yes');
  const [drag, setDrag] = useState<{ from: Day; to: Day } | null>(null);
  const dragRef = useRef<typeof drag>(null);
  const todayDay = today(trip.timezone, now);

  // Tapping a day that already has the chosen answer takes it back.
  const apply = (list: Day[]) => {
    if (away) return;
    const clear = brush === 'erase' || (list.length === 1 && a.days[list[0]] === brush);
    saveAvailability(trip.id, me.id, { days: Object.fromEntries(list.map((d) => [d, clear ? null : brush])) }, availability[me.id]);
  };
  const track = (value: typeof drag) => {
    dragRef.current = value;
    setDrag(value);
  };
  const dayAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]')?.dataset.day;
  const pending = new Set(drag ? range(drag.from, drag.to) : []);

  return (
    <>
      {away && <AwayNotice />}
      <fieldset className="locked stack" disabled={away}>
        <div className="stack">
          {/* The same query as the styles that pin it to the bottom. */}
          <Afloat when="(pointer: coarse) and (max-width: 899px)">
            {() => (
              <div className="brushes" role="group" aria-label="What to mark">
                {BRUSHES.map((b) => (
                  <button key={b} className={`brush ${b}`} aria-pressed={brush === b} disabled={away} onClick={() => setBrush(b)}>
                    <span className="key" aria-hidden="true">
                      {b === 'erase' ? <Icon name="undo" size={18} /> : STATUS[b].mark}
                    </span>
                    {b === 'erase' ? 'Clear' : STATUS[b].label}
                  </button>
                ))}
              </div>
            )}
          </Afloat>

          <div
            className="stack paint"
            onPointerDown={(e) => {
              const d = (e.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day;
              if (d && e.button === 0) {
                e.currentTarget.setPointerCapture(e.pointerId);
                track({ from: d, to: d });
              }
            }}
            onPointerMove={(e) => {
              const cur = dragRef.current;
              if (!cur) return;
              const d = dayAt(e.clientX, e.clientY);
              if (d && d !== cur.to) {
                buzz('tick');
                track({ from: cur.from, to: d });
              }
            }}
            onPointerUp={() => {
              const cur = dragRef.current;
              if (cur) {
                if (cur.from !== cur.to) buzz('tap');
                apply(range(cur.from, cur.to));
              }
              track(null);
            }}
            onPointerCancel={() => track(null)}
          >
            <Months
              days={days}
              cell={(d) => {
                const s = statusOn(a, d);
                const stop = stopOf(d);
                const lands = within(d, a.arriveFrom, a.arriveTo),
                  leaves = within(d, a.leaveFrom, a.leaveTo);
                const flight = lands ? <Icon name="land" size={15} /> : leaves ? <Icon name="leave" size={15} /> : null;
                // The days either side only show when you land or fly home.
                if (d < trip.windowStart || d > trip.windowEnd)
                  return (
                    <div key={d} className="day extra" role="img" aria-label={`${fmt(d)}, outside the trip${lands ? ', you land' : ''}${leaves ? ', you fly home' : ''}`}>
                      <span className="num">{+d.slice(8)}</span>
                      <span className="glyph">{flight}</span>
                      <span />
                    </div>
                  );
                return (
                  <button
                    key={d}
                    data-day={d}
                    className={`day ${s === 'unknown' ? '' : s} ${pending.has(d) ? 'pending' : ''} ${d === todayDay ? 'today' : ''}`}
                    aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${stop ? ` in ${stop.name}` : ''}: ${STATUS[s].label}${lands ? ', you land' : ''}${leaves ? ', you fly home' : ''}`}
                    onClick={(e) => e.detail === 0 && apply([d])}
                  >
                    <span className="num">{+d.slice(8)}</span>
                    <span className="glyph" aria-hidden="true">
                      {flight ?? STATUS[s].mark}
                    </span>
                    <City stop={stop} />
                  </button>
                );
              }}
            />
          </div>
        </div>

        <Flights />
      </fieldset>
    </>
  );
}

function Flights() {
  const { trip, me, availability } = useTrip();
  const a = availability[me.id];
  // The trip and the days around it that the calendar shows, for early arrivals and late departures.
  const { first, last } = travelWindow(trip);
  const set = (kind: 'arrive' | 'leave', input: HTMLInputElement) => {
    const day = input.value;
    // While a year is being typed the field reports dates like 0002; wait for the whole thing.
    if (day && day < '2000') return;
    const lands = kind === 'arrive' ? day : (a.arriveFrom ?? ''),
      leaves = kind === 'leave' ? day : (a.leaveFrom ?? '');
    const refuse = (why: string) => {
      input.value = (kind === 'arrive' ? a.arriveFrom : a.leaveFrom) ?? '';
      reportError(why);
    };
    // A picker keeps to the limits; typing does not.
    if (day && (day < first || day > last)) return refuse(`Pick a day between ${fmt(first)} and ${fmt(last)}.`);
    if (lands && leaves && leaves < lands) return refuse('That would have you flying home before you land.');
    saveAvailability(trip.id, me.id, kind === 'arrive' ? { arriveFrom: day || null, arriveTo: day || null } : { leaveFrom: day || null, leaveTo: day || null }, a);
  };
  return (
    <section className="panel stack">
      <h2>Your flights</h2>
      <div className="grid2">
        <label className="field">
          <span className="row tight">
            <Icon name="land" size={18} />I land
          </span>
          <input type="date" min={first} max={last} key={a.arriveFrom ?? ''} defaultValue={a.arriveFrom ?? ''} onChange={(e) => set('arrive', e.target)} />
        </label>
        <label className="field">
          <span className="row tight">
            <Icon name="leave" size={18} />I fly home
          </span>
          <input
            type="date"
            min={a.arriveFrom && a.arriveFrom > first ? a.arriveFrom : first}
            max={last}
            key={a.leaveFrom ?? ''}
            defaultValue={a.leaveFrom ?? ''}
            onChange={(e) => set('leave', e.target)}
          />
        </label>
      </div>
      <label className="field">
        Flying from
        <input
          key={a.origin}
          maxLength={80}
          defaultValue={a.origin}
          placeholder="City or airport"
          onBlur={(e) => e.target.value.trim() !== a.origin && saveAvailability(trip.id, me.id, { origin: e.target.value.trim() }, a)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
    </section>
  );
}
