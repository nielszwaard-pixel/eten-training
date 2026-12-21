// Bewaart de hele app op het toestel, zodat hij zonder internet opent.
const CACHE='eten-training-1c85c8bcf3';
const FILES=["./", "icoon-180.png", "icoon-192.png", "icoon-512.png", "index.html", "jakarta.woff2", "manifest.webmanifest", "opslag.js", "voeding/basis.csv", "voeding/producten.csv", "voeding/voeding.css", "voeding/voeding.js", "voeding/zxing.min.js"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('eten-training-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)));
});
