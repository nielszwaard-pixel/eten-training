// Voedingsdatabase voor het formulier "Eten toevoegen".
// basis.csv: gewone producten met cijfers uit NEVO-online (RIVM, CC BY 4.0). Zonder NEVO-code: een geschat gemiddelde. producten.csv: Open Food Facts (ODbL), producten verkocht in Nederland.
// Beide lijsten hebben achteraan per 100 g: vezels, suiker, verzadigd vet en zout. Leeg betekent onbekend, niet nul.
// Een barcode die niet in de lijst staat, wordt live opgezocht bij Open Food Facts.
// index.html roept aan: Voeding.open(item), Voeding.meta(), Voeding.stop() en Voeding.setDb(db).
{
const $=i=>document.getElementById(i);
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
const r1=n=>Math.round(n*10)/10;
const nl=n=>String(r1(n)).replace('.',',');
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};

const EXTRA=[['vz','vezels'],['su','suiker'],['vv','verzadigd vet'],['zt','zout']];
const extra=v=>Object.fromEntries(EXTRA.map(([k],i)=>[k,v[i]]).filter(([,x])=>x!=null&&x!=='').map(([k,x])=>[k,+x]));
const known=o=>Object.fromEntries(EXTRA.filter(([k])=>o[k]!=null).map(([k])=>[k,o[k]]));

let all=[],byCode=new Map(),own=[],loading=null,ready=false,failed=false;
// ownId: het gekozen eigen product. edit: het eigen product dat in het formulier openstaat, met de hoeveelheid van dat moment.
let ownId='',edit=null,delT=null,mineOpen=false;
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
const OFF='https://world.openfoodfacts.org/api/v2/product/',KEEP='voeding-online';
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
  msg(failed?'De producten laden lukt niet. Controleer je verbinding en typ opnieuw.':found.length?'':ready?'Niets gevonden. Probeer een ander woord of voeg het product zelf toe.':'Producten laden…');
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

function pick(o,amt){
  asked++;ownId=o.own?o.id:'';
  sel={code:o.code||'',name:o.name,brand:o.brand||'',k:o.k,p:o.p,c:o.c,f:o.f,s:o.s||0,sl:o.sl||'',ml:!!o.ml,...known(o)};
  clearRes();msg('');$('vnew').hidden=true;$('vq').value='';
  $('vamt').value=nl(amt||sel.s||100);
  $('fname').value=(sel.brand?sel.brand+' ':'')+sel.name;
  drawSel();calc();
}
function drawSel(){
  $('vsel').hidden=!sel;if(!sel)return;
  $('vedit').hidden=!ownId;
  const u=sel.ml?'ml':'g';
  const p=$('vname');p.textContent=(sel.brand?sel.brand+' ':'')+sel.name;
  p.append(el('small','Per 100 '+u+': '+Math.round(sel.k)+' kcal · E '+nl(sel.p)+' · K '+nl(sel.c)+' · V '+nl(sel.f)));
  const x=el('small');x.id='vextra';p.append(x);
  $('vunit').textContent=u;
  const chips=sel.s?[[sel.s,'1 '+(sel.sl||'portie')],[sel.s*2,'2×']]:[];
  if(sel.s!==100)chips.push([100,'100 '+u]);
  $('vchips').replaceChildren(...chips.map(([g,l])=>{const b=el('button',l+(l.startsWith('100')||l==='2×'?'':' ('+nl(g)+' '+u+')'));b.type='button';b.dataset.vg=g;return b}));
}
function calc(){
  if(!sel)return;
  const x=num($('vamt').value)/100;
  $('fkcal').value=Math.round(sel.k*x);
  for(const [id,k] of[['fp','p'],['fc','c'],['ffat','f']])$(id).value=nl(sel[k]*x);
  showExtra();
}
// Alleen wat bekend is, omgerekend naar de gekozen hoeveelheid.
function showExtra(){
  const e=$('vextra');if(!e||!sel)return;
  const a=num($('vamt').value),t=EXTRA.filter(([k])=>sel[k]!=null).map(([k,l])=>l+' '+nl(sel[k]*a/100)+' g');
  e.textContent=t.length?'In '+nl(a)+' '+(sel.ml?'ml':'g')+': '+t.join(' · '):'';
}

function ownForm(code,o){
  edit=o?{o,amt:num($('vamt').value)}:null;sel=null;drawSel();$('vmine').hidden=true;
  $('vnt').textContent=o?'Eigen product aanpassen':'Nieuw product';$('vnok').textContent=o?'Bewaren':'Product bewaren en gebruiken';
  $('vndel').hidden=!o;askDel(false);
  $('vnew').hidden=false;$('vcode').value=code||'';$('vcodew').textContent=code?'Barcode '+code:'';
  $('vnn').value=code?'':$('vq').value.trim();
  for(const [i,k] of[['vnk','k'],['vnp','p'],['vnc','c'],['vnf','f'],['vns','s']])$(i).value=o&&(o[k]||k!=='s')?String(o[k]||0).replace('.',','):'';
  if(o)$('vnn').value=o.name;else $('vnn').focus();
}
function askDel(on){clearTimeout(delT);$('vndel').dataset.ask=on?'1':'';$('vndel').textContent=on?'Zeker weten?':'Verwijderen';if(on)delT=setTimeout(()=>askDel(false),5000)}
// Wat je eerder hebt gelogd en je bewaarde maaltijden houden hun eigen waarden.
async function delOwn(){
  if(!edit)return;
  if(!$('vndel').dataset.ask){askDel(true);return}
  const id=edit.o.id;
  try{await db.doc('products/'+id).delete()}catch(e){askDel(false);msg('Verwijderen lukt nu niet. Probeer het opnieuw.');return}
  edit=null;ownId='';$('vnew').hidden=true;askDel(false);
  for(const i of['fname','fkcal','fp','fc','ffat'])$(i).value='';
  offerMine();msg('Product verwijderd. Wat je al had gelogd, blijft staan.');
}
async function saveOwn(){
  const name=$('vnn').value.trim();
  if(!name){$('vnn').focus();return}
  if(!$('vnk').value.trim()){$('vnk').focus();return}
  const o={code:$('vcode').value,name,k:num($('vnk').value),p:num($('vnp').value),c:num($('vnc').value),f:num($('vnf').value),s:num($('vns').value),ml:false};
  const was=edit;edit=null;
  if(was){const {t,n,own:_,id,...rest}=was.o;Object.assign(o,{...rest,...o,ml:!!rest.ml});pick({...o,id,own:true},was.amt)}else pick(o);
  const mine=sel;
  try{
    if(!db)throw 0;
    const id=was?was.o.id:o.code||(await db.collection('products').add(o)).id;
    if(was||o.code)await db.doc('products/'+id).set(o);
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
$('vnew').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();saveOwn()}});
$('vscan').addEventListener('click',scan);
$('vcamx').addEventListener('click',()=>{stop();msg('')});
$('vphotob').addEventListener('click',()=>$('vphoto').click());
$('vphoto').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f){load();fromPhoto(f)}});
$('vown').addEventListener('click',()=>{const q=$('vq').value;clearRes();msg('');ownForm('');$('vnn').value=q.trim()});
$('vnx').addEventListener('click',()=>{$('vnew').hidden=true;msg('');const e=edit;edit=null;if(e)pick(e.o,e.amt);else offerMine()});
$('vmine').addEventListener('click',()=>{msg('');show([...own].sort((a,b)=>a.name.localeCompare(b.name,'nl')));mineOpen=true});
$('vedit').addEventListener('click',()=>{const o=own.find(x=>x.id===ownId);if(o)ownForm(o.code||'',o)});
$('vndel').addEventListener('click',delOwn);
$('vnok').addEventListener('click',saveOwn);
$('vselx').addEventListener('click',()=>{sel=null;ownId='';drawSel();$('vq').focus()});
$('ff').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.vpick!==undefined)pick(found[+b.dataset.vpick]);
  else if(b.dataset.vg){$('vamt').value=nl(+b.dataset.vg);calc()}
});

window.Voeding={
  setDb(d){db=d;db.collection('products').onSnapshot(s=>{own=s.docs.map(x=>mk({...x.data(),id:x.id,own:true}))},()=>{})},
  // item: gelogd eten of een favoriet met src (waarden per 100) en amt (hoeveelheid)
  open(item){
    stop();clearTimeout(timer);$('vq').value='';clearRes();msg('');$('vnew').hidden=true;edit=null;ownId='';
    sel=item&&item.src?{...item.src}:null;
    if(sel)$('vamt').value=nl(item.amt||100);
    drawSel();showExtra();offerMine();
  },
  meta(){return sel?{src:{...sel},amt:num($('vamt').value)}:{}},
  stop
};
}
