// Test de losse app in eten/ met het echte Sheet-script in een nagemaakte spreadsheet, en dat hij los staat van de app in de hoofdmap.
// Draaien: node test/eten.cjs [map voor schermafbeeldingen]. Nodig: Playwright met Chromium.
const http=require('http'),fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto'),assert=require('assert');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),shots=process.argv[2];
const soort={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.csv':'text/csv','.webmanifest':'application/json','.png':'image/png'};
// Een spreadsheet met net genoeg functies voor het script.
function spreadsheet(){
  const sheets={},props={};let schrijf=0;
  const mk=()=>{let g=[],max=6;const s={
    getRange(r,c,h=1,w=1){if(r<1||c<1||h<1||w<1||r+h-1>max)throw Error('range '+[r,c,h,w]);const R={
      getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>g[r-1+i]?.[c-1+j]??'')),
      setValues(v){if(v.length!==h||v.some(x=>x.length!==w))throw Error('maat');schrijf++;v.forEach((x,i)=>x.forEach((y,j)=>{(g[r-1+i]=g[r-1+i]||[])[c-1+j]=typeof y==='string'&&y[0]==="'"?y.slice(1):y}));return R},
      setValue:v=>R.setValues([[v]]),setFormula:v=>R.setValues([[v]]),setNumberFormats:()=>R,setNumberFormat:()=>R,setFontWeight:()=>R,setBackground:()=>R};return R},
    getMaxRows:()=>max,insertRowsAfter(_,n){max+=n},setFrozenRows(){},setColumnWidth(){},getLastColumn:()=>Math.max(1,...g.map(r=>r?r.length:0)),
    getLastRow(){let n=g.length;while(n&&!(g[n-1]||[]).some(x=>x!==''&&x!=null))n--;return n},
    deleteRow(r){if(max<=2)throw Error('laatste rij');g.splice(r-1,1);max--},
    rows:()=>g.slice(1).filter(r=>r&&r.some(x=>x!==''&&x!=null)),raw:()=>g,put(...l){const n=s.getLastRow();while(n+l.length>max)max++;g.length=n;g.push(...l)}};return s};
  const ctx=vm.createContext({console,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty(k,v){props[k]=v}})},
    SpreadsheetApp:{flush(){},getActiveSpreadsheet:()=>({getSpreadsheetTimeZone:()=>'Europe/Amsterdam',getSheetByName:n=>sheets[n]||null,insertSheet:n=>sheets[n]=mk()})},
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},ContentService:{MimeType:{JSON:1},createTextOutput:t=>({setMimeType:()=>t})},
    Utilities:{getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{MD5:1},Charset:{UTF_8:1},computeDigest:(_,s)=>crypto.createHash('md5').update(s).digest(),base64Encode:b=>Buffer.from(b).toString('base64'),
      formatDate:(d,z)=>new Intl.DateTimeFormat('sv-SE',{timeZone:z}).format(new Date(d.getTime()))}});
  vm.runInContext(fs.readFileSync(path.join(root,'eten-bron/sheet-script.txt'),'utf8'),ctx);
  return{sheets,props,ctx,n:()=>schrijf,start:()=>vm.runInContext('start()',ctx),datum:s=>vm.runInContext(`new Date('${s}')`,ctx),post:b=>{ctx.__e={postData:{contents:b}};return vm.runInContext('doPost(__e)',ctx)}};
}
const vandaag=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
let n=0;const ok=(naam,a,b=true)=>{assert.deepEqual(a,b,naam);n++;console.log('ok',naam)};
(async()=>{
  const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';
    fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':soort[path.extname(f)]||'application/octet-stream'});r.end(e?'':b)})});
  await new Promise(k=>srv.listen(0,'127.0.0.1',k));
  const U='http://127.0.0.1:'+srv.address().port+'/',browser=await chromium.launch(),S=spreadsheet(),fouten=[];
  ok('zonder start weigert het script alles',JSON.parse(S.post('{"actie":"lees"}')),{ok:false,fout:'sleutel'});
  S.start();const sleutel=S.props.sleutel;S.start();
  ok('sleutel blijft gelijk na nog een keer start',[S.props.sleutel===sleutel,sleutel.length],[true,64]);
  ok('verkeerde sleutel wordt geweigerd',JSON.parse(S.post('{"actie":"lees","sleutel":"x"}')).fout,'sleutel');
  ok('tabbladen',Object.keys(S.sheets).sort(),['Doelen','Eten','Gewicht','Koppelcode','Maaltijden','Producten']);
  ok('koppelcode in de Sheet',S.sheets.Koppelcode.raw()[1][1],'=B1&"#'+sleutel+'"');
  const toestel=async(o={})=>{const c=await browser.newContext({viewport:{width:402,height:874},deviceScaleFactor:2,timezoneId:'Europe/Amsterdam',serviceWorkers:'block',...o});
    await c.route(u=>u.hostname!=='127.0.0.1',r=>r.request().url().startsWith('https://script.google.com/')?r.fulfill({status:200,headers:{'access-control-allow-origin':'*'},body:S.post(r.request().postData())}):r.abort());return c};
  const pagina=async(c,u)=>{const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>fouten.push(e.message));await p.goto(U+u);await p.waitForFunction(()=>window.claude&&window.Voeding);await p.waitForTimeout(400);return p};
  const docs=(p,k)=>p.evaluate(async k=>Object.fromEntries((await(await claude.use('db')).collection(k).get()).docs.map(d=>[d.id,d.data()])),k);
  const koppel=async p=>{await p.click('#tab-eten');await p.click('#gear');await p.fill('#scode','https://script.google.com/macros/s/ABC/exec#'+sleutel);await p.click('#son');await p.waitForTimeout(3500);await p.click('#sf [data-close]')};
  const sync=async p=>{await p.reload();await p.waitForTimeout(3500)};
  const foto=(p,f)=>shots&&p.screenshot({path:path.join(shots,f+'.png')});

  const sheet=async()=>{
  const c=await toestel(),p=await pagina(c,'eten/');
  ok('tabs',await p.locator('.tabs button').allInnerTexts(),['Eten','Recepten','Gewicht']);
  ok('titel',await p.title(),'Eten');await foto(p,'leeg');
  ok('nergens training of dashboard in beeld',/training|workout|dashboard|garmin|verbrand/i.test(await p.locator('body').innerText()),false);
  for(const h of ['training','dashboard']){await p.goto(U+'eten/#'+h);ok('#'+h+' opent Eten',await p.getAttribute('body','data-tab'),'eten')}
  // eerste keer: eigen doel
  ok('vraagt om een doel',await p.isVisible('#begin'));await p.click('#begin');await foto(p,'instellingen');
  ok('ook in Instellingen geen training',/training|workout|dashboard|garmin/i.test(await p.locator('#sf').innerText()),false);
  await p.click('#sf .pri:not([type=button])');await p.waitForTimeout(300);ok('2000 bewaren mag ook',[await p.isVisible('#begin'),(await docs(p,'settings')).main.goal],[false,2000]);
  // eten uit de database
  await p.click('[data-m=lunch]');await p.click('[data-am=ing]');await p.fill('#vq','banaan');await p.locator('[data-vpick="0"]').click();await p.fill('#vamt','120');await p.click('#fsave');await p.waitForTimeout(300);
  ok('eten gelogd',Object.values(await docs(p,'food')).map(x=>[x.meal,x.amt]),[['lunch',120]]);
  // gewicht, zonder Sheet
  await p.click('#tab-gewicht');await p.fill('#gwkg','80,5');await p.click('#gw .pri');await p.waitForTimeout(300);
  ok('gewicht bewaard',await docs(p,'gewicht'),{[vandaag]:{kg:80.5}});ok('gewicht in beeld',await p.innerText('#gwnu'),'80,5 kg');
  // koppelen: elke fout zegt wat er mis is
  await p.click('#tab-eten');await p.click('#gear');
  for(const [code,re] of [['',/eerst je koppelcode/],['https://script.google.com/macros/s/ABC/exec',/alleen de URL/],['https://script.google.com/macros/s/ABC/dev',/\/dev/],['https://docs.google.com/spreadsheets/d/x',/spreadsheet zelf/],['https://script.google.com/macros/s/ABC/exec#'+'x'.repeat(64),/past niet/]]){await p.fill('#scode',code);await p.click('#son');await p.waitForTimeout(300);ok('melding bij '+(code.slice(0,50)||'leeg'),re.test(await p.innerText('#slet')))}
  await foto(p,'koppelfout');await p.click('#sf [data-close]');
  await koppel(p);
  ok('eten naar de Sheet',S.sheets.Eten.rows().map(r=>[r[1],r[2],r[4]]),[[vandaag,'lunch',120]]);
  ok('gewicht naar de Sheet',S.sheets.Gewicht.rows(),[[vandaag,80.5]]);ok('doel naar de Sheet',S.sheets.Doelen.rows(),[['main',2000,150,220,70]]);
  // vanuit de Sheet
  S.sheets.Gewicht.put([S.datum('2026-12-01T00:00:00+01:00'),'82,3'],['2-12-2026',81.9],['3-12-2026','']);
  S.sheets.Eten.put(['',vandaag,'ontbijt','Kwark',200,120,20,8,1]);
  S.sheets.Producten.put(['','Soep van opa',45,2,5,1.5,'','ml','']);S.sheets.Maaltijden.put(['Lunchbowl','Rijst',300,6,60,2],['Lunchbowl','Kip',200,40,0,4]);S.sheets.Doelen.raw()[1][1]=1800;
  await sync(p);
  ok('gewicht uit de Sheet',await docs(p,'gewicht'),{'2026-12-01':{kg:82.3},'2026-12-02':{kg:81.9},[vandaag]:{kg:80.5}});
  ok('datums netjes in de Sheet',S.sheets.Gewicht.rows().map(r=>r[0]),[vandaag,'2026-12-01','2026-12-02','2026-12-03']);
  ok('eten, product, maaltijd en doel uit de Sheet',[Object.keys(await docs(p,'food')).length,Object.values(await docs(p,'products'))[0].name,Object.values(await docs(p,'favorites'))[0].kcal,(await docs(p,'settings')).main.goal],[2,'Soep van opa',500,1800]);
  const voor=S.n();await sync(p);ok('daarna is alles gelijk en schrijft niemand',S.n(),voor);
  // aanpassen en verwijderen in de app
  await p.click('#tab-gewicht');await foto(p,'gewicht');await p.fill('#gwdate','2026-12-02');await p.fill('#gwkg','81');await p.click('#gw .pri');await p.waitForTimeout(3000);
  ok('zelfde regel aangepast',S.sheets.Gewicht.rows().filter(r=>r[0]==='2026-12-02'),[['2026-12-02',81]]);
  await p.fill('#gwdate','2026-12-01');await p.dispatchEvent('#gwdate','change');await p.click('#gwdel');await p.click('#gwdel');await p.waitForTimeout(3000);
  ok('verwijderd uit de Sheet',S.sheets.Gewicht.rows().some(r=>r[0]==='2026-12-01'),false);
  await p.click('#tab-eten');await foto(p,'eten');await p.click('#tab-recepten');await foto(p,'recepten');
  // tweede toestel
  const c2=await toestel({colorScheme:'dark'}),q=await pagina(c2,'eten/');await koppel(q);
  const kort=async x=>Object.entries(await docs(x,'food')).map(([id,d])=>[id,d.date,d.meal,d.name,d.amt,d.kcal,d.p,d.c,d.f].join()).sort();
  ok('tweede toestel krijgt alles',[await docs(q,'gewicht'),await kort(q),(await docs(q,'settings')).main.goal],[await docs(p,'gewicht'),await kort(p),1800]);
  ok('en vraagt dan geen doel',await q.isVisible('#begin'),false);await foto(q,'donker');
  S.sheets.Gewicht.raw().splice(1,1);await sync(q);ok('weg uit de Sheet is weg in de app',Object.keys(await docs(q,'gewicht')),['2026-12-02']);
  };
  const los=async()=>{
  // Los van de app in de hoofdmap, in dezelfde browser en met de service workers aan.
  const c3=await toestel({serviceWorkers:'allow'}),h=await pagina(c3,'');await h.evaluate(async()=>{const d=await claude.use('db');await d.doc('food/geheim').set({date:'2026-12-01',meal:'lunch',name:'Van de hoofdapp',kcal:1});await d.doc('settings/main').set({goal:2750,p:1,c:1,f:1});await navigator.serviceWorker.ready;localStorage.setItem('halter','{}')});
  const sleutels=async x=>(await x.evaluate(()=>caches.keys())).map(k=>k.replace(/-\w+$/,'')).sort(),e=await pagina(c3,'eten/');
  await e.waitForFunction(async()=>(await navigator.serviceWorker.getRegistrations()).filter(r=>r.active).length===2);await e.waitForTimeout(500);
  ok('ziet niets van de hoofdapp',[await docs(e,'food'),await docs(e,'settings')],[{},{}]);
  await e.evaluate(async()=>{await(await claude.use('db')).doc('food/ander').set({date:'2026-12-01',meal:'lunch',name:'Van Eten',kcal:1})});await h.reload();await h.waitForTimeout(500);
  ok('en de hoofdapp niets van Eten',[Object.keys(await docs(h,'food')),(await docs(h,'settings')).main.goal],[['geheim'],2750]);
  ok('twee caches naast elkaar',await sleutels(e),['eten-app','eten-training']);
  await c3.setOffline(true);await e.goto(U+'eten/');ok('werkt zonder internet',await e.locator('.tabs button').count(),3);await h.reload();ok('hoofdapp ook',await h.locator('.tabs button').count(),5);await c3.setOffline(false);
  // een back-up van de ene app past niet in de andere
  await e.locator('#bfile').setInputFiles({name:'x.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({app:'eten-training',versie:1,data:{food:{z:{name:'x'}}}}))});await e.waitForTimeout(300);ok('back-up van de hoofdapp wordt geweigerd',Object.keys(await docs(e,'food')),['ander']);
  // uitlegpagina
  const k=await (await toestel()).newPage();await k.goto(U+'eten/koppelen.html');ok('script op de uitlegpagina klopt',await k.inputValue('#script'),fs.readFileSync(path.join(root,'eten-bron/sheet-script.txt'),'utf8'));if(shots)await k.screenshot({path:path.join(shots,'koppelen.png'),fullPage:true});
  };
  await Promise.all([sheet(),los()]);
  ok('geen fouten',fouten,[]);
  await browser.close();srv.close();console.log(n+' geslaagd');
})().catch(e=>{console.error(e.message,e.actual,e.expected);process.exit(1)});
