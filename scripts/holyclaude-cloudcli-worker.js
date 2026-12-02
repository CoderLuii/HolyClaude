const scope = self.registration.scope;
const cacheName = 'holyclaude-v1:' + scope;
const manifestUrl = new URL('manifest.json', scope).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(manifestUrl)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  if (event.request.url === manifestUrl) {
    event.respondWith(fetch(event.request).catch(async error => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(event.request);
      if (!cached) throw error;
      return cached;
    }));
  } else if (event.request.url.startsWith(new URL('assets/', scope).href)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(event.request);
      if (cached) return cached;
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    })());
  } else if (event.request.mode === 'navigate' && event.request.url.startsWith(scope)) {
    event.respondWith(fetch(event.request).catch(() => new Response('Offline. Please check your connection.', { status: 503 })));
  }
});
self.addEventListener('push', event => {
  if (!event.data) return;
  let data;
  try { data = event.data.json(); } catch { data = { body: event.data.text() }; }
  event.waitUntil(self.registration.showNotification(data.title || 'CloudCLI', {
    body: data.body || '', icon: new URL('logo-256.png', scope).href, badge: new URL('logo-128.png', scope).href,
    data: data.data || {}, tag: data.data?.tag || [data.data?.sessionId || 'global', data.data?.code || 'default'].join(':'), renotify: true,
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const { sessionId, provider } = event.notification.data || {};
  const url = new URL(sessionId ? 'session/' + encodeURIComponent(sessionId) : '.', scope);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' });
    const client = windows.find(candidate => candidate.url.startsWith(scope));
    if (!client) return self.clients.openWindow(url.href);
    await client.focus();
    client.postMessage({ type: 'notification:navigate', sessionId: sessionId || null, provider: provider || null,
      urlPath: sessionId ? '/session/' + encodeURIComponent(sessionId) : '/' });
  })());
});
