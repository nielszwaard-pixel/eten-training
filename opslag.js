// Opslag op het toestel zelf (IndexedDB), met dezelfde aanroepen als de opslag van Claude,
// zodat de rest van de app ongewijzigd blijft. Daarnaast: back-up maken en terugzetten,
// en nieuwe gegevens doorsturen naar een eigen Google Sheet (alleen als die gekoppeld is).
{
const COLS=['food','workouts','templates','favorites','products','settings'];
const mem=Object.fromEntries(COLS.map(c=>[c,new Map()]));
const subs=new Set();
const low=s=>String(s??'').trim().toLowerCase();
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
const copy=o=>JSON.parse(JSON.stringify(o));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const wait=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
let idb,sheet=null;
let own={templates:[],favorites:[]}; // opgehaald uit de Sheet: alleen lezen, gaat niet mee in de back-up
const queue=new Map(); // pad -> stempel: wat nog naar de Sheet moet
const SHEETS=['food','workouts','settings'];
async function start(){
  const q=indexedDB.open('eten-training',1);
  q.onupgradeneeded=()=>{for(const n of ['docs','wacht','sync'])q.result.createObjectStore(n)};
  idb=await wait(q);
  const st=idb.transaction('docs').objectStore('docs');
  const [keys,vals]=await Promise.all([wait(st.getAllKeys()),wait(st.getAll())]);
  keys.forEach((k,i)=>{const [c,id]=split(k);mem[c]?.set(id,vals[i])});
  const t=idb.transaction(['wacht','sync']);
  const [wk,wv,s,o]=await Promise.all([wait(t.objectStore('wacht').getAllKeys()),wait(t.objectStore('wacht').getAll()),wait(t.objectStore('sync').get('sheet')),wait(t.objectStore('sync').get('eigen'))]);
  wk.forEach((k,i)=>queue.set(k,wv[i]));sheet=s||null;if(sheet&&o)own=o;
  navigator.storage?.persist?.().catch(()=>{});
}
const split=p=>{const i=p.indexOf('/');return[p.slice(0,i),p.slice(i+1)]};
// Alles in één transactie: of alles staat erin, of niets.
let goalAt=0; // laatste keer dat de doelen in de app zijn gewijzigd
function write(list,fromSheet){
  if(!fromSheet&&list.some(x=>x[0]==='settings'))goalAt=Date.now();
  return new Promise((ok,no)=>{
    const t=idb.transaction(['docs','wacht'],'readwrite'),st=t.objectStore('docs');
    // Een workout die nog loopt gaat pas naar de Sheet als hij is afgerond.
    const send=sheet&&!fromSheet?list.filter(([c,,d])=>SHEETS.includes(c)&&!d?.live).map(([c,id])=>[c+'/'+id,uid()]):[];
    for(const [c,id,d] of list)d?st.put(d,c+'/'+id):st.delete(c+'/'+id);
    for(const [p,m] of send)t.objectStore('wacht').put(m,p);
    t.oncomplete=()=>{
      for(const [p,m] of send)queue.set(p,m);
      if(send.length)later(2000);
      for(const [c,id,d] of list)d?mem[c].set(id,d):mem[c].delete(id);
      const hit=new Set(list.map(x=>x[0]));
      for(const s of [...subs])if(hit.has(s.c))s.fire();
      ok();
    };
    t.onabort=t.onerror=()=>no(t.error||Error('opslag'));
  });
}
function query(c,ops=[]){
  const run=()=>{
    let a=[...mem[c]].map(([id,d])=>({id,data:()=>copy(d),d}));
    // Een schema of maaltijd uit de Sheet gaat voor een eigen item met dezelfde naam.
    if(own[c]?.length){
      const has=new Set(own[c].map(d=>low(d.name)));
      a=a.filter(x=>!has.has(low(x.d.name))).concat(own[c].map(d=>({id:'sheet-'+low(d.name),data:()=>copy(d),d})));
    }
    for(const o of ops){
      if(o.w){const [k,op,v]=o.w;a=a.filter(({d})=>op==='>='?d[k]>=v:op==='<='?d[k]<=v:d[k]===v)}
      else if(o.o){const [k,dir]=o.o,s=dir==='desc'?-1:1;a.sort((x,y)=>(x.d[k]<y.d[k]?-1:x.d[k]>y.d[k]?1:0)*s)}
      else a=a.slice(0,o.l);
    }
    return{docs:a,metadata:{fromCache:false}};
  };
  const listen=h=>{const s={c,fire:()=>{if(subs.has(s))h(run())}};subs.add(s);queueMicrotask(s.fire);return()=>subs.delete(s)};
  return{
    where:(k,op,v)=>query(c,[...ops,{w:[k,op,v]}]),
    orderBy:(k,dir)=>query(c,[...ops,{o:[k,dir]}]),
    limit:l=>query(c,[...ops,{l}]),
    get:async()=>run(),
    onSnapshot:listen,
    add:async d=>{const id=uid();await write([[c,id,copy(d)]]);return{id}}
  };
}
function doc(p){
  const [c,id]=split(p);
  const snap=()=>{const d=mem[c].get(id);return{id,exists:!!d,data:()=>d&&copy(d),metadata:{fromCache:false}}};
  return{
    get:async()=>snap(),
    set:d=>write([[c,id,copy(d)]]),
    delete:()=>write([[c,id,null]]),
    onSnapshot(h){const s={c,fire:()=>{if(subs.has(s))h(snap())}};subs.add(s);queueMicrotask(s.fire);return()=>subs.delete(s)}
  };
}
// Doorsturen naar de Google Sheet. Lukt het niet, dan blijft het in de wachtrij staan.
let sendT=null,busy=false,problem='';
function later(ms){clearTimeout(sendT);sendT=setTimeout(flush,ms)}
async function flush(){
  if(!sheet||busy||!queue.size||!navigator.onLine){status();return}
  busy=true;status();
  const to=sheet;
  try{
    while(queue.size&&sheet===to){
      const part=[...queue].slice(0,200);
      const items=part.map(([p])=>{const [c,id]=split(p);return{c,id,d:mem[c].get(id)||null}});
      const x=await fetch(to.url,{method:'POST',credentials:'omit',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({sleutel:to.key,items}),signal:AbortSignal.timeout(60000)});
      const j=await x.json();
      if(!j.ok)throw Error(j.fout||'onbekend');
      if(sheet!==to)break;
      const t=idb.transaction(['wacht','sync'],'readwrite');
      // Is iets tijdens het versturen opnieuw gewijzigd, dan blijft het staan.
      for(const [p,m] of part)if(queue.get(p)===m){queue.delete(p);t.objectStore('wacht').delete(p)}
      to.last=Date.now();t.objectStore('sync').put(to,'sheet');
      await new Promise((ok,no)=>{t.oncomplete=ok;t.onabort=()=>no(t.error)});
    }
    problem='';
  }catch(e){problem=e.message==='sleutel'?'De koppelcode klopt niet.':'Versturen lukt nu niet. De app probeert het later opnieuw.';later(5*60000)}
  busy=false;status();
}
// Schema en maaltijden ophalen die in de Sheet zijn ingevuld.
let readAt=0;
function group(list,key){
  const m=new Map();
  for(const r of Array.isArray(list)?list:[]){
    const n=String(r?.[key]??'').trim();if(!n)continue;
    if(!m.has(low(n)))m.set(low(n),{name:n,rows:[]});
    m.get(low(n)).rows.push(r);
  }
  return[...m.values()];
}
async function pull(){
  if(!sheet||!navigator.onLine||Date.now()-readAt<20000)return;
  readAt=Date.now();
  const to=sheet;
  try{
    const x=await fetch(to.url,{method:'POST',credentials:'omit',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({sleutel:to.key,actie:'lees'}),signal:AbortSignal.timeout(60000)});
    const j=await x.json();
    if(!j.ok||!j.schema||sheet!==to)return;
    const txt=v=>String(v??'').trim(),r1=n=>Math.round(n*10)/10;
    const next={
      templates:group(j.schema,'training').map(g=>({name:g.name,type:'Kracht',sheet:true,exercises:g.rows.filter(r=>txt(r.oefening)).map(r=>({name:txt(r.oefening),muscle:txt(r.spiergroep),equip:txt(r.materiaal),note:'',done:false,
        sets:Array.from({length:Math.min(20,Math.max(1,Math.round(num(r.sets))||3))},()=>({reps:num(r.herhalingen),kg:num(r.kg),rest:num(r.rust)||90}))}))})),
      favorites:group(j.maaltijden,'maaltijd').map(g=>{const sum=k=>r1(g.rows.reduce((a,r)=>a+num(r[k]),0));return{name:g.name,sheet:true,kcal:sum('kcal'),p:sum('eiwit'),c:sum('koolhydraten'),f:sum('vet')}})
    };
    if(JSON.stringify(next)!==JSON.stringify(own))await setOwn(next);
    // Doelen uit de Sheet overnemen, behalve als de app zelf nog een nieuwere wijziging moet versturen.
    const g=(Array.isArray(j.doelen)?j.doelen:[]).find(r=>r.id==='main');
    if(g&&num(g.kcal)>0&&!queue.has('settings/main')&&goalAt<readAt){
      const d={goal:num(g.kcal),p:num(g.eiwit),c:num(g.koolhydraten),f:num(g.vet),addBurn:low(g['workouts bij budget'])==='ja'},o=mem.settings.get('main')||{};
      if(Object.keys(d).some(k=>d[k]!==o[k]))await write([['settings','main',d]],true);
    }
  }catch(e){}
  status();
}
async function setOwn(o){
  const t=idb.transaction('sync','readwrite');t.objectStore('sync').put(o,'eigen');
  await new Promise((ok,no)=>{t.oncomplete=ok;t.onabort=()=>no(t.error)});
  own=o;for(const s of [...subs])if(own[s.c])s.fire();
}
// Koppelcode: het adres van het script, een # en de sleutel.
function parseLink(s){
  const m=/^(https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec)#([\w-]{16,})$/.exec(String(s||'').trim());
  return m&&{url:m[1],key:m[2],last:0};
}
async function connect(link){
  await ready;
  const t=idb.transaction(['wacht','sync'],'readwrite');
  t.objectStore('wacht').clear();queue.clear();problem='';
  if(link){
    t.objectStore('sync').put(link,'sheet');
    for(const c of SHEETS)for(const [id,d] of mem[c])if(!d.live){const m=uid();queue.set(c+'/'+id,m);t.objectStore('wacht').put(m,c+'/'+id)}
  }else t.objectStore('sync').delete('sheet');
  sheet=link;
  await new Promise((ok,no)=>{t.oncomplete=ok;t.onabort=()=>no(t.error)});
  status();readAt=0;if(link){later(0);pull()}else await setOwn({templates:[],favorites:[]});
}
function status(){
  const el=document.getElementById('smsg');if(!el)return;
  const n=queue.size;
  document.getElementById('soff').hidden=!sheet;
  document.getElementById('snew').hidden=!!sheet;
  el.textContent=!sheet?'Niet gekoppeld. Plak je koppelcode om alles wat je logt automatisch naar je Google Sheet te sturen.'
    :problem?problem+' Nog te versturen: '+n+'.'
    :busy?'Bezig met versturen…'
    :n?'Nog te versturen: '+n+'. Dat gebeurt zodra je internet hebt.'
    :'Gekoppeld. Alles is verstuurd'+(sheet.last?', voor het laatst op '+new Date(sheet.last).toLocaleString('nl-NL',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}):'')+'.'+(own.templates.length||own.favorites.length?' Uit je Sheet: '+own.templates.length+(own.templates.length===1?' training':' trainingen')+' en '+own.favorites.length+(own.favorites.length===1?' maaltijd':' maaltijden')+'.':'');
}
const ready=start();
ready.then(()=>{later(1500);pull()},()=>{});
addEventListener('online',()=>later(500));
document.addEventListener('visibilitychange',()=>{if(queue.size)flush();if(!document.hidden)pull()});
window.claude={use:async n=>{if(n!=='db')return null;await ready;return{collection:c=>query(c),doc}}};

const $=i=>document.getElementById(i);
const say=t=>{$('bmsg').textContent=t;$('bmsg').hidden=!t};
const count=n=>n+(n===1?' item':' items');
async function backup(){
  await ready;
  const data=Object.fromEntries(COLS.map(c=>[c,Object.fromEntries(mem[c])]));
  const day=new Date().toLocaleDateString('sv-SE');
  const name='eten-training-'+day+'.json';
  const file=new File([JSON.stringify({app:'eten-training',versie:1,gemaakt:new Date().toISOString(),data})],name,{type:'application/json'});
  if(navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file]});say('Back-up gemaakt.');return}
    catch(e){if(e.name==='AbortError')return}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  say('Back-up gemaakt: '+name);
}
async function restore(file){
  let list,link;
  try{
    const j=JSON.parse(await file.text());
    if(j.app!=='eten-training'||!j.data)throw 0;
    link=parseLink(j.koppeling);
    list=COLS.flatMap(c=>Object.entries(j.data[c]||{}).filter(([id,d])=>id&&d&&typeof d==='object'&&!Array.isArray(d)).map(([id,d])=>[c,id,d]));
  }catch(e){say('Dit is geen back-up van deze app. Er is niets veranderd.');return}
  if(!list.length){say('Deze back-up is leeg. Er is niets veranderd.');return}
  try{await ready;await write(list);if(link)await connect(link);say(count(list.length)+' teruggezet.'+(link?' Je Google Sheet is gekoppeld.':''))}
  catch(e){say('Terugzetten is mislukt. Er is niets veranderd.')}
}
document.addEventListener('DOMContentLoaded',()=>{
  $('bmake').onclick=backup;
  $('bload').onclick=()=>$('bfile').click();
  $('bfile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)restore(f)};
  $('gear').addEventListener('click',()=>{say('');status()});
  $('son').onclick=()=>{
    const l=parseLink($('scode').value);
    if(!l){$('smsg').textContent='Deze koppelcode klopt niet. Kopieer hem in zijn geheel en probeer het opnieuw.';return}
    $('scode').value='';connect(l);
  };
  $('soff').onclick=()=>connect(null);
});
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
