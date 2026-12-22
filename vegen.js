// Naar links vegen om te verwijderen, en een balk om dat ongedaan te maken.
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
// zoek(doel) geeft het element dat mee mag schuiven, of niets. klaar(el) verwijdert; geeft dat false, dan schuift het element terug.
function start(zoek,klaar){
  document.addEventListener('touchstart',e=>{
    if(v?.vast)terug(v);
    v=null;
    const t=e.touches[0],el=e.touches.length===1&&t.clientX>RAND&&t.clientX<innerWidth-RAND&&zoek(e.target);
    if(el)v={el,x:t.clientX,y:t.clientY,dx:0,t:Date.now()};
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(!v)return;
    if(e.touches.length>1){if(v.vast)terug(v);v=null;return}
    const t=e.touches[0],dx=t.clientX-v.x,dy=t.clientY-v.y;
    if(!v.vast){
      if(Math.abs(dx)<BESLIS&&Math.abs(dy)<BESLIS)return;
      if(dx>0||Math.abs(dx)<Math.abs(dy)*1.5||!e.cancelable){v=null;return}
      v.vast=true;begin(v.el);
    }
    e.preventDefault();
    v.dx=Math.min(0,dx);v.el.style.transform=`translateX(${v.dx}px)`;v.achter.classList.toggle('ver',-v.dx>=grens(v.el));
  },{passive:false});
  const eind=door=>()=>{
    const s=v;v=null;if(!s?.vast)return;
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
