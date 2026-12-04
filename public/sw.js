/* Edudeen service worker: offline browsing of the PUBLIC marketplace.
 * Cached: the app shell + hashed assets, product/banner images, and an allow-list of PUBLIC browse API GETs
 * (last seen copy, used only when the network fails, max 7 days old). Never cached: non-GET, any request
 * carrying an Authorization header (cart, orders, wishlist, library, checkout, payments, admin, seller),
 * sockets, analytics. Online, everything is network-first so prices stay live. */
const CACHE = 'edudeen-offline-v2';     // shell + static assets
const API_CACHE = 'edudeen-api-v2';     // public browse API (last seen)
const IMG_CACHE = 'edudeen-img-v2';     // product / banner images
const KEEP = [CACHE, API_CACHE, IMG_CACHE];
const OFFLINE_URL = '/offline.html';
const SHELL_URL = '/';
const API_MAX_AGE = 7 * 24 * 3600 * 1000;
const API_MAX_ENTRIES = 100;
const IMG_MAX_ENTRIES = 150;
const API_ALLOW = ['/api/products', '/api/categories', '/api/banners', '/api/home-cards', '/api/platform-config/public', '/api/store/public', '/api/exchange-rate/display', '/api/bundles/public', '/api/rating/store'];
const IMG_HOSTS = ['res.cloudinary.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll([OFFLINE_URL, SHELL_URL]).catch(() => c.add(OFFLINE_URL))).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i += 1) await cache.delete(keys[i]);
}

function isPublicApi(url) {
  return /^\/api\//.test(url.pathname) && API_ALLOW.some((p) => url.pathname === p || url.pathname.startsWith(p + '/'));
}

async function networkFirstApi(req) {
  const cache = await caches.open(API_CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const headers = new Headers(res.headers);
      headers.set('x-sw-cached-at', String(Date.now()));
      const body = await res.clone().blob();
      cache.put(req, new Response(body, { status: res.status, statusText: res.statusText, headers })).then(() => trim(API_CACHE, API_MAX_ENTRIES)).catch(() => {});
    }
    return res;
  } catch (err) {
    const hit = await cache.match(req);
    if (hit) {
      const at = Number(hit.headers.get('x-sw-cached-at') || 0);
      if (at && Date.now() - at < API_MAX_AGE) return hit;
    }
    throw err;
  }
}

async function staleWhileRevalidateImg(req) {
  const cache = await caches.open(IMG_CACHE);
  const hit = await cache.match(req);
  const refresh = fetch(req).then((res) => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).then(() => trim(IMG_CACHE, IMG_MAX_ENTRIES)).catch(() => {});
    return res;
  });
  if (hit) { refresh.catch(() => {}); return hit; }
  return refresh;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // writes always go straight to the network
  const url = new URL(req.url);
  if (url.pathname.startsWith('/socket.io') || url.pathname.startsWith('/api/analytics')) return;

  // Pages: network first, then the saved app shell (the app then shows saved data), then the offline page.
  if (req.mode === 'navigate') {
    if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin') || url.pathname.startsWith('/store/') || url.pathname.startsWith('/checkout')) return;
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(SHELL_URL, copy)).catch(() => {});
        }
        return res;
      }).catch(async () => (await caches.match(SHELL_URL)) || (await caches.match(OFFLINE_URL))),
    );
    return;
  }

  // Never cache anything that carries a login token.
  if (req.headers.get('Authorization')) return;

  if (url.origin === self.location.origin && (url.pathname.startsWith('/assets/') || /\.(?:woff2?|png|webp|svg|ico)$/.test(url.pathname))) {
    event.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) c.put(req, res.clone()).catch(() => {});
      return res;
    }));
    return;
  }

  if (IMG_HOSTS.includes(url.hostname) && req.destination === 'image') {
    event.respondWith(staleWhileRevalidateImg(req));
    return;
  }

  if (isPublicApi(url)) event.respondWith(networkFirstApi(req));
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
