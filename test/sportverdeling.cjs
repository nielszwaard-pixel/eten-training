// Test de periodekeuze bij Uren per sport, in de echte app met verzonnen trainingen.
// Draaien: node test/sportverdeling.cjs [map voor schermafbeeldingen]. Nodig: Playwright met Chromium.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),shots=process.argv[2];
const soort={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.csv':'text/csv','.webmanifest':'application/json'};
const act=(d,type,uur)=>[d+' 09:00',type,type,uur*3600,0,0,130,160,300,40,null,null,null,null,null];
const ACT=[
  act('2026-12-20','Run',3),act('2026-10-01','WeightTraining',2),   // 1 okt: eerste dag van de 90
  act('2026-09-30','Hike',1),act('2026-09-23','Hike',5),act('2026-09-07','Hike',6), // net buiten de 90 dagen
  act('2026-01-01','Swim',1),                                      // eerste dag van dit jaar
  act('2025-12-31','Ride',4),act('2025-12-30','Ride',2),            // 30 dec: eerste dag van de 365
  act('2025-12-29','Rowing',9)];                                   // net te oud
let n=0;
(async()=>{
  const srv=http.createServer((q,r)=>{
    let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';
    fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':soort[path.extname(f)]||'application/octet-stream'});r.end(e?'':b)});
  });
  await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
  const url='http://127.0.0.1:'+srv.address().port+'/#dashboard/workouts',browser=await chromium.launch();
  async function open({nu='2026-12-29',acts=ACT,breed=390,donker=false}={}){
    const c=await browser.newContext({viewport:{width:breed,height:844},deviceScaleFactor:2,colorScheme:donker?'dark':'light'});
    const p=await c.newPage();p.fouten=[];p.on('pageerror',e=>p.fouten.push(e.message));
    await p.clock.setFixedTime(new Date(nu+'T12:00:00'));
    await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());
    await p.addInitScript(a=>{if(top===window&&!localStorage.getItem('dashboard-garmin'))localStorage.setItem('dashboard-garmin',JSON.stringify({garmin:true,act:a,wel:[],delen:{},op:Date.now(),vol:Date.now(),van:'2024-01-01'}))},acts);
    await p.goto(url);
    const f=p.frameLocator('#dframe');await f.locator('#sportper').waitFor();
    return{p,f,c,lees:async()=>({
      knop:await f.locator('#sportper [aria-pressed=true]').allInnerTexts(),
      som:await f.locator('#sportsom').innerText(),
      rijen:Object.fromEntries(await f.locator('#c-sport .row').evaluateAll(l=>l.map(x=>[x.querySelector('.l').textContent,x.querySelector('.v').textContent]))),
      kort:await f.locator('#sportkort').isVisible()?await f.locator('#sportkort').innerText():''}),
      kies:t=>f.locator('#sportper button',{hasText:t}).click()};
  }
  const test=async(naam,o,fn)=>{const s=await open(o);await fn(s);assert.deepEqual(s.p.fouten,[]);await s.c.close();n++;console.log('ok',naam)};
  const foto=(s,naam)=>shots&&s.f.locator('.card',{has:s.f.locator('#sportper')}).screenshot({path:path.join(shots,naam+'.png')});

  await test('90 dagen is de standaard',{},async s=>{
    assert.deepEqual(await s.lees(),{knop:['90 dagen'],som:'Sinds 1 okt · 5,0 uur',rijen:{Hardlopen:'3,0 u',Kracht:'2,0 u'},kort:''});await foto(s,'90');
  });
  await test('dit jaar begint op 1 januari',{},async s=>{
    await s.kies('Dit jaar');
    assert.deepEqual(await s.lees(),{knop:['Dit jaar'],som:'Sinds 1 jan · 18,0 uur',rijen:{Hiken:'12,0 u',Hardlopen:'3,0 u',Kracht:'2,0 u',Zwemmen:'1,0 u'},kort:''});await foto(s,'jaar');
  });
  await test('12 maanden telt 365 dagen, gelijk aan het scherm Jaar',{},async s=>{
    await s.kies('12 mnd');const l=await s.lees();
    assert.deepEqual(l,{knop:['12 mnd'],som:'Sinds 30 dec 2025 · 24,0 uur',rijen:{Hiken:'12,0 u',Fietsen:'6,0 u',Hardlopen:'3,0 u',Kracht:'2,0 u',Zwemmen:'1,0 u'},kort:''});await foto(s,'12mnd');
    await s.f.locator('#nav-year').click();
    assert.deepEqual(Object.fromEntries(await s.f.locator('#c-sp .row').evaluateAll(l=>l.map(x=>[x.querySelector('.l').textContent,x.querySelector('.v').textContent]))),l.rijen);
  });
  await test('jaarwisseling: leeg jaar geeft uitleg, 90 dagen loopt door',{nu:'2027-01-02'},async s=>{
    assert.equal((await s.lees()).som,'Sinds 5 okt 2026 · 3,0 uur');
    await s.kies('Dit jaar');const l=await s.lees();
    assert.equal(l.som,'Sinds 1 jan · 0,0 uur');assert.deepEqual(l.rijen,{});
    assert.equal(await s.f.locator('#c-sport').innerText(),'Nog geen trainingen in deze periode.');
  });
  await test('te weinig geschiedenis wordt gemeld',{acts:ACT.slice(0,4)},async s=>{
    assert.equal((await s.lees()).kort,'');
    await s.kies('12 mnd');assert.equal((await s.lees()).kort,'Je eerste training in de app is van 23 sep.');
  });
  await test('de keuze blijft staan na opnieuw openen',{},async s=>{
    await s.kies('Dit jaar');await s.p.waitForFunction(()=>/sportperiode/.test(localStorage.getItem('dashboard-opslag')));
    await s.p.reload();await s.f.locator('#sportper').waitFor();assert.deepEqual((await s.lees()).knop,['Dit jaar']);
  });
  await test('zonder trainingen geen fout',{acts:[]},async s=>{assert.equal((await s.lees()).kort,'')});
  for(const breed of [320,390,1000,1440])await test('knoppen passen op '+breed+' px',{breed,donker:breed===390},async s=>{
    await s.kies('12 mnd');
    assert.ok(await s.f.locator('#sportper button').evaluateAll(l=>l.every(b=>b.scrollWidth<=b.clientWidth&&b.offsetHeight>=44)));
    assert.ok(await s.f.locator('html').evaluate(h=>h.scrollWidth<=h.clientWidth));
    if(shots)await s.p.screenshot({path:path.join(shots,'breed'+breed+'.png')});await foto(s,'kaart'+breed);
  });
  await browser.close();srv.close();console.log(n+' tests geslaagd');
})().catch(e=>{console.error(e);process.exit(1)});
