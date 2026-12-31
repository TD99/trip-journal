// The messages about what admins did in the trips you run, until you have dismissed them.
import { useEffect, useState } from 'react';
import { arrayUnion, collection, doc, onSnapshot, updateDoc, Timestamp } from 'firebase/firestore';
import { db } from './firebase.ts';
import { useMyTrips } from './trip.tsx';
import { manages, type Role } from '../domain/types.ts';

export interface TripNotice {
  id: string;
  tripId: string;
  tripName: string;
  kind: 'joined' | 'role' | 'left' | 'removed';
  memberId: string;
  name: string;
  role: Role;
  /** The admin's name, as they signed it. */
  actor: string;
  by: string;
  at: number;
  seen: string[];
  /** Your member id in that trip. */
  me: string;
}

export function useNotices(email: string) {
  const trips = useMyTrips(email);
  const run = (trips ?? []).filter((t) => manages(t.role) && !t.trip.deleted);
  const [found, setFound] = useState<Record<string, TripNotice[]>>({});
  const which = run.map((t) => `${t.trip.id}:${t.memberId}`).join();
  useEffect(() => {
    const offs = run.map(({ trip, memberId }) =>
      onSnapshot(
        collection(db, 'trips', trip.id, 'notices'),
        (s) =>
          setFound((f) => ({
            ...f,
            [trip.id]: s.docs
              .map((d) => ({ ...(d.data({ serverTimestamps: 'estimate' }) as Omit<TripNotice, 'at'> & { at: Timestamp }), id: d.id }))
              .filter((n) => !n.seen.includes(memberId) && n.by !== memberId)
              .map((n) => ({ ...n, at: n.at.toMillis(), tripId: trip.id, tripName: trip.name, me: memberId })),
          })),
        () => setFound((f) => ({ ...f, [trip.id]: [] })),
      ),
    );
    return () => offs.forEach((off) => off());
  }, [which]); // eslint-disable-line react-hooks/exhaustive-deps
  return run.flatMap((t) => found[t.trip.id] ?? []).sort((a, b) => b.at - a.at);
}

export const dismissNotice = (n: TripNotice) => void updateDoc(doc(db, 'trips', n.tripId, 'notices', n.id), { seen: arrayUnion(n.me) }).catch(() => {});
