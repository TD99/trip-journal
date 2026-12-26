import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, browserPopupRedirectResolver, browserSessionPersistence, connectAuthEmulator, GoogleAuthProvider,
  indexedDBLocalPersistence, initializeAuth, signInWithCredential, signInWithPopup, signOut as authSignOut,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence, connectFirestoreEmulator, initializeFirestore,
  memoryLocalCache, persistentLocalCache, persistentMultipleTabManager, terminate, waitForPendingWrites, disableNetwork, enableNetwork,
} from 'firebase/firestore';
import { followLeftOver, forgetWaiting } from './sync.ts';
import { ask } from './ask.ts';

const env = import.meta.env;
/** Without a real project configured, development runs entirely against the local emulators. */
export const emulated = !env.VITE_FIREBASE_API_KEY;
export const misconfigured = emulated && env.PROD && env.VITE_USE_EMULATORS !== 'true';

const app = initializeApp(emulated
  ? { apiKey: 'demo-key', projectId: 'demo-journal', authDomain: 'demo-journal.firebaseapp.com' }
  : {
    apiKey: env.VITE_FIREBASE_API_KEY,
    // Sign in through the address the app is open on where that is the custom domain, so it also works installed.
    authDomain: location.hostname === env.VITE_CUSTOM_DOMAIN ? location.hostname : env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  });

/** Set while someone is signed in on this device. */
const SIGNED_IN = 'signed-in';
export const wasSignedIn = () => !!localStorage.getItem(SIGNED_IN);
export const rememberSignIn = (yes: boolean) => (yes ? localStorage.setItem(SIGNED_IN, '1') : localStorage.removeItem(SIGNED_IN));

/**
 * The sign-in window's helper loads a page from the network before anyone is let in. Someone
 * already signed in does not need it, so opening the app never waits on a connection for it.
 */
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
  ...(wasSignedIn() ? {} : { popupRedirectResolver: browserPopupRedirectResolver }),
});
/** The way out when the copy on this device will not open. It is left alone, and used again next time. */
const WITHOUT_SAVED = 'without-saved-data';
export const withoutSaved = !!sessionStorage.getItem(WITHOUT_SAVED);
export function loadWithoutSaved() {
  sessionStorage.setItem(WITHOUT_SAVED, '1');
  location.reload();
}
export const db = initializeFirestore(app, {
  localCache: withoutSaved ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (emulated) {
  connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, location.hostname, 8080);
}

export const signInWithGoogle = () => signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver);

/** Emulator only: the Auth emulator accepts an unsigned Google token, so no popup is needed. */
export function signInAsTestUser(email: string, name: string) {
  if (!emulated) throw new Error('Test sign-in only exists against the local emulator.');
  const token = JSON.stringify({ sub: email, email, email_verified: true, name });
  return signInWithCredential(auth, GoogleAuthProvider.credential(token));
}

export const followPending = () => followLeftOver(waitForPendingWrites(db));

/** Throws away the copies of trips and photos on this device and fetches them again. You stay signed in. */
export async function clearStorage() {
  const sent = await Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((r) => setTimeout(() => r(false), 2500)),
  ]);
  const warning = !sent ? 'Some changes have not reached the server yet and will be lost.'
    : !navigator.onLine ? 'You are offline: trips will not open again until you are back online.'
      : 'The trips and photos saved on this device are removed, then fetched again.';
  if (!await ask({ title: 'Clear offline data?', text: warning, yes: 'Clear', danger: true })) return;
  forgetWaiting();
  await terminate(db);
  await clearIndexedDbPersistence(db).catch(() => ask({ title: 'Open in another tab', text: 'The saved trips stay for now. Close the app there and try again.', yes: 'OK', no: null }));
  await Promise.all(['photos', 'other-images'].map((name) => caches.delete(name)));
  location.reload();
}

export async function signOut() {
  // Clearing the cache would discard votes still waiting to be sent, so ask first.
  const sent = await Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((r) => setTimeout(() => r(false), 2500)),
  ]);
  if (!sent && !await ask({ title: 'Sign out and lose changes?', text: 'Some changes have not reached the server yet. Signing out discards them.', yes: 'Sign out', danger: true })) return;
  rememberSignIn(false);
  forgetWaiting();
  await authSignOut(auth);
  // Private notes must not stay readable on a shared device.
  await terminate(db);
  await clearIndexedDbPersistence(db).catch(() => {});
  location.assign('/');
}

/** Drops the connection and makes a new one, so what is waiting goes now rather than after the next back-off. */
export async function retrySend() {
  await disableNetwork(db);
  await enableNetwork(db);
}

// The emulator forgets everyone when it restarts, but this browser does not. Without this,
// changes queue up under a sign-in that no longer exists and are never sent.
if (emulated && env.DEV) {
  void auth.authStateReady().then(() => auth.currentUser?.getIdToken(true)).catch(async (e: { code?: string }) => {
    if (e.code === 'auth/network-request-failed') return;
    rememberSignIn(false);
    forgetWaiting();
    await authSignOut(auth);
    await terminate(db);
    await clearIndexedDbPersistence(db).catch(() => {});
    location.reload();
  });
}
