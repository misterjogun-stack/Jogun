// offline play: the game shell and every sound are kept on the device.
// Page and code are fetched fresh when online, so a new version shows up on the next visit.
const V = 'sheep-fence-v13';
const CORE = ['./', 'index.html', 'game.js', 'manifest.webmanifest', 'music/ranch.mp3', 'icons/icon-v2-180.png', 'icons/icon-v2-192.png', 'icons/icon-v2-512.png', 'icons/icon-v2-mask-192.png', 'icons/icon-v2-mask-512.png', 'sfx/baa1.mp3','sfx/baa2.mp3','sfx/bark1.mp3','sfx/bark2.mp3','sfx/bark3.mp3','sfx/bird1.mp3','sfx/bird2.mp3','sfx/cowbell.mp3','sfx/crunch.mp3','sfx/farmbell.mp3','sfx/gate.mp3','sfx/growl.mp3','sfx/howl1.mp3','sfx/howl2.mp3','sfx/knock.mp3','sfx/lamb1.mp3','sfx/lamb2.mp3','sfx/panic.mp3','sfx/pant.mp3','sfx/sparkle.mp3','sfx/yelp.mp3','sfx/silence.mp3',
  'assets/glb/husky.glb','assets/glb/fox.glb','assets/glb/shiba.glb','assets/glb/corgi.glb','assets/glb/wolf.glb','assets/glb/sheep.glb','assets/glb/butterfly.glb','assets/glb/barn.glb','assets/glb/hay.glb','assets/glb/fence.glb','assets/glb/gate.glb','assets/glb/tree_round.glb','assets/glb/pine.glb','assets/glb/apple_tree.glb','assets/glb/palm.glb','assets/glb/bush.glb','assets/glb/hedge.glb','assets/glb/rock_0.glb','assets/glb/rock_1.glb','assets/glb/rock_2.glb','assets/glb/islet_0.glb','assets/glb/islet_1.glb','assets/glb/islet_2.glb','assets/glb/fern.glb','assets/glb/flower_bush.glb','assets/glb/grass.glb','assets/glb/lily.glb','assets/glb/bone.glb','assets/glb/cowbell.glb','assets/glb/scarecrow.glb','assets/glb/hat.glb','assets/glb/bow.glb','assets/glb/shades.glb','assets/glb/crown.glb','assets/glb/post.glb','assets/glb/rail.glb','assets/glb/tree_b.glb','assets/glb/tree_c.glb','assets/glb/birch.glb','assets/glb/palm_b.glb','assets/glb/palm_c.glb','assets/glb/bush_b.glb','assets/glb/plant_big.glb','assets/glb/flower_group.glb','assets/glb/flower_bushes.glb','assets/glb/grass_b.glb','assets/glb/tall_grass.glb','assets/glb/mushroom.glb','assets/glb/shelf_mushroom.glb'];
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
