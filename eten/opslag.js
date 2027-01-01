// Opslag op het toestel zelf (IndexedDB), met dezelfde aanroepen als de opslag van Claude,
// zodat de rest van de app ongewijzigd blijft. Daarnaast: back-up maken en terugzetten,
// en nieuwe gegevens doorsturen naar een eigen Google Sheet (alleen als die gekoppeld is).
{
const COLS=['food','workouts','templates','favorites','products','settings','runs','plan','recepten','gewicht'];
const mem=Object.fromEntries(COLS.map(c=>[c,new Map()]));
const subs=new Set();
const low=s=>String(s??'').trim().toLowerCase();
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
// Herhalingen in een schema mogen ook een bereik zijn, zoals 8-12.
const rng=v=>{const m=/^\s*(\d+)\s*[-–]\s*(\d+)\s*$/.exec(String(v??''));return m?m[1]+'-'+m[2]:num(v)};
const copy=o=>JSON.parse(JSON.stringify(o));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const wait=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
let idb,sheet=null;
const queue=new Map(); // pad -> stempel: wat nog naar de Sheet moet
const SHEETS=['food','workouts','settings','runs','plan','products','gewicht'];
let opening=null;
const open=()=>opening??=(async()=>{
  const q=indexedDB.open('eten-app',1);
  q.onupgradeneeded=()=>{for(const n of ['docs','wacht','sync'])q.result.createObjectStore(n)};
  const d=await wait(q);
  d.onclose=()=>{if(idb===d)idb=null};
  idb=d;
})().finally(()=>{opening=null});
// Schrijft in één transactie. iOS verbreekt de opslag soms als de app op de achtergrond staat: dan openen we hem opnieuw.
async function tx(names,work){
  for(let again=false;;again=true){
    let d;
    try{
      if(!idb)await open();
      d=idb;const t=d.transaction(names,'readwrite');
      await new Promise((ok,no)=>{t.oncomplete=ok;t.onabort=t.onerror=()=>no(t.error||Error('opslag'));work(n=>t.objectStore(n))});
      return;
    }catch(e){
      if(again||e?.name==='QuotaExceededError')throw e;
      if(d&&idb===d){idb=null;d.close()}
    }
  }
}
async function start(){
  await open();
  const st=idb.transaction('docs').objectStore('docs');
  const [keys,vals]=await Promise.all([wait(st.getAllKeys()),wait(st.getAll())]);
  keys.forEach((k,i)=>{const [c,id]=split(k);mem[c]?.set(id,vals[i])});
  const t=idb.transaction(['wacht','sync']);
  const [wk,wv,s]=await Promise.all([wait(t.objectStore('wacht').getAllKeys()),wait(t.objectStore('wacht').getAll()),wait(t.objectStore('sync').get('sheet'))]);
  wk.forEach((k,i)=>queue.set(k,wv[i]));sheet=s||null;
  navigator.storage?.persist?.().catch(()=>{});
}
const split=p=>{const i=p.indexOf('/');return[p.slice(0,i),p.slice(i+1)]};
// Alles in één transactie: of alles staat erin, of niets.
// Onder welke sleutel iets naar de Sheet gaat. Trainingen en maaltijden staan daar op naam:
// bij een nieuwe naam moet ook de oude worden bijgewerkt.
function paths([c,id,d]){
  if(c==='recepten')return sheet?.rec?[c+'/'+id]:[]; // pas als het script recepten kent
  if(SHEETS.includes(c))return d?.live?[]:[c+'/'+id];
  const k=c==='templates'?'schema':c==='favorites'?'maaltijd':'';if(!k)return[];
  return[mem[c].get(id),d].filter(x=>x&&low(x.name)&&(k==='schema'||x.isMeal)).map(x=>k+'/'+low(x.name));
}
const byName=(k,n)=>[...mem[k==='schema'?'templates':'favorites']].find(([,d])=>(k==='schema'||d.isMeal)&&low(d.name)===n);
const mealItems=d=>d.items||[{name:(d.parts||[]).join(', '),kcal:d.kcal,p:d.p,c:d.c,f:d.f}];
// Wat er in de Sheet komt te staan. Zijn alle sets van een oefening gelijk, dan is dat één regel, anders krijgt elke set een eigen regel.
// Een gekoppeld ingrediënt staat in de Sheet als "Magere kwark (250 g)".
const itemName=x=>str(x.name)+(x.src&&num(x.amt)?' ('+String(num(x.amt)).replace('.',',')+' '+(x.src.ml?'ml':'g')+')':'');
// En terug. Is het ingrediënt al bekend in de app, dan blijven de waarden per 100 g daarvan gelden zolang ze kloppen.
function readItem(x,old){
  const m=/^(.*\S)\s*\((\d+(?:[.,]\d+)?)\s*(g|ml)\)$/i.exec(x.name),amt=m?num(m[2]):0;if(!amt)return x;
  const ml=m[3].toLowerCase()==='ml',q=100/amt,r2=v=>Math.round(v*q*100)/100;
  const o=old.find(y=>y.src&&!!y.src.ml===ml&&low(y.name)===low(m[1])),fits=o&&[['k','kcal',1],['p','p',.2],['c','c',.2],['f','f',.2]].every(([a,b,d])=>Math.abs(num(o.src[a])/q-x[b])<=d);
  return{...x,name:m[1],src:fits?o.src:{code:'',name:m[1],brand:'',k:r2(x.kcal),p:r2(x.p),c:r2(x.c),f:r2(x.f),s:0,sl:'',ml},amt};
}
function payload(c,id){
  if(c==='food'){const d=mem.food.get(id);return d?{...d,meal:String(d.meal||'snack').replace(/^snack(\d)$/,'snack $1')}:null}
  if(c!=='schema'&&c!=='maaltijd')return mem[c].get(id)||null;
  const d=byName(c,id)?.[1];if(!d)return null;
  if(c==='maaltijd')return{rijen:mealItems(d).map(x=>[d.name,itemName(x),num(x.kcal),num(x.p),num(x.c),num(x.f)]).concat(Vast.net(d.vast)?[[d.name,Vast.regel(d.vast),'','','','']]:[])};
  const rijen=[];
  for(const e of d.exercises||[]){
    const l=(e.sets?.length?e.sets:[{}]).map(s=>[rng(s.reps)||'',num(s.kg)||'',num(s.rest)||90]),head=[d.name,str(e.name),str(e.muscle),str(e.equip)];
    if(l.every(v=>String(v)===String(l[0])))rijen.push([...head,l.length,...l[0]]);
    else for(const v of l)rijen.push([...head,1,...v]);
  }
  return{rijen};
}
async function write(list,fromSheet){
  // Een workout die nog loopt gaat pas naar de Sheet als hij is afgerond.
  const send=sheet&&!fromSheet?[...new Set(list.flatMap(paths))].map(p=>[p,uid()]):[];
  await tx(['docs','wacht'],st=>{
    for(const [c,id,d] of list)d?st('docs').put(d,c+'/'+id):st('docs').delete(c+'/'+id);
    for(const [p,m] of send)st('wacht').put(m,p);
  });
  for(const [p,m] of send)queue.set(p,m);
  if(send.length)later(2000);
  for(const [c,id,d] of list)d?mem[c].set(id,d):mem[c].delete(id);
  const hit=new Set(list.map(x=>x[0]));
  for(const s of [...subs])if(hit.has(s.c))s.fire();
}
function query(c,ops=[]){
  const run=()=>{
    let a=[...mem[c]].map(([id,d])=>({id,data:()=>copy(d),d}));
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
// Eén verzoek aan het script. Antwoordt Google met iets anders dan JSON, dan is het mislukt.
const running=new Set();
async function call(to,o,keepalive=false){
  const stop=new AbortController(),r={stop,away:document.hidden},t=setTimeout(()=>stop.abort(),60000);
  running.add(r);
  try{
    const x=await fetch(to.url,{method:'POST',credentials:'omit',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({sleutel:to.key,...o}),signal:stop.signal,keepalive});
    return await x.json();
  }finally{clearTimeout(t);running.delete(r)}
}
// iOS zet verzoeken stil als de app naar de achtergrond gaat. Komt er na terugkeer niets meer, dan breken we ze af.
document.addEventListener('visibilitychange',()=>{
  for(const r of running)if(document.hidden)r.away=true;else if(r.away)setTimeout(()=>{if(running.has(r))r.stop.abort()},10000);
});
// Doorsturen naar de Google Sheet. Lukt het niet, dan blijft het in de wachtrij staan.
let sendT=null,busy=false,pulling=false,problem='',hint='';
let tries=0,fails=0,failedAt=0,notBefore=0;
const RETRY=[3,10,30,60,120,300];
// Een afgebroken verzoek kan bij Google nog lopen. Een tweede verzoek zou de nieuwe regels dan nog niet zien en ze dubbel toevoegen.
// Daarom wachten we tot het eerste klaar moet zijn, ook als de app intussen opnieuw is gestart.
const SENT='eten-sheet-verstuurd',RUNS=12000,LATEST=45000;
const setSent=v=>{try{v?localStorage.setItem(SENT,v):localStorage.removeItem(SENT)}catch(e){}};
const sentAt=()=>{let n=0;try{n=+localStorage.getItem(SENT)||0}catch(e){}return n>Date.now()?0:n};
// Wat misschien al onderweg is: pad -> de verstuurde inhoud en tot wanneer die nog kan aankomen.
// Is er intussen iets anders verstuurd, dan gaat dat daarna nog een keer, zodat de oude inhoud nooit het laatst komt.
const unsure=new Map(),held=new Map();
function later(ms){clearTimeout(sendT);sendT=setTimeout(flush,Math.max(ms,notBefore-Date.now(),sentAt()+RUNS-Date.now()))}
// Terug in de app of weer internet: niet wachten op de volgende poging.
function wake(){tries=0;notBefore=0}
async function flush(inPull){
  // Nooit tegelijk ophalen en versturen: dan zou een oude stand een nieuwe wijziging terugdraaien.
  if(pulling&&inPull!==true){later(1500);return}
  if(!sheet||busy||!queue.size||!navigator.onLine){status();return}
  if(Date.now()<Math.max(notBefore,sentAt()+RUNS)){later(0);status();return}
  busy=true;status();
  const to=sheet;let part=[],texts=[],began=0;
  try{
    while(queue.size&&sheet===to){
      part=[...queue].filter(([p,m])=>{const h=held.get(p);return!h||h.m!==m||Date.now()>=h.until}).slice(0,200);
      if(!part.length){later(Math.min(...[...held.values()].map(h=>h.until))-Date.now());break}
      const items=part.map(([p])=>{const [c,id]=split(p);return{c,id,d:payload(c,id)}});
      texts=items.map(x=>JSON.stringify(x.d));
      // Met keepalive mag een klein verzoek doorlopen als je de app verlaat. Lukt dat niet, dan daarna zonder.
      began=Date.now();setSent(began);
      const j=await call(to,{items},!tries&&texts.join('').length<20000);
      began=0;setSent(0);
      if(!j.ok)throw Error(j.fout||'onbekend');
      if(sheet!==to)break;
      const done=[];
      part.forEach(([p,m],i)=>{
        const u=unsure.get(p);
        if(u&&Date.now()<u.until&&u.text!==texts[i]){held.set(p,{m,until:u.until});return}
        unsure.delete(p);held.delete(p);
        // Is iets tijdens het versturen opnieuw gewijzigd, dan blijft het staan.
        if(queue.get(p)===m)done.push(p);
      });
      to.last=Date.now();
      // Staat nu in de Sheet. Is het bij het volgende ophalen weg, dan is het ergens anders verwijderd.
      const er=part.filter((x,i)=>items[i].d).map(([p])=>p),isRec=p=>p.startsWith('recepten/');
      to.seen=[...new Set([...to.seen||[],...er.filter(p=>!isRec(p))])];to.stand='';
      if(to.rec)to.rec.seen=[...new Set([...to.rec.seen,...er.filter(isRec).map(p=>split(p)[1])])];
      await tx(['wacht','sync'],st=>{for(const p of done)st('wacht').delete(p);st('sync').put(to,'sheet')});
      part.forEach(([p,m])=>{if(done.includes(p)&&queue.get(p)===m)queue.delete(p)});
    }
    problem='';tries=fails=failedAt=0;
  }catch(e){
    if(began&&sheet===to)part.forEach(([p],i)=>{
      const u=unsure.get(p);
      unsure.set(p,{text:u&&Date.now()<u.until&&u.text!==texts[i]?null:texts[i],until:began+LATEST});
    });
    const fixed=e.message==='sleutel'?'De koppelcode klopt niet.':/^kolom /.test(e.message)?'In je Sheet ontbreekt '+e.message+'. Zet die kolomnaam terug.':'';
    failedAt||=Date.now();fails++;
    // Een korte hapering lost zichzelf op. Pas als het een tijdje mislukt, is het een melding waard.
    problem=fixed||(fails>2&&Date.now()-failedAt>=120000?'Je Sheet is al even niet bereikbaar. De app blijft het proberen.':'');
    notBefore=Date.now()+(fixed?300:RETRY[Math.min(tries++,RETRY.length-1)])*1000;
    later(0);
  }
  busy=false;status();
}
// Schema en maaltijden ophalen die in de Sheet zijn ingevuld.
let readAt=0,gelezen=0,readFails=0,herstel=null;
try{herstel=JSON.parse(localStorage.getItem('eten-herstel'))}catch(e){}
function group(list,key){
  const m=new Map();
  for(const r of Array.isArray(list)?list:[]){
    const n=String(r?.[key]??'').trim();if(!n)continue;
    if(!m.has(low(n)))m.set(low(n),{name:n,rows:[]});
    m.get(low(n)).rows.push(r);
  }
  return[...m.values()];
}
// Na een update die de Sheet anders leest gaat v omhoog, zodat alles één keer opnieuw wordt ingelezen.
async function pull(){
  if(!sheet||busy||pulling||!navigator.onLine||Date.now()-readAt<10000)return;
  pulling=true;readAt=Date.now();status();
  const to=sheet;
  try{
    if(queue.size)await flush(true);
    const j=await call(to,{actie:'lees',stand:to.v===6&&mem.settings.has('main')&&to.stand||'',recstand:to.rec?.stand||''});
    readFails=0;
    if(sheet!==to)return;
    if(!j.ok){if(j.fout==='sleutel')problem='De koppelcode klopt niet.';if(/^kolom /.test(j.fout))hint='In je Sheet ontbreekt '+j.fout+'. Zet die kolomnaam terug.';return}
    hint=j.open?j.open+(j.open===1?' regel in je Sheet is':' regels in je Sheet zijn')+' nog niet compleet. Vul minstens de datum en de naam in.':'';
    if(!queue.size)problem='';
    if(j.recstand)await mergeRec(j,to);
    if(j.herstel&&JSON.stringify(j.herstel)!==JSON.stringify(herstel)){herstel=j.herstel;try{localStorage.setItem('eten-herstel',JSON.stringify(herstel))}catch(e){}dispatchEvent(new Event('eten-herstel'))}
    if(j.gelijk||!j.schema){if(j.gelijk)gelezen=Date.now();return}
    const all=await merge(j,to);
    if(sheet===to)gelezen=Date.now();
    if(all&&j.stand&&sheet===to){to.stand=j.stand;to.v=6;await tx('sync',st=>st('sync').put(to,'sheet'))}
  }catch(e){
    // Snel nog een paar keer proberen, daarna weer gewoon elke minuut.
    const s=[3,10,30][readFails++];
    if(s)setTimeout(()=>{if(!document.hidden){readAt=0;pull()}},s*1000);
  }
  finally{pulling=false;status();if(queue.size)later(500)}
}
// Neemt wijzigingen uit de Sheet over. Wat in de app nog op versturen wacht, gaat altijd voor.
// Geeft false als er iets is overgeslagen, dan wordt de volgende keer opnieuw vergeleken.
const near=(a,b)=>a.length===b.length&&a.every((x,i)=>typeof x==='number'?Math.abs(x-b[i])<1e-6:Array.isArray(x)?near(x,b[i]):x===b[i]);
const MEAL={ontbijt:'ontbijt',lunch:'lunch',diner:'diner',avondeten:'diner'};
// Alles wat geen ontbijt, lunch of diner is, is een tussendoortje: 1 (snack), 2 of 3.
const mealKey=t=>MEAL[low(t)]||'snack'+(/^(?:snack|tussendoor|tussendoortje)\s*([23])$/.exec(low(t))?.[1]||'');
const TYPES=['Kracht','Hardlopen','Fietsen','Wandelen','Zwemmen','Snowboarden','Overig'];
const str=v=>String(v??'').trim();
const setRow=s=>[num(s.reps),num(s.kg),num(s.rest)];
const exRows=l=>(l||[]).filter(e=>e.sets?.length).map(e=>[str(e.name),str(e.muscle),str(e.equip),e.sets.map(setRow)]);
function toExercises(rows,old){
  const g=[];
  for(const r of rows){
    const name=str(r[2]),no=num(r[5]);if(!name)continue;
    const last=g[g.length-1],fits=x=>x&&low(x.name)===low(name)&&(!no||no>x.no);
    let x=fits(last)?last:g.find(fits);
    if(!x)g.push(x={name,muscle:'',equip:'',no:0,sets:[]});
    x.muscle=x.muscle||str(r[3]);x.equip=x.equip||str(r[4]);x.no=no||x.no+1;
    x.sets.push({reps:num(r[6]),kg:num(r[7]),rest:num(r[8])});
  }
  return g.map(({no,...x})=>{const o=(old||[]).find(e=>low(e.name)===low(x.name));return{...x,note:o?.note||'',done:!!o?.done}})
    .concat((old||[]).filter(e=>!e.sets?.length&&!g.some(x=>low(x.name)===low(e.name))));
}
// Een recept uit de Sheet. Wat daar geen eigen kolom heeft, staat als JSON in de laatste.
const REC=['naam','categorie','porties','tijd','kcal','p','c','f','ingredienten','stappen','bron'];
const recNum=v=>{const n=typeof v==='number'?v:parseFloat(str(v).replace(',','.'));return isFinite(n)&&n>=0?n:null};
const recLijst=(v,t)=>(Array.isArray(v)?v:str(v).split(t)).map(str).filter(Boolean);
function recept(r,o){
  let rest;try{rest=JSON.parse(r[12])}catch(e){}
  if(!rest||typeof rest!=='object'||Array.isArray(rest)){rest={...o};for(const k of REC)delete rest[k]}
  return{...rest,naam:str(r[1]),categorie:recLijst(r[2],','),porties:recNum(r[3]),tijd:recNum(r[4]),kcal:recNum(r[5]),p:recNum(r[6]),c:recNum(r[7]),f:recNum(r[8]),ingredienten:recLijst(r[9],'\n'),stappen:recLijst(r[10],'\n'),bron:str(r[11])};
}
// Zelfde inhoud, ook als een leeg veld ontbreekt of de volgorde anders is.
const recTekst=d=>JSON.stringify([str(d.naam),recLijst(d.categorie,','),...['porties','tijd','kcal','p','c','f'].map(k=>recNum(d[k])),recLijst(d.ingredienten,'\n'),recLijst(d.stappen,'\n'),str(d.bron),Object.keys(d).filter(k=>!REC.includes(k)&&d[k]!==undefined).sort().map(k=>[k,d[k]])]);
// Recepten staan los van de rest: het script stuurt ze alleen mee als ze zijn veranderd. to.rec onthoudt wat er in de Sheet stond.
async function mergeRec(j,to){
  if(!Array.isArray(j.recepten))return;
  const quiet=[],send=[],lost=[],here=new Set(),old=new Set(to.rec?.seen);let all=true;
  for(const r of j.recepten){
    const id=str(r[0]);here.add(id);
    if(queue.has('recepten/'+id)){all=false;continue}
    if(!str(r[1]))continue;
    const o=mem.recepten.get(id),d=recept(r,o);
    if(!o||recTekst(o)!==recTekst(d))quiet.push(['recepten',id,d]);
  }
  for(const [id,d] of mem.recepten)if(!here.has(id)&&!queue.has('recepten/'+id))(old.has(id)?lost:send).push(['recepten',id,d]);
  // Zoveel tegelijk weg, of alles, is eerder een vergissing.
  if(lost.length>20||(lost.length>2&&!here.size)){send.push(...lost);hint='Er waren '+lost.length+' recepten tegelijk uit je Sheet verdwenen. De app heeft ze bewaard en zet ze terug.'}
  else for(const [c,id] of lost)quiet.push([c,id,null]);
  if(quiet.length)await write(quiet,true);
  to.rec={seen:[...here],stand:all&&!send.length?j.recstand:''};
  await tx('sync',st=>st('sync').put(to,'sheet'));
  if(send.length&&sheet===to)await write(send);
}
async function merge(j,to){
  const hasProd=Array.isArray(j.producten),hasGew=Array.isArray(j.gewicht);
  const hasRuns=Array.isArray(j.runs),hasPlan=Array.isArray(j.plan);
  const full=Array.isArray(j.eten)&&Array.isArray(j.workouts)&&Array.isArray(j.sets);
  const quiet=[],send=[],here=new Set();let all=true,n=0;
  const wait=p=>queue.has(p)?!(all=false):false;
  const g=(Array.isArray(j.doelen)?j.doelen:[]).find(r=>r.id==='main');
  if(g&&num(g.kcal)>0&&!wait('settings/main')){
    const d={goal:num(g.kcal),p:num(g.eiwit),c:num(g.koolhydraten),f:num(g.vet),addBurn:low(g['workouts bij budget'])==='ja'},o=mem.settings.get('main')||{};
    if(Object.keys(d).some(k=>d[k]!==o[k]))quiet.push(['settings','main',d]);
  }
  for(const r of full?j.eten:[]){
    const id=str(r[0]),p='food/'+id;here.add(p);
    if(!r[1]||!str(r[3])||wait(p))continue;
    const o=mem.food.get(id),v=[r[1],mealKey(r[2]),str(r[3]),...r.slice(4,9).map(num)];
    const was=o?[o.date,o.meal||'snack',str(o.name),num(o.amt),num(o.kcal),num(o.p),num(o.c),num(o.f)]:null;
    if(was&&near(v,was))continue;
    const d={ts:Date.now()+n++,...o,date:v[0],meal:v[1],name:v[2],kcal:v[4],p:v[5],c:v[6],f:v[7]};
    if(v[3])d.amt=v[3];else delete d.amt;
    // Alleen de hoeveelheid veranderd en de waarden per 100 zijn bekend: reken om en stuur dat terug.
    if(was&&o.src&&v[3]&&v[3]!==was[3]&&near(v.slice(4),was.slice(4))){
      const k=v[3]/100,r1=x=>Math.round(x*10)/10;
      Object.assign(d,{kcal:Math.round(o.src.k*k),p:r1(o.src.p*k),c:r1(o.src.c*k),f:r1(o.src.f*k)});
      send.push(['food',id,d]);
    }else quiet.push(['food',id,d]);
  }
  const sets={};for(const r of full?j.sets:[])(sets[str(r[0])]??=[]).push(r);
  for(const r of full?j.workouts:[]){
    const id=str(r[0]),p='workouts/'+id;here.add(p);
    const o=mem.workouts.get(id);
    if(!r[1]||o?.live||wait(p))continue;
    const type=TYPES.find(t=>low(t)===low(r[2]))||(o&&str(r[2])===str(o.type)?o.type:'Overig');
    const d={ts:Date.now()+n++,...o,date:r[1],type,name:str(r[3]),min:num(r[4]),kcal:num(r[5]),rpe:num(r[6]),note:str(r[7]),live:false,exercises:toExercises(sets[id]||[],o?.exercises)};
    const flat=w=>[w.date,w.type,str(w.name),num(w.min),num(w.kcal),num(w.rpe),str(w.note),exRows(w.exercises)];
    if(!o||!near(flat(d),flat(o)))quiet.push(['workouts',id,d]);
  }
  for(const r of hasRuns?j.runs:[]){
    const id=str(r[0]),p='runs/'+id;here.add(p);
    if(!r[1]||!str(r[2])||wait(p))continue;
    const d={date:r[1],name:str(r[2]),kind:str(r[3]),km:num(r[4]),plan:str(r[5])},o=mem.runs.get(id);
    if(!o||Object.keys(d).some(k=>d[k]!==o[k]))quiet.push(['runs',id,d]);
  }
  // Krachttrainingen op een dag, voor de weekplanning.
  for(const r of hasPlan?j.plan:[]){
    const id=str(r[0]),p='plan/'+id;here.add(p);
    if(!r[1]||!str(r[2])||wait(p))continue;
    const d={date:r[1],name:str(r[2])},o=mem.plan.get(id);
    if(!o||o.date!==d.date||o.name!==d.name)quiet.push(['plan',id,d]);
  }
  for(const r of hasProd?j.producten:[]){
    const id=str(r[0]),p='products/'+id;here.add(p);
    if(!str(r[1])||str(r[2])===''||wait(p))continue;
    const d={code:str(r[8]),name:str(r[1]),k:num(r[2]),p:num(r[3]),c:num(r[4]),f:num(r[5]),s:num(r[6]),ml:low(r[7])==='ml'},o=mem.products.get(id);
    if(!o||Object.keys(d).some(k=>(o[k]??'')!==d[k]))quiet.push(['products',id,{...o,...d}]);
  }
  // Gewicht, op datum.
  for(const r of hasGew?j.gewicht:[]){
    const id=str(r[0]),p='gewicht/'+id;here.add(p);
    const kg=Math.round(num(r[1])*10)/10;
    if(kg<30||kg>300||wait(p))continue;
    if(mem.gewicht.get(id)?.kg!==kg)quiet.push(['gewicht',id,{kg}]);
  }
  // Trainingen en maaltijden, op naam.
  const r1=x=>Math.round(x*10)/10;
  const plan=l=>(l||[]).map(e=>[str(e.name),str(e.muscle),str(e.equip),(e.sets||[]).map(s=>[rng(s.reps),num(s.kg),num(s.rest)||90])]);
  for(const {name,rows} of group(j.schema,'training')){
    const key='schema/'+low(name);here.add(key);
    const ex=[];
    for(const r of rows){
      const n=str(r.oefening);if(!n)continue;
      let x=ex[ex.length-1];
      if(!x||low(x.name)!==low(n))ex.push(x={name:n,muscle:str(r.spiergroep),equip:str(r.materiaal),note:'',done:false,sets:[]});
      for(let i=Math.min(20,Math.max(1,Math.round(num(r.sets))||3));i--;)x.sets.push({reps:rng(r.herhalingen),kg:num(r.kg),rest:num(r.rust)||90});
    }
    if(!ex.length||wait(key))continue;
    const [id,o]=byName('schema',low(name))||[uid()];
    if(o&&o.name===name&&near(plan(ex),plan(o.exercises)))continue;
    for(const x of ex)x.note=o?.exercises?.find(e=>low(e.name)===low(x.name))?.note||'';
    quiet.push(['templates',id,{type:'Kracht',ts:Date.now()+n++,...o,name,exercises:ex}]);
  }
  for(const {name,rows} of group(j.maaltijden,'maaltijd')){
    const key='maaltijd/'+low(name);here.add(key);
    const vast=rows.map(r=>Vast.lees(r.onderdeel)).find(Boolean);
    const raw=rows.filter(r=>!Vast.isRegel(r.onderdeel)).map(r=>({name:str(r.onderdeel),kcal:num(r.kcal),p:num(r.eiwit),c:num(r.koolhydraten),f:num(r.vet)})),flat=l=>l.map(x=>[itemName(x),num(x.kcal),num(x.p),num(x.c),num(x.f)]);
    if(!raw.length||wait(key))continue;
    const [id,o]=byName('maaltijd',low(name))||[uid()];
    const items=raw.map(x=>readItem(x,o?mealItems(o):[]));
    if(o&&o.name===name&&near(flat(items),flat(mealItems(o)))&&Vast.tekst(vast)===Vast.tekst(o.vast))continue;
    const sum=k=>r1(items.reduce((a,x)=>a+x[k],0));
    quiet.push(['favorites',id,{name,isMeal:true,kcal:sum('kcal'),p:sum('p'),c:sum('c'),f:sum('f'),items,...(vast?{vast}:{})}]);
  }
  // Alleen in de app: hoort ook in de Sheet, tenzij het daar net is weggehaald.
  const seen=new Set(to.seen);
  for(const [k,c] of [['schema','templates'],['maaltijd','favorites']])for(const [id,d] of mem[c]){
    const p=k+'/'+low(d.name);
    if((c==='templates'||d.isMeal)&&low(d.name)&&!here.has(p)&&!seen.has(p)&&!queue.has(p))send.push([c,id,d]);
  }
  // Weg uit de Sheet, terwijl het er bij de vorige keer nog stond: ook hier verwijderen.
  // Net gekoppeld: vul de Sheet aan met wat alleen op dit toestel staat.
  // Tabbladen die er later bij kwamen, worden ook bij een bestaande koppeling aangevuld.
  // Je doel hoort altijd in de Sheet te staan. Is de regel daar weg, dan zet de app hem terug.
  const los={runs:hasRuns,plan:hasPlan,products:hasProd,gewicht:hasGew};
  for(const c of SHEETS)if(c in los?los[c]:full&&(to.fresh||c==='settings'&&Array.isArray(j.doelen)))for(const [id,d] of mem[c]){
    const p=c+'/'+id;
    if(!d.live&&!queue.has(p)&&!(c in los&&seen.has(p))&&(c==='settings'?!g:!here.has(p)))send.push([c,id,d]);
  }
  const lost={};
  for(const p of seen){
    if(here.has(p)||queue.has(p))continue;
    const [k,x]=split(p);
    if(k==='settings')continue; // je doel wordt nooit verwijderd
    if(k==='schema'||k==='maaltijd'){const f=byName(k,x);if(f)(lost[k]??=[]).push([k==='schema'?'templates':'favorites',f[0]])}
    else if((k in los?los[k]:full)&&mem[k]?.has(x)&&!mem[k].get(x).live)(lost[k]??=[]).push([k,x]);
  }
  for(const [k,l] of Object.entries(lost)){
    // Zoveel tegelijk, of een heel tabblad leeg, is eerder een vergissing.
    if(l.length>20||(l.length>2&&![...here].some(p=>p.startsWith(k+'/')))){
      for(const [c,id] of l)send.push([c,id,mem[c].get(id)]);
      hint='Er waren '+l.length+' items tegelijk uit je Sheet verdwenen. De app heeft ze bewaard en zet ze terug.';
    }else for(const [c,id] of l)(c==='workouts'?send:quiet).push([c,id,null]);
  }
  if(quiet.length)await write(quiet,true);
  to.seen=full?[...here]:[];if(full)to.fresh=false;
  await tx('sync',st=>st('sync').put(to,'sheet'));
  if(send.length)await write(send);
  return full&&all&&!send.length;
}
// Koppelcode: het adres van het script, een # en de sleutel. Aanhalingstekens en spaties eromheen, van het kopiëren uit een cel, mogen.
function parseLink(s){
  const m=/^["'\s]*(https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec)\s*#\s*([\w-]{16,})["'\s]*$/.exec(String(s||''));
  return m&&{url:m[1],key:m[2],last:0,seen:[],stand:'',fresh:true};
}
async function connect(link){
  await ready;
  gelezen=0;queue.clear();unsure.clear();held.clear();problem='';hint='';wake();fails=failedAt=readFails=0;
  await tx(['wacht','sync'],st=>{
    st('wacht').clear();
    // Niets klaarzetten: wat al in de Sheet staat gaat voor. merge() stuurt daarna wat daar nog ontbreekt.
    link?st('sync').put(link,'sheet'):st('sync').delete('sheet');
  });
  sheet=link;
  status();readAt=0;if(link){later(0);pull()}
}
function status(){
  const el=document.getElementById('smsg');if(!el)return;
  const n=queue.size;
  document.getElementById('soff').hidden=!sheet;
  document.getElementById('snew').hidden=!!sheet;
  const rd=document.getElementById('rcdeel');if(rd)rd.hidden=!sheet;
  const kc=document.getElementById('kcopie');if(kc)kc.hidden=!sheet;
  el.textContent=!sheet?'Niet gekoppeld. Je gegevens staan alleen op dit toestel. Koppel je Sheet, of maak af en toe een back-up.'
    :problem?problem+' Nog te versturen: '+n+'.'
    :busy?'Bezig met versturen…'
    :pulling&&sheet.fresh?'Bezig met ophalen…'
    :n?'Nog te versturen: '+n+(navigator.onLine?'. De app probeert het vanzelf opnieuw.':'. Dat gebeurt zodra je internet hebt.')
    :'Gekoppeld. Alles is verstuurd'+(sheet.last?', voor het laatst op '+new Date(sheet.last).toLocaleString('nl-NL',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}):'')+'.'+(hint?' '+hint:'');
}
const ready=start();
ready.then(()=>{
  // Vlak voor het afsluiten verstuurd zonder antwoord: niet meer bekend wat erin stond, dus alles telt als onzeker.
  const t=sentAt();if(Date.now()<t+LATEST)for(const p of queue.keys())unsure.set(p,{text:null,until:t+LATEST});
  later(1500);pull();
},()=>{});
addEventListener('online',()=>{wake();later(500);readFails=0;pull()});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){wake();readFails=0;pull()}
  // Ophalen verstuurt eerst zelf wat er nog wacht.
  if(queue.size&&!pulling)flush();
});
// Op een computer blijft de app vaak open staan.
addEventListener('focus',()=>pull());
setInterval(()=>{if(!document.hidden)pull()},60000);
// Voor het dashboard: Garmin-cijfers via hetzelfde script. Geeft null als er geen Sheet gekoppeld is.
// Een hapering, bijvoorbeeld net na het openen van de app, wordt na een paar seconden opnieuw geprobeerd.
const vraagSheet=async(o,again)=>{
  await ready;if(!sheet)return null;
  for(const s of [...again,0]){
    try{return await call(sheet,o)}catch(e){if(!s||!navigator.onLine)throw e}
    await new Promise(ok=>setTimeout(ok,s*1000));
    if(!sheet)return null;
  }
};
// Wacht tot de app net gelijk is met de Sheet. Pas dan is bekend wat andere apparaten al hebben gedaan.
async function bij(){
  await ready;
  for(let i=0;i<30&&sheet&&navigator.onLine;i++){
    if(Date.now()-gelezen<20000)return true;
    if(!pulling&&!busy){readAt=0;await pull();if(Date.now()-gelezen<20000)return true}
    await new Promise(ok=>setTimeout(ok,1000));
  }
  return false;
}
// De code waarmee iemand anders alleen je recepten kan lezen. Het script rekent dezelfde sleutel uit.
async function receptcode(){
  await ready;if(!sheet)return'';
  const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('recepten:'+sheet.key));
  return sheet.url+'#'+[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
window.Opslag={receptcode,receptenKlaar:()=>!!sheet?.rec,recept,recTekst,parseLink,call,schrijf:async l=>{await ready;await write(l)},bij,gekoppeld:()=>ready.then(()=>!!sheet),herstel:()=>herstel,dashboard:vanaf=>vraagSheet({actie:'dashboard',vanaf},[2,6]),bewaar:delen=>vraagSheet({actie:'bewaar',delen},[RUNS/1000])};
window.claude={use:async n=>{if(n!=='db')return null;await ready;return{collection:c=>query(c),doc}}};

const $=i=>document.getElementById(i);
const say=t=>{$('bmsg').textContent=t;$('bmsg').hidden=!t};
const count=n=>n+(n===1?' item':' items');
async function backup(){
  await ready;
  const data=Object.fromEntries(COLS.map(c=>[c,Object.fromEntries(mem[c])]));
  const day=new Date().toLocaleDateString('sv-SE');
  const name='eten-'+day+'.json';
  const file=new File([JSON.stringify({app:'eten-app',versie:1,gemaakt:new Date().toISOString(),data})],name,{type:'application/json'});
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
    if(j.app!=='eten-app'||!j.data)throw 0;
    link=parseLink(j.koppeling);
    list=COLS.flatMap(c=>Object.entries(j.data[c]||{}).filter(([id,d])=>id&&d&&typeof d==='object'&&!Array.isArray(d)).map(([id,d])=>[c,id,d]));
  }catch(e){say('Dit is geen back-up van deze app. Er is niets veranderd.');return}
  if(!list.length){say('Deze back-up is leeg. Er is niets veranderd.');return}
  // Recepten opnieuw inlezen mag niet wissen welke je hebt bewaard.
  try{await ready;for(const x of list)if(x[0]==='recepten'&&x[2].bewaard===undefined&&mem.recepten.get(x[1])?.bewaard)x[2]={...x[2],bewaard:true};
    await write(list);if(link)await connect(link);say(count(list.length)+' teruggezet.'+(link?' Je Google Sheet is gekoppeld.':''))}
  catch(e){say('Terugzetten is mislukt. Er is niets veranderd.')}
}
document.addEventListener('DOMContentLoaded',()=>{
  $('bmake').onclick=backup;
  $('bload').onclick=()=>$('bfile').click();
  $('bfile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)restore(f)};
  $('gear').addEventListener('click',()=>{say('');status()});
  // Eerst kijken of de Sheet antwoordt. Zo zie je meteen wat er mis is, in plaats van een koppeling die niets doet.
  const meld=t=>{$('slet').textContent=t;$('slet').hidden=!t;if(t)$('slet').scrollIntoView({block:'nearest'})};
  $('son').onclick=async()=>{
    const v=$('scode').value.trim(),l=parseLink(v);
    if(!l){meld(!v?'Plak hier eerst je koppelcode.':/\/exec["'\s]*$/.test(v)?'Dit is alleen de URL van de web-app. De koppelcode is langer: dezelfde URL met een # en een sleutel erachter.'+(document.querySelector('#snew a')?' Plak de URL in je Sheet in het gele vak van het tabblad Koppelcode en kopieer het vak eronder.':'')
      :/\/dev\b/.test(v)?'Dit is een testadres dat eindigt op /dev. Gebruik de URL onder Web-app, die eindigt op /exec.'
      :/docs\.google\.com/.test(v)?'Dit is de link van je spreadsheet zelf. Je hebt de koppelcode nodig, die begint met https://script.google.com.'
      :'Deze koppelcode klopt niet. Kopieer hem in zijn geheel en probeer het opnieuw.');return}
    if(!navigator.onLine){meld('Koppelen kan alleen met internet.');return}
    $('son').disabled=true;meld('Verbinding met je Sheet maken…');
    let j=null;try{j=await call(l,{items:[]})}catch(e){}
    $('son').disabled=false;
    if(!j){meld('Je Sheet geeft geen antwoord. Kijk in Apps Script bij Implementeren, Implementaties beheren of Wie heeft toegang op Iedereen staat, en probeer het opnieuw.');return}
    if(!j.ok){meld(j.fout==='sleutel'?'De sleutel in deze koppelcode past niet bij je Sheet. Kopieer de koppelcode opnieuw.':'Je Sheet geeft een fout. Probeer het over een minuut opnieuw.');return}
    meld('');$('scode').value='';connect(l);
  };
  $('soff').onclick=()=>connect(null);
  const zeg=t=>{$('rcdeelm').textContent=t;$('rcdeelm').hidden=!t};
  if($('rcdeelm'))for(const i of ['gear','soff'])$(i).addEventListener('click',()=>zeg(''));
  // De eigen koppelcode, om een ander toestel of Claude aan dezelfde Sheet te koppelen.
  if($('kcopie'))$('kcopie').onclick=async()=>{
    if(!sheet)return;const code=sheet.url+'#'+sheet.key;
    try{await navigator.clipboard.writeText(code);zeg('Koppelcode gekopieerd. Dit is een wachtwoord: wie hem heeft, kan alles in je Sheet lezen en wijzigen. Stuur hem niet in een bericht of chat.')}
    catch(e){zeg('Kopiëren lukt niet. Houd de code ingedrukt om hem te kopiëren, en deel hem met niemand: '+code)}
  };
  if($('rcdeel'))$('rcdeel').onclick=async()=>{
    if(!sheet?.rec){zeg('Je Google Sheet kent nog geen recepten. Zet daar eerst het nieuwe script in.');return}
    const code=await receptcode();
    try{await navigator.clipboard.writeText(code);zeg('Receptcode gekopieerd. Wie deze code heeft, kan alleen je recepten lezen. Plak hem in de app Eten bij Instellingen, Receptcode.')}
    catch(e){zeg('Kopieer deze receptcode: '+code)}
  };
});
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
