// Recepten: een eigen lijst achter de receptenknop bovenin Eten.
// Een recept is {naam, porties, tijd (min), kcal, p, c, f (per portie), ingredienten:[tekst], stappen:[tekst], bron, ts}.
// Mag erbij: ondertitel, categorie:[naam], wachttijd (min, komt boven op tijd), prijs (euro per portie), kj, verzadigd, suikers, vezels, zout, allergenen:[tekst] en kanBevatten:[tekst] (sporen; [] is geen, null is onbekend) en bewaard.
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

const CATS=['Avondeten','Ontbijt','Lunch','Snacks','Borrel','Dessert'];
const TEK={Avondeten:'<path d="M7 3v7a2.500 2.500 0 0 0 5 0V3M9.500 3v18M17 21V3c-2 1-3 4-3 7s1 4 3 4"/>',Ontbijt:'<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3v2.500M12.500 3v2.500"/>',Lunch:'<path d="M4 11c-1.500-4 2-6 8-6s9.500 2 8 6zM4 11h16M5 15h14M5 15v1.500A2.500 2.500 0 0 0 7.500 19h9a2.500 2.500 0 0 0 2.500-2.500V15"/>',Snacks:'<path d="M12 8c-2-1.500-7-1.500-7 4 0 4 2.500 8 5 8 1 0 1.200-.5 2-.5s1 .5 2 .5c2.500 0 5-4 5-8 0-5.500-5-5.500-7-4zM12 8c0-2 .8-4 3-5"/>',Borrel:'<path d="M5 4h14l-7 8zM12 12v8M8 20h8"/>',Dessert:'<path d="M7 11a5 5 0 0 1 10 0M5 11h14l-7 10z"/>','':'<path d="M12 7c-2-1.500-5-2-9-2v13c4 0 7 .5 9 2 2-1.500 5-2 9-2V5c-4 0-7 .5-9 2zM12 7v13"/>'};
const svg=(p,k='')=>`<svg${k&&` class="${k}"`} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const BWZ=svg('<path d="M6 4h12v16l-6-4-6 4z"/>','bwz');
const cats=x=>{const l=lijst(x.categorie).map(plat);return CATS.filter(c=>l.includes(plat(c)))};
const duur=x=>(getal(x.tijd)||0)+(getal(x.wachttijd)||0);
const duurTxt=x=>!duur(x)?'':[getal(x.tijd),getal(x.wachttijd)].filter(Boolean).map(nl).join('+')+' min';
const euro=v=>'€ '+v.toFixed(2).replace('.',',');
const allerg=(x,k='allergenen')=>Array.isArray(x[k])?lijst(x[k]).map(y=>y.toLowerCase()):null;
const sporen=x=>allerg(x,'kanBevatten');
// Een filter laat alleen recepten zien waarvan de waarde bekend is. Zeker bij allergenen mag onbekend niet lijken op vrij van.
const FILTER={
  p:['Eiwit',()=>[20,30,40].map(n=>[n,'Vanaf '+n+' g eiwit']),(x,v)=>getal(x.p)!==null&&getal(x.p)>=v],
  c:['Koolhydraten',()=>[20,40,60].map(n=>[n,'Tot '+n+' g koolhydraten']),(x,v)=>getal(x.c)!==null&&getal(x.c)<=v],
  a:['Allergenen',()=>[...new Set(alle.flatMap(x=>[...allerg(x)||[],...sporen(x)||[]]))].sort().map(n=>[n,'Zonder '+n]),(x,v)=>!!allerg(x)&&!allerg(x).includes(v)&&!sporen(x)?.includes(v)],
  t:['Bereidingstijd',()=>[15,20,30,45].map(n=>[n,'Tot '+n+' min']),(x,v)=>duur(x)>0&&duur(x)<=v],
  e:['Prijs',()=>[2,3,4].map(n=>[n,'Tot '+euro(n)]),(x,v)=>getal(x.prijs)!==null&&getal(x.prijs)<=v]};
const BEWAARD='Bewaard';
let cat=null,fil={}; // cat null is het overzicht, '' is alles
const kaart=x=>{const m=[getal(x.prijs)!==null?euro(getal(x.prijs)):'',duurTxt(x)].filter(Boolean).join(' · '),w=[getal(x.kcal)!==null?Math.round(getal(x.kcal))+' kcal':'',getal(x.p)!==null?'E '+Math.round(getal(x.p)):''].filter(Boolean).join(' · ');
  return `<div class="rck"><button type="button" data-rc="${esc(x.id)}"><i>${svg(TEK[cats(x)[0]||''])}</i><b>${esc(x.naam)}</b>${x.ondertitel?`<span>${esc(x.ondertitel)}</span>`:''}${m?`<span class="m">${m}</span>`:''}${w?`<span class="m">${w}</span>`:''}</button><button type="button" class="rcs" data-rcs="${esc(x.id)}" aria-pressed="${!!x.bewaard}" aria-label="${esc(x.naam)} bewaren">${BWZ}</button></div>`};
const grid=l=>`<div class="rcgrid">${l.map(kaart).join('')}</div>`;
const rij=(t,l,naar)=>l.length?`<div class="rckop"><h3>${t}</h3><button type="button" data-rcn="${naar}">Bekijk alles</button></div><div class="rcrij">${l.slice(0,10).map(kaart).join('')}</div>`:'';
function teken(){
  const q=plat($('rcq').value.trim()),thuis=cat===null&&!q;
  $('rczoek').hidden=!alle.length;$('rcfil').hidden=thuis||!alle.length;
  $('rcterug').setAttribute('aria-label',thuis?'Terug naar Eten':'Terug naar het overzicht');
  if(!alle.length){$('rclijst').innerHTML='<div class="card empty">Je hebt nog geen recepten. Tik op + om er een toe te voegen.</div>';return}
  if(thuis){
    const n=c=>alle.filter(x=>cats(x).includes(c)).length,snel=alle.filter(x=>FILTER.t[2](x,20));
    $('rclijst').innerHTML=rij('Bewaard',alle.filter(x=>x.bewaard),BEWAARD)
      +(CATS.some(n)?`<div class="rckop"><h3>Alle categorieën</h3></div><div class="rctgs">${CATS.filter(n).map(c=>`<button type="button" class="rctg" data-rcc="${c}">${svg(TEK[c])}<b>${c}</b><span>${n(c)}</span></button>`).join('')}</div>`:'')
      +rij('Binnen 20 minuten klaar',snel,'snel')
      +`<div class="rckop"><h3>Alle recepten</h3><button type="button" data-rcc="">Filteren</button></div>`+grid(alle);
    return;
  }
  const c=cat||'';
  const l=alle.filter(x=>(!q||x.zoek.includes(q))&&(!c||(c===BEWAARD?x.bewaard:cats(x).includes(c)))&&Object.entries(fil).every(([k,v])=>FILTER[k][2](x,v)));
  $('rccats').innerHTML=['',BEWAARD,...CATS].map(k=>`<button type="button" data-rcc="${k}" aria-pressed="${k===c}">${k||'Alles'}</button>`).join('');
  $('rcsel').innerHTML=Object.entries(FILTER).map(([k,[naam,opties]])=>`<select data-rcf="${k}" aria-label="${naam}"${fil[k]!==undefined?' class="aan"':''}><option value="">${naam}</option>${opties().map(([v,t])=>`<option value="${esc(v)}"${String(fil[k])===String(v)?' selected':''}>${esc(t)}</option>`).join('')}</select>`).join('')+(Object.keys(fil).length?'<button type="button" data-rcw="1">Wis filters</button>':'');
  $('rcaantal').textContent=l.length+(l.length===1?' recept':' recepten')+(fil.a?'. Recepten met sporen daarvan of zonder bekende allergenen zijn weggelaten. Controleer altijd het etiket.':'');
  $('rclijst').innerHTML=l.length?grid(l):'<div class="card empty">Geen recept gevonden.</div>';
}
function naar(c,f={}){cat=c;fil=f;$('rcq').value='';teken();scrollTo(0,0);$('rccats').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'})}
async function bewaarWissel(x){
  if(!db)return;const {id,zoek,...o}=x;
  try{await db.doc('recepten/'+id).set({...o,bewaard:!x.bewaard});return true}catch(e){return false}
}
// Hoeveelheden omrekenen. Alleen het getal vooraan telt; staat daar geen getal, dan blijft de tekst gelijk.
const BREUK={'¼':.25,'½':.5,'¾':.75,'⅓':1/3,'⅔':2/3};
const HOEV=/^(\d+\s*[¼½¾⅓⅔]|[¼½¾⅓⅔]|\d+\s+\d\/\d|\d\/\d|\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)(?:(\s*[-–]\s*)(\d+(?:[.,]\d+)?))?(?=\s*(?:g|gr|gram|kg|ml|cl|dl|l)\b|\s|$)/i;
function leesGetal(s){
  const b=/[¼½¾⅓⅔]/.exec(s);if(b)return(parseFloat(s)||0)+BREUK[b[0]];
  const d=/^(?:(\d+)\s+)?(\d)\/(\d)$/.exec(s);if(d)return(+d[1]||0)+d[2]/d[3];
  return/^\d{1,3}(\.\d{3})+$/.test(s)?+s.replace(/\./g,''):parseFloat(s.replace(',','.'));
}
function toonGetal(v,maat){
  if(maat||v>=20)return nl(v>=10?Math.round(v):r1(v));
  const heel=Math.floor(v+.02),rest=v-heel,b=Object.entries(BREUK).find(([,w])=>Math.abs(w-rest)<.03);
  return Math.abs(rest)<=.03?String(heel):b?(heel||'')+b[0]:nl(r1(v)||Math.round(v*100)/100);
}
function schaal(t,k){
  const m=k!==1&&HOEV.exec(t);if(!m||!isFinite(leesGetal(m[1])))return t;
  const maat=/^\s*(g|gr|gram|ml)\b/i.test(t.slice(m[0].length));
  return toonGetal(leesGetal(m[1])*k,maat)+(m[3]?m[2]+toonGetal(leesGetal(m[3])*k,maat):'')+t.slice(m[0].length);
}
const zeg=(id,t)=>{$(id).textContent=t||'';$(id).hidden=!t;if(t)$(id).scrollIntoView({block:'center'})};

let koken=0,heb=new Set(); // voor hoeveel porties je kookt, en wat je al in huis hebt
const boodschappen=()=>lijst(nu.ingredienten).map(t=>schaal(t,getal(nu.porties)?koken/getal(nu.porties):1));
function tekenBood(){
  const por=getal(nu.porties),l=boodschappen();
  $('rcstep').hidden=!por||!l.length;$('rcaant').textContent=nl(koken);$('rcmin').disabled=koken<=1;$('rcnot').hidden=!l.length;
  $('rcbl').innerHTML=l.length?`<p class="hint">Vink af wat je al hebt. Dat gaat niet mee naar Notities.</p><ul class="rcing">${l.map((t,i)=>`<li><label class="chk"><input type="checkbox" data-rch="${i}"${heb.has(i)?' checked':''}><span>${esc(t)}</span></label></li>`).join('')}</ul>`:'<p class="empty">Nog geen ingrediënten.</p>';
  const st=lijst(nu.stappen);
  $('rcp-s').innerHTML=st.length?(por&&koken!==por?`<p class="hint">Hoeveelheden in deze stappen zijn voor ${nl(por)} ${por===1?'portie':'porties'}.</p>`:'')+`<ol class="rcst">${st.map(i=>`<li>${esc(i)}</li>`).join('')}</ol>`:'<p class="empty">Nog geen bereiding.</p>';
}
function tab(t){for(const k of ['b','s','w']){$('rct-'+k).setAttribute('aria-selected',String(k===t));$('rcp-'+k).hidden=k!==t}}
const ster=()=>{$('rcster').innerHTML=BWZ;$('rcster').setAttribute('aria-pressed',String(!!nu.bewaard));$('rcster').setAttribute('aria-label','Recept bewaren')};
function toon(x){
  nu=x;koken=getal(x.porties)||1;heb=new Set();zeg('rcvm');
  $('rcvt').textContent=x.naam;$('rconder').textContent=x.ondertitel||'';ster();
  const bron=String(x.bron||'').trim(),g=(k,e='g')=>getal(x[k])===null?'':nl(getal(x[k]))+' '+e;
  $('rcinfo').innerHTML=[[getal(x.prijs)!==null?euro(getal(x.prijs)):'','per portie'],[duurTxt(x),getal(x.wachttijd)?'koken + wachten':'totaal'],[getal(x.kcal)!==null?Math.round(getal(x.kcal))+' kcal':'','per portie']].filter(y=>y[0]).map(([a,b])=>`<div><b>${a}</b><span>${b}</span></div>`).join('');
  tekenBood();tab('b');
  const rijen=[['Energie',[g('kj','kJ'),g('kcal','kcal')].filter(Boolean).join(' / ')],['Vetten',g('f')],['waarvan verzadigd',g('verzadigd'),1],['Koolhydraten',g('c')],['waarvan suikers',g('suikers'),1],['Vezels',g('vezels')],['Eiwitten',g('p')],['Zout',g('zout')]].filter(y=>y[1]),al=allerg(x);
  $('rcp-w').innerHTML=(rijen.length?`<p class="hint">Per portie</p><table class="rcwt">${rijen.map(([n,w,s])=>`<tr${s?' class="w"':''}><th scope="row">${n}</th><td>${w}</td></tr>`).join('')}</table>`:'<p class="empty">Nog geen voedingswaarden.</p>')
    +[['Bevat',al],['Kan bevatten',sporen(x)]].map(([n,l])=>`<p class="hint">${n}: ${l?esc(l.join(', '))||'geen allergenen':'onbekend'}</p>`).join('');
  $('rcbr').innerHTML=bron?`Bron: ${/^https?:\/\//i.test(bron)?`<a href="${esc(bron)}" target="_blank" rel="noopener">${esc(bron)}</a>`:esc(bron)}`:'';
  const kan=getal(x.kcal)!==null,u=new Date().getHours();
  $('rclog').hidden=$('rcvok').hidden=!kan;$('rcgeen').hidden=kan;
  $('rcmom').value=u<11?'ontbijt':u<15?'lunch':'diner';$('rcpor').value='1';
  $('rclogt').textContent='Toevoegen aan '+app.dag().toLowerCase();
  app.open('rcv');$('rcv').scrollTop=0;
}
// Een webpagina kan niet zelf in Apple Notities schrijven. Het deelscherm van iOS wel: daar kies je Notities.
async function deel(){
  const text=[nu.naam+(getal(nu.porties)?' ('+nl(koken)+(koken===1?' portie)':' porties)'):''),'',...boodschappen().filter((t,i)=>!heb.has(i))].join('\n');zeg('rcvm');
  if(heb.size===lijst(nu.ingredienten).length){zeg('rcvm','Je hebt alles al in huis.');return}
  if(navigator.share)try{await navigator.share({text});return}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(text);zeg('rcvm','Gekopieerd. Plak het in Notities.')}
  catch(e){zeg('rcvm','Delen en kopiëren is niet gelukt.')}
}
const VELD={naam:'rcnaam',porties:'rcporties',tijd:'rctijd',kcal:'rckcal',p:'rcp',c:'rcc',f:'rcf',bron:'rcbron',ondertitel:'rcond',wachttijd:'rcwacht',prijs:'rcprijs',verzadigd:'rcvz',suikers:'rcsu',vezels:'rcve',zout:'rczo'};
const TEKST=['naam','bron','ondertitel'];
function bewerk(x){
  bew=x||null;zeg('rcbm');
  $('rcbt').textContent=x?'Recept bewerken':'Nieuw recept';
  for(const [k,id] of Object.entries(VELD))$(id).value=!x?'':TEKST.includes(k)?x[k]||'':nl(getal(x[k]));
  $('rcing').value=x?lijst(x.ingredienten).join('\n'):'';$('rcstap').value=x?lijst(x.stappen).join('\n'):'';
  $('rcall').value=x&&allerg(x)?allerg(x).join(', ')||'geen':'';$('rckan').value=x&&sporen(x)?sporen(x).join(', ')||'geen':'';$('rcmeer').open=false;
  $('rccat').innerHTML=CATS.map(c=>`<button type="button" data-rck="${c}" aria-pressed="${!!x&&cats(x).includes(c)}">${c}</button>`).join('');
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
  const {id,zoek,...oud}=bew||{},leesAl=i=>{const t=$(i).value.trim().toLowerCase();return!t?null:t==='geen'?[]:t.split(',').map(y=>y.trim()).filter(Boolean)},o={...oud,naam,ondertitel:$('rcond').value.trim(),categorie:[...$('rccat').querySelectorAll('[aria-pressed=true]')].map(b=>b.dataset.rck),allergenen:leesAl('rcall'),kanBevatten:leesAl('rckan'),ingredienten:regels($('rcing').value),stappen:regels($('rcstap').value),bron:$('rcbron').value.trim(),ts:oud.ts||Date.now()};
  for(const [k,n] of [['porties','Aantal porties'],['tijd','Tijd'],['kcal','Calorieën'],['p','Eiwit'],['c','Koolhydraten'],['f','Vet'],['wachttijd','Wachttijd'],['prijs','Prijs'],['verzadigd','Verzadigd vet'],['suikers','Suikers'],['vezels','Vezels'],['zout','Zout']]){
    const v=$(VELD[k]).value.trim();o[k]=v===''?null:/^\d+([.,]\d+)?$/.test(v)?getal(v):NaN;
    if(Number.isNaN(o[k])){zeg('rcbm',n+' is geen getal.');if($(VELD[k]).closest('details'))$('rcmeer').open=true;$(VELD[k]).focus();return}
  }
  // De kJ hoort bij de oude calorieën en klopt dan niet meer.
  if(o.kcal!==getal(oud.kcal))delete o.kj;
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
  $('recepten').onclick=()=>a.tab('recepten');$('rcterug').onclick=()=>{if(cat!==null||$('rcq').value.trim())naar(null);else a.tab('eten')};
  $('rcnieuw').onclick=()=>bewerk();$('rcq').oninput=teken;
  $('rcplak').onclick=()=>{$('rcplak').hidden=true;$('rcplakv').hidden=false;$('rcplakt').focus()};$('rcplakok').onclick=plak;
  document.querySelector('.recin').onclick=e=>{
    const d=e.target.closest('button')?.dataset;if(!d)return;const vind=i=>alle.find(y=>y.id===i);
    if(d.rcs)bewaarWissel(vind(d.rcs));
    else if(d.rc){if(vind(d.rc))toon(vind(d.rc))}
    else if(d.rcw){fil={};teken()}
    else if(d.rcn)d.rcn==='snel'?naar('',{t:20}):naar(d.rcn);
    else if(d.rcc!==undefined){if(cat===null&&!$('rcq').value.trim())naar(d.rcc);else{cat=d.rcc;const x=$('rccats').scrollLeft;teken();$('rccats').scrollLeft=x}}
  };
  $('rcsel').onchange=e=>{const k=e.target.dataset.rcf,v=e.target.value,x=$('rcsel').scrollLeft;if(v==='')delete fil[k];else fil[k]=k==='a'?v:+v;teken();$('rcsel').scrollLeft=x;$('rcsel').querySelector(`[data-rcf=${k}]`).focus({preventScroll:true})};
  document.querySelector('.rctabs').onclick=e=>{const b=e.target.closest('[data-rct]');if(b)tab(b.dataset.rct)};
  $('rcmin').onclick=()=>{koken=Math.max(1,koken-1);tekenBood()};$('rcplus').onclick=()=>{koken++;tekenBood()};
  $('rcbl').onchange=e=>{const i=+e.target.dataset.rch;e.target.checked?heb.add(i):heb.delete(i)};
  $('rcster').onclick=async()=>{const x=nu;if(!await bewaarWissel(x)){zeg('rcvm','Bewaren is mislukt.');return}if(nu===x){nu={...x,bewaard:!x.bewaard};ster()}};
  $('rccat').onclick=e=>{const b=e.target.closest('button');if(b)b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'))};
  $('rcbew').onclick=()=>bewerk(nu);$('rcdel').onclick=weg;$('rcnot').onclick=deel;
  $('rcbx').onclick=()=>bew?toon(bew):a.close();
  $('rcb').addEventListener('submit',bewaar);$('rcv').addEventListener('submit',log);
  teken();
}
function setDb(d){db=d;db.collection('recepten').onSnapshot(s=>{alle=s.docs.map(x=>{const d=x.data();return{...d,id:x.id,zoek:plat([d.naam,d.ondertitel,...lijst(d.ingredienten)].join(' '))}}).sort((a,b)=>String(a.naam).localeCompare(String(b.naam),'nl'));teken()})}
window.Recepten={start,setDb};
}
