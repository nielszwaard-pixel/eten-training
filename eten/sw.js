// Bewaart de hele app op het toestel, zodat hij zonder internet opent.
const CACHE='eten-app-f44b3215c0';
const FILES={"gewicht.js": "8be027ee052f", "icoon-180.png": "efba06f9bb07", "icoon-192.png": "1b88371c5aa0", "icoon-512.png": "9b0789a58ecd", "index.html": "f09805245e1c", "jakarta.woff2": "cd8db90cd950", "koppelen.html": "4781393b3274", "kracht.js": "0deb49bb5779", "manifest.webmanifest": "a456813eb235", "opslag.js": "d36bd83e0b90", "receptbron.js": "28f4e825c2b2", "recepten.js": "0a39f7867c0b", "training.js": "cdb92f14f2e9", "vast.js": "f5b1e2a14d05", "vegen.js": "759f771b3969", "voeding/basis.csv": "43edf5eb5f0e", "voeding/producten.csv": "29147b7bf19d", "voeding/voeding.css": "843801a18102", "voeding/voeding.js": "3dbb246c2987", "voeding/zxing.min.js": "3ede94153fb0", "./": "f09805245e1c"};
// Bij een update worden alleen gewijzigde bestanden opgehaald. De rest (samen zo'n 4 MB) komt uit de vorige versie.
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const nieuw=await caches.open(CACHE),oud=[];
  for(const k of await caches.keys())if(k.startsWith('eten-app-')&&k!==CACHE){const c=await caches.open(k),l=await c.match('__lijst');if(l)oud.push([c,await l.json()])}
  await Promise.all(Object.entries(FILES).map(async([f,h])=>{
    for(const [c,l] of oud)if(l[f]===h){const r=await c.match(f);if(r)return nieuw.put(f,r)}
    return nieuw.add(new Request(f,{cache:'reload'}));
  }));
  await nieuw.put('__lijst',new Response(JSON.stringify(FILES)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('eten-app-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)));
});
