// Het 2027 dashboard als derde tab. De pagina staat ergens anders online en bevat persoonlijke gegevens.
// Deze code is openbaar, dus het adres staat hier niet in: dat plak je één keer in de app en blijft op het toestel.
{
const $=i=>document.getElementById(i);
const LINK='dashboard-link',PAGE='dashboard-pagina',STORE='dashboard-opslag',EVERY=5*60000;
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const put=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}};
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
function render(){
  $('dform').hidden=!!link&&!$('dform').dataset.open;
  $('doff').hidden=$('dset').hidden=!link;
  if(page&&!frame){
    frame=document.createElement('iframe');frame.id='dframe';frame.title='2027 dashboard';frame.setAttribute('sandbox','allow-scripts');
    document.querySelector('.dash').append(frame);
  }
  if(frame)frame.hidden=!$('dform').hidden;
  if(!page||page===shown)return;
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
function refresh(){
  if(!link)return Promise.resolve('');
  return busy??=(async()=>{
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
    }finally{busy=null}
  })();
}
const maybe=()=>{if(on&&!document.hidden&&Date.now()-checked>EVERY)refresh()};
addEventListener('message',async e=>{
  const f=frame?.contentWindow,d=e.data;if(!f||e.source!==f||!d)return;
  if(d.dash==='opslag'&&d.saved&&typeof d.saved==='object'){
    // Elke dag heeft een eigen lijstje. Alleen de laatste blijven staan.
    put(STORE,JSON.stringify(Object.fromEntries(Object.entries(d.saved).map(([k,v])=>[k,String(v)]).sort(([a],[b])=>a<b?-1:1).slice(-30))));
  }else if(d.dash==='scherm')screen=String(d.k);
  else if(d.dash==='ververs'){const tekst=await refresh();f.postMessage({dash:'antwoord',tekst},'*')}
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
  link=page=shown=null;for(const k of [LINK,PAGE,STORE])put(k,null);
  frame?.remove();frame=null;screen='';delete $('dform').dataset.open;say('');render();
};
window.Dashboard={show(v){on=v;if(v){render();maybe()}}};
}
