// Funciona sin internet: primero intenta la red y, si falla, usa la copia guardada.
const CACHE = 'compositor-web-6';
const ARCHIVOS = ['./', 'index.html', 'style.css', 'manifest.json', 'icon.svg',
  'version.json', 'js/palabras.js', 'js/rimas.js', 'js/db.js', 'js/app.js', 'js/estudio.js', 'js/copiar.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('compositor-web') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  if (/\/(sonidos|vendor)\//.test(e.request.url)) return; // los instrumentos se guardan aparte (js/estudio.js)
  e.respondWith(fetch(e.request).then(r => {
    const copia = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copia));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
