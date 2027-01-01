// Test de receptentab in de echte app met verzonnen recepten.
// Draaien: node test/recepten.cjs [map voor schermafbeeldingen]. Nodig: Playwright met Chromium.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),shots=process.argv[2];
const soort={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.csv':'text/csv','.webmanifest':'application/json'};
const BESTAND={app:'eten-training',versie:1,data:{recepten:{
  a:{naam:'Pasta met linzen',porties:4,tijd:25,kcal:520,p:28.5,c:70,f:12,ingredienten:['300 g pasta','200 g linzen','1 blik tomaten'],stappen:['Kook de pasta.','Verwarm de linzen met de tomaten.'],bron:'Voorbeeldboek',extra:'blijft',ondertitel:'met tomaat',categorie:['Avondeten','Lunch'],wachttijd:8,prijs:1.14,kj:2180,zout:0.19,verzadigd:4.9,suikers:28.8,vezels:7.7,allergenen:['gluten'],kanBevatten:['noten']},
  b:{naam:'Crème <b>soep</b>',ingredienten:['1 bloemkool']}}}};
const LEEG={ondertitel:'',categorie:[],allergenen:null,kanBevatten:null,wachttijd:null};
// Ruim 200 verzonnen recepten.
const C=['Avondeten','Ontbijt','Lunch','Snacks','Borrel','Dessert'];
const VEEL={app:'eten-training',versie:1,data:{recepten:Object.fromEntries([...Array(230)].map((_,i)=>['v'+i,{naam:'Gerecht '+String(i).padStart(3,'0'),ondertitel:'met proefgroente',porties:2,tijd:10+i%40,wachttijd:i%3?0:5,prijs:1+i%5,kcal:300+i,p:i%50,c:i%80,f:10,categorie:[C[i%6]],allergenen:i%10?[i%2?'melk':'ei']:null,kanBevatten:i%4?[]:['noten','melk'],ingredienten:['80 g rijst','½ tl zout'],stappen:['Kook.']}]))}};
let n=0;
(async()=>{
  const srv=http.createServer((q,r)=>{
    let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';
    fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':soort[path.extname(f)]||'application/octet-stream'});r.end(e?'':b)});
  });
  await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
  const url='http://127.0.0.1:'+srv.address().port+'/',browser=await chromium.launch();
  async function open({breed=390,donker=false,vol=true,bestand=BESTAND}={}){
    const c=await browser.newContext({viewport:{width:breed,height:844},deviceScaleFactor:2,colorScheme:donker?'dark':'light'});
    const p=await c.newPage();p.fouten=[];p.on('pageerror',e=>p.fouten.push(e.message));
    await p.clock.setFixedTime(new Date('2026-12-29T12:00:00'));
    await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());
    await p.goto(url);
    if(vol)await p.locator('#bfile').setInputFiles({name:'r.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bestand))});
    await p.locator('#tab-recepten').click();
    if(vol)await p.locator('#rclijst .rck').nth(1).waitFor();
    return{p,c,namen:()=>p.locator('#rclijst .rcgrid .rck b').allInnerTexts(),docs:k=>p.evaluate(async k=>(await(await claude.use('db')).collection(k).get()).docs.map(d=>d.data()),k)};
  }
  const test=async(naam,o,fn)=>{const s=await open(o);await fn(s);assert.deepEqual(s.p.fouten,[]);await s.c.close();n++;console.log('ok',naam)};
  const foto=(s,naam)=>shots&&s.p.screenshot({path:path.join(shots,naam+'.png')});

  await test('knop staat tussen Eten en Training',{},async({p})=>{
    assert.deepEqual(await p.locator('.tabs button').allInnerTexts(),['Eten','Recepten','Training','Dashboard','Gewicht']);
    const aan=()=>p.locator('.tabs [aria-selected=true]').allInnerTexts();assert.deepEqual(await aan(),['Recepten']);
    assert.equal(await p.locator('#rcterug').isVisible(),false);await p.fill('#rcq','pasta');assert.ok(await p.locator('#rcterug').isVisible());
    await p.click('#tab-recepten');assert.equal(await p.locator('#rcterug').isVisible(),false);assert.equal(await p.inputValue('#rcq'),'');
    await p.click('#tab-eten');assert.deepEqual(await aan(),['Eten']);assert.ok(await p.locator('#meals').isVisible());assert.equal(await p.locator('.top [aria-label=Recepten]').count(),0);
    await p.click('#tab-training');assert.equal(await p.locator('.rec').isVisible(),false);
    await p.goto(url+'#recepten');await p.reload();await p.locator('.rcgrid .rck').nth(1).waitFor();assert.deepEqual(await aan(),['Recepten']);
  });
  await test('lijst, zoeken en HTML in een naam',{},async s=>{
    assert.deepEqual(await s.namen(),['Crème <b>soep</b>','Pasta met linzen']);await foto(s,'lijst');
    await s.p.fill('#rcq','creme');assert.deepEqual(await s.namen(),['Crème <b>soep</b>']);
    await s.p.fill('#rcq','linzen');assert.deepEqual(await s.namen(),['Pasta met linzen']);
    await s.p.fill('#rcq','zzz');assert.match(await s.p.locator('#rclijst').innerText(),/Geen recept gevonden/);
  });
  await test('recept op de dag zetten',{},async s=>{
    await s.p.locator('.rcgrid .rck b',{hasText:'Pasta met linzen'}).click();await foto(s,'recept');
    await s.p.selectOption('#rcmom','diner');await s.p.fill('#rcpor','1,5');await s.p.click('#rcvok');
    await s.p.locator('#rcvm:not([hidden])').waitFor();
    const [{ts,...x}]=await s.docs('food');
    assert.deepEqual(x,{date:'2026-12-29',meal:'diner',name:'Pasta met linzen (1,5 porties)',kcal:780,p:42.8,c:105,f:18});
    await s.p.fill('#rcpor','0');await s.p.click('#rcvok');assert.equal((await s.docs('food')).length,1);
    await s.p.click('#rcv [data-close]');await s.p.click('#tab-eten');assert.match(await s.p.locator('#meals').innerText(),/Pasta met linzen/);
  });
  await test('ingrediënten naar Notities: delen, annuleren en kopiëren',{},async s=>{
    const {p}=s,t='Pasta met linzen (4 porties)\n\n300 g pasta\n200 g linzen\n1 blik tomaten';
    await p.evaluate(()=>{window.uit=[];window.fout=null;
      Object.defineProperty(navigator,'share',{configurable:true,value:async o=>{if(fout)throw new DOMException('x',fout);uit.push(['deel',o.text])}});
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async x=>{uit.push(['kopie',x])}}})});
    await p.locator('.rcgrid .rck b',{hasText:'Crème'}).click();await p.click('#rcv [data-close]');await p.locator('.rcgrid .rck b',{hasText:'Pasta met linzen'}).click();await foto(s,'notities');
    await p.click('#rcnot');assert.deepEqual(await p.evaluate(()=>uit),[['deel',t]]);
    await p.evaluate(()=>{fout='AbortError'});await p.click('#rcnot');assert.equal(await p.evaluate(()=>uit.length),1);
    await p.evaluate(()=>{fout='NotAllowedError'});await p.click('#rcnot');await p.locator('#rcvm:not([hidden])').waitFor();
    assert.deepEqual(await p.evaluate(()=>uit[1]),['kopie',t]);
  });
  await test('zonder calorieën kan het niet op de dag',{},async({p})=>{
    await p.locator('.rcgrid .rck b',{hasText:'Crème'}).click();assert.equal(await p.locator('#rcvok').isVisible(),false);assert.ok(await p.locator('#rcgeen').isVisible());
  });
  await test('nieuw, bewerken, herladen en verwijderen',{vol:false},async s=>{
    const {p}=s;assert.match(await p.locator('#rclijst').innerText(),/nog geen recepten/);
    await p.click('#rcnieuw');await p.click('#rcbok');assert.ok(await p.locator('#rcb').isVisible());
    await p.fill('#rcnaam','Omelet');await p.fill('#rcing','3 eieren\n\n melk ');await p.fill('#rckcal','veel');await p.click('#rcbok');
    assert.equal(await p.locator('#rcbm').innerText(),'Calorieën is geen getal.');await foto(s,'nieuw');
    await p.fill('#rckcal','310,5');await p.click('#rcbok');await p.locator('#rcv').waitFor();
    assert.deepEqual((await s.docs('recepten')).map(({ts,...x})=>x),[{naam:'Omelet',ingredienten:['3 eieren','melk'],stappen:[],bron:'',porties:null,tijd:null,kcal:310.5,p:null,c:null,f:null,...LEEG}]);
    await p.click('#rcbew');await p.fill('#rcnaam','Omelet met kaas');await p.click('#rcbok');await p.locator('#rcv').waitFor();
    await p.reload();await p.locator('#rclijst .rck').first().waitFor();assert.deepEqual(await s.namen(),['Omelet met kaas']);
    await p.locator('.rcgrid .rck b',{hasText:'Omelet'}).click();await p.click('#rcbew');await p.click('#rcdel');await p.click('#rcdel');
    await p.locator('#ov').waitFor({state:'hidden'});assert.deepEqual(await s.docs('recepten'),[]);
  });
  await test('heel recept plakken',{vol:false},async s=>{
    const {p}=s;await p.click('#rcnieuw');await p.click('#rcplak');
    await p.fill('#rcplakt','Kip met rijst\n4 personen · 30 minuten\n450 kcal, 35 g eiwit, koolhydraten: 50 g, vet 9,5 g\n\nIngrediënten:\n- 400 g kipfilet\n• 300 g rijst\n1 vetvrije bouillon\n\nBereiding\n1. Kook de rijst 10 minuten.\n2) Bak de kip.');
    await p.click('#rcplakok');await foto(s,'plakken');await p.click('#rcbok');await p.locator('#rcv').waitFor();
    assert.deepEqual((await s.docs('recepten')).map(({ts,...x})=>x),[{naam:'Kip met rijst',porties:4,tijd:30,kcal:450,p:35,c:50,f:9.5,ingredienten:['400 g kipfilet','300 g rijst','1 vetvrije bouillon'],stappen:['Kook de rijst 10 minuten.','Bak de kip.'],bron:'',...LEEG}]);
    await p.click('#rcv [data-close]');await p.click('#rcnieuw');await p.click('#rcplak');await p.fill('#rcplakt','Alleen een naam');await p.click('#rcplakok');
    assert.match(await p.locator('#rcbm').innerText(),/Niet alles is herkend/);
  });
  await test('porties omrekenen en afvinken wat je hebt',{bestand:{...BESTAND,data:{recepten:{x:{naam:'Proef',porties:2,kcal:100,stappen:['Prak 2 bananen.'],ingredienten:['2 stuks banaan','80 g havermout','½ tl kaneel','1/2 el honing','1.000 ml water','2-3 tomaten','1½ ui','zout','7up','1 blik (400 g) bonen']},y:{naam:'Ander'}}}}},async({p})=>{
    const l=()=>p.locator('.rcing span').allInnerTexts();
    await p.locator('.rck b',{hasText:'Proef'}).click();assert.equal((await l())[4],'1.000 ml water');
    await p.click('#rcplus');assert.deepEqual(await l(),['3 stuks banaan','120 g havermout','¾ tl kaneel','¾ el honing','1500 ml water','3-4½ tomaten','2¼ ui','zout','7up','1½ blik (400 g) bonen']);
    await p.click('#rct-s');assert.match(await p.locator('#rcp-s').innerText(),/voor 2 porties/);await p.click('#rct-b');
    await p.click('#rcmin');await p.click('#rcmin');assert.equal((await l())[2],'¼ tl kaneel');assert.ok(await p.locator('#rcmin').isDisabled());
    await p.evaluate(()=>{Object.defineProperty(navigator,'share',{configurable:true,value:async o=>{window.uit=o.text}})});
    for(const i of [1,2,3,4,5,6,7,8,9])await p.locator('.rcing input').nth(i).check();
    await p.click('#rcnot');assert.equal(await p.evaluate(()=>uit),'Proef (1 portie)\n\n1 stuks banaan');
  });
  await test('voedingswaarde en tijd, zonder prijs en extra waarden uit het bestand',{},async s=>{
    await s.p.locator('.rcgrid .rck b',{hasText:'Pasta met linzen'}).click();assert.match((await s.p.locator('#rcinfo').innerText()).replace(/\s+/g,' '),/^25\+8 min koken \+ wachten 520 kcal per portie$/);
    await s.p.click('#rct-w');const t=await s.p.locator('#rcp-w').innerText();assert.match(t,/2180 kJ \/ 520 kcal/);assert.match(t,/Bevat: gluten\s+Kan bevatten: noten/);assert.doesNotMatch(t,/zout|suiker|vezels|verzadigd/i);await foto(s,'voeding');
    await s.p.click('#rcbew');await s.p.click('#rcmeer summary');assert.doesNotMatch(await s.p.locator('#rcb').innerText(),/prijs|€|zout|suiker|vezels|verzadigd/i);
    await s.p.click('#rcbok');await s.p.locator('#rcv').waitFor();const o=(await s.docs('recepten')).find(x=>x.extra);assert.equal(o.prijs,1.14);assert.equal(o.zout,.19);
  });
  await test('230 recepten: overzicht, categorie, filters en zoeken',{bestand:VEEL},async s=>{
    const {p}=s,tel=()=>p.locator('#rcaantal').innerText();await foto(s,'overzicht');
    assert.equal(await p.locator('.rcgrid .rck').count(),230);
    await p.click('.rctg:has-text("Lunch")');const V=Object.values(VEEL.data.recepten),n=f=>V.filter(f).length+' recepten';
    assert.equal(await tel(),n(x=>x.categorie[0]==='Lunch'));
    await p.selectOption('[data-rcf=a]','melk');assert.equal((await tel()).split('. ')[0],n(x=>x.categorie[0]==='Lunch'&&x.allergenen&&!x.allergenen.includes('melk')&&!x.kanBevatten.includes('melk')));
    await p.selectOption('[data-rcf=p]','30');await foto(s,'filters');await p.click('[data-rcc=""]');
    assert.equal((await tel()).split('. ')[0],n(x=>x.p>=30&&x.allergenen&&!x.allergenen.includes('melk')&&!x.kanBevatten.includes('melk')));
    await p.click('[data-rcw]');assert.equal(await tel(),'230 recepten');
    await p.selectOption('[data-rcf=t]','20');assert.equal(await tel(),n(x=>x.tijd+x.wachttijd<=20));await p.click('[data-rcw]');
    assert.doesNotMatch(await p.locator('.rec').innerText(),/€|prijs/i);
    await p.fill('#rcq','gerecht 017');assert.equal(await tel(),'1 recept');
    await p.click('#rcterug');assert.ok(await p.locator('.rctgs').isVisible());await p.click('[data-rcn=snel]');assert.equal(await tel(),n(x=>x.tijd+x.wachttijd<=20));
    await p.click('#rcterug');await p.click('#tab-eten');assert.ok(await p.locator('#meals').isVisible());
  });
  await test('eigen kopjes voor Twisted Chef en Upfront',{bestand:{...VEEL,data:{recepten:Object.fromEntries(Object.entries(VEEL.data.recepten).map(([k,x],i)=>[k,{...x,bron:i<12?'https://twisted-chef.com/blogs/recipes/proef-'+i:i<40?'Upfront Stadsmarkt':i<50?'Eigen recept':undefined}]))}}},async s=>{
    const {p}=s,tel=()=>p.locator('#rcaantal').innerText();await foto(s,'kopjes');
    const k=await p.locator('.rckop h3').allInnerTexts();assert.ok(k.includes('Twisted Chef')&&k.includes('Upfront'));
    await p.click('[data-rcn="Twisted Chef"]');assert.equal(await tel(),'12 recepten');await foto(s,'twisted-chef');
    await p.click('[data-rcc="Upfront"]');assert.equal(await tel(),'28 recepten');
    // Ze blijven ook gewoon onder hun eigen categorie staan.
    await p.click('[data-rcc="Lunch"]');assert.equal(await tel(),Object.values(VEEL.data.recepten).filter(x=>x.categorie[0]==='Lunch').length+' recepten');assert.ok(await p.locator('.rcgrid .rck b',{hasText:'Gerecht 002'}).isVisible());
    await p.click('[data-rcc=""]');assert.equal(await tel(),'230 recepten');
  });
  await test('geen kopje zonder recepten van die bron',{},async({p})=>{
    assert.doesNotMatch(await p.locator('.rec').innerText(),/Twisted Chef|Upfront/);
  });
  await test('bewaren blijft staan na opnieuw inlezen',{},async s=>{
    const {p}=s;await p.locator('.rcgrid [data-rcs=a]').click();await p.locator('.rcrij').first().waitFor();
    await p.locator('#bfile').setInputFiles({name:'r.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...BESTAND,data:{recepten:{a:{...BESTAND.data.recepten.a,naam:'Nieuwe naam'}}}}))});
    await p.locator('.rcgrid >> text=Nieuwe naam').waitFor();
    assert.equal((await s.docs('recepten')).find(x=>x.extra).bewaard,true);assert.equal((await s.docs('recepten')).some(x=>'zoek' in x),false);
    await p.locator('.rcgrid >> text=Nieuwe naam').click();await p.click('#rcster');await p.waitForFunction(()=>document.getElementById('rcster').getAttribute('aria-pressed')==='false');
  });
  await test('bewerken bewaart onbekende velden',{},async s=>{
    await s.p.locator('.rcgrid .rck b',{hasText:'Pasta met linzen'}).click();await s.p.click('#rcbew');await s.p.click('#rcbok');await s.p.locator('#rcv').waitFor();
    const x=(await s.docs('recepten')).find(y=>y.extra);assert.equal(x.extra,'blijft');assert.equal(x.p,28.5);
  });
  for(const breed of [320,360,390,1000])await test('past op '+breed+' px',{breed,donker:breed===390},async s=>{
    const past=()=>s.p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.sheet:not([hidden])')].every(e=>e.scrollWidth<=e.clientWidth));
    assert.ok(await past());await s.p.locator('.rcgrid .rck b',{hasText:'Pasta met linzen'}).click();assert.ok(await past());assert.ok(await s.p.locator('.rctabs').evaluate(e=>e.lastElementChild.getBoundingClientRect().right<=e.getBoundingClientRect().right+1&&[...e.children].every(b=>b.scrollWidth<=b.clientWidth)));await foto(s,'recept'+breed);
    await s.p.click('#rcbew');assert.ok(await past());await foto(s,'bewerk'+breed);
    await s.p.click('#rcbx');await s.p.click('#rcv [data-close]');assert.ok(await s.p.locator('.tabs button').evaluateAll(l=>l.every(b=>b.scrollWidth<=b.clientWidth)));await foto(s,'balk'+breed);await s.p.click('#tab-eten');assert.ok(await past());await foto(s,'eten'+breed);
  });
  await browser.close();srv.close();console.log(n+' tests geslaagd');
})().catch(e=>{console.error(e);process.exit(1)});
