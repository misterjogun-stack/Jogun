/* AI 단톡방 오프라인 지원
   - 앱 파일은 항상 인터넷에서 새로 받고(최신 유지), 받은 것을 저장해 둬요.
   - 인터넷이 끊기면 저장해 둔 파일로 열어요.
   - AI 회사로 가는 요청(키 포함)은 여기서 건드리지도, 저장하지도 않아요. */
const CACHE='ai-talk-v1';
const SHELL=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./favicon-32.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  const same=u.origin===self.location.origin,font=u.hostname==='cdn.jsdelivr.net';
  if(!same&&!font)return;
  e.respondWith(fetch(r).then(res=>{
    if(res&&(res.ok||res.type==='opaque')){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}
    return res;
  }).catch(()=>caches.match(r).then(m=>m||(r.mode==='navigate'?caches.match('./index.html'):undefined))));
});
