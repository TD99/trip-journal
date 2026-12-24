import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  collection, collectionGroup, doc, onSnapshot, query, Timestamp, where,
  type Query,
} from 'firebase/firestore';
import { db } from './firebase.ts';
import { reportError } from './sync.ts';
import {
  emptyAvailability, type Access, type Availability, type Ballots, type Decision, type Idea, type Member, type Note, type Trip,
} from '../domain/types.ts';
import { range, isDay } from '../domain/dates.ts';

type Docs<T> = (T & { id: string })[] | null;

/** Live query. null while loading; a refused or failed read shows an error and yields nothing. */
function useQuery<T>(make: () => Query | null, deps: unknown[]): Docs<T> {
  const [data, setData] = useState<Docs<T>>(null);
  useEffect(() => {
    setData(null);
    const q = make();
    if (!q) { setData([]); return; }
    return onSnapshot(q,
      (s) => setData(s.docs.map((d) => ({ ...(d.data({ serverTimestamps: 'estimate' }) as T), id: d.id }))),
      (e) => {
        console.error(e);
        // A refusal means "not on the guest list", which has its own screen.
        if (e.code !== 'permission-denied') reportError('Some trip data could not be loaded.');
        setData([]);
      });
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}

function useTripDoc(tripId: string) {
  const [trip, setTrip] = useState<Trip | null | 'missing'>(null);
  useEffect(() => onSnapshot(doc(db, 'trips', tripId),
    (s) => setTrip(s.exists() ? ({ ...(s.data() as Trip), id: s.id }) : 'missing'),
    () => setTrip('missing')), [tripId]);
  return trip;
}

export function useMyTrips(email: string) {
  const access = useQuery<Access>(() => query(collectionGroup(db, 'access'), where('email', '==', email)), [email]);
  // null marks a trip that can no longer be read, so it never holds up the list.
  const [trips, setTrips] = useState<Record<string, Trip | null>>({});
  useEffect(() => {
    const offs = (access ?? []).map((a) => onSnapshot(doc(db, 'trips', a.tripId),
      (s) => setTrips((t) => ({ ...t, [a.tripId]: s.exists() ? { ...(s.data() as Trip), id: s.id } : null })),
      () => setTrips((t) => ({ ...t, [a.tripId]: null }))));
    return () => offs.forEach((off) => off());
  }, [access]);
  if (!access || access.some((a) => trips[a.tripId] === undefined)) return null;
  return access.flatMap((a) => (trips[a.tripId] ? [{ trip: trips[a.tripId]!, role: a.role }] : []))
    .sort((a, b) => a.trip.windowStart.localeCompare(b.trip.windowStart));
}

export const useCanCreate = (email: string) => {
  const [can, setCan] = useState(false);
  useEffect(() => onSnapshot(doc(db, 'creators', email), (s) => setCan(s.exists()), () => setCan(false)), [email]);
  return can;
};

const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : (v as number | null));
const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]));

function useTripState(tripId: string, me: { email: string; memberId: string }) {
  const trip = useTripDoc(tripId);
  const sub = (...path: string[]) => collection(db, 'trips', tripId, ...path);
  const members = useQuery<Member>(() => sub('members'), [tripId]);
  const availabilityDocs = useQuery<Availability>(() => sub('availability'), [tripId]);
  const ideaDocs = useQuery<Idea>(() => sub('ideas'), [tripId]);
  const ballotDocs = useQuery<{ votes: Ballots[string] }>(() => sub('ballots'), [tripId]);
  const decisionDocs = useQuery<{ decision: Decision }>(() => sub('decisions'), [tripId]);
  const noteDocs = useQuery<Note>(() => sub('notes'), [tripId]);
  const planning = useQuery<{ text: string }>(() => sub('planning'), [tripId]);

  const self = members?.find((m) => m.id === me.memberId);
  const isOrganizer = self?.role === 'organizer';

  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);

  return useMemo(() => {
    if (!trip || !members || !availabilityDocs || !ideaDocs || !ballotDocs || !noteDocs || !planning || !decisionDocs) return null;
    if (trip === 'missing' || !self) return 'missing' as const;
    const availability: Record<string, Availability> = Object.fromEntries(members.map((m) => [m.id, emptyAvailability()]));
    for (const a of availabilityDocs) availability[a.id] = { ...emptyAvailability(), ...a };
    const roster = members.filter((m) => !m.removed).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    // Someone who is not coming drops out of every group view. Nothing is deleted: change the answer and it is all back.
    const away = new Set(roster.filter((m) => m.rsvp === 'no').map((m) => m.id));
    return {
      // Any traveller can write the route, so take only stops that are whole.
      trip: {
        ...trip,
        route: trip.route.filter((b) => typeof b?.name === 'string' && isDay(b.start) && isDay(b.end))
          .map((b) => (/^#[0-9a-f]{6}$/i.test(b.color ?? '') ? b : { ...b, color: undefined })),
      },
      me: self, isOrganizer, now,
      /** Who takes part: group counts, calendars and votes use this. */
      members: roster.filter((m) => !away.has(m.id)),
      /** Everyone on the list, including those not coming. */
      roster,
      allMembers: byId(members),
      names: Object.fromEntries(members.map((m) => [m.id, m.name])),
      availability,
      days: range(trip.windowStart, trip.windowEnd),
      ideas: ideaDocs,
      /** What people vote on. */
      cards: byId(ideaDocs.filter((i) => i.status === 'published')),
      ballots: Object.fromEntries(ballotDocs.map((b) => [b.id,
        Object.fromEntries(Object.entries(b.votes ?? {}).map(([idea, v]) => [idea, { ...v, t: millis(v.t) ?? Date.now() }])),
      ])) as Ballots,
      decisions: Object.fromEntries(decisionDocs.map((d) => [d.id, d.decision])) as Record<string, Decision>,
      /** Your own notes stay visible to you. */
      notes: noteDocs.filter((n) => n.memberId === me.memberId || !away.has(n.memberId)),
      planningNotes: planning.find((p) => p.id === 'notes')?.text ?? '',
    };
  }, [trip, members, availabilityDocs, ideaDocs, ballotDocs, noteDocs, planning, decisionDocs, self, isOrganizer, now, me.memberId]);
}
export type TripState = Exclude<ReturnType<typeof useTripState>, null | 'missing'>;
const Ctx = createContext<TripState | null>(null);
export const useTrip = () => useContext(Ctx)!;

export function TripProvider({ tripId, me, loading, missing, children }: {
  tripId: string; me: { email: string; memberId: string }; loading: ReactNode; missing: ReactNode; children: ReactNode;
}) {
  const state = useTripState(tripId, me);
  if (state === null) return loading;
  if (state === 'missing') return missing;
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useAccessList(tripId: string, enabled: boolean) {
  return useQuery<Access>(() => (enabled ? collection(db, 'trips', tripId, 'access') : null), [tripId, enabled]);
}
