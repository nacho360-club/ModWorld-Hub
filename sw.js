/* Service worker: intenta la red primero y, si no hay conexión, usa lo guardado. */
var CACHE = 'modworld-hub-v32';
var FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
/* Librerías de afuera que la app necesita para arrancar sin internet */
var EXTRA = [
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Pixelify+Sans:wght@500;700&display=swap'
];
function okRes(r) { return r && (r.status === 200 || r.type === 'opaque'); }
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    var jobs = [c.addAll(FILES).catch(function () {})];
    EXTRA.forEach(function (u) { jobs.push(fetch(new Request(u, { mode: 'no-cors' })).then(function (r) { if (okRes(r)) return c.put(u, r); }).catch(function () {})); });
    jobs.push(c.add('skins-pack.json').catch(function () {}));
    return Promise.all(jobs);
  }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== 'mwh-shown'; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});
var EXT_HOSTS = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var u = new URL(req.url);
  /* Afuera: solo librerías y tipografías (lo guardado sale primero y se renueva de fondo) */
  if (u.origin !== self.location.origin) {
    if (EXT_HOSTS.indexOf(u.hostname) < 0 || (u.hostname === 'www.gstatic.com' && u.pathname.indexOf('/firebasejs/') !== 0)) return;
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        var net = fetch(req).then(function (r) { if (okRes(r)) c.put(req, r.clone()); return r; }).catch(function () { return hit; });
        return hit || net;
      });
    }));
    return;
  }
  if (/\.apk$/i.test(u.pathname)) return;
  e.respondWith(fetch(req).then(function (r) {
    if (r && r.status === 200) {
      var copy = r.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return r;
  }).catch(function () {
    return caches.match(req).then(function (hit) {
      if (hit) return hit;
      if (req.mode === 'navigate') return caches.match('index.html').then(function (x) { return x || caches.match('./'); });
      return caches.match(req, { ignoreSearch: true });
    });
  }));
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
