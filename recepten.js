// Recepten: een eigen lijst achter de receptenknop bovenin Eten.
// Een recept is {naam, porties, tijd (min), kcal, p, c, f (per portie), ingredienten:[tekst], stappen:[tekst], bron, ts}.
// Wat niet bekend is, ontbreekt of is leeg. Recepten staan alleen op dit toestel en gaan mee in de back-up, niet naar de Sheet.
{
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const getal=v=>{const n=typeof v==='number'?v:parseFloat(String(v??'').replace(',','.'));return isFinite(n)&&n>=0?n:null};
const nl=v=>v===null?'':String(v).replace('.',',');
const r1=v=>Math.round(v*10)/10;
const plat=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const lijst=v=>(Array.isArray(v)?v:String(v??'').split('\n')).map(x=>String(x??'').trim()).filter(Boolean);
const regels=s=>s.split('\n').map(x=>x.trim()).filter(Boolean);
let app=null,db=null,alle=[],nu=null,bew=null;

const kort=x=>[getal(x.kcal)!==null?Math.round(getal(x.kcal))+' kcal':'',getal(x.p)!==null?'E '+Math.round(getal(x.p)):'',getal(x.tijd)?nl(getal(x.tijd))+' min':''].filter(Boolean).join(' · ');
function teken(){
  const q=plat($('rcq').value.trim()),l=alle.filter(x=>!q||plat(x.naam+' '+lijst(x.ingredienten).join(' ')).includes(q)).sort((a,b)=>String(a.naam).localeCompare(String(b.naam),'nl'));
  $('rczoek').hidden=!alle.length;
  $('rclijst').innerHTML=l.map(x=>`<li><button type="button" class="row" data-rc="${esc(x.id)}"><span class="nm">${esc(x.naam)}</span>${kort(x)?`<span class="mm">${esc(kort(x))}</span>`:''}<b aria-hidden="true">›</b></button></li>`).join('')
    ||`<li class="empty">${alle.length?'Geen recept gevonden.':'Je hebt nog geen recepten. Tik op + om er een toe te voegen.'}</li>`;
}
const zeg=(id,t)=>{$(id).textContent=t||'';$(id).hidden=!t;if(t)$(id).scrollIntoView({block:'center'})};

function toon(x){
  nu=x;zeg('rcvm');
  $('rcvt').textContent=x.naam;
  const por=getal(x.porties),ing=lijst(x.ingredienten),st=lijst(x.stappen),bron=String(x.bron||'').trim();
  $('rcinfo').textContent=[por?nl(por)+(por===1?' portie':' porties'):'',getal(x.tijd)?nl(getal(x.tijd))+' min':''].filter(Boolean).join(' · ');
  const w=[['kcal','Calorieën','kcal'],['p','Eiwit','g'],['c','Koolhydraten','g'],['f','Vet','g']].filter(([k])=>getal(x[k])!==null);
  $('rcwaarde').innerHTML=w.length?`<h3>Per portie</h3><div class="rcw">${w.map(([k,n,e])=>`<div><b>${Math.round(getal(x[k]))} ${e}</b><span>${n}</span></div>`).join('')}</div>`:'';
  // De knop staat onder de ingrediënten. Zet hem eerst terug, anders verdwijnt hij bij het vullen.
  $('rctekst').after($('rcnot'));
  $('rctekst').innerHTML=(ing.length?`<h3>Ingrediënten</h3><ul class="rcing">${ing.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`:'')
    +(st.length?`<h3>Bereiding</h3><ol class="rcst">${st.map(i=>`<li>${esc(i)}</li>`).join('')}</ol>`:'')
    +(bron?`<p class="hint">Bron: ${/^https?:\/\//i.test(bron)?`<a href="${esc(bron)}" target="_blank" rel="noopener">${esc(bron)}</a>`:esc(bron)}</p>`:'');
  $('rcnot').hidden=!ing.length;$('rctekst').querySelector('.rcing')?.after($('rcnot'));
  const kan=getal(x.kcal)!==null,u=new Date().getHours();
  $('rclog').hidden=$('rcvok').hidden=!kan;$('rcgeen').hidden=kan;
  $('rcmom').value=u<11?'ontbijt':u<15?'lunch':'diner';$('rcpor').value='1';
  $('rclogt').textContent='Toevoegen aan '+app.dag().toLowerCase();
  app.open('rcv');$('rcv').scrollTop=0;
}
// Een webpagina kan niet zelf in Apple Notities schrijven. Het deelscherm van iOS wel: daar kies je Notities.
async function deel(){
  const text=[nu.naam,'',...lijst(nu.ingredienten)].join('\n');zeg('rcvm');
  if(navigator.share)try{await navigator.share({text});return}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(text);zeg('rcvm','Gekopieerd. Plak het in Notities.')}
  catch(e){zeg('rcvm','Delen en kopiëren is niet gelukt.')}
}
const VELD={naam:'rcnaam',porties:'rcporties',tijd:'rctijd',kcal:'rckcal',p:'rcp',c:'rcc',f:'rcf',bron:'rcbron'};
function bewerk(x){
  bew=x||null;zeg('rcbm');
  $('rcbt').textContent=x?'Recept bewerken':'Nieuw recept';
  for(const [k,id] of Object.entries(VELD))$(id).value=!x?'':k==='naam'||k==='bron'?x[k]||'':nl(getal(x[k]));
  $('rcing').value=x?lijst(x.ingredienten).join('\n'):'';$('rcstap').value=x?lijst(x.stappen).join('\n'):'';
  $('rcplak').hidden=!!x;$('rcplakv').hidden=true;$('rcplakt').value='';
  $('rcdel').hidden=!x;$('rcdel').textContent='Verwijderen';
  app.open('rcb');$('rcb').scrollTop=0;
}
// Verdeelt een geplakt recept over de velden. De kopjes Ingrediënten en Bereiding bepalen wat waar hoort.
function ontleed(tekst){
  const o={naam:'',ingredienten:[],stappen:[]};let deel='';
  const zonder=s=>s.replace(/^[-–•*▢□☐]\s*/,'');
  for(const r of regels(tekst)){
    const kop=plat(r).replace(/[^a-z ]/g,'').trim();
    if(/^(ingredienten|benodigdheden|dit heb je nodig|ingredients)( voor .*)?$/.test(kop)){deel='i'}
    else if(/^(bereiding|bereidingswijze|instructies|stappen|werkwijze|zo maak je het|aan de slag|instructions|method|directions)$/.test(kop)){deel='s';continue}
    else if(/^(voedingswaarden?|nutrition)( per portie)?$/.test(kop)){deel='w';continue}
    const m=(re)=>{const x=re.exec(r);return x?getal(x[1]):null};
    if(deel!=='s'){
      o.porties??=m(/(\d+(?:[.,]\d+)?)\s*(?:porties?|personen|persoon|pers\b|servings?)/i)??m(/^(?:porties|personen|servings)\s*:?\s*(\d+)/i);
      if(deel!=='i')o.tijd??=m(/(\d+)\s*(?:min\b|minuten|minutes)/i);
    }
    if(deel===''||deel==='w'){
      o.kcal??=m(/(\d+(?:[.,]\d+)?)\s*kcal/i)??m(/kcal\s*:?\s*(\d+(?:[.,]\d+)?)/i);
      for(const [k,w] of [['p','eiwit(?:ten)?|protein'],['c','koolhydraten|carbs'],['f','vet(?:ten)?|fat']])
        o[k]??=m(new RegExp('(?:^|[^a-z])(?:'+w+')\\s*:?\\s*(\\d+(?:[.,]\\d+)?)\\s*g','i'))??m(new RegExp('(\\d+(?:[.,]\\d+)?)\\s*g(?:ram)?\\s*(?:'+w+')(?![a-z])','i'));
    }
    if(deel==='i'){if(!/^ingredi/.test(kop)&&!/^(benodigdheden|dit heb je nodig)/.test(kop)&&!/^\d+\s*(porties?|personen|servings?)$/i.test(r))o.ingredienten.push(zonder(r))}
    else if(deel==='s'){const t=zonder(r).replace(/^(?:stap\s*)?\d+\s*[.):]\s*/i,'');if(t&&!/^(?:stap\s*)?\d+$/i.test(t))o.stappen.push(t)}
    else if(!o.naam&&!deel)o.naam=r;
  }
  return o;
}
function plak(){
  const o=ontleed($('rcplakt').value);
  if(!o.naam&&!o.ingredienten.length&&!o.stappen.length){$('rcplakt').focus();return}
  for(const [k,id] of Object.entries(VELD))if(o[k]!=null&&o[k]!=='')$(id).value=k==='naam'?o[k]:nl(o[k]);
  if(o.ingredienten.length)$('rcing').value=o.ingredienten.join('\n');
  if(o.stappen.length)$('rcstap').value=o.stappen.join('\n');
  $('rcplakv').hidden=true;$('rcplak').hidden=false;
  zeg('rcbm',o.ingredienten.length&&o.stappen.length?'Ingevuld. Kijk het even na en tik op Opslaan.':'Niet alles is herkend. Zet kopjes Ingrediënten en Bereiding in de tekst, of vul de rest zelf in.');
  $('rcnaam').focus({preventScroll:true});
}
async function bewaar(e){
  e.preventDefault();
  const naam=$('rcnaam').value.trim();
  if(!naam){$('rcnaam').focus();return}
  if(!db){zeg('rcbm','Opslaan kan niet: de opslag is niet beschikbaar.');return}
  // Velden die dit scherm niet kent, blijven bewaard.
  const {id,...oud}=bew||{},o={...oud,naam,ingredienten:regels($('rcing').value),stappen:regels($('rcstap').value),bron:$('rcbron').value.trim(),ts:oud.ts||Date.now()};
  for(const [k,n] of [['porties','Aantal porties'],['tijd','Tijd'],['kcal','Calorieën'],['p','Eiwit'],['c','Koolhydraten'],['f','Vet']]){
    const v=$(VELD[k]).value.trim();o[k]=v===''?null:/^\d+([.,]\d+)?$/.test(v)?getal(v):NaN;
    if(Number.isNaN(o[k])){zeg('rcbm',n+' is geen getal.');$(VELD[k]).focus();return}
  }
  $('rcbok').disabled=true;
  try{
    const nieuw=id?null:await db.collection('recepten').add(o);
    if(id)await db.doc('recepten/'+id).set(o);
    toon({...o,id:id||nieuw.id});
  }catch(x){zeg('rcbm','Opslaan is mislukt. Probeer het opnieuw.')}
  finally{$('rcbok').disabled=false}
}
async function weg(){
  if($('rcdel').textContent!=='Zeker weten?'){$('rcdel').textContent='Zeker weten?';return}
  try{await db.doc('recepten/'+bew.id).delete();app.close()}catch(e){zeg('rcbm','Verwijderen is mislukt.')}
}
async function log(e){
  e.preventDefault();
  const n=getal($('rcpor').value);
  if(!n){zeg('rcvm','Vul in hoeveel porties je eet.');$('rcpor').focus();return}
  const w=k=>r1((getal(nu[k])||0)*n);
  $('rcvok').disabled=true;
  try{
    await app.log({meal:$('rcmom').value,name:nu.naam+(n===1?'':' ('+nl(n)+' porties)'),kcal:Math.round((getal(nu.kcal)||0)*n),p:w('p'),c:w('c'),f:w('f'),ts:Date.now()});
    zeg('rcvm','Toegevoegd aan '+$('rcmom').selectedOptions[0].textContent.toLowerCase()+'.');
  }catch(x){zeg('rcvm','Toevoegen is mislukt. Probeer het opnieuw.')}
  finally{$('rcvok').disabled=false}
}
// a: wat dit scherm van de app nodig heeft: momenten, dag(), open(id), close(), log(item) en tab(naam).
function start(a){
  app=a;
  $('rcmom').innerHTML=a.momenten.map(([k,l])=>`<option value="${k}">${l}</option>`).join('');
  $('recepten').onclick=()=>a.tab('recepten');$('rcterug').onclick=()=>a.tab('eten');
  $('rcnieuw').onclick=()=>bewerk();$('rcq').oninput=teken;
  $('rcplak').onclick=()=>{$('rcplak').hidden=true;$('rcplakv').hidden=false;$('rcplakt').focus()};$('rcplakok').onclick=plak;
  $('rclijst').onclick=e=>{const b=e.target.closest('[data-rc]'),x=b&&alle.find(y=>y.id===b.dataset.rc);if(x)toon(x)};
  $('rcbew').onclick=()=>bewerk(nu);$('rcdel').onclick=weg;$('rcnot').onclick=deel;
  $('rcbx').onclick=()=>bew?toon(bew):a.close();
  $('rcb').addEventListener('submit',bewaar);$('rcv').addEventListener('submit',log);
  teken();
}
function setDb(d){db=d;db.collection('recepten').onSnapshot(s=>{alle=s.docs.map(x=>({...x.data(),id:x.id}));teken()})}
window.Recepten={start,setDb};
}
