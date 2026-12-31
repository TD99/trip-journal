// Signing out takes everything about the person off the device. What stays is named here, so that
// anything stored later is removed without having to be added to a list.

/** Left for the next start: the saved copy could not be removed yet. */
export const FORGET_SAVED = 'forget-saved-data';

/** Says how the app is to behave, not who used it: the settings last seen and when "Later" was said. */
export const KEPT = ['app-settings', 'update-later'];

/** Caches that hold the app itself, not anybody's data: the installed files, the theme fonts and the update choice. */
export const keepsCache = (name: string) => name.includes('precache') || name === 'theme-fonts' || name === 'update-asks';

export function clearStore(store: Pick<Storage, 'key' | 'length' | 'removeItem'>, keep: string[] = []) {
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i)!);
  for (const key of keys) if (!keep.includes(key)) store.removeItem(key);
}

/** Everything the browser holds for the app apart from its own code. A step that fails does not stop the others. */
export async function wipeDevice(within: (step: Promise<unknown>, ms: number) => Promise<boolean>) {
  await within(
    caches.keys().then((names) => Promise.all(names.filter((n) => !keepsCache(n)).map((n) => caches.delete(n)))),
    3000,
  );
  // Whatever still has one open lets go when the page is left, and the removal goes through then.
  await within(
    (async () => {
      const found = (await indexedDB.databases?.()) ?? [];
      const names = new Set([...found.map((d) => d.name!), 'firebaseLocalStorageDb']);
      await Promise.all(
        [...names].map(
          (name) =>
            new Promise((resolve) => {
              const request = indexedDB.deleteDatabase(name);
              request.onsuccess = request.onerror = resolve;
            }),
        ),
      );
    })(),
    3000,
  );
  for (const store of [() => localStorage, () => sessionStorage]) {
    try {
      clearStore(store(), [FORGET_SAVED, ...KEPT]);
    } catch {
      // Blocked storage holds nothing.
    }
  }
}
