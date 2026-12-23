// Rekenwerk voor krachttraining: sets per spiergroep per week, persoonlijke records, en opwarmen met de juiste schijven.
// Net als training.js zonder scherm en zonder gegevens, zodat het los te testen is (test-kracht.cjs).
(root=>{
const T=root.Training||(typeof require!=='undefined'?require('./training.js'):null);
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
const low=s=>String(s??'').trim().toLowerCase();
const nl=v=>String(Math.round(v*100)/100).replace('.',',');

// --- Sets per spiergroep ---
const GROEPEN=['Borst','Rug','Schouders','Biceps','Triceps','Quadriceps','Hamstrings','Billen','Kuiten','Core'];
// Namen uit het schema, van specifiek naar algemeen. 'Benen' zonder meer zijn squats, leg press en dergelijke.
const HOORT=[[/hamstring/,'Hamstrings'],[/quadri|bovenbe|^benen|^been/,'Quadriceps'],[/bil/,'Billen'],[/kuit/,'Kuiten'],[/tricep/,'Triceps'],[/bicep/,'Biceps'],[/schouder|deltoid|delts/,'Schouders'],[/borst/,'Borst'],[/rug|\blats?\b|trap/,'Rug'],[/core|buik/,'Core']];
const groep=m=>HOORT.find(([r])=>r.test(low(m)))?.[1]||'';
// Staan er meer spiergroepen bij een oefening, dan telt de set voor elke groep mee. De volgorde in het schema zegt niet welke de belangrijkste is.
const groepen=muscle=>[...new Set(String(muscle||'').split(',').map(groep).filter(Boolean))];
const werksets=e=>{const l=(e.sets||[]).filter(s=>num(s.reps)),w=T.opwarm(l,e.name);return l.filter((_,i)=>!w[i])};
// gedaan: workouts van de week, gepland: vaste trainingen die er nog aan komen. Geeft {Borst:{gedaan,gepland},...}.
function perGroep(gedaan,gepland=[]){
  const uit=Object.fromEntries(GROEPEN.map(g=>[g,{gedaan:0,gepland:0}]));
  for(const [k,l] of [['gedaan',gedaan],['gepland',gepland]])for(const w of l)for(const e of w.exercises||[]){
    const n=k==='gedaan'?werksets(e).length:(e.sets||[]).length;
    for(const g of groepen(e.muscle))uit[g][k]+=n;
  }
  return uit;
}

// --- Persoonlijke records ---
const een=s=>s.kg*(1+s.reps/30); // geschat maximum voor 1 herhaling (Epley)
const schoon=sets=>(sets||[]).map(s=>({reps:num(s.reps),kg:num(s.kg)})).filter(s=>s.reps>0);
// Beste set van nu die een record is, of null. nu: de sets die al gedaan zijn, zonder opwarming. eerder: alle sets van vorige keren.
// De eerste keer dat je een oefening doet, is er nog niets om te verbeteren.
function record(e,nu,eerder){
  const oud=schoon(eerder),l=schoon(nu),lijf=/lichaamsgewicht/i.test(e.equip||''),hulp=T.isHulp(e.name||'');
  const metKg=oud.filter(s=>s.kg>0),basis=lijf&&!hulp?oud:metKg;
  if(!basis.length)return null;
  const uiterst=(hulp?Math.min:Math.max)(...basis.map(s=>s.kg)),reps=Math.max(...basis.filter(s=>s.kg===uiterst).map(s=>s.reps)),sterk=Math.max(...basis.map(een));
  let best=null;
  for(const s of l){
    if(!s.kg&&(hulp||!lijf||uiterst))continue;
    const zwaarder=hulp?s.kg<uiterst:s.kg>uiterst;
    const x=zwaarder?{soort:'kg',rang:3,tekst:hulp?'Nog nooit met zo weinig hulp':'Je zwaarste gewicht tot nu toe'}
      :s.kg===uiterst&&s.reps>reps?{soort:'reps',rang:2,tekst:s.kg?'Meer herhalingen dan ooit met dit gewicht':'Meer herhalingen dan ooit'}
      // Boven 12 herhalingen is de schatting te onzeker om gewichten te vergelijken.
      :!hulp&&s.kg&&s.reps<=12&&een(s)>sterk+.01?{soort:'sterk',rang:1,tekst:'Je sterkste set tot nu toe'}:null;
    if(!x)continue;
    const beter=!best||x.rang>best.rang||x.rang===best.rang&&(s.kg!==best.kg?(hulp?s.kg<best.kg:s.kg>best.kg):s.reps>best.reps);
    if(beter)best={...x,...s};
  }
  return best&&{...best,kort:setTxt(best)};
}
const setTxt=s=>(s.kg?nl(s.kg)+' kg × ':'')+nl(s.reps)+(s.kg?'':' herhalingen');
// Het staande record: het zwaarste gewicht en daarbij de meeste herhalingen. keren: [{date,sets}].
function staand(e,keren){
  const hulp=T.isHulp(e.name||''),alle=keren.flatMap(k=>schoon(k.sets).map(s=>({...s,date:k.date}))),metKg=alle.filter(s=>s.kg>0),l=metKg.length?metKg:alle;
  const b=l.sort((a,c)=>(hulp?a.kg-c.kg:c.kg-a.kg)||c.reps-a.reps||(a.date<c.date?-1:1))[0];
  return b?{...b,kort:setTxt(b)}:null;
}

// --- Stang, schijven en opwarmen ---
const SCHIJVEN=[25,20,15,10,5,2.5,1.25,1,.5];
const STANDAARD={stang:20,schijven:[25,20,15,10,5,2.5,1.25],per:{}};
const E4=v=>Math.round(v*4); // rekenen in stapjes van 0,25 kg, dan zijn er geen afrondingsfouten
// Zo min mogelijk schijven per kant. Past het gewicht niet precies, dan het zwaarste dat er net onder zit.
function schijven(kg,stang,soorten){
  const kant=Math.floor((num(kg)-stang)*2+1e-6);
  if(kant<0)return null;
  const s=soorten.map(E4).filter(x=>x>0).sort((a,b)=>b-a),n=[0],via=[0];
  for(let i=1;i<=Math.min(kant,1600);i++){
    n[i]=Infinity;
    for(const x of s)if(x<=i&&n[i-x]+1<n[i]){n[i]=n[i-x]+1;via[i]=x}
  }
  let i=n.length-1;while(!isFinite(n[i]))i--;
  const totaal=stang+i/2,uit=[];
  while(i){uit.push(via[i]/4);i-=via[i]}
  return{kant:uit.sort((a,b)=>b-a),totaal,precies:Math.abs(totaal-num(kg))<.01};
}
const isStang=e=>/barbell/i.test(e.equip||'');
const stangVan=(e,inst)=>num(inst.per?.[low(e.name)])||num(inst.stang)||20;
// Opbouw naar je werkset. Tot 6 herhalingen zijn er drie stappen, anders twee, want dan is je werkset zelf lichter.
// Bij een stang begin je met de lege stang en gaat het per 5 kg, zodat je weinig kleine schijven hoeft te wisselen.
function opbouw(e,kg,reps,inst){
  const w=num(kg),st=isStang(e),stang=st?stangVan(e,inst):0;
  if(!w||T.isHulp(e.name||'')||/lichaamsgewicht/i.test(e.equip||'')||(st&&w<=stang))return[];
  const stap=st?5:/dumbbell/i.test(e.equip||'')?2:2.5,uit=st?[{kg:stang,reps:10}]:[];
  for(const [d,r] of num(reps)<=6?[[.5,5],[.7,3],[.85,1]]:[[.5,8],[.75,3]]){
    let k=Math.round(w*d/stap)*stap;
    if(st){const p=schijven(k,stang,inst.schijven);if(!p)continue;k=p.totaal}
    const vorig=uit.length?uit[uit.length-1].kg:0;
    if(k>=vorig+stap&&k<=w*.9)uit.push({kg:k,reps:r});
  }
  return uit;
}

// Een oefening op lichaamsgewicht. Staat er geen materiaal bij, dan beslist de naam. Met hulp van een machine telt het gewicht juist wel.
const LIJF=/\b(pull|chin|push|sit)[\s-]?ups?\b|\bdips?\b|\bplank|\bopdrukken\b|\boptrekken\b/i;
const isLijf=e=>{
  const eq=String(e.equip||'').trim(),n=String(e.name||'');
  return !T.isHulp(n)&&(eq?/^lichaamsgewicht$/i.test(eq):LIJF.test(n)&&!/machine|cable|kabel/i.test(n));
};
const isVerzwaard=name=>/\bweighted\b|verzwaard|(met|extra) gewicht/i.test(name||'');

root.Kracht={isLijf,isVerzwaard,GROEPEN,groep,groepen,werksets,perGroep,record,staand,setTxt,SCHIJVEN,STANDAARD,schijven,isStang,stangVan,opbouw,nl};
if(typeof module!=='undefined')module.exports=root.Kracht;
})(typeof window!=='undefined'?window:globalThis);
