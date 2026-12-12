// BoliBridge service worker: makes the app installable and opens it even on a weak network.
const V = 'bb-v11';
const SHELL = ['./', './index.html', './app/', './app/index.html', './app/app.css', './app/app.js', './assets/style.css', './assets/site.js', './assets/voice.js', './assets/pwa.js', './assets/qrcode.js', './assets/logo.png', './assets/icons/icon-192-v2.png', './manifest.webmanifest', './content/site.json', './content/languages.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/admin')) return;
  // Network first (fresh content from admin edits), cache as fallback when offline
  e.respondWith(fetch(e.request, {cache: 'no-cache'}).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(cache => cache.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true})));
});
