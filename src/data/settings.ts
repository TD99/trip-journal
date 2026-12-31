// The app-wide settings as last seen. The public ones are kept on the device too, so that they are
// known before signing in and without a connection.
import { useSyncExternalStore } from 'react';
import { doc, getDocFromServer, onSnapshot } from 'firebase/firestore';
import { db } from './firebase.ts';
import { APP, readApp, readPublic, type AppSettings, type PublicSettings } from '../domain/settings.ts';

const KEY = 'app-settings';
function stored() {
  try {
    return readPublic(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return readPublic(null);
  }
}

let state: { pub: PublicSettings; app: AppSettings } = { pub: stored(), app: APP };
const listeners = new Set<() => void>();
const set = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
function seen(pub: PublicSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(pub));
  } catch {
    // Without storage they are known only while the app is open.
  }
  set({ pub });
}

const publicDoc = doc(db, 'settings', 'public');
onSnapshot(
  publicDoc,
  // A copy that does not have it says nothing about the server, and must not undo what was seen before.
  (s) => (s.exists() || !s.metadata.fromCache) && seen(readPublic(s.data())),
  () => {},
);

/** Listens to the settings for signed-in people. Returns the way to stop. */
export function watchAppSettings() {
  const off = onSnapshot(
    doc(db, 'settings', 'app'),
    (s) => set({ app: readApp(s.data()) }),
    () => set({ app: APP }),
  );
  return () => {
    off();
    set({ app: APP });
  };
}

/** The public settings from the server, or the last seen ones if it takes longer than this. */
export const freshSettings = (within: number): Promise<PublicSettings> =>
  Promise.race([
    getDocFromServer(publicDoc).then((s) => {
      seen(readPublic(s.data()));
      return state.pub;
    }),
    new Promise<PublicSettings>((done) => setTimeout(() => done(state.pub), within)),
  ]).catch(() => state.pub);

export const useSettings = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );

/** Maintenance: the app can be read but not changed. */
export const paused = () => state.app.maintenance;
