import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  collection, collectionGroup, doc, limit, onSnapshot, orderBy, query, Timestamp, where,
  type Query,
} from 'firebase/firestore';
import { db } from './firebase.ts';
import { setActor } from './actions.ts';
import type { Entry } from '../domain/history.ts';
import { loading, reportError } from './sync.ts';
import {
  emptyAvailability, type Access, type Availability, type Ballots, type Decision, type Idea, type Member, type Note, type Role, type Trip,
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

/** The list as last seen, so going back to it is instant. */
let known: { email: string; trips: { trip: Trip; role: Role; memberId?: string }[] } | null = null;

export function useMyTrips(email: string) {
  const admin = useIsAdmin(email);
  const own = useQuery<Access>(() => query(collectionGroup(db, 'access'), where('email', '==', email)), [email]);
  // Website admins see every trip, on its guest list or not.
  const all = useQuery<Trip>(() => (admin ? collection(db, 'trips') : null), [admin]);
  const access = useMemo(() => (admin === null || !own || !all ? null : [
    ...own, ...all.filter((t) => !own.some((a) => a.tripId === t.id)).map((t) => ({ tripId: t.id, role: 'organizer' as const })),
  ]), [admin, own, all]);
  // null marks a trip that can no longer be read, so it never holds up the list.
  const [trips, setTrips] = useState<Record<string, Trip | null>>({});
  useEffect(() => {
    const offs = (access ?? []).map((a) => onSnapshot(doc(db, 'trips', a.tripId),
      (s) => setTrips((t) => ({ ...t, [a.tripId]: s.exists() ? { ...(s.data() as Trip), id: s.id } : null })),
      () => setTrips((t) => ({ ...t, [a.tripId]: null }))));
    return () => offs.forEach((off) => off());
  }, [access]);
  loading.step = admin === null ? 'your account' : !own ? 'your invitations' : !all ? 'the list of all trips' : 'your trips';
  if (!access || access.some((a) => trips[a.tripId] === undefined)) return known?.email === email ? known.trips : null;
  const list = access.flatMap((a) => (trips[a.tripId] ? [{ trip: trips[a.tripId]!, role: admin ? 'organizer' as const : a.role, memberId: (a as Partial<Access>).memberId }] : []))
    .sort((a, b) => a.trip.windowStart.localeCompare(b.trip.windowStart));
  known = { email, trips: list };
  return list;
}

/** null until known. */
export const useIsAdmin = (email: string) => {
  const [admin, setAdmin] = useState<boolean | null>(null);
  useEffect(() => onSnapshot(doc(db, 'admins', email), (s) => setAdmin(s.exists()), () => setAdmin(false)), [email]);
  return admin;
};

/** Your own entry on a trip's allowlist: null if you are not on it, undefined while loading. */
function useOwnAccess(tripId: string, email: string) {
  const [access, setAccess] = useState<Access | null | undefined>(undefined);
  useEffect(() => onSnapshot(doc(db, 'trips', tripId, 'access', email),
    (s) => setAccess(s.exists() ? (s.data() as Access) : null), () => setAccess(null)), [tripId, email]);
  return access;
}

const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : (v as number | null));
const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]));

function useTripState(tripId: string, me: { email: string; memberId: string }) {
  const admin = useIsAdmin(me.email);
  const access = useOwnAccess(tripId, me.email);
  const trip = useTripDoc(tripId);
  const sub = (...path: string[]) => collection(db, 'trips', tripId, ...path);
  const members = useQuery<Member>(() => sub('members'), [tripId]);
  const availabilityDocs = useQuery<Availability>(() => sub('availability'), [tripId]);
  const ideaDocs = useQuery<Idea>(() => sub('ideas'), [tripId]);
  const ballotDocs = useQuery<{ votes: Ballots[string] }>(() => sub('ballots'), [tripId]);
  const decisionDocs = useQuery<{ decision: Decision }>(() => sub('decisions'), [tripId]);
  const noteDocs = useQuery<Note>(() => sub('notes'), [tripId]);
  const planning = useQuery<{ text: string }>(() => sub('planning'), [tripId]);

  const myId = access?.memberId ?? me.memberId;
  setActor(myId);
  const listed = members?.find((m) => m.id === myId);
  const role: Role = admin ? 'organizer' : access?.role ?? 'viewer';

  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);

  const missingParts = Object.entries({ account: admin !== null, invitation: access !== undefined, trip, members, availability: availabilityDocs, ideas: ideaDocs, votes: ballotDocs, notes: noteDocs, planning, decisions: decisionDocs })
    .filter(([, there]) => !there).map(([name]) => name);
  if (missingParts.length) loading.step = `this trip’s ${missingParts.join(', ')}`;

  return useMemo(() => {
    if (admin === null || access === undefined || !trip || !members || !availabilityDocs || !ideaDocs || !ballotDocs || !noteDocs || !planning || !decisionDocs) return null;
    if (trip === 'missing' || (!admin && (!access || !listed))) return 'missing' as const;
    // A deleted trip is only there for those who can bring it back.
    if (trip.deleted && role !== 'organizer') return 'missing' as const;
    // A website admin who is not on the guest list runs the trip without being a traveller.
    const self: Member = (access && listed) || { id: myId, name: me.email.split('@')[0], role, rsvp: 'none', joined: true, removed: false };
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
        // The same for folders. Any saved inside another are listed after it.
        folders: (Array.isArray(trip.folders) ? trip.folders : [])
          .flatMap((f) => [f, ...((f as { children?: typeof trip.folders }).children ?? [])])
          .filter((f) => typeof f?.name === 'string' && typeof f.link === 'string' && f.link !== '')
          .map(({ id, name, link }) => ({ id, name, link })),
      },
      me: self, now,
      isOrganizer: role === 'organizer',
      /** May change the route, ideas, decisions and planning notes. */
      canEdit: role !== 'viewer',
      /** On the guest list: may answer, mark days, vote and write notes of their own. */
      takesPart: !!access && !!listed,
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
      notes: noteDocs.filter((n) => n.memberId === myId || !away.has(n.memberId)),
      planningNotes: planning.find((p) => p.id === 'notes')?.text ?? '',
    };
  }, [trip, members, availabilityDocs, ideaDocs, ballotDocs, noteDocs, planning, decisionDocs, admin, access, listed, role, myId, now, me.email]);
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

/** The newest `count` log entries, or all of one thing's. null while loading. */
export function useHistory(tripId: string, count: number, target?: string): Entry[] | null {
  const docs = useQuery<Omit<Entry, 'at'> & { at: unknown }>(() => {
    const log = collection(db, 'trips', tripId, 'history');
    return target === undefined ? query(log, orderBy('at', 'desc'), limit(count)) : query(log, where('target', '==', target));
  }, [tripId, count, target]);
  return useMemo(() => docs && docs.map((d) => ({ ...d, at: millis(d.at) ?? Date.now() })).sort((a, b) => b.at - a.at), [docs]);
}

export function useAccessList(tripId: string, enabled: boolean) {
  return useQuery<Access>(() => (enabled ? collection(db, 'trips', tripId, 'access') : null), [tripId, enabled]);
}
