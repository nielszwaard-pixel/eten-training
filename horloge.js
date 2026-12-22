// Zet activiteiten van je horloge om in workouts voor de tab Training. Alleen rekenwerk, zonder scherm of opslag.
// Elke activiteit heeft een vaste sleutel: g met de starttijd. Dat is ook het id van de workout die eruit ontstaat,
// zodat twee apparaten tegelijk nooit twee workouts maken.
// klaar onthoudt welke activiteit bij welke workout hoort. Een activiteit wordt daardoor maar één keer verwerkt:
// wat je daarna aanpast of verwijdert, blijft zo.
(root=>{
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
const low=s=>String(s??'').trim().toLowerCase();
const DAGEN=7,BEWAAR=21;
const KRACHT=['WeightTraining','Crossfit'];
const SOORT={Run:'Hardlopen',TrailRun:'Hardlopen',VirtualRun:'Hardlopen',Ride:'Fietsen',VirtualRide:'Fietsen',GravelRide:'Fietsen',MountainBikeRide:'Fietsen',EBikeRide:'Fietsen',EMountainBikeRide:'Fietsen',
  Walk:'Wandelen',Hike:'Wandelen',Swim:'Zwemmen',OpenWaterSwim:'Zwemmen',Snowboard:'Snowboarden'};
// Sporten zonder eigen soort in de app staan onder Overig, met een Nederlandse naam.
const NAAM={AlpineSki:'Skiën',BackcountrySki:'Toerskiën',NordicSki:'Langlaufen',Rowing:'Roeien',VirtualRow:'Roeien',Yoga:'Yoga',Pilates:'Pilates',Tennis:'Tennis',Padel:'Padel',Squash:'Squash',Badminton:'Badminton',Soccer:'Voetbal',
  Golf:'Golf',Elliptical:'Crosstrainer',StairStepper:'Traplopen',IceSkate:'Schaatsen',InlineSkate:'Skeeleren',RockClimbing:'Klimmen',Kayaking:'Kajakken',Canoeing:'Kanoën',StandUpPaddling:'Suppen',Surfing:'Surfen',Kitesurf:'Kitesurfen',Windsurf:'Windsurfen',Sail:'Zeilen',HighIntensityIntervalTraining:'HIIT',Workout:'Workout'};
const afstand=m=>!m?'':m<1000?Math.round(m)+' m':String(Math.round(m/100)/10).replace('.',',')+' km';
const plankm=v=>num(v)?String(num(v)).replace('.',',')+' km':''; // zoals Training afronden het opschrijft
const plus=(s,n)=>{const [y,m,d]=s.split('-').map(Number),x=new Date(y,m-1,d+n);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const sleutel=start=>'g'+String(start).slice(0,16).replace(/\D/g,'');
const lees=a=>({id:sleutel(a[0]),d:a[0].slice(0,10),ts:new Date(a[0]).getTime(),soort:a[1],type:SOORT[a[1]]||'Overig',titel:a[2]||'',min:Math.round((a[3]||0)/60),m:a[4]||0,kcal:Math.round(a[8]||0)});
// De activiteiten van de laatste week. Een horloge dat per ongeluk aanstond telt niet mee.
const recent=(act,vandaag)=>{const van=plus(vandaag,-DAGEN),z=new Set();return(act||[]).map(lees).filter(a=>a.d>=van&&a.d<=vandaag&&a.min>=2&&!z.has(a.id)&&z.add(a.id))};
const kracht=a=>KRACHT.includes(a.soort);
const label=a=>a.type==='Overig'?NAAM[a.soort]||'':a.type;
// Hoort een workout die je zelf invulde bij dit soort activiteit?
const zelfde=(w,a)=>w.type===a.type&&a.type!=='Overig'||w.type==='Overig'&&!!w.name&&[label(a),a.titel].some(n=>n&&(low(w.name).includes(low(n).slice(0,5))||low(n).includes(low(w.name))));
const leeg=w=>!num(w.min)&&!num(w.kcal)&&!(w.exercises||[]).length;

// Geeft terug wat er moet gebeuren: zet = [id, workout], weg = [id], klaar = {activiteit: workout}.
function verdeel({act,klaar={},workouts=[],runs=[],vandaag}){
  const zet=new Map(),weg=[],nieuw={},alle=recent(act,vandaag).filter(a=>!kracht(a));
  for(const d of [...new Set(alle.map(a=>a.d))].sort()){
    const acts=alle.filter(a=>a.d===d).sort((a,b)=>a.ts-b.ts),dag=workouts.filter(w=>w.date===d),lopen=runs.filter(x=>x.date===d);
    const bezet=new Set(),van=a=>klaar[a.id]||(workouts.some(w=>w.id===a.id)?a.id:'');
    for(const a of acts){const id=van(a);if(id){bezet.add(id);if(!klaar[a.id])nieuw[a.id]=id}}
    const vrij=a=>dag.filter(w=>!bezet.has(w.id)&&!/^g\d{12}$/.test(w.id)&&zelfde(w,a));
    // Vult alleen aan wat nog leeg is. De geplande afstand maakt plaats voor de echte.
    const vul=(w,a)=>{
      const {id,...o}=w,n=String(o.note||'').trim(),gepland=a.type==='Hardlopen'&&lopen.some(x=>plankm(x.km)===n);
      const u={...o,min:num(o.min)||a.min,kcal:num(o.kcal)||a.kcal,note:(!n||gepland)&&afstand(a.m)||o.note||''};
      if(u.min!==num(o.min)||u.kcal!==num(o.kcal)||u.note!==(o.note||''))zet.set(id,u);
      bezet.add(id);nieuw[a.id]=id;
    };
    let over=[];
    for(const a of acts)if(!van(a)){
      // Een workout die nog loopt: wachten tot die is afgerond.
      if(!vrij(a).some(w=>w.live))over.push(a);
    }
    // Eerst wat je zelf al invulde: met minuten bij de activiteit die daar het best bij past, zonder minuten bij de langste.
    for(const w of dag.filter(w=>!w.live).sort((a,b)=>num(b.min)-num(a.min))){
      const k=over.filter(a=>vrij(a).includes(w)).sort((a,b)=>num(w.min)?Math.abs(a.min-num(w.min))-Math.abs(b.min-num(w.min)):b.min-a.min)[0];
      if(k){vul(w,k);over=over.filter(a=>a!==k)}
    }
    // Vinkte je op een ander apparaat zelf af terwijl de activiteit ook binnenkwam, dan blijft die van jou over.
    for(const a of acts){
      const g=dag.find(w=>w.id===a.id),w=g&&van(a)===a.id&&g.min===a.min&&num(g.kcal)===a.kcal&&!num(g.rpe)&&!(g.exercises||[]).length&&vrij(a).find(x=>!x.live&&(leeg(x)||x.min===a.min&&num(x.kcal)===a.kcal));
      if(w){vul(w,a);weg.push(a.id)}
    }
    // Een geplande loop krijgt de activiteit die qua afstand het best past. Een korte warming-up telt niet als de loop.
    const naam={};
    for(const x of lopen.filter(x=>!dag.some(w=>w.type==='Hardlopen'&&low(w.name)===low(x.name)))){
      const k=over.filter(a=>a.type==='Hardlopen'&&!naam[a.id]&&(!num(x.km)||!a.m||a.m/1000>=num(x.km)/2)).sort((a,b)=>Math.abs(a.m/1000-num(x.km))-Math.abs(b.m/1000-num(x.km)))[0];
      if(k)naam[k.id]=x.name;
    }
    for(const a of over){
      zet.set(a.id,{date:d,type:a.type,name:naam[a.id]||a.titel||label(a)||a.soort,min:a.min,kcal:a.kcal,rpe:0,note:afstand(a.m),exercises:[],ts:a.ts,live:false});
      nieuw[a.id]=a.id;
    }
  }
  return{zet:[...zet],weg,klaar:nieuw};
}
// Krachttrainingen van je horloge op een dag waar je zelf nog niets hebt ingevuld. Die komen niet vanzelf in je lijst.
const open=({act,klaar={},workouts=[],dag,vandaag})=>workouts.some(w=>w.date===dag&&w.type==='Kracht')?[]:recent(act,vandaag).filter(a=>a.d===dag&&kracht(a)&&!klaar[a.id]).sort((a,b)=>a.ts-b.ts);
// Telt deze workout als de geplande loop? Een veel kortere loop van je horloge niet.
const telt=(w,x)=>w.type==='Hardlopen'&&!(/^g\d{12}$/.test(w.id)&&/^[\d,]+ k?m$/.test(w.note||'')&&num(x.km)&&num(w.note)/(/ km$/.test(w.note)?1:1000)<num(x.km)/2);
// Oude dagen hoeven niet onthouden te worden.
const snoei=(klaar,vandaag)=>{const van='g'+plus(vandaag,-BEWAAR).replace(/\D/g,'');return Object.fromEntries(Object.entries(klaar||{}).filter(([k])=>k>=van).sort(([a],[b])=>a<b?-1:1))};
root.Horloge={verdeel,open,telt,snoei,sleutel};
if(typeof module!=='undefined')module.exports=root.Horloge;
})(typeof window!=='undefined'?window:globalThis);
