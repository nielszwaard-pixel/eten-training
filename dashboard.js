// De tab Dashboard. De schermen staan in dashboard/scherm.html, de berekeningen in dashboard/gegevens.js.
// Eten, workouts, doelen en hardloopschema komen uit de app, de Garmin-cijfers via het script van je eigen Sheet.
// Deze code is openbaar: alles wat persoonlijk is blijft op het toestel en in de Sheet.
// Zolang de Sheet nog een ouder script heeft, blijft de eerdere manier werken: een los dashboard via een link.
{
const $=i=>document.getElementById(i);
const LINK='dashboard-link',PAGE='dashboard-pagina',STORE='dashboard-opslag',GARMIN='dashboard-garmin',GEWICHT='dashboard-gewicht',EVERY=5*60000;
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const put=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}};
let garmin=null;try{garmin=JSON.parse(get(GARMIN))}catch(e){}
// Zelf ingevuld gewicht dat nog naar de Sheet moet: datum met kg, of null om te verwijderen.
let wacht={};try{wacht=JSON.parse(get(GEWICHT))||{}}catch(e){}
const gewichten=()=>Object.fromEntries(Object.entries({...garmin?.delen?.gewicht,...wacht}).filter(x=>x[1]!=null));
let eigen=null,oud=false,geenSheet=false; // eigen: het ingebouwde dashboard, klaar om te tonen
let link=get(LINK),page=get(PAGE),shown=null,screen=/^#dashboard\/(\w+)$/.exec(location.hash)?.[1]||'',checked=0,busy=null,on=false,frame=null;

// Draait in de pagina zelf, vóór de eigen scripts. Het dashboard zit in een afgeschermd kader en kan dus niet
// bij de gegevens van de app. Afvinken en het gekozen scherm lopen daarom via berichten.
function inside(saved,screen){
  const send=m=>parent.postMessage(m,'*');
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    getItem:k=>Object.hasOwn(saved,k)?saved[k]:null,
    setItem(k,v){saved[k]=String(v);send({dash:'opslag',saved})},
    removeItem(k){delete saved[k];send({dash:'opslag',saved})}
  }});
  history.replaceState=()=>{};
  document.addEventListener('DOMContentLoaded',()=>{
    const rail=document.getElementById('rail');
    const naar=k=>window.toonScherm?window.toonScherm(k):document.getElementById('nav-'+k)?.click();
    if(screen)naar(screen);
    rail?.querySelector('.on')?.scrollIntoView({inline:'center',block:'nearest'});
    rail?.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b&&!window.toonScherm)send({dash:'scherm',k:b.dataset.k})});
    // Een link als #plan zou hier de app zelf in het kader openen.
    document.addEventListener('click',e=>{
      const a=e.target.closest('a[href^="#"]');if(!a)return;
      e.preventDefault();naar(a.getAttribute('href').slice(1));
    });
    let btn=null;
    window.gewicht=()=>send({dash:'gewicht'});
    window.manualCheck=b=>{btn=b;b.textContent='Kijken…';send({dash:'ververs'})};
    addEventListener('message',e=>{if(e.source===parent&&e.data?.dash==='toon')naar(e.data.k)});
    addEventListener('message',e=>{if(e.source===parent&&btn&&e.data?.dash==='antwoord')btn.textContent=e.data.tekst});
  });
}
// Alleen voor een los dashboard via een link: op een telefoon de knoppenrij bovenaan, want onderaan staan de tabs van de app.
const CSS='@media(max-width:700px){.rail{inset:0 0 auto 0!important;border-top:0!important;border-bottom:1px solid var(--line);scrollbar-width:none}.rail::-webkit-scrollbar{display:none}main{padding:80px 14px 24px!important}}';
const js=v=>JSON.stringify(v).replace(/</g,'\\u003c');
function saved(){
  let o={};try{o=JSON.parse(get(STORE))||{}}catch(e){}
  return o;
}
const tekst=async f=>{const r=await fetch(f);if(!r.ok)throw Error(f);return r.text()};
let scherm=null;
async function laadScherm(){
  if(scherm)return scherm;
  const [h,vegen,b]=await Promise.all([tekst('dashboard/scherm.html'),tekst('vegen.js'),fetch('jakarta.woff2').then(r=>r.blob())]);
  // Het afgeschermde kader kan niet bij de bestanden van de app, dus het lettertype en het vegen gaan erin mee.
  const font=await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(b)});
  return scherm=h.replace('/*VEGEN*/',()=>vegen).replace('/*FONT*/',()=>'@font-face{font-family:"Plus Jakarta Sans";src:url('+font+') format("woff2");font-weight:400 800}');
}
// Activiteiten van je horloge als workout in Training. Welke al verwerkt zijn staat op het toestel en in de Sheet
// (onderdeel garminklaar), zodat een verwijderde activiteit op geen enkel apparaat terugkomt.
const KLAAR='garmin-klaar';
let klaar={};try{klaar=JSON.parse(get(KLAAR))||{}}catch(e){}
// Hebben twee apparaten iets anders onthouden, dan gaat de workout voor die je zelf invulde.
const samenKlaar=(a,b)=>{const o={...a};for(const k in b||{})if(!o[k]||o[k]===k)o[k]=b[k];return window.Horloge.snoei(o,vandaag())};
let bezigH=null;
function horloge(){
  return bezigH??=(async()=>{
    if(!garmin?.garmin||!await window.Opslag.bij())return;
    const db=await window.claude.use('db'),lijst=async c=>(await db.collection(c).get()).docs.map(d=>({...d.data(),id:d.id}));
    const [workouts,runs]=await Promise.all([lijst('workouts'),lijst('runs')]);
    klaar=samenKlaar(klaar,garmin.delen?.garminklaar);
    const u=window.Horloge.verdeel({act:garmin.act,klaar,workouts,runs,vandaag:vandaag()});
    for(const [id,w] of u.zet)await db.doc('workouts/'+id).set(w);
    for(const id of u.weg)await db.doc('workouts/'+id).delete();
    klaar={...klaar,...u.klaar};put(KLAAR,JSON.stringify(klaar));
    if(JSON.stringify(klaar)!==JSON.stringify(window.Horloge.snoei(garmin.delen?.garminklaar,vandaag()))){
      const j=await window.Opslag.bewaar({garminklaar:klaar});
      if(j?.ok&&j.dash){garmin.delen={...garmin.delen,garminklaar:klaar};put(GARMIN,JSON.stringify(garmin))}
    }
    if(u.zet.length){await bouw();render()}
  })().catch(e=>console.warn('Horloge',e)).finally(()=>{bezigH=null;dispatchEvent(new Event('horloge'))});
}
// Een verwijderde krachttraining van je horloge hoeft ook niet meer als kaart terug te komen.
function vergeet(id){if(/^g\d{12}$/.test(id)&&!klaar[id]){klaar[id]=id;put(KLAAR,JSON.stringify(klaar));dispatchEvent(new Event('horloge'));horloge()}}
// Ook als het dashboard dicht is: bij het openen van de app en daarna hooguit elke vijf minuten.
async function vanzelf(){if(!document.hidden&&navigator.onLine&&Date.now()-checked>EVERY&&await window.Opslag.gekoppeld())refresh()}
let maakT='';
async function bouw(){
  if(!garmin)return;
  const db=await window.claude.use('db'),lijst=async c=>(await db.collection(c).get()).docs.map(d=>({...d.data(),id:d.id}));
  const [food,workouts,runs,goal,h]=await Promise.all([lijst('food'),lijst('workouts'),lijst('runs'),db.doc('settings/main').get(),laadScherm()]);
  const d=window.Gegevens.maak({garmin:{...garmin,delen:{...garmin.delen,gewicht:gewichten()}},food,workouts,runs,goal:goal.data()||{}}),t=JSON.stringify({...d,pulled:''});
  // Alleen opnieuw tekenen als er iets is veranderd. Zo blijf je op dezelfde plek in het scherm.
  if(t===maakT)return;
  maakT=t;eigen=h.replace('/*DATA*/',()=>JSON.stringify(d).replace(/</g,'\\u003c'));
}
// Haalt nieuwe Garmin-cijfers op. Meestal de laatste twee weken, één keer per week alles.
async function haal(){
  const vol=!garmin?.vol||Date.now()-garmin.vol>7*864e5||!garmin.van;
  let j;try{j=await window.Opslag.dashboard(vol?'':window.Gegevens.add(window.Gegevens.ds(new Date()),-14))}catch(e){throw Error('net')}
  geenSheet=!j;if(!j)return;
  if(!j.dash&&garmin)throw Error('script');
  oud=!j.dash;if(oud)return;
  if(!j.ok)throw Error('script');
  // De eerste keer met Body Battery en stress: meteen alles ophalen, zodat de grafieken gevuld zijn.
  if(j.garmin&&j.lijf&&!garmin?.lijf&&!vol){garmin.vol=0;return haal()}
  const nieuw=j.garmin?window.Gegevens.samen(vol?null:garmin,j):{...garmin,delen:j.delen};
  garmin={...nieuw,garmin:j.garmin,direct:j.direct||'',lijf:j.lijf?{...garmin?.lijf,...j.lijf}:garmin?.lijf,fit:j.fit||garmin?.fit,op:Date.now(),vol:j.garmin&&vol?Date.now():garmin?.vol||0};
  put(GARMIN,JSON.stringify(garmin));
}
// Het script vervangt het hele onderdeel. Daarom eerst de nieuwste stand uit de Sheet (haal), dan pas aanvullen.
async function stuur(){
  const mee={...wacht};if(!Object.keys(mee).length)return;
  if(!garmin?.delen)throw Error('gewicht');
  const nieuw=Object.fromEntries(Object.entries({...garmin.delen.gewicht,...mee}).filter(x=>x[1]!=null).sort(([a],[b])=>a<b?-1:1));
  let j;try{j=await window.Opslag.bewaar({gewicht:nieuw})}catch(e){}
  if(!j?.ok||!j.dash)throw Error('gewicht');
  garmin.delen.gewicht=nieuw;put(GARMIN,JSON.stringify(garmin));
  for(const d in mee)if(wacht[d]===mee[d])delete wacht[d];
  put(GEWICHT,JSON.stringify(wacht));
}
// De knop is alleen een symbool. Wanneer de cijfers voor het laatst zijn opgehaald, staat in de naam voor schermlezers.
function tijd(){
  $('dref').hidden=!eigen;$('dref').disabled=!!busy;
  const o=garmin?.op&&new Date(garmin.op);
  $('dref').setAttribute('aria-label',(o?'Laatst bijgewerkt '+o.toLocaleString('nl-NL',{dateStyle:'medium',timeStyle:'short'})+'. ':'')+'Vernieuwen');
}
$('dref').onclick=()=>refresh(true);
function render(){
  tijd();
  // Een kader dat niet in beeld is heeft geen maat, dan mislukken de grafieken.
  if(!on)return;
  if(eigen)page=eigen;
  $('dset').hidden=$('doff').hidden=!!eigen||!link;
  if(eigen)delete $('dform').dataset.open;
  $('dform').hidden=!!eigen||(!!link&&!$('dform').dataset.open);
  $('dhelp').textContent=geenSheet?'Koppel eerst je Google Sheet. Dat doe je bovenaan Vandaag, bij Instellingen.':'Je Google Sheet heeft nog een ouder script. Zet daar het nieuwe script in, dan verschijnen je cijfers hier vanzelf. Tot die tijd kun je de link van je losse dashboard plakken.';
  $('dhelp').hidden=!geenSheet&&!oud;
  if(page&&!frame){
    frame=document.createElement('iframe');frame.id='dframe';frame.title='Cijfers';frame.setAttribute('sandbox','allow-scripts');
    document.querySelector('.dash').append(frame);
  }
  if(frame)frame.hidden=!$('dform').hidden;
  if(!page||page===shown||frame.hidden)return;
  shown=page;
  const add='<script>('+inside+')('+js(saved())+','+js(screen)+')</'+'script>';
  // Via functies, want $ heeft in een vervangtekst een eigen betekenis.
  frame.srcdoc=page.replace(/<head>/i,m=>m+add).replace(/<\/head>/i,m=>'<style>*{touch-action:manipulation}'+(eigen?'':CSS)+'</style>'+m);
}
const say=t=>{for(const i of ['dmsg','gwst']){$(i).textContent=t;$(i).hidden=!t}};
const isDash=t=>/<script id="data" type="application\/json">/.test(t)&&/id="rail"/.test(t);
async function load(url){
  const u=new URL(url);u.searchParams.set('v',Date.now());
  let r;try{r=await fetch(u,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(30000)})}catch(e){throw Error('net')}
  const t=r.ok?await r.text():'';
  if(!isDash(t))throw Error('pagina');
  return t;
}
async function eerst(){
  if(!garmin)say('Cijfers ophalen…');
  await haal();
  if(oud||geenSheet)return'';
  await stuur();
  await bouw();checked=Date.now();render();horloge();
  say(!garmin.garmin?'Je Garmin-cijfers ontbreken nog: in het script van je Sheet staat geen sleutel van intervals.icu.':
    garmin.direct==='sleutel'?'Je Garmin-sleutel werkt niet (meer). Maak een nieuwe op connect.garmin.com en zet die bij GARMIN in het script van je Sheet. Tot die tijd ontbreken de slaapfases van nieuwe nachten.':'');
  return'Bijgewerkt';
}
let zelf=false,mislukt=false;
function refresh(tik){
  if(tik===true)zelf=true;
  if(busy)return busy;
  mislukt=false;
  busy=(async()=>{
    try{const t=await eerst();if(t)return t}
    catch(e){
      if(garmin||!link){
        // Over een minuut vanzelf opnieuw, anders blijft de melding staan tot je de app opnieuw opent.
        mislukt=true;setTimeout(maybe,61000);
        checked=Date.now()-EVERY+60000;try{await bouw()}catch(x){}render();
        if(e.message==='gewicht'){say('Je gewicht staat op dit toestel, maar nog niet in je Sheet. De app probeert het vanzelf opnieuw.');return'Nog niet in je Sheet'}
        // Zijn de cijfers nog vers, dan is een hapering geen melding waard. Het tijdstip staat er al bij.
        if(!zelf&&garmin&&Date.now()-garmin.op<36e5&&!Object.keys(wacht).length)say('');
        else say((e.message==='net'?'Geen verbinding met je Google Sheet.':'Je Garmin-cijfers zijn nu niet op te halen.')+(garmin?' Je ziet de laatst opgehaalde cijfers.':'')+(Object.keys(wacht).length?' Je gewicht is op dit toestel bewaard en gaat later naar je Sheet.':''));
        return e.message==='net'?'Geen verbinding':'Ophalen mislukt';
      }
    }
    render();
    if(!link){checked=Date.now();say('');return''}
    const from=link;
    if(!page)say('Cijfers ophalen…');
    try{
      const t=await load(from);
      if(link!==from)return'';
      checked=Date.now();say('');
      if(t===page)return'Je hebt al de nieuwste versie';
      page=t;put(PAGE,t);render();
      return'Bijgewerkt';
    }catch(e){
      if(link!==from)return'';
      const net=e.message==='net';
      say((net?'Geen verbinding met je dashboard.':'Je dashboard is nu niet te laden.')+(page?' Je ziet de laatst opgehaalde versie.':''));
      return net?'Geen verbinding':'Laden mislukt';
    }
  })().finally(()=>{
    busy=null;zelf=false;tijd();dispatchEvent(new Event('cijfers'));
    if(geenSheet&&!garmin){$('gwst').textContent='Je gewicht blijft alleen op dit toestel. Koppel je Google Sheet bij Instellingen om het te bewaren en je Garmin-gewichten te zien.';$('gwst').hidden=false}
    if(gOn){if(!zelfGetypt&&!$('gwkg').value)kiesDag($('gwdate').value||vandaag());tekenGewicht()}
  });
  tijd();return busy;
}
const maybe=()=>{if((on||gOn||Object.keys(wacht).length)&&!document.hidden&&Date.now()-checked>EVERY)refresh()};
const bewaarLijst=o=>put(STORE,JSON.stringify(Object.fromEntries(Object.entries(o).map(([k,v])=>[k,String(v)]).sort(([a],[b])=>a<b?-1:1).slice(-30))));
addEventListener('message',async e=>{
  const f=frame?.contentWindow,d=e.data;if(!f||e.source!==f||!d)return;
  if(d.dash==='opslag'&&d.saved&&typeof d.saved==='object'){
    // Elke dag heeft een eigen lijstje. Alleen de laatste blijven staan.
    bewaarLijst(d.saved);
  }else if(d.dash==='gewicht')location.hash='gewicht';
  else if(d.dash==='scherm'){screen=String(d.k);adres()}
  else if(d.dash==='ververs'){const tekst=await refresh(true);frame?.contentWindow?.postMessage({dash:'antwoord',tekst},'*')}
});
// Het scherm Gewicht: invullen, grafiek en geschiedenis.
let gOn=false,gwP=91,gwAlles=false,gwPunten=[],zelfGetypt=false;
const nl=(n,plus)=>(plus&&n>0?'+':'')+String(Math.round(n*10)/10).replace('.',',').replace('-','−'),dag=(d,o={weekday:'short',day:'numeric',month:'short'})=>new Date(d+'T12:00').toLocaleDateString('nl-NL',{...o,...(o.year||d.slice(0,4)===String(new Date().getFullYear())?{}:{year:'numeric'})});
const vandaag=()=>window.Gegevens.ds(new Date());
// Alle metingen op datum. Wat je zelf invult gaat voor Garmin op dezelfde dag.
function metingen(){
  const m=new Map((garmin?.wel||[]).filter(x=>x[6]>0).map(x=>[x[0],{d:x[0],kg:Math.round(x[6]*10)/10}]));
  for(const [d,kg] of Object.entries(gewichten()))m.set(d,{d,kg,zelf:true});
  return [...m.values()].sort((a,b)=>a.d<b.d?-1:1);
}
const gwHint=t=>{$('gwmsg').textContent=t;$('gwmsg').hidden=!t};
function kiesDag(d){
  const m=metingen().find(x=>x.d===d);zelfGetypt=false;
  $('gwdate').max=vandaag();$('gwdate').value=d;$('gwkg').value=m?nl(m.kg):'';$('gwdel').hidden=!m?.zelf;$('gwdel').textContent='Verwijderen';
  gwHint(m&&!m.zelf?'Dit gewicht komt van Garmin. Wat je zelf opslaat gaat voor.':'');
}
function tekenGewicht(){
  const l=metingen(),nu=l[l.length-1];
  $('gwgr').hidden=!nu;
  if(nu){
    $('gwnu').textContent=nl(nu.kg)+' kg';$('gwop').textContent=dag(nu.d)+(nu.zelf?'':' · Garmin');
    const van=gwP?window.Gegevens.add(vandaag(),-gwP):'',p=l.filter(x=>x.d>=van);
    for(const b of document.querySelectorAll('[data-gp]'))b.setAttribute('aria-pressed',String(+b.dataset.gp===gwP));
    gwPunten=p;grafiek();
  }
  const rijen=l.map((x,i)=>({...x,dif:i?x.kg-l[i-1].kg:null})).reverse(),toon=gwAlles?rijen:rijen.slice(0,15);
  $('gwlist').replaceChildren(...toon.map(x=>{
    const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.className='row';
    for(const [t,c,v] of [['span','nm',nl(x.kg)+' kg'],['span','mm',dag(x.d)+(x.zelf?'':' · Garmin')],['b','',x.dif==null?'':Math.abs(x.dif)<.05?'gelijk':nl(x.dif,true)]]){const e=document.createElement(t);e.className=c;e.textContent=v;b.append(e)}
    b.onclick=()=>{kiesDag(x.d);scrollTo({top:0,behavior:'smooth'})};li.append(b);return li;
  }));
  if(!nu){const li=document.createElement('li');li.className='empty';li.textContent=busy?'Gewichten ophalen…':'Nog geen gewichten.';$('gwlist').append(li)}
  $('gwmeer').hidden=toon.length===rijen.length;$('gwmeer').textContent='Toon alle '+rijen.length;
}
function samenvatting(){
  const p=gwPunten;
  $('gwver').textContent=!p.length?'Geen metingen in deze periode.':p.length===1?'Eén meting in deze periode.':nl(p[p.length-1].kg-p[0].kg,true)+' kg sinds '+dag(p[0].d,{day:'numeric',month:'short'})+' · '+p.length+' metingen';
}
// Lijn op echte tijd: tussen twee metingen met weken ertussen zit ook weken ruimte.
function grafiek(){
  samenvatting();
  const el=$('gwch'),W=el.clientWidth,H=220,p=gwPunten;if(!W)return;
  if(!p.length){el.replaceChildren();return}
  const t=d=>new Date(d+'T12:00').getTime(),t0=t(p[0].d),t1=Math.max(t(vandaag()),t0+864e5),L=34,R=10,T=10,B=24;
  let lo=Math.min(...p.map(x=>x.kg)),hi=Math.max(...p.map(x=>x.kg));
  const stap=[.5,1,2,5,10,20,50].find(s=>(hi-lo)/s<=3.5)||100;
  lo=Math.floor(lo/stap)*stap;hi=Math.ceil(hi/stap)*stap;if(hi-lo<stap*2){hi+=stap;lo-=hi-lo<stap*2?stap:0}
  const x=d=>L+(W-L-R)*(t(d)-t0)/(t1-t0),y=v=>T+(H-T-B)*(1-(v-lo)/(hi-lo)),f=n=>n.toFixed(1);
  let s='';
  for(let v=lo;v<=hi+1e-6;v+=stap)s+=`<line x1="${L}" x2="${W-R}" y1="${f(y(v))}" y2="${f(y(v))}" stroke="var(--line)"/><text x="${L-6}" y="${f(y(v)+4)}" text-anchor="end">${nl(v)}</text>`;
  const lang=t1-t0>300*864e5,n=t1-t0<4*864e5?2:3;
  for(let i=0;i<n;i++){const q=t0+(t1-t0)*i/(n-1);s+=`<text x="${f(L+(W-L-R)*i/(n-1))}" y="${H-6}" text-anchor="${i?i===n-1?'end':'middle':'start'}">${new Date(q).toLocaleDateString('nl-NL',lang?{month:'short',year:'numeric'}:{day:'numeric',month:'short'})}</text>`}
  if(p.length>1)s+=`<path d="M${p.map(q=>f(x(q.d))+' '+f(y(q.kg))).join('L')}" fill="none" stroke="var(--acc)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const r=p.length>40?2.5:4;
  s+=p.map(q=>`<circle cx="${f(x(q.d))}" cy="${f(y(q.kg))}" r="${r}" fill="var(--acc)" stroke="var(--card)" stroke-width="${r>3?2:0}"/>`).join('');
  s+=`<g id="gwx" visibility="hidden"><line y1="${T}" y2="${H-B}" stroke="var(--mut)"/><circle r="6" fill="var(--acc)" stroke="var(--card)" stroke-width="2"/></g>`;
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gewicht van ${dag(p[0].d)} tot ${dag(p[p.length-1].d)}. Alle metingen staan in de geschiedenis hieronder.">${s}</svg>`;
  const kijk=e=>{
    const mx=e.clientX-el.getBoundingClientRect().left,q=p.reduce((a,b)=>Math.abs(x(b.d)-mx)<Math.abs(x(a.d)-mx)?b:a),g=$('gwx');
    g.setAttribute('visibility','visible');g.firstChild.setAttribute('x1',x(q.d));g.firstChild.setAttribute('x2',x(q.d));g.lastChild.setAttribute('cx',x(q.d));g.lastChild.setAttribute('cy',y(q.kg));
    $('gwver').textContent=nl(q.kg)+' kg op '+dag(q.d);
  };
  el.onpointermove=el.onpointerdown=kijk;el.onpointerleave=()=>{$('gwx')?.setAttribute('visibility','hidden');samenvatting()};
}
document.querySelector('.gwp').onclick=e=>{const b=e.target.closest('[data-gp]');if(b){gwP=+b.dataset.gp;tekenGewicht()}};
$('gwmeer').onclick=()=>{gwAlles=true;tekenGewicht()};
addEventListener('resize',()=>{if(gOn)grafiek()});
async function zetGewicht(d,kg){
  wacht[d]=kg;put(GEWICHT,JSON.stringify(wacht));
  $('gwkg').blur();kiesDag(vandaag());gwHint(kg===null?'Verwijderd: '+dag(d)+'.':'Opgeslagen: '+nl(kg)+' kg op '+dag(d)+'.');tekenGewicht();
  try{await bouw()}catch(e){}render();
  // Loopt er al een verversing, dan kan die dit gewicht net gemist hebben.
  if(busy)await busy;
  await refresh();
}
$('gwdate').onchange=()=>{const d=$('gwdate').value,v=$('gwkg').value,typ=zelfGetypt;if(!d)return;kiesDag(d);zelfGetypt=typ;if(zelfGetypt)$('gwkg').value=v};
$('gwkg').oninput=()=>{zelfGetypt=true};
$('gwdel').onclick=()=>{
  if($('gwdel').textContent==='Verwijderen'){$('gwdel').textContent='Zeker weten?';return}
  zetGewicht($('gwdate').value,null);
};
$('gw').addEventListener('submit',e=>{
  e.preventDefault();
  const d=$('gwdate').value,t=$('gwkg').value.trim().replace(',','.'),kg=Math.round(t*10)/10;
  if(!/^\d+(\.\d+)?$/.test(t)||kg<30||kg>300){gwHint('Vul je gewicht in kg in, bijvoorbeeld 80,5.');$('gwkg').focus();return}
  if(!d||d>vandaag()){gwHint('Kies vandaag of een eerdere dag.');return}
  zetGewicht(d,kg);
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mislukt)checked=0;maybe();vanzelf()});
addEventListener('focus',()=>vanzelf());
setInterval(vanzelf,60000);
addEventListener('online',()=>{checked=0;maybe()});
$('dset').onclick=()=>{const f=$('dform');if(!link)return;if(f.dataset.open)delete f.dataset.open;else f.dataset.open=1;$('dhint').hidden=true;render()};
$('dform').onsubmit=async e=>{
  e.preventDefault();
  const hint=t=>{$('dhint').textContent=t;$('dhint').hidden=!t},b=$('dform').querySelector('.pri');
  let u;try{u=new URL($('dlink').value.trim());if(u.protocol!=='https:')throw 0}catch(x){hint('Plak de hele link, beginnend met https://');return}
  u.hash='';u.search='';
  b.disabled=true;hint('Bezig met ophalen…');
  try{
    page=await load(u.href);link=u.href;checked=Date.now();
    put(LINK,link);put(PAGE,page);hint('');say('');$('dlink').value='';delete $('dform').dataset.open;render();
  }catch(x){hint(x.message==='net'?'Deze link is niet te openen. Controleer de link en je internet.':'Op deze link staat geen 2027 dashboard.')}
  b.disabled=false;
};
$('doff').onclick=()=>{
  link=page=shown=null;for(const k of [LINK,PAGE])put(k,null);
  frame?.remove();frame=null;screen='';delete $('dform').dataset.open;say('');render();
};
// De eigen herstelscore van vandaag, voor het advies bij Training als Garmins score ontbreekt.
// De eerste volledige score van de dag blijft staan, anders verandert het advies na elke training.
const HERSTEL='herstel-eigen';let bekeken='',gevraagd=0;
function herstel(){
  const d=vandaag();let h=null;try{h=JSON.parse(get(HERSTEL))}catch(e){}
  if(h?.date===d)return h;
  if(!garmin?.garmin)return null;
  if(bekeken!==d+garmin.op){
    bekeken=d+garmin.op;
    const r=window.Gegevens.maak({garmin}).readiness;
    if(r.score!=null&&r.inputs.some(x=>x.k==='Slaap')){
      h={date:d,time:new Date(garmin.op).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}),score:Math.max(1,r.score)};
      put(HERSTEL,JSON.stringify(h));return h;
    }
  }
  // Nog geen cijfers van vandaag: hooguit elk kwartier ophalen, ook als het dashboard niet open is.
  if(!document.hidden&&navigator.onLine&&Date.now()-gevraagd>15*60000){
    gevraagd=Date.now();
    refresh().then(()=>{if(garmin?.delen?.readiness?.date===vandaag()||herstel())dispatchEvent(new Event('herstel'))});
  }
  return null;
}
maybe();vanzelf();
// Het gekozen scherm staat in het adres, zodat je na opnieuw laden op hetzelfde scherm terugkomt.
const adres=()=>{if(on&&screen)try{history.replaceState(null,'',screen==='index'?'#dashboard':'#dashboard/'+screen)}catch(e){}};
// Voor het startscherm: herstel, slaap, gewicht en de checklist van vandaag.
let lijfOp='',lijfWas={};
function lijf(){
  const d=vandaag(),m=metingen().pop(),k=d+garmin?.op,s=saved()['checklist-'+d];
  if(garmin?.garmin&&lijfOp!==k){
    const g=window.Gegevens.maak({garmin});lijfOp=k;
    lijfWas={titel:g.hersteltitel,score:(g.garmin_readiness||g.readiness).score,slaap:Math.round((g.daily.sleep_h.at(-1)||0)*10)/10,lijst:g.profile.checklist};
  }
  let vink={};try{vink=JSON.parse(s)||{}}catch(e){}
  return{...lijfWas,vink,kg:m&&nl(m.kg),kgDag:m?.d};
}
function vink(i,aan){const o=saved(),k='checklist-'+vandaag();let v={};try{v=JSON.parse(o[k])||{}}catch(e){}v[i]=aan;bewaarLijst({...o,[k]:JSON.stringify(v)})}
function kies(k){screen=k;frame?.contentWindow?.postMessage({dash:'toon',k},'*')}
window.Dashboard={lijf,vink,kies,herstel,vergeet,kracht:(dag,workouts)=>window.Horloge.open({act:garmin?.act,klaar,workouts,dag,vandaag:vandaag()}),gewicht(v){if(v&&!gOn)kiesDag(vandaag());gOn=v;if(v){tekenGewicht();maybe()}},async show(v){on=v;if(!v)return;adres();try{await bouw()}catch(e){}render();maybe()}};
}
