// Zoeken naar een ingrediënt met het toetsenbord open: het zoekveld blijft staan en alles past in het zichtbare deel. Voor beide apps.
// Het toetsenbord van iOS is nagebootst: visualViewport wordt kleiner en schuift eventueel omlaag, de pagina zelf niet.
// Draaien: node test/toetsenbord.cjs [map voor schermafbeeldingen]. Nodig: Playwright met Chromium.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),shots=process.argv[2];
const soort={'.html':'text/html','.js':'text/javascript','.css':'text/css','.csv':'text/csv'};
let n=0;const ok=(naam,a,b=true)=>{assert.deepEqual(a,b,naam);n++;console.log('ok',naam)};
(async()=>{
  const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';
    fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':soort[path.extname(f)]||'application/octet-stream'});r.end(e?'':b)})});
  await new Promise(k=>srv.listen(0,'127.0.0.1',k));
  const browser=await chromium.launch(),fouten=[],H=874;
  for(const app of['','eten/']){
    const naam=t=>(app||'hoofdapp')+': '+t;
    const c=await browser.newContext({viewport:{width:402,height:H},deviceScaleFactor:2,serviceWorkers:'block'});
    await c.addInitScript(()=>{let k=0,t=0;const v=window.visualViewport;
      Object.defineProperty(v,'height',{get:()=>innerHeight-k});Object.defineProperty(v,'offsetTop',{get:()=>t});
      window.toetsen=(a,b=0)=>{k=a;t=b;v.dispatchEvent(new Event('resize'));v.dispatchEvent(new Event('scroll'))}});
    const p=await c.newPage();p.on('pageerror',e=>fouten.push(e.message));
    await p.goto('http://127.0.0.1:'+srv.address().port+'/'+app);
    const vak=s=>p.$eval(s,e=>{const r=e.getBoundingClientRect();return{b:Math.round(r.top),o:Math.round(r.bottom)}});
    await p.click('[data-m=lunch]');await p.click('[data-am=ing]');await p.waitForFunction(()=>document.activeElement.id==='vq');
    const leeg=await vak('#vq');
    ok(naam('zoekveld staat hoog genoeg voor het toetsenbord'),leeg.o<H-370);
    await p.evaluate(()=>toetsen(370));
    ok(naam('toetsenbord open verschuift het zoekveld niet'),await vak('#vq'),leeg);
    await p.type('#vq','rijst');await p.waitForSelector('#vres li:nth-child(8)');
    ok(naam('resultaten verschuiven het zoekveld niet'),await vak('#vq'),leeg);
    const lijst=await vak('#vres'),knop=await vak('#fann'),link=await vak('#fzelf');
    ok(naam('lijst en knoppen boven het toetsenbord'),knop.b>0&&knop.o<=leeg.b&&lijst.o<=link.b&&link.o<=H-370);
    ok(naam('lijst is groot genoeg en scrolt zelf'),await p.$eval('#vres',e=>e.clientHeight>=150&&e.scrollHeight>e.clientHeight));
    if(shots)await p.screenshot({path:path.join(shots,(app?'eten':'hoofd')+'-zoeken.png'),clip:{x:0,y:0,width:402,height:H-370}});
    // iOS schuift het beeld soms toch op. Dan schuift het venster mee.
    await p.evaluate(()=>toetsen(370,200));
    const s=await vak('#ff');
    ok(naam('venster volgt een verschoven beeld'),s.b>=200&&s.o===H-170);
    await p.evaluate(()=>toetsen(0,24));
    ok(naam('toetsenbord dicht: weer over het hele scherm'),[(await vak('#ff')).o,await vak('#vq')],[H,leeg]);
    await p.click('#vres button');
    await p.waitForSelector('#vamt');await p.focus('#vamt');await p.evaluate(()=>toetsen(370));
    const a=await vak('#vamt'),f=await vak('#fsave');
    ok(naam('hoeveelheid en opslaan zichtbaar'),a.b>=0&&a.o<=f.b&&f.o<=H-370);
    await p.evaluate(()=>toetsen(0));await p.click('#fsave');await p.waitForSelector('#ov',{state:'hidden'});
    // Zelf invullen: ook het onderste veld blijft in beeld.
    await p.click('[data-m=lunch]');await p.click('[data-am=ing]');await p.click('#fzelf');await p.focus('#ffat');await p.evaluate(()=>toetsen(370));
    const v=await vak('#ffat'),b=await vak('#fsave');
    ok(naam('zelf invullen: onderste veld zichtbaar'),v.b>=0&&v.o<=b.b&&b.o<=H-370);
    await c.close();
  }
  ok('geen fouten op de pagina',fouten,[]);
  await browser.close();srv.close();console.log(n+' controles goed');
})().catch(e=>{console.error(e);process.exit(1)});
