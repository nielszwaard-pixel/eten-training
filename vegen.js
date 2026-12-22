// Naar links vegen om te verwijderen, met een balk om dat ongedaan te maken. Ergens anders vegen wisselt van dag.
// Omhoog en omlaag scrollen gaat altijd voor. Vegen vanaf de rand van het scherm blijft van iOS.
{
const RAND=20,BESLIS=10;
let v=null,balkT=null,balkLos=false;
const grens=el=>Math.min(140,el.offsetWidth*.4);
function begin(el){
  const o=el.parentElement;
  v.o=o;v.pos=o.style.position;o.style.position='relative';
  const a=v.achter=document.createElement('div');a.className='vga';a.setAttribute('aria-hidden','true');a.innerHTML='<span>Verwijderen</span>';
  a.style.cssText=`top:${el.offsetTop}px;left:${el.offsetLeft}px;width:${el.offsetWidth}px;height:${el.offsetHeight}px;border-radius:${getComputedStyle(el).borderRadius}`;
  o.insertBefore(a,el);el.classList.add('vgt');
}
function ruim(s){s.achter?.remove();if(s.o)s.o.style.position=s.pos;s.el.classList.remove('vgt');s.el.style.transform=s.el.style.transition=''}
function terug(s){s.el.style.transition='transform .2s';s.el.style.transform='translateX(0)';setTimeout(()=>ruim(s),200)}
// Dag wisselen: het scherm schuift mee met je vinger en de nieuwe dag komt van de andere kant binnen.
let slot=null;
const rustig=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const schuiver=(doel)=>{for(let e=doel;e&&e!==document.body;e=e.parentElement)if(e.scrollWidth>e.clientWidth&&/auto|scroll/.test(getComputedStyle(e).overflowX))return true;return false};
const zet=(e,x,o,t)=>{e.style.transition=t?`transform ${t}s ease-out,opacity ${t}s ease-out`:'none';e.style.transform=x?`translateX(${x}px)`:'';e.style.opacity=o===1?'':o};
function dagTerug(e){zet(e,0,1,.2);slot={t:setTimeout(()=>slot?.nu(),200),nu(){clearTimeout(this.t);slot=null;zet(e,0,1);e.style.transition=''}}}
function dagWissel(e,kant,ga){
  const klaar=()=>{slot=null;zet(e,0,1);e.style.transition=''};
  const wissel=()=>{
    ga(kant);if(rustig()){klaar();return}
    zet(e,kant*innerWidth*.35,0);e.getBoundingClientRect();zet(e,0,1,.2);
    slot={t:setTimeout(klaar,200),nu(){clearTimeout(this.t);klaar()}};
  };
  if(rustig()){wissel();return}
  zet(e,-kant*innerWidth*.6,0,.13);
  slot={t:setTimeout(wissel,130),nu(){clearTimeout(this.t);ga(kant);klaar()}};
}
// zoek(doel) geeft het element dat mee mag schuiven, of niets. klaar(el) verwijdert; geeft dat false, dan schuift het element terug.
// dag: {vlak(doel) geeft het element dat meeschuift, of niets; mag(kant); ga(kant)}, met kant 1 voor de volgende dag en -1 voor de vorige.
function start(zoek,klaar,dag){
  const stop=()=>{if(v?.vast)v.dag?dagTerug(v.vlak):terug(v);v=null};
  document.addEventListener('touchstart',e=>{
    stop();slot?.nu();
    const t=e.touches[0];if(e.touches.length!==1||t.clientX<=RAND||t.clientX>=innerWidth-RAND)return;
    const el=zoek(e.target),vlak=dag&&!schuiver(e.target)&&dag.vlak(e.target);
    if(el||vlak)v={el,vlak,x:t.clientX,y:t.clientY,dx:0,t:Date.now()};
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(!v)return;
    if(e.touches.length>1){stop();return}
    const t=e.touches[0],dx=t.clientX-v.x,dy=t.clientY-v.y;
    if(!v.vast){
      if(Math.abs(dx)<BESLIS&&Math.abs(dy)<BESLIS)return;
      v.dag=dx>0||!v.el;
      if(v.dag&&!v.vlak||Math.abs(dx)<Math.abs(dy)*1.5||!e.cancelable){v=null;return}
      v.vast=true;if(!v.dag)begin(v.el);
    }
    e.preventDefault();
    if(v.dag){v.dx=dx;zet(v.vlak,dag.mag(dx<0?1:-1)?dx*.6:dx*.15,1);return}
    v.dx=Math.min(0,dx);v.el.style.transform=`translateX(${v.dx}px)`;v.achter.classList.toggle('ver',-v.dx>=grens(v.el));
  },{passive:false});
  // Op de pc: opzij scrollen met een touchpad. Eén beweging is één dag, ook als hij nog even uitrolt.
  let som=0,rolT=null,geweest=false;
  if(dag)document.addEventListener('wheel',e=>{
    if(e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY)||schuiver(e.target))return;
    const vlak=dag.vlak(e.target);if(!vlak)return;
    e.preventDefault();clearTimeout(rolT);rolT=setTimeout(()=>{som=0;geweest=false},180);
    if(geweest)return;
    som+=e.deltaX*(e.deltaMode===1?30:1);const kant=som>0?1:-1;
    if(Math.abs(som)<60)return;
    geweest=true;slot?.nu();if(dag.mag(kant))dagWissel(vlak,kant,dag.ga);
  },{passive:false});
  const eind=door=>()=>{
    const s=v;v=null;if(!s?.vast)return;
    if(s.dag){
      const kant=s.dx<0?1:-1,a=Math.abs(s.dx),ver=a>innerWidth*.25||a>40&&a/(Date.now()-s.t)>.5;
      if(door&&ver&&dag.mag(kant))dagWissel(s.vlak,kant,dag.ga);else dagTerug(s.vlak);
      return;
    }
    const snel=-s.dx>60&&-s.dx/(Date.now()-s.t)>.6;
    if(!door||!(-s.dx>=grens(s.el)||snel)){terug(s);return}
    if(klaar(s.el)===false){terug(s);return}
    s.el.style.transition='transform .15s';s.el.style.transform='translateX(-110%)';
    // Lukt het verwijderen niet, dan staat de regel er na een tel gewoon weer.
    setTimeout(()=>{if(s.el.isConnected)terug(s)},1500);
  };
  document.addEventListener('touchend',eind(true));document.addEventListener('touchcancel',eind(false));
}
const el=()=>document.getElementById('vbalk');
function weg(alleenLos){if(alleenLos&&!balkLos)return;clearTimeout(balkT);el().hidden=true}
// los: hoort bij het scherm dat nu open is en verdwijnt daarmee.
function balk(tekst,knoppen,{los=false,duur=7000}={}){
  balkLos=los;const b=el();b.replaceChildren();
  const s=document.createElement('span');s.textContent=tekst;b.append(s);
  for(const [naam,doe] of knoppen){const k=document.createElement('button');k.type='button';k.textContent=naam;k.onclick=()=>{weg();doe?.()};b.append(k)}
  b.hidden=false;clearTimeout(balkT);balkT=setTimeout(()=>weg(),duur);
}
window.Vegen={start,balk,weg};
}
