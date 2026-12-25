import { Fragment, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { saveAvailability } from '../data/actions.ts';
import { reportError } from '../data/sync.ts';
import { dayCounts, statusOn } from '../domain/availability.ts';
import { addDays, fmt, range, today, weekday } from '../domain/dates.ts';
import { stopColor, type Day, type DayStatus, type Note, type RouteBlock } from '../domain/types.ts';
import { Avatar, Icon } from './bits.tsx';
import { Person } from './Person.tsx';
import { AwayNotice, useAway } from './Away.tsx';
import { Morph } from './Morph.tsx';
import { buzz } from './haptics.ts';
import { NoteEditor, NoteTimeline } from './Notes.tsx';

const STATUS: Record<string, { label: string; mark: string }> = {
  yes: { label: 'Free', mark: '✓' }, maybe: { label: 'Flexible', mark: '?' }, no: { label: 'Can’t', mark: '✕' },
  unknown: { label: 'Not answered', mark: '' },
};
type Brush = DayStatus | 'erase';
const BRUSHES: Brush[] = ['yes', 'maybe', 'no', 'erase'];
/** At least this many days either side of the trip, for early arrivals and late departures. */
const PAD = 5;

function useCalendarDays() {
  const { trip } = useTrip();
  const from = addDays(trip.windowStart, -PAD), to = addDays(trip.windowEnd, PAD);
  // Out to whole weeks, so the calendar starts on a Monday and ends on a Sunday.
  return range(addDays(from, -weekday(from)), addDays(to, 6 - weekday(to)));
}

export function Calendar() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') ?? 'mine';
  return (
    <div className="stack">
      <h1>Calendar</h1>
      <div className="segment" role="group" aria-label="Calendar view">
        {[['mine', 'My days'], ['group', 'Everyone']].map(([id, label]) => (
          <button key={id} aria-pressed={view === id} onClick={() => setParams({ view: id }, { replace: true })}>{label}</button>
        ))}
      </div>
      {view === 'mine' ? <Mine /> : <Group />}
    </div>
  );
}

/** The planned stop on a day. On a travel day the place you arrive in wins. */
function useStops() {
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
  return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#232a5c' : '#fff';
};

function City({ stop }: { stop: ReturnType<ReturnType<typeof useStops>> }) {
  if (!stop) return <span className="city" aria-hidden="true" />;
  const name = stop.name.split(/[\s&,]+/)[0];
  return <span className={name.length > 7 ? 'city long' : 'city'} aria-hidden="true" style={{ '--stop': stop.color, '--on-stop': readable(stop.color) } as React.CSSProperties}>{name}</span>;
}

/** Month grids covering the trip's possible range, weeks starting Monday. */
function Months({ days, cell }: { days: Day[]; cell: (d: Day) => React.ReactNode }) {
  const months = [...new Set(days.map((d) => d.slice(0, 7)))];
  return (
    <>
      {months.map((m) => {
        const inMonth = days.filter((d) => d.startsWith(m));
        return (
          <Fragment key={m}>
            <section className="month">
              <h3>{fmt(inMonth[0], { month: 'long', year: 'numeric' })}</h3>
              <div className="week head" aria-hidden="true">{['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((w) => <span key={w}>{w}</span>)}</div>
              <div className="week">
                {Array.from({ length: weekday(inMonth[0]) }, (_, i) => <span key={i} />)}
                {inMonth.map(cell)}
              </div>
            </section>
          </Fragment>
        );
      })}
    </>
  );
}

const within = (d: Day, from: Day | null, to: Day | null) => {
  const a = from ?? to, b = to ?? from;
  return !!a && !!b && d >= a && d <= b;
};

const noteDays = (n: Note) => {
  const [kind, x, y] = n.target.split(':');
  return kind === 'day' ? [x] : kind === 'range' ? range(x, y) : [];
};

function Mine() {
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
  const track = (value: typeof drag) => { dragRef.current = value; setDrag(value); };
  const dayAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]')?.dataset.day;
  const pending = new Set(drag ? range(drag.from, drag.to) : []);

  return (
    <>
      {away && <AwayNotice />}
      <fieldset className="locked stack" disabled={away}>
      <div className="stack">
      <div className="brushes" role="group" aria-label="What to mark">
        {BRUSHES.map((b) => <button key={b} className={`brush ${b}`} aria-pressed={brush === b} onClick={() => setBrush(b)}><span className="key" aria-hidden="true">{b === 'erase' ? <Icon name="undo" size={18} /> : STATUS[b].mark}</span>{b === 'erase' ? 'Clear' : STATUS[b].label}</button>)}
      </div>

      <div className="stack paint"
        onPointerDown={(e) => { const d = (e.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day; if (d && e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); track({ from: d, to: d }); } }}
        onPointerMove={(e) => { const cur = dragRef.current; if (!cur) return; const d = dayAt(e.clientX, e.clientY); if (d && d !== cur.to) { buzz('tick'); track({ from: cur.from, to: d }); } }}
        onPointerUp={() => { const cur = dragRef.current; if (cur) { if (cur.from !== cur.to) buzz('tap'); apply(range(cur.from, cur.to)); } track(null); }}
        onPointerCancel={() => track(null)}>
        <Months days={days} cell={(d) => {
          const s = statusOn(a, d);
          const stop = stopOf(d);
          const lands = within(d, a.arriveFrom, a.arriveTo), leaves = within(d, a.leaveFrom, a.leaveTo);
          const flight = lands ? <Icon name="land" size={15} /> : leaves ? <Icon name="leave" size={15} /> : null;
          // The days either side only show when you land or fly home.
          if (d < trip.windowStart || d > trip.windowEnd) return (
            <div key={d} className="day extra" role="img" aria-label={`${fmt(d)}, outside the trip${lands ? ', you land' : ''}${leaves ? ', you fly home' : ''}`}>
              <span className="num">{+d.slice(8)}</span><span className="glyph">{flight}</span><span />
            </div>
          );
          return (
            <button key={d} data-day={d} className={`day ${s === 'unknown' ? '' : s} ${pending.has(d) ? 'pending' : ''} ${d === todayDay ? 'today' : ''}`}
              aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${stop ? ` in ${stop.name}` : ''}: ${STATUS[s].label}${lands ? ', you land' : ''}${leaves ? ', you fly home' : ''}`}
              onClick={(e) => e.detail === 0 && apply([d])}>
              <span className="num">{+d.slice(8)}</span>
              <span className="glyph" aria-hidden="true">{flight ?? STATUS[s].mark}</span>
              <City stop={stop} />
            </button>
          );
        }} />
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
  const set = (kind: 'arrive' | 'leave', input: HTMLInputElement) => {
    const day = input.value;
    // While a year is being typed the field reports dates like 0002; wait for the whole thing.
    if (day && day < '2000') return;
    const lands = kind === 'arrive' ? day : a.arriveFrom ?? '', leaves = kind === 'leave' ? day : a.leaveFrom ?? '';
    if (lands && leaves && leaves < lands) {
      input.value = (kind === 'arrive' ? a.arriveFrom : a.leaveFrom) ?? '';
      return reportError('That would have you flying home before you land.');
    }
    saveAvailability(trip.id, me.id, kind === 'arrive' ? { arriveFrom: day || null, arriveTo: day || null } : { leaveFrom: day || null, leaveTo: day || null }, a);
  };
  return (
    <section className="panel stack">
      <h2>Your flights</h2>
      <div className="grid2">
        <label className="field"><span className="row tight"><Icon name="land" size={18} />I land</span><input type="date" key={a.arriveFrom ?? ''} defaultValue={a.arriveFrom ?? ''} onChange={(e) => set('arrive', e.target)} /></label>
        <label className="field"><span className="row tight"><Icon name="leave" size={18} />I fly home</span><input type="date" key={a.leaveFrom ?? ''} defaultValue={a.leaveFrom ?? ''} onChange={(e) => set('leave', e.target)} /></label>
      </div>
      <label className="field">Flying from
        <input key={a.origin} maxLength={80} defaultValue={a.origin} placeholder="City or airport"
          onBlur={(e) => e.target.value.trim() !== a.origin && saveAvailability(trip.id, me.id, { origin: e.target.value.trim() }, a)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      </label>
    </section>
  );
}

/** Calendar notes in date order. New ones are written by tapping a day here, under Everyone. */
function Notes({ notes, title }: { notes: Note[]; title: string }) {
  if (!notes.length) return null;
  return (
    <section className="panel stack">
      <h2>{title}</h2>
      <NoteTimeline notes={notes} />
    </section>
  );
}

function Group() {
  const { trip, members, availability, notes } = useTrip();
  const days = useCalendarDays();
  const stopOf = useStops();
  const [open, setOpen] = useState<{ day: Day; from: HTMLElement } | null>(null);
  const ids = members.map((m) => m.id);
  const counts = Object.fromEntries(dayCounts(ids, availability, days).map((c) => [c.day, c]));
  const calendarNotes = notes.filter((n) => noteDays(n).length > 0);
  /** 0 nobody, 5 everyone. */
  const heat = (yes: number) => (!yes ? 0 : yes === ids.length ? 5 : Math.ceil((yes / ids.length) * 4));

  return (
    <>
      <p className="small soft">Tap a day to see who is free and to add a note.</p>
      <div className="legend" aria-hidden="true"><span>Nobody</span>{[0, 1, 2, 3, 4, 5].map((h) => <i key={h} className={`h${h}`} />)}<span>Everyone free</span></div>
      <div className="stack heatmap">
        <Months days={days}
          cell={(d) => {
            if (d < trip.windowStart || d > trip.windowEnd) {
              const landing = members.filter((m) => within(d, availability[m.id].arriveFrom, availability[m.id].arriveTo));
              const leaving = members.filter((m) => within(d, availability[m.id].leaveFrom, availability[m.id].leaveTo));
              const text = [landing.length && `Landing: ${landing.map((m) => m.name).join(', ')}`, leaving.length && `Flying home: ${leaving.map((m) => m.name).join(', ')}`].filter(Boolean).join('. ');
              return (
                <div key={d} className="day heat extra" role="img" title={text || undefined} aria-label={`${fmt(d)}, outside the trip${text ? `. ${text}` : ''}`}>
                  <span className="num">{+d.slice(8)}</span>
                  <span className="count">{landing.length > 0 && <Icon name="land" size={15} />}{leaving.length > 0 && <Icon name="leave" size={15} />}</span>
                </div>
              );
            }
            const c = counts[d], stop = stopOf(d), h = heat(c.yes);
            return (
              <button key={d} className={`day heat h${h} ${calendarNotes.some((n) => noteDays(n).includes(d)) ? 'has-note' : ''}`} aria-haspopup="dialog" onClick={(e) => setOpen({ day: d, from: e.currentTarget })}
                aria-label={`${fmt(d)}${stop ? ` in ${stop.name}` : ''}: ${c.yes} free, ${c.maybe} flexible, ${c.no} can’t, ${c.unknown} unknown`}>
                <span className="num">{+d.slice(8)}</span>
                <span className="count">{h === 5 ? '★' : c.yes || ''}</span>
              </button>
            );
          }} />
      </div>
      {open && <DayPanel key={open.day} day={open.day} from={open.from} stop={stopOf(open.day)?.name} onClose={() => setOpen(null)} />}
      <Notes notes={calendarNotes} title="Notes" />
    </>
  );
}

function DayPanel({ day, stop, from, onClose }: { day: Day; stop?: string; from: HTMLElement; onClose: () => void }) {
  const { me, members, availability, notes } = useTrip();
  const onDay = notes.filter((n) => noteDays(n).includes(day));
  const title = fmt(day, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <Morph from={from} label={title} onClose={onClose} head={
      <>
        <span className="morph-date" aria-hidden="true">{+day.slice(8)}</span>
        <div>
          <h2>{fmt(day, { weekday: 'long' })}</h2>
          <p>{fmt(day, { month: 'long' })}{stop && `, ${stop}`}</p>
        </div>
      </>
    }>
      {(['yes', 'maybe', 'no', 'unknown'] as const).map((s) => {
        const who = members.filter((m) => statusOn(availability[m.id], day) === s);
        return who.length ? (
          <section key={s} className={`there-group ${s}`}>
            <h3>{STATUS[s].label}<span>{who.length}</span></h3>
            <ul>{who.map((m) => {
              const a = availability[m.id];
              const flight = within(day, a.arriveFrom, a.arriveTo) ? ', lands' : within(day, a.leaveFrom, a.leaveTo) ? ', flies home' : '';
              return <li key={m.id}><Person id={m.id} className="pill" face={<><Avatar name={m.name} photo={m.photo} size={28} />{m.name}{flight}</>} /></li>;
            })}</ul>
          </section>
        ) : null;
      })}
      <NoteTimeline notes={onDay.filter((n) => n.memberId !== me.id)} />
      <NoteEditor target={`day:${day}`} />
    </Morph>
  );
}
