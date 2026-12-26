import { useEffect } from 'react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from './firebase.ts';
import { useMyTrips } from './trip.tsx';
import { memberIdFor } from './actions.ts';
import { useSync } from './sync.ts';

const PARTS = ['members', 'availability', 'ideas', 'ballots', 'decisions', 'notes', 'planning', 'access'];
/** Once per trip and visit is enough; open trips keep themselves up to date. */
const done = new Set<string>();

/** Photos the service worker keeps, fetched before they are asked for. A few at a time, so the host is not flooded. */
async function keepPhotos(urls: string[]) {
  if (!navigator.serviceWorker?.controller || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const queue = urls.filter((u) => /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(u));
  const next = async (): Promise<void> => {
    const url = queue.shift();
    if (!url || !navigator.onLine) return;
    if (!(await caches.match(url))) await fetch(url, { mode: 'cors', credentials: 'omit' }).catch(() => {});
    return next();
  };
  await Promise.all([next(), next()]);
}

/**
 * Reads every trip you are on into the on-device database while there is a
 * connection, so each one opens without it, also those not visited yet.
 */
export function useKeepOffline(email: string) {
  const trips = useMyTrips(email);
  const { online } = useSync();
  useEffect(() => {
    if (!online || !trips) return;
    const wait = setTimeout(async () => {
      await memberIdFor(email);
      for (const { trip } of trips.filter((t) => !t.trip.deleted)) {
        if (done.has(trip.id)) continue;
        done.add(trip.id);
        // Refusals are expected: only organizers may list the guest list.
        const read = await Promise.allSettled(PARTS.map((p) => getDocs(collection(db, 'trips', trip.id, p))));
        await getDoc(doc(db, 'trips', trip.id, 'access', email)).catch(() => {});
        const ideas = read[PARTS.indexOf('ideas')];
        await keepPhotos([trip.cover.image,
          ...(ideas.status === 'fulfilled' ? ideas.value.docs.map((d) => d.data().image?.url as string) : [])].filter(Boolean));
      }
    }, 2500);
    return () => clearTimeout(wait);
  }, [email, online, trips?.map((t) => t.trip.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
}
