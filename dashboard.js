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
let link=get(LINK),page=get(PAGE),shown=null,screen='',checked=0,busy=null,on=false,frame=null;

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
    if(screen)document.getElementById('nav-'+screen)?.click();
    rail?.querySelector('.on')?.scrollIntoView({inline:'center',block:'nearest'});
    rail?.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b)send({dash:'scherm',k:b.dataset.k})});
    // Een link als #plan zou hier de app zelf in het kader openen.
    document.addEventListener('click',e=>{
      const a=e.target.closest('a[href^="#"]');if(!a)return;
      e.preventDefault();document.getElementById('nav-'+a.getAttribute('href').slice(1))?.click();
    });
    let btn=null;
    window.gewicht=()=>send({dash:'gewicht'});
    window.manualCheck=b=>{btn=b;b.textContent='Kijken…';send({dash:'ververs'})};
    addEventListener('message',e=>{if(e.source===parent&&btn&&e.data?.dash==='antwoord')btn.textContent=e.data.tekst});
  });
}
// Op een telefoon staat de knoppenrij van het dashboard bovenaan, want onderaan staan de tabs van de app.
const CSS='*{touch-action:manipulation}@media(max-width:700px){.rail{inset:0 0 auto 0!important;border-top:0!important;border-bottom:1px solid var(--line);scrollbar-width:none}.rail::-webkit-scrollbar{display:none}main{padding:80px 14px 24px!important}}';
const js=v=>JSON.stringify(v).replace(/</g,'\\u003c');
function saved(){
  let o={};try{o=JSON.parse(get(STORE))||{}}catch(e){}
  return o;
}
const tekst=async f=>{const r=await fetch(f);if(!r.ok)throw Error(f);return r.text()};
let scherm=null;
async function laadScherm(){
  if(scherm)return scherm;
  const [h,b]=await Promise.all([tekst('dashboard/scherm.html'),fetch('jakarta.woff2').then(r=>r.blob())]);
  // Het afgeschermde kader kan niet bij de bestanden van de app, dus het lettertype gaat erin mee.
  const font=await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(b)});
  return scherm=h.replace('/*FONT*/',()=>'@font-face{font-family:"Plus Jakarta Sans";src:url('+font+') format("woff2");font-weight:400 800}');
}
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
  const nieuw=j.garmin?window.Gegevens.samen(vol?null:garmin,j):{...garmin,delen:j.delen};
  garmin={...nieuw,garmin:j.garmin,op:Date.now(),vol:j.garmin&&vol?Date.now():garmin?.vol||0};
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
// Wanneer de cijfers voor het laatst zijn opgehaald, met de datum erbij als dat niet vandaag was.
function tijd(){
  $('dref').hidden=!eigen;$('dref').disabled=!!busy;
  const o=garmin?.op&&new Date(garmin.op),nu=new Date();
  $('dtijd').textContent=busy?'Ophalen…':!o?'':o.toDateString()===nu.toDateString()?o.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}):o.toLocaleDateString('nl-NL',{day:'numeric',month:'short'});
  $('dref').setAttribute('aria-label',(o?'Laatst bijgewerkt '+o.toLocaleString('nl-NL',{dateStyle:'medium',timeStyle:'short'})+'. ':'')+'Vernieuwen');
}
$('dref').onclick=()=>refresh();
function render(){
  tijd();
  // Een kader dat niet in beeld is heeft geen maat, dan mislukken de grafieken.
  if(!on)return;
  if(eigen)page=eigen;
  $('dset').hidden=$('doff').hidden=!!eigen||!link;
  if(eigen)delete $('dform').dataset.open;
  $('dform').hidden=!!eigen||(!!link&&!$('dform').dataset.open);
  $('dhelp').textContent=geenSheet?'Koppel eerst je Google Sheet. Dat doe je bovenaan Eten, bij de knop met de schuifjes.':'Je Google Sheet heeft nog een ouder script. Zet daar het nieuwe script in, dan verschijnt je dashboard hier vanzelf. Tot die tijd kun je de link van je losse dashboard plakken.';
  $('dhelp').hidden=!geenSheet&&!oud;
  if(page&&!frame){
    frame=document.createElement('iframe');frame.id='dframe';frame.title='2027 dashboard';frame.setAttribute('sandbox','allow-scripts');
    document.querySelector('.dash').append(frame);
  }
  if(frame)frame.hidden=!$('dform').hidden;
  if(!page||page===shown||frame.hidden)return;
  shown=page;
  const add='<script>('+inside+')('+js(saved())+','+js(screen)+')</'+'script>';
  // Via functies, want $ heeft in een vervangtekst een eigen betekenis.
  frame.srcdoc=page.replace(/<head>/i,m=>m+add).replace(/<\/head>/i,m=>'<style>'+CSS+'</style>'+m);
}
const say=t=>{$('dmsg').textContent=t;$('dmsg').hidden=!t};
const isDash=t=>/<script id="data" type="application\/json">/.test(t)&&/id="rail"/.test(t);
async function load(url){
  const u=new URL(url);u.searchParams.set('v',Date.now());
  let r;try{r=await fetch(u,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(30000)})}catch(e){throw Error('net')}
  const t=r.ok?await r.text():'';
  if(!isDash(t))throw Error('pagina');
  return t;
}
async function eerst(){
  if(!garmin)say('Dashboard ophalen…');
  await haal();
  if(oud||geenSheet)return'';
  await stuur();
  await bouw();checked=Date.now();render();
  say(garmin.garmin?'':'Je Garmin-cijfers ontbreken nog: in het script van je Sheet staat geen sleutel van intervals.icu.');
  return'Bijgewerkt';
}
function refresh(){
  if(busy)return busy;
  busy=(async()=>{
    try{const t=await eerst();if(t)return t}
    catch(e){
      if(garmin||!link){
        checked=Date.now()-EVERY+60000;try{await bouw()}catch(x){}render();
        if(e.message==='gewicht'){say('Je gewicht staat op dit toestel, maar nog niet in je Sheet. De app probeert het vanzelf opnieuw.');return'Nog niet in je Sheet'}
        say((e.message==='net'?'Geen verbinding met je Google Sheet.':'Je Garmin-cijfers zijn nu niet op te halen.')+(garmin?' Je ziet de laatst opgehaalde cijfers.':'')+(Object.keys(wacht).length?' Je gewicht is op dit toestel bewaard en gaat later naar je Sheet.':''));
        return e.message==='net'?'Geen verbinding':'Ophalen mislukt';
      }
    }
    render();
    if(!link){checked=Date.now();say('');return''}
    const from=link;
    if(!page)say('Dashboard ophalen…');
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
  })().finally(()=>{busy=null;tijd()});
  tijd();return busy;
}
const maybe=()=>{if((on||Object.keys(wacht).length)&&!document.hidden&&Date.now()-checked>EVERY)refresh()};
addEventListener('message',async e=>{
  const f=frame?.contentWindow,d=e.data;if(!f||e.source!==f||!d)return;
  if(d.dash==='opslag'&&d.saved&&typeof d.saved==='object'){
    // Elke dag heeft een eigen lijstje. Alleen de laatste blijven staan.
    put(STORE,JSON.stringify(Object.fromEntries(Object.entries(d.saved).map(([k,v])=>[k,String(v)]).sort(([a],[b])=>a<b?-1:1).slice(-30))));
  }else if(d.dash==='gewicht')openGewicht();
  else if(d.dash==='scherm')screen=String(d.k);
  else if(d.dash==='ververs'){const tekst=await refresh();frame?.contentWindow?.postMessage({dash:'antwoord',tekst},'*')}
});
// Gewicht invullen, wijzigen of verwijderen.
const nl=n=>String(n).replace('.',','),dag=d=>new Date(d+'T12:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'});
let gwT=0;$('gwopen').onclick=()=>openGewicht();
const gwHint=t=>{$('gwmsg').textContent=t;$('gwmsg').hidden=!t};
function kiesDag(d){
  const g=gewichten();
  $('gwdate').value=d;$('gwkg').value=g[d]?nl(g[d]):'';$('gwdel').hidden=!g[d];$('gwdel').textContent='Verwijderen';gwHint('');
}
function openGewicht(){
  const t=window.Gegevens.ds(new Date());
  $('gwdate').max=t;kiesDag(t);
  $('gwlist').replaceChildren(...Object.entries(gewichten()).sort(([a],[b])=>a<b?1:-1).slice(0,5).map(([d,kg])=>{
    const li=document.createElement('li'),b=document.createElement('button'),n=document.createElement('span'),m=document.createElement('span');
    b.type='button';b.className='row';n.className='nm';n.textContent=nl(kg)+' kg';m.className='mm';m.textContent=dag(d);b.append(n,m);b.onclick=()=>kiesDag(d);li.append(b);return li;
  }));
  window.open('gw');$('gwkg').focus();
}
async function zetGewicht(d,kg){
  wacht[d]=kg;put(GEWICHT,JSON.stringify(wacht));window.close();
  $('gwtxt').textContent=kg===null?'Verwijderd':'Bewaard';clearTimeout(gwT);gwT=setTimeout(()=>{$('gwtxt').textContent='Gewicht'},2500);
  try{await bouw()}catch(e){}render();
  // Loopt er al een verversing, dan kan die dit gewicht net gemist hebben.
  if(busy)await busy;
  await refresh();
}
$('gwdate').onchange=()=>{if($('gwdate').value){const v=$('gwkg').value,g=gewichten()[$('gwdate').value];kiesDag($('gwdate').value);if(!g)$('gwkg').value=v}};
$('gwdel').onclick=()=>{
  if($('gwdel').textContent==='Verwijderen'){$('gwdel').textContent='Zeker weten?';return}
  zetGewicht($('gwdate').value,null);
};
$('gw').addEventListener('submit',e=>{
  e.preventDefault();
  const d=$('gwdate').value,t=$('gwkg').value.trim().replace(',','.'),kg=Math.round(t*10)/10;
  if(!/^\d+(\.\d+)?$/.test(t)||kg<30||kg>300){gwHint('Vul je gewicht in kg in, bijvoorbeeld 80,5.');$('gwkg').focus();return}
  if(!d||d>window.Gegevens.ds(new Date())){gwHint('Kies vandaag of een eerdere dag.');return}
  zetGewicht(d,kg);
});
document.addEventListener('visibilitychange',maybe);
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
maybe();
window.Dashboard={async show(v){on=v;if(!v)return;try{await bouw()}catch(e){}render();maybe()}};
}
