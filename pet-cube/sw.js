// 오프라인용: 한 번 열면 인터넷 없이도 화면이 뜬다 (음성 인식은 브라우저에 따라 인터넷이 필요해요)
const CACHE = 'petcube-v2';
const FILES = ['./', 'index.html', 'style.css?v=2', 'pet-svg.js?v=2', 'pet-video.js?v=2', 'app.js?v=2',
  'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // 새 버전을 먼저 받아 보고, 안 되면 저장해 둔 것
  e.respondWith(fetch(e.request).then((r) => {
    const copy = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: false }).then((m) => m || caches.match('index.html'))));
});
