// Bewaart de hele app op het toestel, zodat hij zonder internet opent.
const CACHE='eten-training-2d2df0c572';
const FILES={"dashboard.js": "02cce561d842", "dashboard/gegevens.js": "52483e9d8117", "dashboard/scherm.html": "48e5c04f72dd", "horloge.js": "ca3c7ae9bbb3", "icoon-180.png": "9547a3eb895e", "icoon-192.png": "4668dbf0e2be", "icoon-512.png": "280bff58baa7", "index.html": "70a4ce8929ff", "jakarta.woff2": "cd8db90cd950", "kracht.js": "0deb49bb5779", "manifest.webmanifest": "27bfc354cca0", "oefeningen.js": "631dd9936bb8", "opslag.js": "cdd08f1214f0", "recepten.js": "dce2a98f9eef", "schemas.js": "f5ed65ecdcd5", "training.js": "cdb92f14f2e9", "vast.js": "f5b1e2a14d05", "vegen.js": "759f771b3969", "voeding/basis.csv": "43edf5eb5f0e", "voeding/producten.csv": "29147b7bf19d", "voeding/voeding.css": "8a0975b75f1d", "voeding/voeding.js": "771ee8df4069", "voeding/zxing.min.js": "3ede94153fb0", "./": "70a4ce8929ff"};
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
