// Who the signed-in person is to the app as a whole, apart from any trip.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase.ts';
import { loading } from './sync.ts';
import { paused, useSettings, watchAppSettings } from './settings.ts';

export interface Account {
  email: string;
  admin: boolean;
  /** Ranked collaborator by an admin. */
  collaborator: boolean;
  /** May start trips: admins, and collaborators unless the settings keep that to admins. */
  canCreate: boolean;
  /** An admin asked them in. People on a trip's guest list are let in without this. */
  invited: boolean;
  banned: boolean;
}

/** The document, or null where there is none or it may not be read. undefined until known. */
function useOwn<T>(collection: string, email: string) {
  const [data, setData] = useState<T | null | undefined>(undefined);
  useEffect(
    () =>
      onSnapshot(
        doc(db, collection, email),
        (s) => setData(s.exists() ? (s.data() as T) : null),
        () => setData(null),
      ),
    [collection, email],
  );
  return data;
}

/** Permanent admins are named by the deployment; only they may read their own entry here. */
function usePermanent(email: string) {
  const [permanent, setPermanent] = useState(false);
  useEffect(() => {
    void getDoc(doc(db, 'permanent', email)).then(
      () => setPermanent(true),
      () => setPermanent(false),
    );
  }, [email]);
  return permanent;
}

const Ctx = createContext<Account | null>(null);
/** null until known. */
export const useAccount = () => useContext(Ctx);

export function AccountProvider({ email, children }: { email: string; children: ReactNode }) {
  const admins = useOwn<{ permanent?: boolean }>('admins', email);
  const person = useOwn<{ role: 'collaborator' | 'user' }>('people', email);
  const ban = useOwn<object>('bans', email);
  const permanent = usePermanent(email);

  // So that the other admins can tell who cannot be demoted.
  useEffect(() => {
    if (permanent && admins !== undefined && !admins?.permanent) void setDoc(doc(db, 'admins', email), { permanent: true }).catch(() => {});
  }, [permanent, admins, email]);

  const known = admins !== undefined && person !== undefined && ban !== undefined;
  const { app } = useSettings();
  const inside = known && !ban;
  useEffect(() => (inside ? watchAppSettings() : undefined), [inside]);
  if (!known) loading.step = 'your account';
  const admin = permanent || !!admins;
  const collaborator = person?.role === 'collaborator';
  const canCreate = admin || (collaborator && app.createTrips === 'collaborators');
  const value = known ? { email, admin, collaborator, canCreate, invited: admin || !!person, banned: !permanent && !!ban } : null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const SEEN = 'seen-at';

/** Notes that this person was here, for the admin center. At most once an hour. */
export function markSeen(email: string, name: string) {
  if (paused() || Date.now() - Number(localStorage.getItem(SEEN) ?? 0) < 3_600_000) return;
  localStorage.setItem(SEEN, String(Date.now()));
  void setDoc(doc(db, 'seen', email), { name: name.slice(0, 80), at: serverTimestamp() }).catch(() => localStorage.removeItem(SEEN));
}
