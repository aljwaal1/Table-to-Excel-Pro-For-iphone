const PREFIX = 'smart-table-shell-';
const CACHE = PREFIX + 'v8-local-ocr-grid';
const SHELL = ['./index.html','./table-draft.js','./ocr-grid.js','./manifest.json','./icon-192.png','./icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const base = new URL(self.registration.scope);
  if (event.request.method !== 'GET' || url.origin !== base.origin) return;
  if (event.request.mode === 'navigate' && [base.pathname, new URL('./index.html', base).pathname].includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(event.request);
        if (response.status >= 500) throw Error('Service unavailable');
        if (response.ok) await cache.put('./index.html', response.clone());
        return response;
      } catch {
        return await cache.match('./index.html') ?? Response.error();
      }
    })());
  } else if (SHELL.slice(1).some(asset => new URL(asset, base).pathname === url.pathname)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request)).then(response => response || fetch(event.request)));
  }
});
