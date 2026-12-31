import type { Availability, Day, EffectiveStatus, RouteBlock } from './types.ts';
import { range } from './dates.ts';

/**
 * What a member's entries say about being at the destination on one day.
 * Arrival and departure limits are hard conflicts outside them; inside an
 * approximate arrival/departure window a "yes" is only tentative. No entry is
 * "unknown" and is never treated as unavailable.
 */
export function statusOn(a: Availability | undefined, d: Day): EffectiveStatus {
  if (!a) return 'unknown';
  if ((a.arriveFrom && d < a.arriveFrom) || (a.leaveTo && d > a.leaveTo)) return 'no';
  const s = a.days[d] ?? 'unknown';
  const unsettled = (a.arriveTo && d < a.arriveTo) || (a.leaveFrom && d > a.leaveFrom);
  return s === 'yes' && unsettled ? 'maybe' : s;
}

/** Share of days in the trip's possible range that the member has said anything about. */
export function answeredShare(a: Availability | undefined, start: Day, end: Day) {
  const days = range(start, end);
  const answered = days.filter((d) => statusOn(a, d) !== 'unknown').length;
  return { answered, total: days.length, missing: days.length - answered };
}

export type Fit = 'full' | 'likely' | 'partial' | 'unsure' | 'away';

export interface MemberFit {
  memberId: string;
  fit: Fit;
  /** Days they can (or may) be there. */
  overlap: Day[];
  conflicts: Day[];
  missing: Day[];
  yesDays: number;
  maybeDays: number;
}

export function memberFit(memberId: string, a: Availability | undefined, days: Day[]): MemberFit {
  const r: MemberFit = { memberId, fit: 'unsure', overlap: [], conflicts: [], missing: [], yesDays: 0, maybeDays: 0 };
  for (const d of days) {
    const s = statusOn(a, d);
    if (s === 'yes') {
      r.yesDays++;
      r.overlap.push(d);
    } else if (s === 'maybe') {
      r.maybeDays++;
      r.overlap.push(d);
    } else if (s === 'no') r.conflicts.push(d);
    else r.missing.push(d);
  }
  if (r.conflicts.length) r.fit = r.overlap.length ? 'partial' : 'away';
  else if (r.missing.length) r.fit = 'unsure';
  else r.fit = r.maybeDays ? 'likely' : 'full';
  return r;
}

export interface DayCount {
  day: Day;
  yes: number;
  maybe: number;
  no: number;
  unknown: number;
}

export function dayCounts(ids: string[], avail: Record<string, Availability>, days: Day[]): DayCount[] {
  return days.map((day) => {
    const c: DayCount = { day, yes: 0, maybe: 0, no: 0, unknown: 0 };
    for (const id of ids) {
      const s = statusOn(avail[id], day);
      c[s]++;
    }
    return c;
  });
}

/** Who has said they can be there for some or all of a destination block. */
export function blockPresence(block: RouteBlock, ids: string[], avail: Record<string, Availability>) {
  const days = range(block.start, block.end);
  const fits = ids.map((id) => memberFit(id, avail[id], days));
  return {
    present: fits.filter((f) => f.overlap.length > 0),
    absent: fits.filter((f) => f.overlap.length === 0 && f.fit === 'away'),
    unknown: fits.filter((f) => f.overlap.length === 0 && f.fit !== 'away'),
  };
}

/** The stops of the route in an area, also where one stop names two, such as "Kyoto & Nara". */
export const stopsFor = (route: RouteBlock[], area: string) => route.filter((b) => !!area && (b.name === area || b.name.split(/\s*[&,]\s*/).includes(area)));

/**
 * Whether someone will be where an area's ideas are: any day of any visit that they have not ruled
 * out. Days not filled in count, and so does an area that is not on the route.
 */
export function isThere(a: Availability | undefined, route: RouteBlock[], area: string) {
  const stops = stopsFor(route, area);
  return !stops.length || stops.some((b) => range(b.start, b.end).some((d) => statusOn(a, d) !== 'no'));
}

/** The ideas someone is there for: the only ones they are asked about and counted on. */
export const ideasFor = <T extends { region: string }>(ideas: Record<string, T>, a: Availability | undefined, route: RouteBlock[]): Record<string, T> =>
  Object.fromEntries(Object.entries(ideas).filter(([, i]) => isThere(a, route, i.region)));
