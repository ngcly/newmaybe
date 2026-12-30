/* global self, caches, URL, fetch */
// Note: see .agents/notes/implemented/2026-12-30-studio-books.md
// The build replaces this literal with the hashed scripts and styles only.
const shell = ['/', ...JSON.parse('STUDIO_BUILD_FILES')];
const prefix = 'newmaybe-studio-shell-';
const version = prefix + shell.join('|');
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(shell)));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(prefix) && k !== version).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const r = event.request,
    u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  if (r.mode === 'navigate' && u.pathname === '/') {
    event.respondWith(fetch(r).catch(() => caches.match('/', { cacheName: version })));
  } else if (!u.search && shell.includes(u.pathname) && u.pathname !== '/') {
    event.respondWith(
      caches
        .match(u.pathname, { cacheName: version, ignoreVary: true })
        .then((response) => response || fetch(r)),
    );
  }
});
