import { useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { dayCounts, statusOn } from '../domain/availability.ts';
import { diffDays, fmt, range } from '../domain/dates.ts';
import { stopColor, type Day } from '../domain/types.ts';
import { Avatar, Icon } from './bits.tsx';
import { Person } from './Person.tsx';
import { Morph } from './Morph.tsx';
import { WindowGuard } from './Guard.tsx';
import { NoteEditor, NoteTimeline } from './Notes.tsx';
import { useSheet } from './useSheet.ts';
import { STATUS, useCalendarDays, useStops, Months, within, noteDays, Notes } from './CalendarParts.tsx';

export function Group() {
  const { trip, members, availability, notes } = useTrip();
  const days = useCalendarDays();
  const stopOf = useStops();
  const { sheet, show, hide } = useSheet();
  // The open day is part of the address. Its window grows out of what was pressed, or after a reload, out of that day.
  const asked = sheet?.startsWith('day.') ? sheet.slice(4) : null;
  const day = asked && asked >= trip.windowStart && asked <= trip.windowEnd ? asked : null;
  const pressed = useRef<HTMLElement | null>(null);
  const [from, setFrom] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!day) return setFrom(null);
    const tile = () => document.querySelector<HTMLElement>(`[data-day="${day}"], .cursor`) ?? document.querySelector<HTMLElement>('.page');
    // Back and Forward can bring up another day than the one last pressed.
    const last = pressed.current;
    setFrom(last?.isConnected && (last.dataset.day ?? day) === day ? last : tile());
  }, [day]);
  const openDay = (d: Day, el: HTMLElement) => {
    pressed.current = el;
    show(`day.${d}`);
  };
  const ids = members.map((m) => m.id);
  const counts = Object.fromEntries(dayCounts(ids, availability, days).map((c) => [c.day, c]));
  const calendarNotes = notes.filter((n) => noteDays(n).length > 0);
  const [params, setParams] = useSearchParams();
  // The timeline is read with a mouse: days are too narrow to pick with a finger.
  const touch = matchMedia('(pointer: coarse)').matches;
  const by = touch ? '' : (params.get('by') ?? '');
  /** 0 nobody, 5 everyone. */
  const heat = (yes: number) => (!yes ? 0 : yes === ids.length ? 5 : Math.ceil((yes / ids.length) * 4));

  return (
    <>
      {!touch && (
        <div className="segment compact by" role="group" aria-label="Show as">
          {[
            ['', 'Month'],
            ['people', 'Per person'],
          ].map(([id, label]) => (
            <button
              key={id}
              aria-pressed={by === id}
              onClick={() => {
                if (by !== id) setParams({ view: 'group', ...(id && { by: id }) });
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {by === 'people' ? (
        <Gantt onDay={openDay} />
      ) : (
        <div className="swap">
          <div className="legend" aria-hidden="true">
            <span>Nobody</span>
            {[0, 1, 2, 3, 4, 5].map((h) => (
              <i key={h} className={`h${h}`} />
            ))}
            <span>Everyone free</span>
          </div>
          <div className="stack heatmap">
            <Months
              days={days}
              cell={(d) => {
                if (d < trip.windowStart || d > trip.windowEnd) {
                  const landing = members.filter((m) => within(d, availability[m.id].arriveFrom, availability[m.id].arriveTo));
                  const leaving = members.filter((m) => within(d, availability[m.id].leaveFrom, availability[m.id].leaveTo));
                  const text = [landing.length && `Landing: ${landing.map((m) => m.name).join(', ')}`, leaving.length && `Flying home: ${leaving.map((m) => m.name).join(', ')}`]
                    .filter(Boolean)
                    .join('. ');
                  return (
                    <div key={d} className="day heat extra" role="img" title={text || undefined} aria-label={`${fmt(d)}, outside the trip${text ? `. ${text}` : ''}`}>
                      <span className="num">{+d.slice(8)}</span>
                      <span className="count">
                        {landing.length > 0 && <Icon name="land" size={15} />}
                        {leaving.length > 0 && <Icon name="leave" size={15} />}
                      </span>
                    </div>
                  );
                }
                const c = counts[d],
                  stop = stopOf(d),
                  h = heat(c.yes);
                return (
                  <button
                    key={d}
                    className={`day heat h${h} ${calendarNotes.some((n) => noteDays(n).includes(d)) ? 'has-note' : ''}`}
                    aria-haspopup="dialog"
                    data-day={d}
                    onClick={(e) => openDay(d, e.currentTarget)}
                    aria-label={`${fmt(d)}${stop ? ` in ${stop.name}` : ''}: ${c.yes} free, ${c.maybe} tentative, ${c.no} can’t, ${c.unknown} unknown`}
                  >
                    <span className="num">{+d.slice(8)}</span>
                    <span className="count">{h === 5 ? '★' : c.yes || ''}</span>
                  </button>
                );
              }}
            />
          </div>
        </div>
      )}
      {day && from && (
        <WindowGuard key={day} part="a day" onClose={hide}>
          <DayPanel day={day} from={from} stop={stopOf(day)?.name} onClose={hide} />
        </WindowGuard>
      )}
      <Notes notes={calendarNotes} title="Notes" />
    </>
  );
}

/** One line per person across the trip: solid where they are free, dashed with a question mark where unsure. */
function Gantt({ onDay }: { onDay: (day: Day, from: HTMLElement) => void }) {
  const { trip, members, availability, notes } = useTrip();
  const days = range(trip.windowStart, trip.windowEnd);
  // Each day is a slot of the same width: `edge` is where it starts, `at` its middle.
  const edge = (i: number) => (100 * i) / days.length;
  const at = (i: number) => edge(i + 0.5);
  const rows = members.map((m) => {
    const runs: { s: 'yes' | 'maybe'; from: number; to: number }[] = [];
    days.forEach((d, i) => {
      const s = statusOn(availability[m.id], d);
      if (s !== 'yes' && s !== 'maybe') return;
      const last = runs.at(-1);
      if (last && last.s === s && last.to === i - 1) last.to = i;
      else runs.push({ s, from: i, to: i });
    });
    const said = days.some((d) => statusOn(availability[m.id], d) !== 'unknown');
    return { m, runs, said };
  });
  // Mark the trip's ends and every date somebody joins or leaves, as far as the labels fit.
  const changes = rows.flatMap((r) => r.runs.flatMap((x) => [x.from, x.to]));
  const ticks = [0, days.length - 1];
  for (const i of [...new Set(changes)].sort((a, b) => a - b)) if (ticks.every((t) => Math.abs(at(t) - at(i)) >= 18)) ticks.push(i);
  const short = (i: number) => fmt(days[i], { day: 'numeric', month: 'short' });
  // One day is picked out across every line: under the mouse, under a finger, or stepped to with the arrow keys.
  const [at_, setAt] = useState<number | null>(null);
  const noted = new Set(notes.flatMap(noteDays));
  const dayAt = (e: React.PointerEvent | React.MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(days.length - 1, Math.floor(((e.clientX - box.left) / box.width) * days.length)));
  };
  // The day window grows out of the marker line.
  const marker = useRef<HTMLElement>(null);
  const openDay = (i: number) => requestAnimationFrame(() => onDay(days[i], marker.current!));
  // With a mouse a click opens the day. A finger first picks it, by tapping or sliding, and a second tap opens it.
  const press = useRef({ type: 'mouse', was: null as number | null });
  const pick = {
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' || e.currentTarget.hasPointerCapture(e.pointerId)) setAt(dayAt(e));
    },
    onPointerDown: (e: React.PointerEvent) => {
      press.current = { type: e.pointerType, was: at_ };
      e.currentTarget.setPointerCapture(e.pointerId);
      setAt(dayAt(e));
    },
    onPointerLeave: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') setAt(null);
    },
    onClick: (e: React.MouseEvent) => {
      const i = dayAt(e);
      setAt(i);
      if (press.current.type === 'mouse' || press.current.was === i) openDay(i);
    },
  };
  const keys = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) {
      e.preventDefault();
      setAt((i) => Math.max(0, Math.min(days.length - 1, (i ?? 0) + step)));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openDay(at_ ?? 0);
    }
  };
  const free = at_ === null ? 0 : members.filter((m) => statusOn(availability[m.id], days[at_]) === 'yes').length;
  const last = useRef(0);
  if (at_ !== null) last.current = at_;
  // Unsure days that run on into free ones are one line that changes its stroke, not two that nearly touch.
  const drawn = (runs: (typeof rows)[number]['runs']) =>
    runs.map((r, i) => {
      const before = r.s === 'maybe' && runs[i - 1]?.to === r.from - 1,
        after = r.s === 'maybe' && runs[i + 1]?.from === r.to + 1;
      return { ...r, start: before ? r.from - 1 : r.from, end: after ? r.to + 1 : r.to, join: `${before ? 'joined-start' : ''} ${after ? 'joined-end' : ''}` };
    });
  // The bubble sits over its day without running past either end; its point stays on the day.
  const over = `clamp(20px, ${at(last.current)}%, 100% - 20px)`;
  return (
    <section className="panel gantt swap">
      {/* The names take no more room than the longest one needs. */}
      <div className="gantt-body" style={{ '--names': `min(9rem, calc(3rem + ${Math.max(...members.map((m) => m.name.length))}ch))` } as React.CSSProperties}>
        {/* Dates and the picked day are drawn once, behind every row, so each is a single unbroken line. */}
        <div className="gantt-row gantt-lines" aria-hidden="true">
          <span />
          <div className="track">
            {ticks.map((i) => (
              <i key={i} className="guide" style={{ left: `${at(i)}%` }} />
            ))}
            <i ref={marker} className={`cursor ${at_ === null ? 'off' : ''}`} style={{ left: `${at(last.current)}%` }} />
          </div>
        </div>
        <div className="gantt-row axis">
          <span />
          <div className="gantt-axis">
            {at_ !== null && (
              // It slides along with the marker and never past either end.
              <button type="button" className="gantt-read" style={{ left: `${at(at_)}%`, translate: `calc(-1 * ${over}) 0`, '--point': over } as React.CSSProperties} onClick={() => openDay(at_)}>
                <strong>{short(at_)}</strong> {free} free <Icon name="down" size={14} />
              </button>
            )}
            <div
              className="track"
              tabIndex={0}
              role="slider"
              aria-label="Day"
              aria-valuemin={0}
              aria-valuemax={days.length - 1}
              aria-valuenow={at_ ?? 0}
              aria-valuetext={`${short(at_ ?? 0)}, ${free} free`}
              onKeyDown={keys}
              {...pick}
            >
              {ticks.map((i) => (
                <span key={i} style={{ left: `${at(i)}%` }}>
                  {short(i)}
                </span>
              ))}
              {days.map((d, i) => noted.has(d) && <b key={d} className="noted" style={{ left: `${at(i)}%` }} />)}
            </div>
            {/* Where the group is on those dates, in the route's colours. */}
            <div className="gantt-stops" aria-hidden="true">
              {trip.route.map((b, i) => {
                const from = Math.max(0, diffDays(trip.windowStart, b.start)),
                  to = Math.min(days.length - 1, diffDays(trip.windowStart, b.end));
                // Travel days are shared, so a stop runs from the middle of its first day to the middle of its last.
                const left = from === 0 ? 0 : at(from),
                  right = to === days.length - 1 ? 100 : at(to);
                return right > left ? <i key={b.id} title={b.name} style={{ left: `${left}%`, width: `${right - left}%`, background: stopColor(b, i) }} /> : null;
              })}
            </div>
          </div>
        </div>
        <ul>
          {rows.map(({ m, runs, said }) => {
            const text = runs.length
              ? runs.map((r) => `${r.from === r.to ? short(r.from) : `${short(r.from)} to ${short(r.to)}`}${r.s === 'maybe' ? ' (unsure)' : ''}`).join(', ')
              : said
                ? 'Can’t make it'
                : 'No days marked';
            return (
              <li key={m.id} className="gantt-row">
                <Person
                  id={m.id}
                  className="pill"
                  face={
                    <>
                      <Avatar name={m.name} photo={m.photo} size={24} />
                      <span>{m.name}</span>
                    </>
                  }
                />
                <div className="track" role="img" aria-label={`${m.name}: ${text}`} {...pick}>
                  {drawn(runs).map((r) => (
                    <b key={r.from} className={`${r.s} ${r.join}`} style={{ left: `${edge(r.start)}%`, width: `${edge(r.end + 1) - edge(r.start)}%` }}>
                      <span>{r.s === 'maybe' ? '?' : `${r.to - r.from + 1} day${r.to > r.from ? 's' : ''}`}</span>
                    </b>
                  ))}
                  {!runs.length && <small>{text}</small>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function DayPanel({ day, stop, from, onClose }: { day: Day; stop?: string; from: HTMLElement; onClose: () => void }) {
  const { me, members, availability, notes } = useTrip();
  const onDay = notes.filter((n) => noteDays(n).includes(day));
  const title = fmt(day, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <Morph
      from={from}
      label={title}
      onClose={onClose}
      head={
        <>
          <span className="morph-date" aria-hidden="true">
            {+day.slice(8)}
          </span>
          <div>
            <h2>{fmt(day, { weekday: 'long' })}</h2>
            <p>
              {fmt(day, { month: 'long' })}
              {stop && `, ${stop}`}
            </p>
          </div>
        </>
      }
    >
      {(['yes', 'maybe', 'no', 'unknown'] as const).map((s) => {
        const who = members.filter((m) => statusOn(availability[m.id], day) === s);
        return who.length ? (
          <section key={s} className={`there-group ${s}`}>
            <h3>
              {STATUS[s].label}
              <span>{who.length}</span>
            </h3>
            <ul>
              {who.map((m) => {
                const a = availability[m.id];
                const flight = within(day, a.arriveFrom, a.arriveTo) ? ', lands' : within(day, a.leaveFrom, a.leaveTo) ? ', flies home' : '';
                return (
                  <li key={m.id}>
                    <Person
                      id={m.id}
                      className="pill"
                      face={
                        <>
                          <Avatar name={m.name} photo={m.photo} size={28} />
                          {m.name}
                          {flight}
                        </>
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null;
      })}
      <NoteTimeline notes={onDay.filter((n) => n.memberId !== me.id)} />
      <NoteEditor target={`day:${day}`} />
    </Morph>
  );
}
