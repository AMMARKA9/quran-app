const CACHE = 'quran-v3';
const CORE = ['./', 'index.html', 'style.css', 'app.js', 'data/pages.json', 'data/ayahs.json', 'data/tafsir.json', 'data/meta.json', 'fonts/hafs.ttf', 'fonts/qcf/QPC2BSML.ttf'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  })));
});
