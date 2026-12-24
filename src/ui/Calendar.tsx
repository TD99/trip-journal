import { Fragment, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { saveAvailability, type AvailabilityPatch } from '../data/actions.ts';
import { reportError } from '../data/sync.ts';
import { answeredShare, dayCounts, statusOn } from '../domain/availability.ts';
import { fmt, range, today, weekday } from '../domain/dates.ts';
import type { Availability, Day, DayStatus, Note, RouteBlock } from '../domain/types.ts';
import { Avatar, Icon, type IconName } from './bits.tsx';
import { NoteEditor, NoteList, targetLabel } from './Notes.tsx';

const STATUS: Record<string, { label: string; mark: string }> = {
  yes: { label: 'Free', mark: '✓' }, maybe: { label: 'Flexible', mark: '~' }, no: { label: 'Can’t', mark: '✕' },
  unknown: { label: 'Not answered', mark: '' },
};
type Brush = DayStatus | 'erase' | 'arrive' | 'leave' | 'note';
const BRUSHES: { id: Brush; label: string; icon?: IconName; hint: string }[] = [
  { id: 'yes', label: 'Free', hint: 'Tap a day or drag across several. Tap again to clear it.' },
  { id: 'maybe', label: 'Flexible', hint: 'Days you could probably make work.' },
  { id: 'no', label: 'Can’t', hint: 'Days you are definitely away.' },
  { id: 'erase', label: 'Clear', hint: 'Sets days back to not answered, and removes flights on them.' },
  { id: 'arrive', label: 'I land', icon: 'land', hint: 'Tap your landing day, or drag across the days you might land.' },
  { id: 'leave', label: 'I fly home', icon: 'leave', hint: 'Tap the day you fly home, or drag across the possible days.' },
  { id: 'note', label: 'Note', icon: 'pen', hint: 'Tap or drag the days your note is about.' },
];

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
  return (d: Day): (RouteBlock & { hue: number }) | undefined => {
    let found;
    for (const [i, b] of trip.route.entries()) if (d >= b.start && d <= b.end) found = { ...b, hue: (i * 67 + 8) % 360 };
    return found;
  };
}

function City({ stop }: { stop: ReturnType<ReturnType<typeof useStops>> }) {
  if (!stop) return <span className="city" aria-hidden="true" />;
  const name = stop.name.split(/[\s&,]+/)[0];
  return <span className={name.length > 7 ? 'city long' : 'city'} aria-hidden="true" style={{ '--stop': `hsl(${stop.hue} 70% 52%)` } as React.CSSProperties}>{name}</span>;
}

/** Month grids covering the trip's possible range, weeks starting Monday. */
function Months({ days, cell, after }: { days: Day[]; cell: (d: Day) => React.ReactNode; after?: (month: string) => React.ReactNode }) {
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
            {after?.(m)}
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

/** What painting these days with this brush changes. null when it would put the flights out of order. */
function paint(a: Availability, brush: Exclude<Brush, 'note'>, list: Day[]): AvailabilityPatch | null {
  const from = list[0], to = list.at(-1)!;
  if (brush === 'arrive') {
    if (a.arriveFrom === from && a.arriveTo === to) return { arriveFrom: null, arriveTo: null };
    const home = a.leaveFrom ?? a.leaveTo;
    return home && to > home ? null : { arriveFrom: from, arriveTo: to };
  }
  if (brush === 'leave') {
    if (a.leaveFrom === from && a.leaveTo === to) return { leaveFrom: null, leaveTo: null };
    const landed = a.arriveTo ?? a.arriveFrom;
    return landed && from < landed ? null : { leaveFrom: from, leaveTo: to };
  }
  const clear = brush === 'erase' || (list.length === 1 && a.days[from] === brush);
  const patch: AvailabilityPatch = { days: Object.fromEntries(list.map((d) => [d, clear ? null : (brush as DayStatus)])) };
  if (brush === 'erase') {
    if (list.some((d) => within(d, a.arriveFrom, a.arriveTo))) Object.assign(patch, { arriveFrom: null, arriveTo: null });
    if (list.some((d) => within(d, a.leaveFrom, a.leaveTo))) Object.assign(patch, { leaveFrom: null, leaveTo: null });
  }
  return patch;
}

function Mine() {
  const { trip, me, days, availability, notes, now } = useTrip();
  const a = availability[me.id];
  const stopOf = useStops();
  const [brush, setBrush] = useState<Brush>('yes');
  const [drag, setDrag] = useState<{ from: Day; to: Day } | null>(null);
  const dragRef = useRef<typeof drag>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const share = answeredShare(a, trip.windowStart, trip.windowEnd);
  const myNotes = notes.filter((n) => n.memberId === me.id && !n.target.startsWith('idea:'));
  const noted = new Set(myNotes.flatMap(noteDays));
  const todayDay = today(trip.timezone, now);

  const apply = (list: Day[]) => {
    if (brush === 'note') {
      // Tapping a day that already has a note opens that note.
      const existing = list.length === 1 && myNotes.find((n) => noteDays(n).includes(list[0]));
      return setNoteFor(existing ? existing.target : list.length > 1 ? `range:${list[0]}:${list.at(-1)}` : `day:${list[0]}`);
    }
    const patch = paint(a, brush, list);
    if (!patch) return reportError('That would have you flying home before you land.');
    saveAvailability(trip.id, me.id, patch);
  };
  const track = (value: typeof drag) => { dragRef.current = value; setDrag(value); };
  const dayAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]')?.dataset.day;
  const pending = new Set(drag ? range(drag.from, drag.to) : []);
  const active = BRUSHES.find((b) => b.id === brush)!;

  return (
    <>
      <div className="toolbar">
        <div className="brushes" role="group" aria-label="What to mark">
          {BRUSHES.map((b) => (
            <button key={b.id} className={`brush ${b.id}`} aria-pressed={brush === b.id} onClick={() => { setBrush(b.id); setNoteFor(null); }}>
              {b.icon ? <Icon name={b.icon} size={18} /> : <i className={`swatch ${b.id}`} />}{b.label}
            </button>
          ))}
        </div>
        <p className="small soft">{active.hint}</p>
      </div>

      <div className="stack paint"
        onPointerDown={(e) => { const d = (e.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day; if (d && e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); track({ from: d, to: d }); } }}
        onPointerMove={(e) => { const cur = dragRef.current; if (!cur) return; const d = dayAt(e.clientX, e.clientY); if (d && d !== cur.to) track({ from: cur.from, to: d }); }}
        onPointerUp={() => { const cur = dragRef.current; if (cur) apply(range(cur.from, cur.to)); track(null); }}
        onPointerCancel={() => track(null)}>
        <Months days={days} cell={(d) => {
          const s = statusOn(a, d);
          const stop = stopOf(d);
          const lands = within(d, a.arriveFrom, a.arriveTo), leaves = within(d, a.leaveFrom, a.leaveTo);
          return (
            <button key={d} data-day={d} className={`day ${s === 'unknown' ? '' : s} ${pending.has(d) ? 'pending' : ''} ${noted.has(d) ? 'has-note' : ''} ${d === todayDay ? 'today' : ''}`}
              aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${stop ? ` in ${stop.name}` : ''}: ${STATUS[s].label}${lands ? ', you land' : ''}${leaves ? ', you fly home' : ''}${noted.has(d) ? ', has a note' : ''}`}
              onClick={(e) => e.detail === 0 && apply([d])}>
              <span className="num">{+d.slice(8)}</span>
              <span className="mark" aria-hidden="true">{lands ? <Icon name="land" size={15} /> : leaves ? <Icon name="leave" size={15} /> : STATUS[s].mark}</span>
              <City stop={stop} />
            </button>
          );
        }} />
      </div>
      <p className="small soft">{share.answered} of {share.total} days answered{a.origin && `, flying from ${a.origin}`}.</p>

      {brush === 'arrive' && (
        <label className="field">Flying from
          <input key={a.origin} maxLength={80} defaultValue={a.origin} placeholder="City or airport"
            onBlur={(e) => e.target.value.trim() !== a.origin && saveAvailability(trip.id, me.id, { origin: e.target.value.trim() })}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
      )}

      {noteFor && (
        <section className="panel stack composer" ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>
          <h3>Note on {targetLabel(noteFor)}</h3>
          <NoteEditor key={noteFor} target={noteFor} autoFocus onDone={() => setNoteFor(null)} />
        </section>
      )}

      <section className="panel stack">
        <div className="row between"><h2>Your notes</h2>{!myNotes.some((n) => n.target === 'trip') && <button className="btn quiet small" onClick={() => setNoteFor('trip')}>Note on the whole trip</button>}</div>
        {myNotes.length ? <NoteList notes={myNotes} /> : <p className="soft small">Pick the Note brush, then choose days. Everyone on the trip can read notes.</p>}
      </section>
    </>
  );
}

function Group() {
  const { members, availability, days, notes } = useTrip();
  const stopOf = useStops();
  const [open, setOpen] = useState<Day | null>(null);
  const ids = members.map((m) => m.id);
  const counts = Object.fromEntries(dayCounts(ids, availability, days).map((c) => [c.day, c]));
  const calendarNotes = notes.filter((n) => !n.target.startsWith('idea:'));

  return (
    <>
      <Months days={days}
        cell={(d) => {
          const c = counts[d], level = ids.length ? c.yes / ids.length : 0, stop = stopOf(d);
          return (
            <button key={d} className={`day heat ${calendarNotes.some((n) => noteDays(n).includes(d)) ? 'has-note' : ''}`} aria-expanded={open === d} onClick={() => setOpen(open === d ? null : d)}
              style={{ background: c.yes ? `color-mix(in oklab, var(--pine) ${25 + level * 75}%, var(--card))` : 'var(--card)', color: level > 0.4 ? '#fff' : 'var(--ink)' }}
              aria-label={`${fmt(d)}${stop ? ` in ${stop.name}` : ''}: ${c.yes} free, ${c.maybe} flexible, ${c.no} can’t, ${c.unknown} unknown`}>
              <span className="num">{+d.slice(8)}</span>
              <span className="mark">{c.yes}{c.maybe ? `+${c.maybe}` : ''}</span>
              <City stop={stop} />
            </button>
          );
        }}
        after={(month) => open?.startsWith(month) && <DayPanel day={open} stop={stopOf(open)?.name} />} />
      <p className="small soft">Darker means more people are free.</p>
      {calendarNotes.length > 0 && (
        <section className="panel stack">
          <h2>Notes</h2>
          <NoteList notes={calendarNotes} />
        </section>
      )}
    </>
  );
}

function DayPanel({ day, stop }: { day: Day; stop?: string }) {
  const { me, members, availability, notes } = useTrip();
  const onDay = notes.filter((n) => noteDays(n).includes(day));
  return (
    <section className="panel stack composer" ref={(el) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })} aria-live="polite">
      <h3>{fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}{stop && `, ${stop}`}</h3>
      {(['yes', 'maybe', 'no', 'unknown'] as const).map((s) => {
        const who = members.filter((m) => statusOn(availability[m.id], day) === s);
        return who.length ? (
          <div key={s} className="who">
            <i className={`swatch ${s}`} /><strong>{STATUS[s].label}</strong>
            <ul>{who.map((m) => {
              const a = availability[m.id];
              const flight = within(day, a.arriveFrom, a.arriveTo) ? ', lands' : within(day, a.leaveFrom, a.leaveTo) ? ', flies home' : '';
              return <li key={m.id}><Avatar name={m.name} photo={m.photo} size={24} />{m.name}{flight}</li>;
            })}</ul>
          </div>
        ) : null;
      })}
      {onDay.length > 0 && <NoteList notes={onDay} />}
      {!onDay.some((n) => n.memberId === me.id) && <NoteEditor key={day} target={`day:${day}`} />}
    </section>
  );
}
