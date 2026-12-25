// Web Push handlers, pulled into the generated service worker (see vite.config.ts).
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // A push with no readable payload still has to show something.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Vireo', {
      body: data.body || 'Something new is waiting for you.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag,
      data: { url: data.url || '/notifications' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = String((event.notification.data && event.notification.data.url) || '/notifications');
  // Only ever open our own pages.
  const target = new URL(path, self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (open) {
        try {
          await open.focus();
          await open.navigate(url);
          return;
        } catch {
          // Not controlled by this worker: open a new window instead.
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
