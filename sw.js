/* Service worker: intenta la red primero y, si no hay conexión, usa lo guardado. */
var CACHE = 'modworld-hub-v31';
var FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).catch(function () {}));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== 'mwh-shown'; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || /\.apk$/i.test(u.pathname)) return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r && r.status === 200) {
      var copy = r.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    }
    return r;
  }).catch(function () { return caches.match(e.request); }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) return list[i].focus(); }
    if (self.clients.openWindow) return self.clients.openWindow('./');
  }));
});

/* Aviso que manda el robot de GitHub (llega aunque la app esté cerrada) */
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  var data = d.data || d || {};
  var title = data.title || (d.notification && d.notification.title) || 'ModWorld Hub';
  var body = data.body || (d.notification && d.notification.body) || '';
  var nid = data.nid || '';
  e.waitUntil((nid ? caches.open('mwh-shown').then(function (c) { return c.match('/shown/' + nid); }).catch(function () { return null; }) : Promise.resolve(null)).then(function (seen) {
    if (seen) return;
    return self.registration.showNotification(title, { body: body, icon: 'icon-192.png', badge: 'icon-192.png', tag: nid ? 'mwh-' + nid : undefined, data: { url: data.url || './' } });
  }));
});
