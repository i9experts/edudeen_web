/* Edudeen service worker: minimal offline shell.
 * It caches ONLY /offline.html. It never caches API calls, other origins, non-GET requests or pages,
 * so prices, carts, orders and logins are always live. Pages are network-first; if the network is
 * down a navigation falls back to the offline page. */
const CACHE = 'edudeen-offline-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE_URL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return; // everything else goes straight to the network
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io')) return;
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
});

/* ── Push notifications (Firebase Cloud Messaging, web) ──────────────────────────
 * New-order alarms and dispatch alerts arrive as push messages. Urgent ones (data.urgent === '1') stay on screen
 * until tapped and vibrate. An open seller tab is woken so its in-page alarm rings at once. Tapping opens the link. */
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (e) { payload = { notification: { title: 'Edudeen', body: event.data ? event.data.text() : '' } }; }
  const n = payload.notification || {};
  const data = payload.data || {};
  const urgent = data.urgent === '1';
  const title = n.title || 'Edudeen';
  const options = {
    body: n.body || '',
    icon: n.icon || '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || n.tag || undefined,
    renotify: !!(data.tag || n.tag),
    requireInteraction: urgent,
    vibrate: urgent ? [400, 200, 400, 200, 400] : undefined,
    data: { link: data.link || (payload.fcmOptions && payload.fcmOptions.link) || '/', type: data.type || '' },
    actions: data.type === 'new_order' ? [{ action: 'open', title: 'Open order' }] : [],
  };
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, options),
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      list.forEach((c) => c.postMessage({ type: data.type === 'new_order' ? 'dispatch-push' : 'push', data }));
    }),
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.link) || '/';
  const target = new URL(raw, self.location.origin);
  if (target.origin !== self.location.origin) return; // only open our own pages
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
          return c.focus().then((w) => (w && 'navigate' in w ? w.navigate(target.href) : w));
        }
      }
      return self.clients.openWindow(target.href);
    }),
  );
});
