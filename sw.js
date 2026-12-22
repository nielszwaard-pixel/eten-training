// Bewaart de hele app op het toestel, zodat hij zonder internet opent.
const CACHE='eten-training-b819dbc43c';
const FILES={"dashboard.js": "77c2f73fb02e", "dashboard/gegevens.js": "0852b493009f", "dashboard/scherm.html": "706febec11b3", "icoon-180.png": "787b30565d1c", "icoon-192.png": "2ace7c4c1499", "icoon-512.png": "c80c693ecbc5", "index.html": "3a050ecb6753", "jakarta.woff2": "cd8db90cd950", "manifest.webmanifest": "a01c17d1b51b", "opslag.js": "eff9d152b782", "training.js": "2019d0c8f939", "voeding/basis.csv": "0a60b6531b76", "voeding/producten.csv": "6b0111b1f6b7", "voeding/voeding.css": "c94c7618846b", "voeding/voeding.js": "38c688dc24d0", "voeding/zxing.min.js": "3ede94153fb0", "./": "3a050ecb6753"};
// Bij een update worden alleen gewijzigde bestanden opgehaald. De rest (samen zo'n 4 MB) komt uit de vorige versie.
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const nieuw=await caches.open(CACHE),oud=[];
  for(const k of await caches.keys())if(k.startsWith('eten-training-')&&k!==CACHE){const c=await caches.open(k),l=await c.match('__lijst');if(l)oud.push([c,await l.json()])}
  await Promise.all(Object.entries(FILES).map(async([f,h])=>{
    for(const [c,l] of oud)if(l[f]===h){const r=await c.match(f);if(r)return nieuw.put(f,r)}
    return nieuw.add(new Request(f,{cache:'reload'}));
  }));
  await nieuw.put('__lijst',new Response(JSON.stringify(FILES)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('eten-training-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)));
});
