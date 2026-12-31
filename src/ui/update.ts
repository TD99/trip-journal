// A newer version is taken when this page says so, never by itself: each build's service worker has a
// name of its own, so the browser finds no change to the one it has. The page asks the site what is
// current and registers that one (see vite.config.ts and domain/updates.ts).
import { useEffect, useState } from 'react';
import { readLatest, type Latest } from '../domain/updates.ts';

// Tells a copy from before this that it will be asked before it is replaced (see public/handover.js).
globalThis.caches?.open('update-asks').catch(() => {});

export const running = { version: __APP_VERSION__.split(' ')[0], build: __BUILD__ };

/** Long enough to ask the server; a slow network never holds the app back. */
export const ASK = 3500;

/** What the site serves now. null where that cannot be told. */
export async function fetchLatest(): Promise<Latest | null> {
  try {
    const res = await fetch('/version.json', { cache: 'no-store', signal: AbortSignal.timeout(ASK) });
    return res.ok ? readLatest(await res.json()) : null;
  } catch {
    return null;
  }
}

/** Whether a copy is installed here that a newer one could replace. A first visit has nothing to update. */
export const installed = () => !!navigator.serviceWorker?.controller;

export const takeOver = (worker: ServiceWorker) => worker.postMessage({ type: 'SKIP_WAITING' });
export const register = (latest: Latest) => navigator.serviceWorker.register(`/${latest.worker}`, { scope: '/' });

/** "Later" keeps the question away for a day, also across restarts. */
const LATER = 'update-later';
export const quietUntil = () => Number(localStorage.getItem(LATER) ?? 0);
export const putOff = () => localStorage.setItem(LATER, String(Date.now() + 86_400_000));

const CHECKED = 'update-checked';

/** Asks the site right now, for someone who does not want to wait to be told. */
export async function checkForUpdate(): Promise<'new' | 'latest' | 'failed'> {
  if (!installed()) return 'latest';
  const latest = await fetchLatest();
  if (!latest) return 'failed';
  if (latest.build === running.build) return 'latest';
  // Asking for it ends the quiet.
  localStorage.removeItem(LATER);
  dispatchEvent(new CustomEvent(CHECKED, { detail: latest }));
  return 'new';
}

/** The newer version on the site, if there is one. Looked for at the start and each time the app is picked up again. */
export function useUpdate(): Latest | null {
  const [latest, setLatest] = useState<Latest | null>(null);
  useEffect(() => {
    let gone = false;
    const look = async () => {
      if (!installed() || document.visibilityState !== 'visible') return;
      const found = await fetchLatest();
      if (!gone && found) setLatest(found.build === running.build ? null : found);
    };
    const told = (e: Event) => setLatest((e as CustomEvent<Latest>).detail);
    document.addEventListener('visibilitychange', look);
    addEventListener(CHECKED, told);
    void look();
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', look);
      removeEventListener(CHECKED, told);
    };
  }, []);
  return latest;
}
