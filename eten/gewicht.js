// Het scherm Gewicht: invullen, grafiek en geschiedenis. Elke dag is een document in de collectie gewicht, met de datum als id.
// De teken- en invulcode is gelijk aan die van dashboard.js in de hoofdmap. Alleen waar het gewicht staat is anders.
{
const $=i=>document.getElementById(i);
const vandaag=()=>new Date().toLocaleDateString('sv-SE');
const terug=n=>{const d=new Date();d.setDate(d.getDate()-n);return d.toLocaleDateString('sv-SE')};
let db=null,alle={};
const metingen=()=>Object.entries(alle).map(([d,kg])=>({d,kg,zelf:true})).sort((a,b)=>a.d<b.d?-1:1);
let gOn=false,gwP=91,gwAlles=false,gwPunten=[],zelfGetypt=false;
const nl=(n,plus)=>(plus&&n>0?'+':'')+String(Math.round(n*10)/10).replace('.',',').replace('-','−'),dag=(d,o={weekday:'short',day:'numeric',month:'short'})=>new Date(d+'T12:00').toLocaleDateString('nl-NL',{...o,...(o.year||d.slice(0,4)===String(new Date().getFullYear())?{}:{year:'numeric'})});
const gwHint=t=>{$('gwmsg').textContent=t;$('gwmsg').hidden=!t};
function kiesDag(d){
  const m=metingen().find(x=>x.d===d);zelfGetypt=false;
  $('gwdate').max=vandaag();$('gwdate').value=d;$('gwkg').value=m?nl(m.kg):'';$('gwdel').hidden=!m?.zelf;$('gwdel').textContent='Verwijderen';
  gwHint('');
}
function tekenGewicht(){
  const l=metingen(),nu=l[l.length-1];
  $('gwgr').hidden=!nu;
  if(nu){
    $('gwnu').textContent=nl(nu.kg)+' kg';$('gwop').textContent=dag(nu.d);
    const van=gwP?terug(gwP):'',p=l.filter(x=>x.d>=van);
    for(const b of document.querySelectorAll('[data-gp]'))b.setAttribute('aria-pressed',String(+b.dataset.gp===gwP));
    gwPunten=p;grafiek();
  }
  const rijen=l.map((x,i)=>({...x,dif:i?x.kg-l[i-1].kg:null})).reverse(),toon=gwAlles?rijen:rijen.slice(0,15);
  $('gwlist').replaceChildren(...toon.map(x=>{
    const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.className='row';
    for(const [t,c,v] of [['span','nm',nl(x.kg)+' kg'],['span','mm',dag(x.d)],['b','',x.dif==null?'':Math.abs(x.dif)<.05?'gelijk':nl(x.dif,true)]]){const e=document.createElement(t);e.className=c;e.textContent=v;b.append(e)}
    b.onclick=()=>{kiesDag(x.d);scrollTo({top:0,behavior:'smooth'})};li.append(b);return li;
  }));
  if(!nu){const li=document.createElement('li');li.className='empty';li.textContent='Nog geen gewichten.';$('gwlist').append(li)}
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
  try{const x=db.doc('gewicht/'+d);await(kg===null?x.delete():x.set({kg}))}catch(e){gwHint('Opslaan is niet gelukt. Probeer het opnieuw.');return}
  $('gwkg').blur();kiesDag(vandaag());gwHint(kg===null?'Verwijderd: '+dag(d)+'.':'Opgeslagen: '+nl(kg)+' kg op '+dag(d)+'.');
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
(async()=>{
  db=await window.claude.use('db');
  db.collection('gewicht').onSnapshot(s=>{
    alle=Object.fromEntries(s.docs.map(x=>[x.id,x.data().kg]));
    if(gOn){if(!zelfGetypt&&!$('gwkg').value)kiesDag($('gwdate').value||vandaag());tekenGewicht()}
  });
})().catch(()=>{});
window.Dashboard={show(){},gewicht(v){if(v&&!gOn)kiesDag(vandaag());gOn=v;if(v)tekenGewicht()},vergeet(){},herstel:()=>null,kracht:()=>[]};
}
