// offline play: the game shell and every sound are kept on the device.
// Page and code are fetched fresh when online, so a new version shows up on the next visit.
const V = 'sheep-fence-v11';
const CORE = ['./', 'index.html', 'game.js', 'manifest.webmanifest', 'music/ranch.mp3', 'icons/icon-v2-180.png', 'icons/icon-v2-192.png', 'icons/icon-v2-512.png', 'icons/icon-v2-mask-192.png', 'icons/icon-v2-mask-512.png', 'sfx/baa1.mp3','sfx/baa2.mp3','sfx/bark1.mp3','sfx/bark2.mp3','sfx/bark3.mp3','sfx/bird1.mp3','sfx/bird2.mp3','sfx/cowbell.mp3','sfx/crunch.mp3','sfx/farmbell.mp3','sfx/gate.mp3','sfx/growl.mp3','sfx/howl1.mp3','sfx/howl2.mp3','sfx/knock.mp3','sfx/lamb1.mp3','sfx/lamb2.mp3','sfx/panic.mp3','sfx/pant.mp3','sfx/sparkle.mp3','sfx/yelp.mp3','sfx/silence.mp3'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fresh = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/game.js') || url.pathname.endsWith('/');
  e.respondWith(caches.open(V).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; });
    if (fresh) return net.catch(() => hit || c.match('index.html'));
    return hit || net;
  }));
});
