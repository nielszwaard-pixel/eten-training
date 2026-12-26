// Maakt van alles wat de app en je horloge weten één overzicht voor de schermen van het dashboard.
// Invoer: de documenten uit de app (eten, workouts, runs, doelen), de Garmin-cijfers via intervals.icu
// en de eigen onderdelen uit het tabblad Dashboard van de Sheet (doelen, race, schemafases, slaapfases).
(root=>{
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
const nul=v=>v==null||v===''||!isFinite(v)?null:+v;
const ds=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const pd=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const add=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ds(d)};
const monday=s=>add(s,-((pd(s).getDay()+6)%7));
const diff=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const rond=(v,n=0)=>v==null?null:Math.round(v*10**n)/10**n;
const med=a=>{a=[...a].sort((x,y)=>x-y);const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2};
const SPORT={Run:'run',TrailRun:'run',VirtualRun:'run',WeightTraining:'strength',Crossfit:'strength',Hike:'hike',Walk:'walk',Ride:'bike',VirtualRide:'bike',GravelRide:'bike',MountainBikeRide:'bike',EBikeRide:'bike',
  Rowing:'row',VirtualRow:'row',Swim:'swim',OpenWaterSwim:'swim',Snowboard:'snowboard'};
const APPSPORT={Kracht:'strength',Hardlopen:'run',Fietsen:'bike',Wandelen:'walk',Zwemmen:'swim',Snowboarden:'snowboard'};
const SLAAP=['sec','score','deep','light','rem','awake','start','end','restless','spo2','hrv','nap'];

function training(r){
  const [start,type,name,sec,m,elev,hr,maxhr,kcal,load,z,iv,laps,cad,stride]=r;
  return{d:start.slice(0,10),t:start.slice(11,16),sport:SPORT[type]||String(type).toLowerCase(),name:name||type,min:rond((sec||0)/60,1),km:m?rond(m/1000,2):null,elev:elev?Math.round(elev):null,
    hr:nul(hr),maxhr:nul(maxhr),kcal:nul(kcal),load:nul(load),z:z||null,iv:iv||null,laps:laps||null,cad:nul(cad),stride:nul(stride)};
}
// Een workout uit de app en dezelfde training op het horloge zijn samen één training.
function koppel(acts,workouts,klaar={}){
  const extra=[];
  const info=w=>({name:w.name,ex:w.ex.length,sets:w.ex.reduce((a,e)=>a+e.sets.filter(s=>s.reps>0).length,0),list:w.ex.map(e=>e.name).slice(0,12)});
  const link=(w,a)=>{a.app=info(w);if(w.name)a.name=w.name;w.g=true};
  // Van deze is al bekend welke bij elkaar horen: de workout is uit de activiteit ontstaan of eraan gekoppeld.
  for(const a of acts){const g='g'+(a.d+a.t).replace(/\D/g,''),w=workouts.find(w=>w.id===(klaar[g]||g)&&!w.g);if(w&&w.d===a.d)link(w,a)}
  for(const day of new Set(workouts.map(w=>w.d))){
    const ws=workouts.filter(w=>w.d===day&&!w.g).sort((a,b)=>a.ts-b.ts);
    for(const sport of new Set(ws.map(w=>w.sport))){
      const mijn=ws.filter(w=>w.sport===sport),vrij=()=>acts.filter(a=>a.d===day&&a.sport===sport&&!a.app).sort((a,b)=>a.t<b.t?-1:1);
      const start=a=>{const d=pd(a.d);d.setHours(...a.t.split(':').map(Number));return d.getTime()};
      // Eerst op starttijd, tot anderhalf uur verschil. De rest op volgorde van de dag.
      for(const w of mijn){const b=vrij().sort((x,y)=>Math.abs(start(x)-w.ts)-Math.abs(start(y)-w.ts))[0];if(b&&Math.abs(start(b)-w.ts)<=54e5)link(w,b)}
      const over=vrij();mijn.filter(w=>!w.g&&!w.live).forEach((w,i)=>{if(over[i])link(w,over[i])});
      for(const w of mijn)if(!w.g&&!w.live&&(w.min||w.ex.length)){
        // Losse oefeningen zonder eigen tijd horen bij de training van die dag, ze zijn geen extra sessie.
        const bij=!w.min&&acts.filter(a=>a.d===day&&a.sport===sport&&a.app).pop();
        if(bij){const i=info(w);bij.app={...bij.app,ex:bij.app.ex+i.ex,sets:bij.app.sets+i.sets,list:bij.app.list.concat(i.list)};w.g=true;continue}
        const t=new Date(w.ts);
        extra.push({d:w.d,t:ds(t)===w.d?String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0'):'12:00',sport,name:w.name||w.type,min:w.min,km:null,elev:null,hr:null,maxhr:null,kcal:w.kcal||null,load:null,z:null,src:'app',app:info(w)});
      }
    }
  }
  return acts.concat(extra).sort((a,b)=>a.d+a.t<b.d+b.t?1:-1);
}
// Hoe ver HRV, rusthartslag, slaap en vorm afwijken van je eigen laatste 60 dagen, samen op een schaal van 0 tot 100.
function herstel(today,ser){
  const uit=(k,min)=>{
    const v=ser[k][today];const l=[];for(let i=1;i<=60;i++){const x=ser[k][add(today,-i)];if(x!=null)l.push(x)}
    if(l.length<14)return{v:v??null,base:null,z:null};
    const b=med(l),s=Math.max(min,med(l.map(x=>Math.abs(x-b)))*1.4826);
    return{v:v??null,base:rond(b,1),z:v==null?null:Math.max(-2.5,Math.min(2.5,(v-b)/s))};
  };
  const hrv=uit('hrv',2),rhr=uit('rhr',1),slaap=uit('sleep_h',.3),c=ser.ctl[today],a=ser.atl[today],tsb=c!=null&&a!=null?c-a:null;
  const base={hrv:hrv.base&&Math.round(hrv.base),rhr:rhr.base&&Math.round(rhr.base)};
  const alle=[['HRV',hrv,'ms',40,1],['Rusthartslag',rhr,'bpm',20,-1],['Slaap',slaap,'u',20,1],['Vorm',{v:rond(tsb),base:null,z:tsb==null?null:Math.max(-2,Math.min(2,tsb/10))},'',20,1]];
  const inputs=alle.filter(([,x])=>x.z!=null).map(([k,x,u,w,t])=>({k,v:x.v,u,base:x.base,z:rond(x.z*t,2),w}));
  // Zonder HRV of rusthartslag van vandaag zegt de rest te weinig.
  if(hrv.z==null||rhr.z==null)return{score:null,inputs,base,date:today};
  const w=inputs.reduce((s,x)=>s+x.w,0),z=inputs.reduce((s,x)=>s+x.z*x.w,0)/w,t=1/(1+.2316419*Math.abs(z));
  const staart=.3989423*Math.exp(-z*z/2)*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));
  const score=Math.round(100*(z>0?1-staart:staart));
  return{score,verdict:score>=80?'go_hard':score>=35?'normal':score>=20?'easy':'rest',inputs,base,date:today};
}
function soort(r){
  const k=String(r.kind||'').toLowerCase(),n=k||String(r.name).toLowerCase();
  return /wedstrijd|race/.test(n)?'race':/interval/.test(n)?'int':/tempo|\bmt\b|vlot/.test(n)?'tempo':/duurloop|lang/.test(n)?'long':'easy';
}
function schema(runs,p,today){
  const l=runs.filter(r=>r.date).sort((a,b)=>a.date<b.date?-1:1),start=p.start||monday(l[0]?.date||today),laatst=l[l.length-1]?.date||start;
  const calweeks=Math.max(1,p.calweeks||0,Math.floor(diff(start,laatst)/7)+1);
  const phases=(p.phases||[]).filter(x=>x.from<=calweeks).map(x=>({...x}));
  if(!phases.length)phases.push({n:'Schema',from:1,to:calweeks});
  phases[phases.length-1].to=Math.max(calweeks,phases[phases.length-1].to);
  return{source:'Hardloopschema in de app',start,calweeks,phases,ski:p.ski||[],notes:p.notes||{},tempo:p.tempo||[],proposal:false,
    sessions:l.map(r=>({d:r.date,cw:Math.max(1,Math.floor(diff(start,r.date)/7)+1),n:r.name,km:num(r.km),desc:r.plan||'',k:soort(r)}))};
}
const HERSTELTITEL={PRIME:'Herstel is top',HIGH:'Je herstel is goed',MODERATE:'Je herstel is redelijk',LOW:'Doe vandaag rustig aan',POOR:'Je lijf vraagt om rust',go_hard:'Herstel is top',normal:'Herstel is op koers',easy:'Doe vandaag rustig aan',rest:'Je lijf vraagt om rust'};
// Garmins eigen score gaat voor, anders de eigen berekening.
const hersteltitel=(gr,rd)=>gr||rd.score!=null?HERSTELTITEL[gr?gr.level:rd.verdict]||'Je herstel vandaag':'';
function maak({now=new Date(),garmin={},food=[],workouts=[],runs=[],goal={}}){
  const today=ds(now),delen=garmin.delen||{},P=delen.profiel||{};
  const days=[...Array(365)].map((_,i)=>add(today,i-364));
  const ser={hrv:{},rhr:{},sleep_h:{},sleep_score:{},ctl:{},atl:{},bb_hoog:{},bb_laag:{},stress:{}},steps=[],weight=[],vo2=[];
  for(const [d,hrv,rhr,sl,sc,st,kg,vo,ctl,atl] of garmin.wel||[]){
    if(d>today)continue;
    if(hrv)ser.hrv[d]=Math.round(hrv);if(rhr)ser.rhr[d]=Math.round(rhr);if(sl)ser.sleep_h[d]=rond(sl/3600,2);if(sc)ser.sleep_score[d]=Math.round(sc);
    if(ctl!=null)ser.ctl[d]=rond(ctl,1);if(atl!=null)ser.atl[d]=rond(atl,1);
    if(st!=null)steps.push([d,st]);if(kg)weight.push([d,rond(kg,1)]);if(vo)vo2.push([d,rond(vo)]);
  }
  for(const [d,[hoog,laag,,stress]] of Object.entries(garmin.lijf||{}))if(d<=today){if(hoog!=null)ser.bb_hoog[d]=hoog;if(laag!=null)ser.bb_laag[d]=laag;if(stress!=null)ser.stress[d]=stress}
  const vd=garmin.lijf?.[today];
  // Een zelf ingevuld gewicht gaat voor dat van Garmin op dezelfde dag.
  const zelf=Object.entries(delen.gewicht||{}).filter(([d,kg])=>d<=today&&num(kg)>0);
  for(const [d,kg] of zelf){const i=weight.findIndex(x=>x[0]===d);if(i>=0)weight.splice(i,1);weight.push([d,rond(num(kg),1)])}
  // Slaapfases komen rechtstreeks van Garmin en staan per maand in de Sheet. Die gaan voor, want ze tellen wakker liggen niet mee.
  const sl={};for(const k of Object.keys(delen).sort())if(/^slaap \d{4}-\d\d$/.test(k))for(const [d,v] of Object.entries(delen[k]))if(d<=today)sl[d]=v;
  const slaap=Object.fromEntries(Object.keys(sl).sort().map(d=>[d,sl[d]]));
  for(const [d,v] of Object.entries(slaap)){ser.sleep_h[d]=rond(v[0]/3600,2);if(v[1]!=null)ser.sleep_score[d]=v[1]}
  const ws=workouts.filter(w=>w.date&&w.date<=today).map(w=>({id:w.id,d:w.date,ts:w.ts||pd(w.date).getTime(),name:w.name||'',type:w.type||'',sport:APPSPORT[w.type]||'strength',min:num(w.min),kcal:num(w.kcal),live:!!w.live,
    ex:(w.exercises||[]).filter(e=>e.name).map(e=>({name:e.name,muscle:e.muscle||'',equip:e.equip||'',sets:(e.sets||[]).map(s=>({reps:num(s.reps),kg:num(s.kg)}))}))})).sort((a,b)=>a.d===b.d?a.ts-b.ts:a.d<b.d?-1:1);
  const acts=koppel((garmin.act||[]).map(training).filter(a=>a.d<=today),ws,delen.garminklaar);
  const ctl=days.map(d=>ser.ctl[d]).filter(v=>v!=null),c=ctl[ctl.length-1]??null,a=days.map(d=>ser.atl[d]).filter(v=>v!=null).pop()??null;
  const Z=garmin.zones||{},eerst=acts.length?acts[acts.length-1].d:today,vanaf=days[0];
  return{
    history_from:eerst,pulled:new Date(garmin.op||now).toISOString().slice(0,16)+'Z',today,device:garmin.toestel||'Garmin',
    daily:{days,...Object.fromEntries(Object.keys(ser).map(k=>[k,days.map(d=>ser[k][d]??null)]))},
    steps:steps.sort((x,y)=>x[0]<y[0]?-1:1).slice(-90),weight:weight.sort((x,y)=>x[0]<y[0]?-1:1),vo2:vo2.sort((x,y)=>x[0]<y[0]?-1:1).slice(-60),
    body:garmin.lijf?{hoog:vd?.[0]??null,laag:vd?.[1]??null,nu:vd?.[2]??null,stress:vd?.[3]??null,piek:vd?.[4]??null,tijd:vd?.[5]||''}:null,fit:garmin.fit||delen.fitnessleeftijd||null,
    direct:garmin.direct==='ok',weight_own:zelf.map(x=>x[0]),
    get hersteltitel(){return hersteltitel(this.garmin_readiness,this.readiness)},
    acts,readiness:herstel(today,ser),garmin_readiness:delen.readiness&&delen.readiness.date===today&&delen.readiness.score!=null?delen.readiness:null,state:{ctl:c,tsb:c!=null&&a!=null?Math.round(c-a):0,ctl_min:ctl.length?Math.min(...ctl):null,ctl_max:ctl.length?Math.max(...ctl):null},
    nutrition:{target_kcal:num(goal.goal)||2000,protein_min:num(goal.p),carbs_g:num(goal.c),fat_floor_g:num(goal.f),math:'De doelen die je in de app hebt ingesteld.'},
    profile:{initials:P.initialen||'',goals:P.doelen||[],quote:P.citaat||'',checklist:P.checklist||[],bedtekst:P.bedtijd||'',weetjes:P.weetjes||[]},
    races:delen.races||[],zones:{bounds:Z.grenzen||[],lthr:Z.lthr||null,max:Z.max||null},
    sources:[{coverage:{Workouts:acts.filter(x=>x.d>=vanaf).length,HRV:days.filter(d=>ser.hrv[d]!=null).length,Rusthartslag:days.filter(d=>ser.rhr[d]!=null).length,Slaap:days.filter(d=>ser.sleep_h[d]!=null).length,
      Stappen:steps.filter(x=>x[0]>=vanaf).length,Gewicht:weight.filter(x=>x[0]>=vanaf).length}}],
    plan:schema(runs,delen.schema||{},today),
    app:{food:food.filter(x=>x.date).map(x=>({d:x.date,ts:x.ts||0,meal:x.meal||'snack',name:x.name,g:num(x.amt)||null,u:x.src?.ml?'ml':'g',kcal:num(x.kcal),p:num(x.p),c:num(x.c),f:num(x.f)})).sort((x,y)=>x.ts-y.ts),workouts:ws.map(({id,sport,g,...w})=>w)},
    ...(Object.keys(slaap).length?{sleep_g:slaap,sleep_g_keys:SLAAP}:{})
  };
}
// Nieuwe dagen over de bewaarde heen: vanaf de opgehaalde dag geldt alleen het nieuwe.
function samen(oud,nieuw){
  if(!oud||!nieuw.van)return nieuw;
  return{...oud,...nieuw,van:oud.van,act:nieuw.act.concat(oud.act.filter(r=>r[0].slice(0,10)<nieuw.van)),wel:oud.wel.filter(r=>r[0]<nieuw.van).concat(nieuw.wel),zones:nieuw.zones||oud.zones,toestel:nieuw.toestel||oud.toestel};
}
root.Gegevens={maak,samen,add,ds};
if(typeof module!=='undefined')module.exports=root.Gegevens;
})(typeof window!=='undefined'?window:globalThis);
