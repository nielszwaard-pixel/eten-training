// Voedingsdatabase voor het formulier "Eten toevoegen".
// basis.csv: gewone producten met cijfers uit NEVO-online (RIVM, CC BY 4.0). Zonder NEVO-code: een geschat gemiddelde. producten.csv: Open Food Facts (ODbL), producten verkocht in Nederland.
// Beide lijsten hebben achteraan per 100 g: vezels, suiker, verzadigd vet en zout. Leeg betekent onbekend, niet nul.
// Een barcode die niet in de lijst staat, wordt live opgezocht bij Open Food Facts.
// index.html roept aan: Voeding.open(item), Voeding.bewaar(lijst), Voeding.meta(), Voeding.stop(), Voeding.meld(p,vak) en Voeding.setDb(db).
{
const $=i=>document.getElementById(i);
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
const r1=n=>Math.round(n*10)/10;
const nl=n=>String(r1(n)).replace('.',',');
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};

const EXTRA=[['vz','Vezels'],['su','Suikers'],['vv','Verzadigd vet'],['zt','Zout']];
const TOON=['vv','su','vz','zt'];
const extra=v=>Object.fromEntries(EXTRA.map(([k],i)=>[k,v[i]]).filter(([,x])=>x!=null&&x!=='').map(([k,x])=>[k,+x]));
const known=o=>Object.fromEntries(EXTRA.filter(([k])=>o[k]!=null).map(([k])=>[k,o[k]]));

let all=[],byCode=new Map(),own=[],loading=null,ready=false,failed=false;
// ownId: het gekozen eigen product. edit: wat er openstond toen je op het pennetje tikte, en het eigen product (o) als dat er al is.
// terug: bij eten dat al is gelogd, wat de terugpijl doet. Anders gaat die terug naar het zoeken.
// hand: zelf invullen zonder product.
let hand=false,ownId='',edit=null,terug=null,delT=null,mineOpen=false;
let db=null,sel=null,found=[],timer=null,stream=null,scanT=null,scanNo=0,zx=null;

function rows(txt){return txt.split('\n').slice(1).filter(Boolean).map(l=>l.replace(/\r$/,'').split('|'))}
const mk=(o,extra)=>{o.t=' '+norm(o.name+' '+(o.brand||'')+' '+(extra||''));o.n=norm(o.name);return o};
async function get(f){const x=await fetch(f);if(!x.ok)throw Error(f+' '+x.status);return x.text()}
function load(){
  return loading||(loading=(async()=>{
    failed=false;
    try{
      const basis=rows(await get('voeding/basis.csv')).map(x=>mk({name:x[0],brand:'',k:+x[2],p:+x[3],c:+x[4],f:+x[5],s:+x[6]||0,sl:x[7],ml:!!x[8],...extra(x.slice(9)),nevo:x[13]||'',basis:true},x[1]));
      all=basis;search();
      const prod=rows(await get('voeding/producten.csv')).map(x=>mk({code:x[0],name:x[1],brand:x[2],k:+x[3],p:+x[4],c:+x[5],f:+x[6],s:+x[7]||0,ml:!!x[8],...extra(x.slice(9))},/^albert heijn/i.test(x[2])?'ah':''));
      for(const o of prod)byCode.set(o.code,o);
      all=basis.concat(prod);ready=true;search();
    }catch(e){failed=true;loading=null;search()}
  })());
}
// UPC-A (12 cijfers) staat in de database als EAN-13 met een 0 ervoor.
function byBarcode(c){
  const v=[c,c.padStart(13,'0'),c.replace(/^0+/,''),c.replace(/^0+/,'').padStart(8,'0'),c.replace(/^0+/,'').padStart(12,'0')];
  return own.find(o=>o.code&&v.includes(o.code))||v.map(x=>byCode.get(x)).find(Boolean)||null;
}

// Live opzoeken. Alleen de barcode gaat naar Open Food Facts. Gevonden producten blijven op dit toestel bewaard.
const OFF='https://world.openfoodfacts.org/api/v2/product/',KEEP='eten-voeding-online';
const kept=()=>{try{return JSON.parse(localStorage.getItem(KEEP))||{}}catch(e){return{}}};
function keep(o){try{const k=kept();delete k[o.code];k[o.code]=o;localStorage.setItem(KEEP,JSON.stringify(Object.fromEntries(Object.entries(k).slice(-300))))}catch(e){}}
// Geeft {o} bij een bruikbaar product, {name} als alleen de naam bekend is en {} als het niet bestaat. Gooit een fout zonder verbinding.
async function online(c){
  const old=kept()[c];if(old)return{o:mk(old)};
  const ac=new AbortController(),t=setTimeout(()=>ac.abort(),8000);
  try{
    const x=await fetch(OFF+c+'.json?fields=code,product_name,product_name_nl,brands,quantity,serving_size,serving_quantity,nutriments',{signal:ac.signal});
    if(x.status===404)return{};
    if(!x.ok)throw Error('off '+x.status);
    const p=(await x.json()).product;if(!p)return{};
    const u=p.nutriments||{},g=k=>{const v=u[k+'_100g'];return v==null||v===''||!isFinite(v)?null:+v};
    const name=String(p.product_name_nl||p.product_name||'').trim().slice(0,70);
    let brand=String(p.brands||'').split(',')[0].trim().slice(0,28);if(name.toLowerCase().includes(brand.toLowerCase()))brand='';
    const kj=g('energy'),k=g('energy-kcal')??(kj==null?null:kj/4.184),pr=g('proteins'),ca=g('carbohydrates'),fa=g('fat');
    // Dezelfde controle als bij het maken van producten.csv: onmogelijke waarden niet overnemen.
    if(!name||[k,pr,ca,fa].some(v=>v==null||v<0)||k>905||pr+ca+fa>102)return{name};
    const top={su:ca,vv:fa,vz:100,zt:100},ex={vz:g('fiber'),su:g('sugars'),vv:g('saturated-fat'),zt:g('salt')};
    for(const i in ex)if(ex[i]==null||ex[i]<0||ex[i]>top[i]+.1)delete ex[i];else ex[i]=Math.round(ex[i]*100)/100;
    const sv=num(p.serving_quantity);
    const o={code:c,name,brand,k:Math.round(k),p:r1(pr),c:r1(ca),f:r1(fa),s:sv>=1&&sv<=1000?sv:0,ml:/\d\s*(ml|cl|l|liter)\b/i.test((p.quantity||'')+' '+(p.serving_size||'')),...ex};
    keep(o);return{o:mk({...o})};
  }finally{clearTimeout(t)}
}

function match(q){
  const w=norm(q).split(' ').filter(Boolean);if(!w.length)return[];
  const full=w.join(' ');
  const run=ws=>{
    const hits=[];
    const list=own.concat(all);
    for(let i=0;i<list.length;i++){
      const o=list[i];let s=0,ok=true;
      for(const x of ws){
        const at=o.t.indexOf(x);if(at<0){ok=false;break}
        if(o.t.includes(' '+x+' ')||o.t.endsWith(' '+x))s+=6;else if(o.t.includes(' '+x))s+=4;
      }
      if(!ok)continue;
      if(o.n===full)s+=14;else if(o.n.startsWith(full+' '))s+=8;else if(o.n.startsWith(full))s+=5;
      if(o.own)s+=20;else if(o.basis)s+=ws.every(x=>(o.t+' ').includes(' '+x+' '))?18:5;else if(o.code.startsWith('87'))s+=3;
      s-=Math.min(6,o.n.length/12)+i/40000;
      hits.push([s,o]);
    }
    return hits.sort((a,b)=>b[0]-a[0]).slice(0,30).map(h=>h[1]);
  };
  const res=run(w);
  if(res.length)return res;
  const stem=w.map(x=>x.length>4?x.replace(/(tjes|jes|en|s)$/,''):x);
  return stem.join()===w.join()?res:run(stem);
}

function msg(t){$('vmsg').textContent=t||'';$('vmsg').hidden=!t}
function clearRes(){asked++;mineOpen=false;found=[];$('vres').replaceChildren();$('vres').hidden=true;$('vown').hidden=true;$('vmine').hidden=true}
function offerMine(){$('vmine').hidden=!own.length||!!sel||!$('vnew').hidden||!!$('vq').value.trim();$('vmine').textContent='Mijn producten ('+own.length+')'}
function search(){
  asked++; // een lopende online zoekvraag vervalt
  const q=$('vq').value.trim();
  // Is de lijst Mijn producten open, dan mag het laden van de database die niet sluiten.
  if(!q&&mineOpen)return;
  if(q.length<2){clearRes();offerMine();if(!failed)msg('');return}
  if(/^[\d\s]{8,18}$/.test(q)){barcode(q.replace(/\s/g,''));return}
  show(match(q));
  $('vown').hidden=false;
  msg(failed?'De producten laden lukt niet. Controleer je verbinding en typ opnieuw.':found.length?'':ready?'Niets gevonden. Probeer een ander woord.':'Producten laden…');
}
function show(l){
  found=l;$('vmine').hidden=true;
  $('vres').replaceChildren(...found.map((o,i)=>{
    const li=el('li'),b=el('button');b.type='button';b.dataset.vpick=i;
    b.append(el('b',o.name),el('small',[o.own?'Eigen product':o.brand||(o.nevo?'NEVO':o.basis?'Gemiddelde waarde':'Merk onbekend'),'E '+nl(o.p)+' · K '+nl(o.c)+' · V '+nl(o.f)].join(' · ')));
    const k=el('span',Math.round(o.k));k.append(el('small','kcal/100 '+(o.ml?'ml':'g')));b.append(k);li.append(b);return li;
  }));
  $('vres').hidden=!found.length;$('vres').scrollTop=0;
}
let asked=0;
async function barcode(c){
  clearRes();const me=++asked;
  if(!ready&&!failed){msg('Producten laden…');load().then(()=>{if(ready)barcode(c)});return}
  const o=byBarcode(c);
  if(o){msg('');pick(o);return}
  if(failed){msg('De producten laden lukt niet. Controleer je verbinding en probeer het opnieuw.');return}
  msg('Barcode online opzoeken…');
  let h=null;try{h=await online(c)}catch(e){}
  if(me!==asked)return;
  if(h?.o){byCode.set(c,h.o);msg('');pick(h.o);return}
  ownForm(c);
  if(h?.name)$('vnn').value=h.name;
  msg((h?.name?'Van dit product zijn geen bruikbare voedingswaarden bekend.':h?'Barcode '+c+' staat ook online niet in de database.':'Online opzoeken lukt nu niet.')+' Vul één keer het etiket in, daarna herkent de app dit product.');
}

const vol=o=>(o.brand?o.brand+' ':'')+o.name;
function pick(o,amt){
  asked++;hand=false;ownId=o.own?o.id:'';
  sel={code:o.code||'',name:o.name,brand:o.brand||'',k:o.k,p:o.p,c:o.c,f:o.f,s:o.s||0,sl:o.sl||'',ml:!!o.ml,...known(o)};
  clearRes();msg('');$('vnew').hidden=true;$('vq').value='';
  $('vamt').value=nl(amt||sel.s||100);
  $('fname').value=vol(sel);
  drawSel();calc();
}
// Drie standen van het formulier: zoeken, een gekozen product (prod) en dat product aanpassen (bew).
function stand(){
  const bew=!!edit&&!$('vnew').hidden;
  $('ff').classList.toggle('prod',!!sel);$('ff').classList.toggle('hand',hand&&!sel&&!bew);$('ff').classList.toggle('bew',bew);
  $('vtit').textContent=bew?'Product aanpassen':terug?'Ingrediënt aanpassen':hand&&!sel?'Zelf invullen':'Ingrediënt toevoegen';
  $('vedit').hidden=!sel;
}
function drawSel(){
  $('vsel').hidden=!sel;stand();if(!sel)return;
  const u=sel.ml?'ml':'g';
  $('vname').textContent=$('fname').value||vol(sel);
  $('vunit').textContent=sel.ml?'ml':'gram';
  const chips=sel.s?[[sel.s,'1 '+(sel.sl||'portie')],[sel.s*2,'2×']]:[];
  if(sel.s!==100)chips.push([100,'100 '+u]);
  $('vchips').replaceChildren(...chips.map(([g,l])=>{const b=el('button',l+(l.startsWith('100')||l==='2×'?'':' ('+nl(g)+' '+u+')'));b.type='button';b.dataset.vg=g;return b}));
  showMac();
}
function calc(){
  if(!sel)return;
  const x=num($('vamt').value)/100;
  $('fkcal').value=Math.round(sel.k*x);
  for(const [id,k] of[['fp','p'],['fc','c'],['ffat','f']])$(id).value=nl(sel[k]*x);
  showMac();
}
// De ringetjes tonen welk deel van de calorieën uit koolhydraten, eiwit en vet komt.
function showMac(){
  if(!sel)return;
  const g={c:num($('fc').value),p:num($('fp').value),f:num($('ffat').value)},e={c:g.c*4,p:g.p*4,f:g.f*9},som=e.c+e.p+e.f;
  $('vmac').innerHTML=`<div><b>${Math.round(num($('fkcal').value))}</b><span>kcal</span></div>`+[['p','Eiwit'],['c','Koolhydraten'],['f','Vet']].map(([k,l])=>{
    const pc=som?Math.round(e[k]/som*100):0;
    return `<div><i><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/>${pc?`<circle class="vr" cx="24" cy="24" r="21" pathLength="100" stroke-dasharray="${pc} 100"/>`:''}</svg><em>${pc}%</em></i><b>${nl(g[k])} g</b><span>${l}</span></div>`}).join('');
  // Alleen wat bekend is, omgerekend naar de gekozen hoeveelheid.
  const x=num($('vamt').value)/100,l=TOON.filter(k=>sel[k]!=null);
  $('vextw').hidden=!l.length;
  $('vextra').replaceChildren(...l.map(k=>{const d=el('div');d.append(el('span',EXTRA.find(y=>y[0]===k)[1]),el('b',nl(sel[k]*x)+' g'));return d}));
}

// Waarschuwt bij onwaarschijnlijke waarden, maar houdt niets tegen. v: k, p, c, f en vz, met null voor niet ingevuld.
// gram: het gewicht waar de waarden bij horen, 0 als dat niet bekend is. per100: ingevuld als waarden per 100.
// De marges zijn getoetst op beide productlijsten: zo'n 0,35% van die producten krijgt een melding over de calorieën.
function controle(v,gram,per100){
  const {k,p,c,f}=v,q=gram>0?100/gram:0;
  if(q&&((p+c+f)*q>102||k*q>905||k*q>600&&f==null))return per100?'Dit is veel voor 100 g. Gelden de waarden per portie?':'Dit is veel voor '+nl(gram)+' g. Klopt het gewicht?';
  if(k==null)return'';
  const e=p*4+c*4+f*9+(v.vz||0)*2,marge=Math.max(40,.25*Math.max(k,e)),vol=p!=null&&c!=null&&f!=null;
  if(e-k>marge)return'De calorieën zijn laag voor dit eiwit, vet en deze koolhydraten.';
  if(vol&&k-e>marge)return'De calorieën zijn hoog voor dit eiwit, vet en deze koolhydraten. Bij alcohol kan dat kloppen.';
  return'';
}
const vak=i=>{const w=$(i).value.trim();return w?num(w):null};
const toon=(p,t)=>{if(p.textContent!==t)p.textContent=t;p.hidden=!t};
// Voor zelf invullen: vak geeft het invoerveld van amt, kcal, p, c en f.
function meld(p,veld){
  const w=k=>{const t=veld(k)?.value.trim();return t?num(t):null};
  toon(p,controle({k:w('kcal'),p:w('p'),c:w('c'),f:w('f')},w('amt')||0));
}
const HAND={amt:'fgr',kcal:'fkcal',p:'fp',c:'fc',f:'ffat'};
const meldHand=()=>meld($('flet'),k=>$(HAND[k]));

// Zegt of de ingevulde waarden per 100 of per portie gelden. Omschakelen verandert de cijfers zelf niet, alleen waar ze bij horen.
// Bewaard wordt altijd per 100.
let portie=false,letT=null;
function zetPer(v){
  portie=v;
  for(const b of $('vnew').querySelectorAll('[data-vper]'))b.setAttribute('aria-pressed',String((b.dataset.vper==='portie')===v));
  $('vnsl').textContent=v?'Gewicht portie':'Eén portie';
  if(v)$('vnhoofd').prepend($('vnsr'));else $('vnrest').append($('vnsr'));
  omreken();meldNieuw();
}
const naar100=(w,s)=>Math.round(w/s*10000)/100;
function omreken(){
  const s=vak('vns'),k=vak('vnk');let t='';
  if(portie&&s>0&&k!=null){const x=i=>nl(naar100(vak(i)||0,s));t='Per 100 '+$('vnsu2').textContent+': '+Math.round(naar100(k,s))+' kcal · E '+x('vnp')+' · K '+x('vnc')+' · V '+x('vnf')}
  toon($('vnom'),t);
}
function meldNieuw(){
  clearTimeout(letT);
  toon($('vnlet'),controle({k:vak('vnk'),p:vak('vnp'),c:vak('vnc'),f:vak('vnf'),vz:vak('vnvz')},portie?vak('vns')||0:100,!portie));
}

const VAKKEN=[['vnk','k'],['vnp','p'],['vnc','c'],['vnf','f'],['vns','s'],...EXTRA.map(([k])=>['vn'+k,k])];
// van: het product waar het pennetje bij hoort. o: het eigen product daarvan, als dat er al is.
function ownForm(code,van,o){
  edit=van?{o,van,sel,ownId,amt:num($('vamt').value)}:null;sel=null;$('vmine').hidden=true;
  $('vnok').textContent='Product opslaan';
  $('vndel').hidden=!o;askDel(false);
  $('vnew').hidden=false;$('vcode').value=code||'';$('vcodew').textContent=code?'Barcode '+code:'';
  $('vn100').textContent='100 '+(van?van.ml?'ml':'gram':'g of ml');$('vnsu2').textContent=van?.ml?'ml':'g';
  $('vnn').value=van?vol(van):code?'':$('vq').value.trim();
  for(const [i,k] of VAKKEN)$(i).value=van&&van[k]!=null&&(van[k]||k!=='s')?String(van[k]).replace('.',','):'';
  zetPer(false);
  drawSel();if(van)$('ff').scrollTop=0;else $('vnn').focus();
}
// Terug van het pennetje zonder iets te veranderen.
function herstel(){const e=edit;edit=null;$('vnew').hidden=true;sel=e.sel;ownId=e.ownId;$('vamt').value=nl(e.amt);drawSel()}
function askDel(on){clearTimeout(delT);$('vndel').dataset.ask=on?'1':'';$('vndel').textContent=on?'Zeker weten?':'Verwijderen';if(on)delT=setTimeout(()=>askDel(false),5000)}
// Wat je eerder hebt gelogd en je bewaarde maaltijden houden hun eigen waarden.
async function delOwn(){
  if(!edit?.o)return;
  if(!$('vndel').dataset.ask){askDel(true);return}
  const id=edit.o.id;
  try{await db.doc('products/'+id).delete()}catch(e){askDel(false);msg('Verwijderen lukt nu niet. Probeer het opnieuw.');return}
  askDel(false);
  if(terug){edit.ownId='';herstel()}else{edit=null;$('vnew').hidden=true;los()}
  msg('Product verwijderd. Wat je al had gelogd, blijft staan.');
}
async function saveOwn(){
  const name=$('vnn').value.trim();
  if(!name){$('vnn').focus();return}
  if(!$('vnk').value.trim()){$('vnk').focus();return}
  const s=portie?vak('vns'):0;
  if(portie&&!(s>0)){toon($('vnom'),'Vul het gewicht van de portie in.');$('vns').focus();return}
  // Bewaar je voordat de waarschuwing in beeld kwam, dan staat die bij het bewaarde product.
  const gezien=!$('vnlet').hidden;meldNieuw();const laat=gezien?'':$('vnlet').textContent;
  const was=edit,oud=was?.o,o={code:$('vcode').value,name,ml:!!was?.van.ml,...(was?.van.sl?{sl:was.van.sl}:{})};
  if(oud)for(const k in oud)if(!['t','n','own','id','brand'].includes(k)&&!(k in o))o[k]=oud[k];
  for(const [i,k] of VAKKEN){const w=$(i).value.trim();if(w||!EXTRA.some(x=>x[0]===k))o[k]=s&&k!=='s'?naar100(num(w),s):num(w);else delete o[k]}
  edit=null;pick(oud?{...o,id:oud.id,own:true}:o,was?.amt);if(laat)msg(laat);
  const mine=sel;
  try{
    if(!db)throw 0;
    const id=oud?oud.id:o.code||(await db.collection('products').add(o)).id;
    if(oud||o.code)await db.doc('products/'+id).set(o);
    if(sel===mine){ownId=id;drawSel()}
  }
  catch(e){msg('Het product is ingevuld, maar bewaren voor de volgende keer lukte niet.')}
}

// Barcode lezen: de ingebouwde lezer van de browser als die er is, anders ZXing.
function needZx(){
  return zx||(zx=new Promise((ok,no)=>{const s=document.createElement('script');s.src='voeding/zxing.min.js';s.onload=()=>ok(window.ZXing);s.onerror=()=>{zx=null;no(Error('zxing'))};document.head.append(s)}));
}
const okEan=c=>{if(!/^(\d{8}|\d{12,14})$/.test(c))return false;const d=[...c].map(Number),k=d.pop();return(10-d.reverse().reduce((a,x,i)=>a+x*(i%2?1:3),0)%10)%10===k};
let native;
async function decode(cv){
  if(native===undefined){native=null;try{if(self.BarcodeDetector){const f=await BarcodeDetector.getSupportedFormats();if(f.includes('ean_13'))native=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e'].filter(x=>f.includes(x))})}}catch(e){}}
  if(native)try{const a=await native.detect(cv);const h=a.map(x=>x.rawValue).find(okEan);if(h)return h}catch(e){native=null}
  const Z=await needZx();
  const rd=new Z.MultiFormatReader();
  rd.setHints(new Map([[Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.EAN_8,Z.BarcodeFormat.UPC_A,Z.BarcodeFormat.UPC_E]],[Z.DecodeHintType.TRY_HARDER,true]]));
  try{const t=rd.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText();return okEan(t)?t:null}catch(e){return null}
}
function canvas(src,sx,sy,sw,sh,w,rot){
  const h=Math.round(w*sh/sw),c=document.createElement('canvas');
  c.width=rot?h:w;c.height=rot?w:h;
  const g=c.getContext('2d',{willReadFrequently:true});
  if(rot){g.translate(h,0);g.rotate(Math.PI/2)}
  g.drawImage(src,sx,sy,sw,sh,0,0,w,h);return c;
}
async function fromPhoto(file){
  msg('Barcode lezen…');clearRes();
  let u;
  try{
    u=URL.createObjectURL(file);
    const im=new Image();im.src=u;await im.decode();
    const W=im.naturalWidth,H=im.naturalHeight;
    // Eerst de hele foto, dan het midden (barcode klein in beeld), beide ook een kwartslag gedraaid.
    for(const [z,w] of[[1,1200],[.6,1200],[1,2000],[.35,1000],[1,700]])for(const rot of[false,true]){
      const sw=W*z,sh=H*z;
      const c=await decode(canvas(im,(W-sw)/2,(H-sh)/2,sw,sh,Math.min(w,Math.round(sw)),rot));
      if(c){msg('');barcode(c);return}
    }
    msg('Geen barcode gevonden op de foto. Maak hem recht en van dichtbij, of typ de cijfers in het zoekveld.');
  }catch(e){msg('De foto lezen lukt niet. Typ de cijfers onder de barcode in het zoekveld.')}
  finally{if(u)URL.revokeObjectURL(u)}
}
function stop(){asked++;scanNo++;clearTimeout(scanT);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;const v=$('vvid');v.srcObject=null;$('vcam').hidden=true}
async function scan(){
  if(stream){stop();return}
  load();msg('');clearRes();
  const me=++scanNo;
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error('geen camera');
    const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
    if(me!==scanNo){st.getTracks().forEach(t=>t.stop());return}
    stream=st;
    const v=$('vvid');v.srcObject=st;$('vcam').hidden=false;await v.play();
    msg('Houd de barcode in het kader.');
    const step=async()=>{
      if(me!==scanNo)return;
      if(v.videoWidth){
        const W=v.videoWidth,H=v.videoHeight;let c=null;
        try{c=await decode(canvas(v,W*.05,H*.25,W*.9,H*.5,Math.min(1000,Math.round(W*.9))))}catch(e){stop();msg('De barcodelezer laadt niet. Typ de cijfers in het zoekveld.');return}
        if(me!==scanNo)return;
        if(c){stop();try{navigator.vibrate&&navigator.vibrate(80)}catch(e){}barcode(c);return}
      }
      scanT=setTimeout(step,150);
    };
    step();
  }catch(e){
    if(me!==scanNo)return;
    stop();
    // In de Claude-app op de telefoon mag een pagina geen live camera gebruiken; een foto maken kan wel.
    msg('De live camera is hier niet beschikbaar. Maak een foto van de barcode of typ de cijfers in het zoekveld.');
    $('vphotob').hidden=false;
  }
}

$('vq').addEventListener('input',()=>{load();clearTimeout(timer);timer=setTimeout(search,140)});
$('vq').addEventListener('focus',load);
$('vq').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);search();if(found.length)pick(found[0])}});
$('vamt').addEventListener('input',calc);
$('vamt').addEventListener('focus',()=>$('vamt').select());
$('vnew').addEventListener('input',()=>{omreken();clearTimeout(letT);letT=setTimeout(meldNieuw,700)});
$('fhand').addEventListener('input',()=>{clearTimeout(letT);letT=setTimeout(meldHand,700)});
$('vnew').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();saveOwn()}});
$('vscan').addEventListener('click',scan);
$('vcamx').addEventListener('click',()=>{stop();msg('')});
$('vphotob').addEventListener('click',()=>$('vphoto').click());
$('vphoto').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f){load();fromPhoto(f)}});
$('vown').addEventListener('click',()=>{const q=$('vq').value;clearRes();msg('');ownForm('');$('vnn').value=q.trim()});
$('vnx').addEventListener('click',()=>{$('vnew').hidden=true;msg('');offerMine()});
$('vmine').addEventListener('click',()=>{msg('');show([...own].sort((a,b)=>a.name.localeCompare(b.name,'nl')));mineOpen=true});
// Een product uit de database blijft zoals het is: je aanpassing wordt een eigen product, dat voortaan bovenaan staat.
$('vedit').addEventListener('click',()=>{
  if(!sel)return;msg('');
  const naam=norm(vol(sel)),o=own.find(x=>x.id===ownId)||own.find(x=>sel.code?x.code===sel.code:norm(vol(x))===naam);
  ownForm((o||sel).code||'',o||sel,o);
});
$('vndel').addEventListener('click',delOwn);
$('vnok').addEventListener('click',saveOwn);
function los(){hand=false;sel=null;ownId='';for(const i of['fname','fgr','fkcal','fp','fc','ffat'])$(i).value='';drawSel();offerMine()}
$('vselx').addEventListener('click',()=>{msg('');if(edit)herstel();else if(terug)terug();else{los();$('vq').focus()}});
$('ff').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.vpick!==undefined)pick(found[+b.dataset.vpick]);
  else if(b.dataset.vper){zetPer(b.dataset.vper==='portie');if(portie&&!$('vns').value.trim())$('vns').focus()}
  else if(b.dataset.vg){$('vamt').value=nl(+b.dataset.vg);calc()}
});

window.Voeding={
  setDb(d){db=d;db.collection('products').onSnapshot(s=>{own=s.docs.map(x=>mk({...x.data(),id:x.id,own:true}))},()=>{})},
  // item: gelogd eten of een favoriet met src (waarden per 100) en amt (hoeveelheid). naar: wat de terugpijl doet.
  open(item,naar){
    hand=false;stop();clearTimeout(timer);$('vq').value='';clearRes();msg('');$('vnew').hidden=true;edit=null;ownId='';terug=naar||null;
    sel=item&&item.src?{...item.src}:null;
    if(sel)$('vamt').value=nl(item.amt||100);
    drawSel();offerMine();
  },
  // Eten dat zelf is ingevuld, met src en amt. Een product met dezelfde naam blijft zoals het is.
  async bewaar(l){
    for(const {name,src,amt} of l){
      if(!db||own.some(o=>norm(vol(o))===norm(name)))continue;
      try{await db.collection('products').add({code:'',name,ml:false,k:src.k,p:src.p,c:src.c,f:src.f,s:amt})}catch(e){}
    }
  },
  hand(v){hand=v;clearRes();msg('');$('vnew').hidden=true;meldHand();stand()},
  meld,
  meta(){return sel?{src:{...sel},amt:num($('vamt').value)}:{}},
  stop
};
}
