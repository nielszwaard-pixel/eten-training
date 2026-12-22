// Rekenwerk voor de tab Training: het gewichtsvoorstel per oefening, benen en hardlopen in dezelfde week, en rustiger aan bij weinig herstel.
// Hier staat alleen rekenwerk, geen scherm en geen gegevens. Zo is het los te testen (test-voorstel.cjs).
(root=>{
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
const low=s=>String(s??'').trim().toLowerCase();
const r1=v=>Math.round(v*10)/10;
const nl=v=>String(r1(v)).replace('.',',');
const dagen=(a,b)=>Math.round((Date.parse(b+'T12:00Z')-Date.parse(a+'T12:00Z'))/864e5);
const plus=(d,n)=>new Date(Date.parse(d+'T12:00Z')+n*864e5).toISOString().slice(0,10);
const maandag=d=>plus(d,-((new Date(d+'T12:00Z').getUTCDay()+6)%7));

// 8-12 wordt [8,12] en 10 wordt [10,10]. Zonder doel geldt 8-12.
function bereik(v){
  const m=/^\s*(\d+)\s*[-–]\s*(\d+)\s*$/.exec(String(v??''));if(m)return[Math.min(+m[1],+m[2]),Math.max(+m[1],+m[2])];
  const n=Math.round(num(v));return n?[n,n]:[8,12];
}
const BEEN=['benen','quadriceps','hamstrings','billen','bilspieren','kuiten'];
const isBeen=muscle=>BEEN.includes(low(String(muscle??'').split(',')[0]));
// Bij een ondersteunde machine is minder kg juist zwaarder.
const isHulp=name=>/\bassist/i.test(name)||/ondersteund/i.test(name);

// Het stapje omhoog: 2 kg bij dumbbells, 2,5 kg bij de rest, 5 kg bij zware beenoefeningen.
// Kabels en machines hebben eigen stappen. Die zijn af te lezen aan de gewichten die je eerder gebruikte.
function stap(e,kg,gebruikt){
  const eq=low(e.equip),bar=eq==='barbell',db=eq==='dumbbell',basis=db?2:isBeen(e.muscle)&&5<=kg*.075?5:2.5;
  if(bar)return basis;
  const l=[...new Set(gebruikt.filter(x=>x>0))].sort((a,b)=>a-b);
  const d=l.slice(1).map((x,i)=>r1(x-l[i])).filter(x=>x>=1).sort((a,b)=>a-b)[0];
  return d&&d<=Math.max(2.5,kg*.1)?db?Math.min(d,2):d:basis;
}
// Volgende gewicht. Gebruikte je eerder een gewicht dat er net boven ligt, dan is dat het.
function hoger(e,kg,gebruikt){
  const s=stap(e,kg,gebruikt),k=gebruikt.filter(x=>x>kg+.4&&x<=kg+s*1.3).sort((a,b)=>a-b)[0];
  return k||r1(kg+s);
}
const lager=(e,kg,deel)=>{const s=low(e.equip)==='dumbbell'?2:2.5;return kg<=s?kg:Math.max(s,Math.floor(kg*deel/s+1e-6)*s)};

const kort=sets=>{
  const g=[];
  for(const s of sets){const l=g[g.length-1];if(l&&l.kg===s.kg)l.reps.push(s.reps);else g.push({kg:s.kg,reps:[s.reps]})}
  return g.map(x=>{const zelfde=x.reps.every(v=>v===x.reps[0]);return(zelfde&&x.reps.length>1?x.reps.length+'× ':'')+(x.kg?nl(x.kg)+' kg × ':'')+(zelfde?x.reps[0]:x.reps.join(', '))+(x.kg?'':' herhalingen')}).join(' · ');
};

// Lichtere sets vóór je zwaarste set zijn opwarming. Geeft per set of hij als opwarming telt.
function opwarm(sets,name){
  const kg=sets.map(s=>num(s.kg)),top=Math.max(0,...kg),eerste=kg.indexOf(top);
  return kg.map((k,i)=>!isHulp(name)&&i<eerste&&k<top*.85);
}

// Voorstel voor één oefening, volgens dubbele progressie: eerst meer herhalingen binnen het bereik, daarna meer kg.
// e: {name,muscle,equip,sets:[{pr}]} met in pr het doel uit het schema.
// keren: eerdere keren, nieuwste eerst: [{date,training,sets:[{reps,kg}]}]. o: {vandaag,training,rustig}.
function voorstel(e,keren,o){
  const n=e.sets.length,ber=e.sets.map(s=>bereik(s.pr||s.reps));
  if(!n)return null;
  const alle=keren.map(k=>({...k,sets:k.sets.map(s=>({reps:num(s.reps),kg:num(s.kg)})).filter(s=>s.reps>0)})).filter(k=>k.sets.length);
  const metKg=alle.some(k=>k.sets.some(s=>s.kg>0));
  if(!metKg&&low(e.equip)!=='lichaamsgewicht')return null;
  // Zonder kg gelogd terwijl je anders wel kg invult: daar valt niets uit af te leiden.
  const bruik=metKg?alle.filter(k=>k.sets.some(s=>s.kg>0)):alle;
  if(!bruik.length)return null;
  const zelfde=bruik.filter(k=>o.training&&low(k.training)===low(o.training)),lijst=zelfde.length?zelfde:bruik,v=lijst[0];
  const gebruikt=bruik.flatMap(k=>k.sets.map(s=>s.kg)),hulp=isHulp(e.name);
  // Opwarmsets blijven gelijk en tellen niet mee.
  const top=Math.max(...v.sets.map(s=>s.kg)),eerste=v.sets.findIndex(s=>s.kg===top);
  const isWarm=opwarm(v.sets,e.name),warm=i=>isWarm[i];
  const werk=v.sets.map((s,i)=>i).filter(i=>!warm(i)),laatste=v.sets[v.sets.length-1];
  const vorig=i=>v.sets[i]||laatste,maak=f=>e.sets.map((_,i)=>i<v.sets.length&&warm(i)?{...v.sets[i]}:f(vorig(i),ber[i],i));
  const uit=(soort,sets,tekst)=>({soort,sets,kort:kort(sets),tekst});
  const weg=dagen(v.date,o.vandaag);

  if(o.rustig)return uit('zelfde',maak(s=>({...s})),'Je herstel is laag. Herhaal vandaag je vorige keer, zonder verhoging.');
  if(weg>=14&&top&&!hulp)return uit('minder',maak((s,[lo])=>({kg:s.kg?lager(e,s.kg,.9):0,reps:lo})),'Je deed deze oefening '+Math.floor(weg/7)+' weken niet. Begin iets lichter.');
  // Een ander bereik dan de vorige keer, zoals van 8-12 naar 4-6, of alleen bekend uit een andere training: reken het gewicht om (Epley), met 2 herhalingen speling.
  const w0=v.sets[werk[0]],b0=ber[Math.min(werk[0],n-1)];
  const veel=w0.reps>b0[1]+3;
  if(top&&!hulp&&(veel||(!zelfde.length&&w0.reps<b0[0]-1))){
    const reken=max=>lager(e,max/(1+(b0[1]+2)/30),1),een=x=>x.kg*(1+x.reps/30),beste=Math.max(...werk.map(i=>een(v.sets[i])));
    // Zelfde training: per set omrekenen, zodat lichtere sets lichter blijven. Anders telt je beste set.
    const sets=zelfde.length?maak((x,[lo])=>({kg:x.kg?Math.max(reken(een(x)),hoger(e,x.kg,gebruikt)):0,reps:lo})):e.sets.map((_,i)=>({kg:veel?Math.max(reken(beste),hoger(e,top,gebruikt)):reken(beste),reps:ber[i][0]}));
    return uit('schat',sets,'Geschat uit '+nl(top)+' kg × '+v.sets[eerste].reps+', want je doel is nu '+(b0[0]===b0[1]?b0[0]:b0[0]+'-'+b0[1])+' herhalingen.');
  }
  const doel=i=>ber[Math.min(i,n-1)],genoeg=v.sets.length>=Math.min(n,Math.max(2,n-1));
  if(genoeg&&werk.every(i=>v.sets[i].reps>=doel(i)[1])){
    if(!top)return uit('reps',maak(s=>({kg:0,reps:s.reps+1})),'Je haalde alle sets. Probeer er 1 herhaling bij, of gebruik extra gewicht.');
    if(hulp){
      const s=stap(e,top,gebruikt),sets=maak((x,[lo])=>({kg:Math.max(0,r1(x.kg-s)),reps:lo}));
      return uit('meer',sets,'Je haalde alle sets. Tijd voor minder ondersteuning.');
    }
    const sets=maak((s,[lo])=>({kg:s.kg?hoger(e,s.kg,gebruikt):0,reps:lo})),nieuw=Math.max(...sets.map(s=>s.kg));
    return uit('meer',sets,'Je haalde alle sets. Tijd voor '+nl(nieuw-top)+' kg erbij.');
  }
  const onder=k=>{const t=Math.max(...k.sets.map(s=>s.kg));return k.sets.some((s,i)=>s.kg===t&&s.reps<doel(i)[0])};
  if(onder(v)){
    const w=lijst[1],t2=w&&Math.max(...w.sets.map(s=>s.kg));
    if(top&&!hulp&&w&&t2<=top&&t2>=top*.95&&onder(w))return uit('minder',maak((s,[lo])=>({kg:lager(e,s.kg,.9),reps:lo})),'Twee keer onder je doel. Ga iets terug en bouw weer op.');
    return uit('zelfde',maak((s,[lo,hi])=>({kg:s.kg,reps:Math.min(hi,Math.max(lo,s.reps))})),'Zelfde gewicht. Haal eerst in elke set je doel.');
  }
  return uit('reps',maak((s,[lo,hi])=>({kg:s.kg,reps:Math.max(lo,Math.min(hi,s.reps+1))})),'Zelfde gewicht, 1 herhaling meer. Haal je overal '+[...new Set(werk.map(i=>doel(i)[1]))].join(' of ')+', dan gaat het gewicht omhoog.');
}

// Is dit een beentraining? Dan is minstens de helft van de sets voor je benen.
function beenTraining(t,name){
  let been=0,al=0;for(const e of t?.exercises||[]){const n=(e.sets||[]).length;al+=n;if(isBeen(e.muscle))been+=n}
  return al?been*2>=al:/\b(been|benen|legs?)\b/i.test(name||'');
}
const zwaar=r=>/interval|tempo|lang|wedstrijd/i.test(r.kind||'')||num(r.km)>=15;
const loopNaam=r=>/wedstrijd/i.test(r.kind)?'wedstrijd':/interval/i.test(r.kind)?'interval':num(r.km)>=15||/lang/i.test(r.kind)?'lange duurloop':low(r.kind)||'loop';
// Benen op of vlak voor een zware loop. kracht: [{id,date,name,been}], runs: hardloopschema.
function botsing(p,runs){
  if(!p.been)return null;
  const op=runs.find(r=>r.date===p.date&&zwaar(r)),na=runs.find(r=>r.date===plus(p.date,1)&&zwaar(r));
  const r=na||op;return r?{run:r,wanneer:na?'de dag voor':'op de dag van',loop:loopNaam(r)}:null;
}
// De beste andere dag in dezelfde week, vanaf vandaag. Het liefst zonder andere krachttraining.
function betereDag(p,kracht,runs,vandaag){
  const ma=maandag(p.date),l=[];
  for(let i=0;i<7;i++){
    const d=plus(ma,i);if(d<vandaag||d===p.date||botsing({...p,date:d},runs))continue;
    const vol=kracht.some(k=>k.id!==p.id&&k.date===d),na=runs.some(r=>r.date===plus(d,-1)&&zwaar(r));
    l.push([(vol?4:0)+(na?2:0)+Math.abs(dagen(p.date,d))/10,d]);
  }
  return l.sort((a,b)=>a[0]-b[0])[0]?.[1]||null;
}
// Welke herstelscore telt: Garmins Training Readiness van vandaag, anders de eigen score uit het dashboard.
// Kwam Garmin gisteren of eergisteren nog binnen, dan wacht het advies tot 9 uur. Zo verandert het niet meteen weer.
function kiesHerstel(garmin,eigen,vandaag,uur){
  if(garmin?.date===vandaag&&num(garmin.score)>0)return garmin;
  if(garmin?.date&&dagen(garmin.date,vandaag)<=2&&uur<9)return null;
  const e=eigen();return e?.date===vandaag?{...e,eigen:true}:null;
}
// Garmin noemt een Training Readiness onder 50 laag en onder 25 slecht.
// De eigen score is strenger verdeeld: 50 is een gewone dag. Tussen 20 en 35 gaf Garmin op dezelfde dagen geen laag herstel, onder 20 de helft van de keren.
const niveau=(h,vandaag)=>!h||h.date!==vandaag||!(num(h.score)>0)?'':h.eigen?(h.score<20?'laag':'goed'):h.score<25?'slecht':h.score<50?'laag':'goed';
// Een rustige loop later in dezelfde week om mee te ruilen, zolang de zware loop dan niet naast een andere zware loop valt.
function ruilMet(run,runs){
  const zo=plus(maandag(run.date),6);
  return runs.filter(r=>r.id!==run.id&&r.date>run.date&&r.date<=zo&&!zwaar(r))
    .filter(r=>!runs.some(x=>x.id!==run.id&&x.id!==r.id&&zwaar(x)&&Math.abs(dagen(x.date,r.date))<=1)).sort((a,b)=>a.date<b.date?-1:1)[0]||null;
}
const rustigeLoop=run=>{const km=Math.max(3,Math.round(num(run.km)*.7)||6);return{...run,name:'Rustige loop',kind:'Rustig',km,plan:km+' km rustig, in plaats van '+run.name}};

root.Training={voorstel,opwarm,isHulp,loopNaam,stap,hoger,bereik,kort,beenTraining,zwaar,botsing,betereDag,kiesHerstel,niveau,ruilMet,rustigeLoop,plus,maandag,dagen};
if(typeof module!=='undefined')module.exports=root.Training;
})(typeof window!=='undefined'?window:globalThis);
