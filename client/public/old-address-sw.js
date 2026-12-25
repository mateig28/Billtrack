// Vireo moved to usevireo.vercel.app. Browsers that used the old address still have a saved copy of the app there.
// On the old address only, this worker clears that copy, removes itself and takes open tabs to the new address.
// It is imported before the rest of the service worker, so its listeners run first and stop the others.
if (self.location.hostname === 'billtrack-ten.vercel.app') {
  self.addEventListener('install', (event) => {
    event.stopImmediatePropagation();
    self.skipWaiting();
  });

  self.addEventListener('activate', (event) => {
    event.stopImmediatePropagation();
    event.waitUntil(
      (async () => {
        await self.clients.claim();
        await Promise.all((await caches.keys()).map((key) => caches.delete(key)));
        await self.registration.unregister();
        const tabs = await self.clients.matchAll({ type: 'window' });
        await Promise.all(
          tabs.map((tab) => {
            const { pathname, search, hash } = new URL(tab.url);
            return tab.navigate(`https://usevireo.vercel.app${pathname}${search}${hash}`).catch(() => undefined);
          }),
        );
      })(),
    );
  });

  // Straight to the network, where the redirect is.
  self.addEventListener('fetch', (event) => event.stopImmediatePropagation());
}
