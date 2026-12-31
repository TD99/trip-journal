import type { Day } from './types.ts';

// All arithmetic is in UTC on date-only strings, so a viewer's timezone can never move a day.
const DAY_MS = 86_400_000;
export const toMs = (d: Day) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const fromMs = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: Day, n: number): Day => fromMs(toMs(d) + n * DAY_MS);
export const diffDays = (a: Day, b: Day) => Math.round((toMs(b) - toMs(a)) / DAY_MS);
export const isDay = (s: unknown): s is Day => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromMs(toMs(s)) === s;

/** Inclusive range in either direction. */
export function range(a: Day, b: Day): Day[] {
  const [start, end] = a <= b ? [a, b] : [b, a];
  const out: Day[] = [];
  for (let d = start; d <= end && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/** 0 = Monday. */
export const weekday = (d: Day) => (new Date(toMs(d)).getUTCDay() + 6) % 7;

export function fmt(d: Day, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: 'UTC' }).format(toMs(d));
}

export function fmtRange(a: Day, b: Day) {
  if (a === b) return fmt(a);
  return a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8)}–${fmt(b)}` : `${fmt(a)} – ${fmt(b)}`;
}

/** Today's calendar date in the given timezone. */
export function today(timezone: string, now = Date.now()): Day {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** How many days around a trip its calendar shows and flights may fall on. The database rules hold the same limit. */
export const EXTRA_DAYS = { usual: 5, max: 30 };

/** The first and last day anybody may arrive or leave. */
export function travelWindow(trip: { windowStart: string; windowEnd: string; extraDays?: number }) {
  const extra = trip.extraDays ?? EXTRA_DAYS.usual;
  return { first: addDays(trip.windowStart, -extra), last: addDays(trip.windowEnd, extra) };
}
