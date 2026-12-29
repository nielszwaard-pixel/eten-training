// Waarden per 100 g of per portie, en de waarschuwing bij onwaarschijnlijke waarden.
// Draaien: node --test test/voeding-portie.test.cjs   (heeft Playwright met Chromium nodig)
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const ROOT=path.join(__dirname,'..'),SOORT={'.html':'text/html','.js':'text/javascript','.css':'text/css','.csv':'text/plain'};
let web,browser,page,fouten;
test.before(async()=>{
  web=http.createServer((q,a)=>{
    const f=path.join(ROOT,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'));
    fs.readFile(f,(e,b)=>{a.writeHead(e?404:200,{'content-type':SOORT[path.extname(f)]||'application/octet-stream'});a.end(b)});
  });
  await new Promise(ok=>web.listen(0,'127.0.0.1',ok));
  browser=await chromium.launch();
});
test.after(async()=>{await browser?.close();web?.close()});
test.beforeEach(async()=>{
  const cx=await browser.newContext({viewport:{width:390,height:844},locale:'nl-NL',serviceWorkers:'block'});
  page=await cx.newPage();page.setDefaultTimeout(8000);fouten=[];page.on('pageerror',e=>fouten.push(e.message));
  await page.goto('http://127.0.0.1:'+web.address().port+'/');
  await page.waitForFunction(()=>window.claude&&window.Voeding);
  await page.waitForTimeout(300);
});
test.afterEach(async()=>{const f=fouten;await page.context().close();assert.deepEqual(f,[])});

const producten=()=>page.evaluate(async()=>(await (await claude.use('db')).collection('products').get()).docs.map(d=>({...d.data(),id:d.id})));
const zoeken=async q=>{await page.evaluate(()=>openFood('lunch'));await page.fill('#vq',q)};
const nieuw=async naam=>{await zoeken(naam);await page.click('#vown')};
const vul=async o=>{for(const [k,v] of Object.entries(o))await page.fill('#'+k,String(v))};
const melding=page=>page.locator('#vnlet');

test('per portie wordt omgerekend naar 100 g',async()=>{
  await nieuw('Pasta bolognese');
  assert.equal(await page.getAttribute('[data-vper="100"]','aria-pressed'),'true');
  await page.click('[data-vper="portie"]');
  await vul({vns:400,vnk:744,vnp:36,vnc:90,vnf:25});
  assert.equal(await page.textContent('#vnom'),'Per 100 g: 186 kcal · E 9 · K 22,5 · V 6,3');
  await page.click('#vnok');
  await page.waitForTimeout(300);
  const [p]=await producten();
  assert.deepEqual([p.k,p.p,p.c,p.f,p.s],[186,9,22.5,6.25,400]);
  assert.equal(await page.inputValue('#vamt'),'400');
  assert.equal(await page.inputValue('#fkcal'),'744');
  assert.equal(await page.locator('#vmsg').isVisible(),false);
});

test('per portie zonder gewicht wordt niet bewaard',async()=>{
  await nieuw('Soep');await page.click('[data-vper="portie"]');await vul({vnk:200});
  await page.click('#vnok');
  assert.equal(await page.textContent('#vnom'),'Vul het gewicht van de portie in.');
  assert.equal((await producten()).length,0);
});

test('per 100 g bewaart de cijfers zoals ingevuld',async()=>{
  await nieuw('Kwark');await vul({vnk:54,vnp:9.5,vnc:3.6,vnf:0,vns:250});await page.click('#vnok');await page.waitForTimeout(300);
  const [p]=await producten();
  assert.deepEqual([p.k,p.p,p.c,p.f,p.s],[54,9.5,3.6,0,250]);
});

test('waarschuwt bij te veel per 100 g, en opslaan kan gewoon',async()=>{
  await nieuw('Pasta');await vul({vnk:744,vnp:36,vnc:90,vnf:25});
  await melding(page).waitFor();
  assert.equal(await melding(page).textContent(),'Dit is veel voor 100 g. Gelden de waarden per portie?');
  await page.click('[data-vper="portie"]');await page.fill('#vns','400');
  await melding(page).waitFor({state:'hidden'});
  await page.click('[data-vper="100"]');await melding(page).waitFor();
  await page.click('#vnok');await page.waitForTimeout(300);
  assert.equal((await producten())[0].k,744);
});

test('snel opslaan toont de waarschuwing bij het product',async()=>{
  await nieuw('Pasta');await vul({vnk:744});await page.click('#vnok');
  assert.match(await page.textContent('#vmsg'),/^Dit is veel voor 100 g/);
  await page.waitForTimeout(400);
  assert.equal((await producten()).length,1);
});

test('een bestaand product verandert pas als je het zelf opslaat',async()=>{
  await page.evaluate(async()=>(await claude.use('db')).doc('products/pb').set({code:'',name:'Pasta bolognese',ml:false,k:744,p:36,c:90,f:25,s:0}));
  await zoeken('pasta bolognese');await page.locator('[data-vpick="0"]').click();await page.click('#vedit');
  await melding(page).waitFor();
  assert.equal((await producten())[0].k,744);
  await page.click('[data-vper="portie"]');await page.fill('#vns','400');await page.click('#vnok');await page.waitForTimeout(300);
  const l=await producten();
  assert.equal(l.length,1);assert.deepEqual([l[0].id,l[0].k,l[0].s],['pb',186,400]);
});

test('zelf invullen waarschuwt bij een te laag gewicht en bij calorieën die niet passen',async()=>{
  await zoeken('');await page.click('#fzelf');
  await vul({fname:'Lasagne',fgr:40,fkcal:600,fp:30,fc:60,ffat:26});
  const p=page.locator('#flet');await p.waitFor();
  assert.equal(await p.textContent(),'Dit is veel voor 40 g. Klopt het gewicht?');
  await page.fill('#fgr','400');await p.waitFor({state:'hidden'});
  await page.fill('#fkcal','60');await p.waitFor();assert.match(await p.textContent(),/calorieën zijn laag/);
  await page.fill('#fkcal','1200');await page.waitForTimeout(900);assert.match(await p.textContent(),/calorieën zijn hoog/);
  await page.click('#fsave');await page.waitForTimeout(300);
  assert.equal((await producten())[0].k,300);
});

test('geen onterechte meldingen bij gewone producten',async()=>{
  const uit=await page.evaluate(()=>{
    const p=document.createElement('p');
    const kijk=(amt,kcal,pr,c,f)=>{const v={amt,kcal,p:pr,c,f};Voeding.meld(p,k=>({value:String(v[k])}));return p.textContent};
    return[kijk(100,900,0,0,100),kijk(100,622,21,9,52),kijk(100,52,0.3,12,0.2),kijk(100,110,23,0,1.5),kijk('',420,'','',''),kijk('','','','',''),kijk(330,0,0,0,0)];
  });
  assert.deepEqual(uit,['','','','','','','']);
});

test('ook een los onderdeel in een maaltijd krijgt de waarschuwing',async()=>{
  await page.evaluate(()=>{document.querySelector('#newmeal').click()});
  await page.click('#eadd');
  await page.fill('[data-ei="0.name"]','Rijst');await page.fill('[data-ei="0.amt"]','50');await page.fill('[data-ei="0.kcal"]','700');
  await page.locator('#elet0').waitFor();
  assert.equal(await page.textContent('#elet0'),'Dit is veel voor 50 g. Klopt het gewicht?');
});

const eten=()=>page.evaluate(async()=>(await (await claude.use('db')).collection('food').get()).docs.map(d=>d.data()));
const zet=(pad,o)=>page.evaluate(async([p,d])=>(await claude.use('db')).doc(p).set(d),[pad,o]);

test('maaltijd: gewicht maakt een product per 100 g, zonder gewicht niet, en opnieuw bewaren geeft geen dubbel',async()=>{
  await page.evaluate(()=>openMeal());
  await page.fill('#ename','Bowl');
  await page.click('#eadd');await page.fill('[data-ei="0.name"]','Kip');
  for(const [k,v] of Object.entries({amt:145,kcal:352,p:30,c:20,f:16}))await page.fill(`[data-ei="0.${k}"]`,String(v));
  await page.click('#eadd');await page.fill('[data-ei="1.name"]','Saus');await page.fill('[data-ei="1.kcal"]','80');
  await page.click('#esave');await page.waitForTimeout(400);
  let l=await producten();
  assert.equal(l.length,1);assert.equal(Math.round(l[0].k),243);assert.equal(l[0].s,145);
  await page.locator('[data-med]').first().click();
  assert.match(await page.textContent('#emac0'),/^352 kcal/);
  await page.fill('[data-ei="0.amt"]','100');assert.match(await page.textContent('#emac0'),/^243 kcal/);
  await page.click('#esave');await page.waitForTimeout(400);
  assert.equal((await producten()).length,1);
});

test('los invullen: product per 100 g, een product met dezelfde naam blijft gelijk',async()=>{
  await zet('products/a',{code:'',name:'SOEP',ml:false,k:33,p:1,c:1,f:1,s:0});
  for(const naam of['Soep','Stamppot']){await zoeken('');await page.click('#fzelf');await vul({fname:naam,fgr:300,fkcal:150,fp:5});await page.click('#fsave');await page.waitForTimeout(400)}
  const l=await producten(),z=n=>l.find(x=>x.name===n);
  assert.equal(l.length,2);assert.equal(z('SOEP').k,33);assert.deepEqual([z('Stamppot').k,z('Stamppot').s],[50,300]);
  await zoeken('stamppot');await page.locator('[data-vpick="0"]').click();assert.equal(await page.inputValue('#vamt'),'300');
});

test('product aanpassen: gelogd eten blijft gelijk, terug wijzigt niets, verwijderen vraagt eerst',async()=>{
  await zet('products/b',{code:'8712345678906',name:'Reep',ml:false,k:400,p:10,c:60,f:13,s:40,vz:5});
  await zoeken('reep');await page.locator('[data-vpick="0"]').click();await page.click('#fsave');await page.waitForTimeout(400);
  const was=await eten();
  await zoeken('8712345678906');await page.click('#vedit');
  await page.click('[data-vper="portie"]');await page.click('#vselx');
  assert.equal((await producten())[0].k,400);
  await page.click('#vedit');assert.equal(await page.getAttribute('[data-vper="100"]','aria-pressed'),'true');
  await vul({vnk:410,vnp:'15,5'});await page.click('#vnok');await page.waitForTimeout(400);
  const l=await producten();
  assert.equal(l.length,1);assert.deepEqual([l[0].k,l[0].p,l[0].s,l[0].vz,l[0].code],[410,15.5,40,5,'8712345678906']);
  assert.deepEqual(await eten(),was);
  await page.click('#vedit');await page.click('#vndel');assert.equal(await page.textContent('#vndel'),'Zeker weten?');
  await page.click('#vndel');await page.waitForTimeout(400);assert.equal((await producten()).length,0);
});

test('geen horizontale overloop op een smal scherm',async()=>{
  for(const width of[390,320]){
    await page.setViewportSize({width,height:844});
    await nieuw('Pasta');await page.click('[data-vper="portie"]');await vul({vns:100,vnk:744,vnp:36,vnc:90,vnf:25});await melding(page).waitFor();
    assert.equal(await page.evaluate(()=>{const f=document.querySelector('#ff');return f.scrollWidth<=f.clientWidth}),true);
  }
});
