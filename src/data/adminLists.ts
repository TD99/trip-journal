// The live lists the admin center is made of.
import { useEffect, useState } from 'react';
import { collection, collectionGroup, onSnapshot, Timestamp, type Query } from 'firebase/firestore';
import { db } from './firebase.ts';
import { reportError } from './sync.ts';
import { listPeople, type TripEntry } from '../domain/people.ts';
import type { Access } from '../domain/types.ts';

/** A live list with each document's id. null until it is there. */
export function useList<T>(make: () => Query, deps: unknown[] = []) {
  const [list, setList] = useState<(T & { id: string })[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        make(),
        (s) => setList(s.docs.map((d) => ({ ...(d.data({ serverTimestamps: 'estimate' }) as T), id: d.id }))),
        () => {
          reportError('Some of the admin center could not be loaded.');
          setList([]);
        },
      ),
    deps, // eslint-disable-line react-hooks/exhaustive-deps
  );
  return list;
}

export const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : 0);

export const useDirectoryList = () => useList<TripEntry>(() => collection(db, 'directory'));
export const useGuestLists = () => useList<Access>(() => collectionGroup(db, 'access'));
export const useSeen = () => useList<{ name: string; at: Timestamp }>(() => collection(db, 'seen'));

/** Everyone, put together from the app's lists and the guest lists. null until all are there. */
export function usePeople() {
  const admins = useList<{ permanent?: boolean }>(() => collection(db, 'admins'));
  const people = useList<{ role: 'collaborator' | 'user' }>(() => collection(db, 'people'));
  const bans = useList<object>(() => collection(db, 'bans'));
  const seen = useSeen();
  const access = useGuestLists();
  if (!admins || !people || !bans || !seen || !access) return null;
  return listPeople({ admins, people, bans, seen: seen.map((s) => ({ ...s, at: millis(s.at) })), access });
}
