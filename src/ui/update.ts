// A newer version installs in the background and then waits: an open app is never
// reloaded under someone's hands. The launch screen takes it, or they do when asked.
import { useEffect, useState } from 'react';

// Tells the next version that this copy will ask before it is replaced (see public/handover.js).
globalThis.caches?.open('update-asks').catch(() => {});

export const takeOver = (worker: ServiceWorker) => worker.postMessage({ type: 'SKIP_WAITING' });

/** Asks the server right now, for someone who does not want to wait to be told. */
export async function checkForUpdate(): Promise<'new' | 'latest' | 'failed'> {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) return 'latest';
  try {
    await registration.update();
  } catch {
    return 'failed';
  }
  return registration.installing || registration.waiting ? 'new' : 'latest';
}

export function applyUpdate(worker: ServiceWorker) {
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  takeOver(worker);
}

/** The newer version that is ready and waiting, if there is one. */
export function useUpdate(): ServiceWorker | null {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!navigator.serviceWorker) return;
    let stop = () => {};
    let gone = false;
    void navigator.serviceWorker.ready.then((registration) => {
      if (gone) return;
      // A first visit installs too, but has nothing to replace.
      const check = () => setWaiting(navigator.serviceWorker.controller ? registration.waiting : null);
      const follow = () => registration.installing?.addEventListener('statechange', check);
      // An app left open for days still hears about it when it is picked up again.
      const ask = () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {});
      };
      registration.addEventListener('updatefound', follow);
      document.addEventListener('visibilitychange', ask);
      follow();
      check();
      stop = () => {
        registration.removeEventListener('updatefound', follow);
        document.removeEventListener('visibilitychange', ask);
      };
    });
    return () => {
      gone = true;
      stop();
    };
  }, []);
  return waiting;
}
