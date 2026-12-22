// Bewaart de hele app op het toestel, zodat hij zonder internet opent.
const CACHE='eten-training-6e11b93e6e';
const FILES={"dashboard.js": "9609e5efb457", "dashboard/gegevens.js": "30068ca15c95", "dashboard/scherm.html": "cef98bb64a5d", "horloge.js": "ca3c7ae9bbb3", "icoon-180.png": "787b30565d1c", "icoon-192.png": "2ace7c4c1499", "icoon-512.png": "c80c693ecbc5", "index.html": "ba1be92b2fc8", "index.html.orig": "4931b1aa6cdf", "jakarta.woff2": "cd8db90cd950", "kracht.js": "9751d1f18882", "manifest.webmanifest": "a01c17d1b51b", "opslag.js": "13e21042d470", "schemas.js": "f5ed65ecdcd5", "training.js": "cdb92f14f2e9", "vast.js": "f5b1e2a14d05", "vegen.js": "759f771b3969", "voeding/basis.csv": "43edf5eb5f0e", "voeding/producten.csv": "29147b7bf19d", "voeding/voeding.css": "c94c7618846b", "voeding/voeding.js": "35d605b8aa99", "voeding/zxing.min.js": "3ede94153fb0", "./": "ba1be92b2fc8"};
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
