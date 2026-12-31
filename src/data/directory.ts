// What admins may know about a trip they are not on. Those on the trip keep it up to date.
import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase.ts';
import { useSettings } from './settings.ts';
import { useHistory, useTrip } from './trip.tsx';
import { manages } from '../domain/types.ts';
import { stable } from '../domain/drafts.ts';
import type { TripEntry } from '../domain/people.ts';

export function useDirectory() {
  const { trip, roster, isOrganizer } = useTrip();
  const latest = useHistory(trip.id, 1);
  const paused = useSettings().app.maintenance;
  const [stored, setStored] = useState<TripEntry | null | undefined>(undefined);
  // Only the server's word counts: writing on the strength of an old copy would undo newer changes.
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'directory', trip.id),
        { includeMetadataChanges: true },
        (s) => !s.metadata.fromCache && setStored(s.exists() ? (s.data() as TripEntry) : null),
        () => setStored(undefined),
      ),
    [trip.id],
  );

  const activeAt = latest?.[0]?.at ?? 0;
  const entry = {
    name: trip.name,
    organizers: roster
      .filter((m) => manages(m.role))
      .map((m) => m.name)
      .slice(0, 20),
    people: roster.length,
    deleted: !!trip.deleted,
    activeAt: Math.max(activeAt, stored?.activeAt ?? 0),
  };
  const next = stable(entry);
  useEffect(() => {
    if (paused || stored === undefined || !latest) return;
    const ref = doc(db, 'directory', trip.id);
    if (isOrganizer) {
      if (stable(stored ?? {}) !== next) void setDoc(ref, entry).catch(() => {});
    } else if (stored && entry.activeAt > (stored.activeAt ?? 0) + 60_000) void updateDoc(ref, { activeAt: entry.activeAt }).catch(() => {});
  }, [next, stored, latest, isOrganizer, paused]); // eslint-disable-line react-hooks/exhaustive-deps
}
