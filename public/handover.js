// Copies of the app from before it asked about updates cannot tell a waiting version to take
// over, so for them it still does so by itself. Newer ones leave this mark (see ui/update.ts).
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.has('update-asks').then((asks) => {
      if (!asks) return self.skipWaiting();
    }),
  );
});
