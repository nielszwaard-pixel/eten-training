// Standaardoefeningen om uit te kiezen, met de spiergroepen die ze trainen. Eigen lijst, geen gegevens van de gebruiker.
// Per regel: naam | spiergroepen | helpt mee | materiaal | andere namen (ook Nederlands, om op te zoeken).
// Alleen 'spiergroepen' wordt opgeslagen en telt mee bij Sets per spiergroep. 'Helpt mee' is alleen uitleg in de app.
(root=>{
const TEKST=`
Bench Press|Borst|Triceps, Schouders|Barbell|Bankdrukken, Barbell bench press, Flat bench press, Chest press barbell
Dumbbell chest press|Borst|Triceps, Schouders|Dumbbell|Dumbbell bench press, Bankdrukken met dumbbells, Flat dumbbell press
Incline bench press|Bovenkant borst|Triceps, Schouders|Barbell|Schuin bankdrukken, Incline barbell bench press
Incline dumbbell press|Bovenkant borst|Triceps, Schouders|Dumbbell|Schuin bankdrukken met dumbbells, Incline dumbbell bench press
Decline bench press|Borst|Triceps, Schouders|Barbell|Decline barbell bench press
Dumbbell floor press|Borst|Triceps, Schouders|Dumbbell|Floor press
Smith machine bench press|Borst|Triceps, Schouders|Machine|Bankdrukken smith machine
Smith machine incline press|Bovenkant borst|Triceps, Schouders|Machine|Incline smith press
Chest press machine|Borst|Triceps, Schouders|Machine|Borstpers, Chest presses, Machine chest press
Converging Chest Press|Borst|Triceps, Schouders|Krachtapp. – plate loaded|Hammer strength chest press
Incline chest press machine|Bovenkant borst|Triceps, Schouders|Machine|Schuine borstpers
Dumbbell fly|Borst|Schouders|Dumbbell|Dumbbell flyes, Chest fly
Incline dumbbell fly|Bovenkant borst|Schouders|Dumbbell|Incline dumbbell flyes
Pec deck|Borst|Schouders|Machine|Butterfly, Machine fly, Vlindermachine
Cable crossover|Borst|Schouders|Kabel|Cable fly, Kabel fly, Cable flyes
Low-to-high cable fly|Bovenkant borst|Schouders|Kabel|Incline cable fly
Push-ups|Borst|Triceps, Schouders, Core|Lichaamsgewicht|Push-up, Pushups, Opdrukken
Incline push-ups|Borst|Triceps, Schouders|Lichaamsgewicht|Verhoogd opdrukken
Chest dips|Borst|Triceps, Schouders|Lichaamsgewicht|Chest dip
Dumbbell pullover|Borst|Rug, Triceps|Dumbbell|Pullover
Pull-ups|Rug|Biceps, Onderarmen|Lichaamsgewicht|Pull-up, Pullups, Optrekken
Weighted pull-up|Rug|Biceps, Onderarmen|Lichaamsgewicht|Weighted pull-ups, Optrekken met gewicht
Chin-ups|Rug|Biceps, Onderarmen|Lichaamsgewicht|Chin-up, Chinups, Optrekken onderhands
Machine Assisted Pull-ups|Rug|Biceps, Onderarmen|Machine|Assisted pull-up, Optrekken met hulp
Lat pulldown|Rug|Biceps, Onderarmen|Kabel|Lat pull down, Pulldown, Seated cable lateral pulldown
Close-grip lat pulldown|Rug|Biceps, Onderarmen|Kabel|V-bar pulldown, Smalle pulldown
Omni-grip lat pulldown|Rug|Biceps, Onderarmen|Kabel|
Single-arm lat pulldown|Rug|Biceps, Onderarmen|Kabel|One-arm lat pulldown
Straight-arm pulldown|Rug|Triceps|Kabel|Lat prayer
Kneeling cable pullover|Rug|Triceps|Kabel|Cable pullover
Barbell row|Rug|Biceps, Schouders|Barbell|Bend over row, Bent-over row, Roeien met stang
Pendlay row|Rug|Biceps, Schouders|Barbell|
T-bar row|Rug|Biceps, Schouders|Barbell|
Roeien met halter|Rug|Biceps, Schouders|Dumbbell|One-arm dumbbell row, Dumbbell row
Dumbbell bent-over row|Rug|Biceps, Schouders|Dumbbell|
Chest-supported row|Rug|Biceps, Schouders|Machine|Seal row
Seated cable row|Rug|Biceps, Schouders|Kabel|Zittend roeien, Cable row, Kabelroeien
Machine row|Rug|Biceps, Schouders|Machine|Seated row machine, Roeimachine kracht
Meadows row|Rug|Biceps, Schouders|Barbell|
Inverted row|Rug|Biceps, Schouders|Lichaamsgewicht|Australian pull-up
Deadlift|Rug, Hamstrings, Billen|Quadriceps, Onderarmen|Barbell|Barbell deadlift, Conventional deadlift, Kruisheffen
Rack pull|Rug, Billen|Hamstrings, Onderarmen|Barbell|Rack pulls
Back extension|Onderrug, Billen|Hamstrings|Lichaamsgewicht|Hyperextension, Rugstrekken, 45 degree back extension
Good morning|Hamstrings, Onderrug|Billen|Barbell|Good mornings
Barbell shrug|Bovenrug|Onderarmen|Barbell|Shrugs, Schouders ophalen
Dumbbell shrug|Bovenrug|Onderarmen|Dumbbell|
Overhead press|Schouders|Triceps, Core|Barbell|Barbell overhead press, Military press, Shoulder press barbell
Push press|Schouders|Triceps, Quadriceps|Barbell|
Seated dumbbell shoulder press|Schouders|Triceps|Dumbbell|Schouderpress dumbbell, Dumbbell shoulder press, Shoulder presses
Arnold press|Schouders|Triceps|Dumbbell|
Machine shoulder press|Schouders|Triceps|Machine|Shoulder press machine, Schouderpers
Smith machine shoulder press|Schouders|Triceps|Machine|
Lateral raise|Schouders||Dumbbell|Dumbbell lateral raise, Side raise, Zijwaarts heffen
Cable lateral raise|Schouders||Kabel|Zijwaarts heffen kabel
Egyptian cable lateral raise|Schouders||Kabel|
Machine lateral raise|Schouders||Machine|Lateral raise machine
Lateral raise 21s|Schouders||Dumbbell|
Front raise|Schouders|Borst|Dumbbell|Dumbbell front raise, Voorwaarts heffen
Reverse pec deck|Schouders|Rug|Machine|Rear delt machine, Reverse butterfly, Achterkant schouders machine
Rear delt fly|Schouders|Rug|Dumbbell|Reverse fly, Bent-over rear delt raise, Achterkant schouders
Cable rear delt fly|Schouders|Rug|Kabel|
Rope face pull|Schouders|Rug|Kabel|Face pull, Face pulls
Upright row|Schouders|Rug, Biceps|Barbell|
Band pull-apart|Schouders|Rug|Band|
Biceps curl|Biceps|Onderarmen|Dumbbell|Dumbbell curl, Bicep curl, Dumbbell biceps curl
Barbell curl|Biceps|Onderarmen|Barbell|Bicep curl barbell
EZ-bar curl|Biceps|Onderarmen|Barbell|EZ curl
Hammer curl|Biceps|Onderarmen|Dumbbell|Hammer curls, Seated DB hammer curls
Hammer cheat curl|Biceps|Onderarmen|Dumbbell|
Rope hammer curl|Biceps|Onderarmen|Kabel|Cable hammer curl
Incline dumbbell curl|Biceps|Onderarmen|Dumbbell|Incline curl
Preacher curl|Biceps|Onderarmen|Barbell|Scott curl
Machine preacher curl|Biceps|Onderarmen|Machine|Bicep curl machine, Biceps machine
Cable curl|Biceps|Onderarmen|Kabel|Bicep cable curl, Kabel curl
Standing Bayesian Curl|Biceps|Onderarmen|Kabel|Bayesian curl
Concentration curl|Biceps|Onderarmen|Dumbbell|
Spider curl|Biceps|Onderarmen|Dumbbell|
Reverse curl|Biceps, Onderarmen||Barbell|Pronated curl
Triceps pushdown|Triceps||Kabel|Tricep pushdown, Cable pushdown, Rope pushdown
Overhead triceps extension|Triceps||Kabel|Overhead tricep extension, Cable overhead extension
Dumbbell overhead extension|Triceps||Dumbbell|French press dumbbell
Skull crusher|Triceps||Barbell|Skullcrusher, Skull crushers, Lying triceps extension, French press
Cross-body cable triceps extension|Triceps||Kabel|Tricep extensions cross cable
Katana tricep extension|Triceps||Kabel|
Cable triceps kickback|Triceps||Kabel|Tricep kickback cable
Dumbbell kickback|Triceps||Dumbbell|Tricep kickback
Close-grip bench press|Triceps|Borst, Schouders|Barbell|Smal bankdrukken
Diamond push-ups|Triceps|Borst, Schouders|Lichaamsgewicht|Diamond push-up
Dips|Triceps|Borst, Schouders|Lichaamsgewicht|Triceps dip, Tricep dips
Bench dips|Triceps|Borst, Schouders|Lichaamsgewicht|Bankdips
Machine Assisted Dips|Triceps|Borst, Schouders|Machine|Assisted dips, Dips met hulp
Triceps machine|Triceps||Machine|Tricep extension machine
Wrist curl|Onderarmen||Dumbbell|Polscurl
Farmer's walk|Onderarmen, Core|Bovenrug|Dumbbell|Farmers carry
Squat|Quadriceps, Billen|Hamstrings, Core|Barbell|Barbell squat, Back squat, Kniebuiging
Front squat|Quadriceps|Billen, Core|Barbell|
Goblet squat|Quadriceps, Billen|Core|Dumbbell|
Bodyweight squat|Quadriceps, Billen|Hamstrings|Lichaamsgewicht|Air squat, Kniebuiging zonder gewicht
Smith machine squat|Quadriceps, Billen|Hamstrings|Machine|
Machine Hack Squat|Quadriceps|Billen|Machine|Hack squat
Pendulum squat|Quadriceps|Billen|Machine|
Belt squat|Quadriceps|Billen|Machine|
Sissy squat|Quadriceps||Lichaamsgewicht|
Leg press|Quadriceps, Billen|Hamstrings|Machine|Beenpers
Single leg press|Quadriceps, Billen|Hamstrings|Machine|Beenpers met een been
Leg extension|Quadriceps||Machine|Leg extensions, Beenstrekken
Barbell Bulgarian Split Squat|Quadriceps, Billen|Hamstrings|Barbell|
Dumbbell Bulgarian split squat|Quadriceps, Billen|Hamstrings|Dumbbell|Bulgarian split squat
Barbell Split Squat|Quadriceps, Billen|Hamstrings|Barbell|Split squat
Lunges|Quadriceps, Billen|Hamstrings|Dumbbell|Dumbbell lunge, Lunge, Uitvalspas
Barbell lunge|Quadriceps, Billen|Hamstrings|Barbell|
Walking lunges|Quadriceps, Billen|Hamstrings|Dumbbell|Walking lunge
Reverse lunge|Quadriceps, Billen|Hamstrings|Dumbbell|Reverse lunges
Step-up|Quadriceps, Billen|Hamstrings|Dumbbell|Step-ups, Opstappen
Romanian deadlift|Hamstrings, Billen|Onderrug|Barbell|Romanian deadlifts, RDL
Dumbbell Romanian deadlift|Hamstrings, Billen|Onderrug|Dumbbell|Dumbbell RDL
Single-leg Romanian deadlift|Hamstrings, Billen|Core|Dumbbell|Single leg RDL
Dumbbell stiff-leg deadlift|Hamstrings, Billen|Onderrug|Dumbbell|Stiff-leg deadlift
Sumo deadlift|Billen, Hamstrings, Quadriceps|Rug|Barbell|
Trap bar deadlift|Quadriceps, Billen, Hamstrings|Rug|Barbell|Hex bar deadlift
Leg curl|Hamstrings|Kuiten|Machine|Leg curls, Hamstring curl, Beenbuigen
Seated leg curl|Hamstrings|Kuiten|Machine|Zittende leg curl
Lying leg curl|Hamstrings|Kuiten|Machine|Liggende leg curl
Nordic hamstring curl|Hamstrings|Billen|Lichaamsgewicht|Nordic curl
Glute-ham raise|Hamstrings|Billen, Kuiten|Lichaamsgewicht|GHR
Hip thrust|Billen|Hamstrings|Barbell|Barbell hip thrust
Machine hip thrust|Billen|Hamstrings|Machine|Hip thrust machine, Glute drive
Glute bridge|Billen|Hamstrings|Lichaamsgewicht|Bruggetje
Cable pull-through|Billen, Hamstrings|Onderrug|Kabel|Pull through
Cable glute kickback|Billen|Hamstrings|Kabel|Glute kickback
Hip abduction machine|Billen||Machine|Abductor machine, Abductoren
Hip adduction machine|Binnenbenen||Machine|Adductor machine, Adductoren
Kettlebell swing|Billen, Hamstrings|Core, Onderrug|Kettlebell|Kettlebell swings
Standing calf raise|Kuiten||Machine|Kuitheffen, Calf raises, Calf raises smith machine, Staand kuitheffen
Seated calf raise|Kuiten||Machine|Zittend kuitheffen
Calf press|Kuiten||Machine|Calf press leg press
Single-leg calf raise|Kuiten||Lichaamsgewicht|Kuitheffen op een been
Plank|Core||Lichaamsgewicht|Planken
Side plank|Core||Lichaamsgewicht|Zijplank
Crunch|Core||Lichaamsgewicht|Crunches, Buikspieroefening
Weighted decline crunch|Core||Lichaamsgewicht|Decline crunch
Cable crunch|Core||Kabel|Kabel crunch
Ab machine|Core||Machine|Crunch machine, Buikspiermachine
Sit-ups|Core||Lichaamsgewicht|Sit-up, Situps
Leg raise|Core||Lichaamsgewicht|Leg raises, Beenheffen
Hanging leg raise|Core|Onderarmen|Lichaamsgewicht|Hangend beenheffen, Hanging leg raises
Hanging knee raise|Core|Onderarmen|Lichaamsgewicht|Knee raise
Russian twist|Core||Lichaamsgewicht|Russian twists
Bicycle crunch|Core||Lichaamsgewicht|
Mountain climbers|Core|Schouders, Quadriceps|Lichaamsgewicht|Mountain climber
Dead bug|Core||Lichaamsgewicht|
Bird dog|Core|Onderrug, Billen|Lichaamsgewicht|
Ab wheel rollout|Core|Schouders, Rug|Lichaamsgewicht|Ab wheel, Buikspierwiel
Pallof press|Core||Kabel|
Cable woodchop|Core|Schouders|Kabel|Woodchopper
`;
const splits=s=>s.split(',').map(x=>x.trim()).filter(Boolean);
const LIJST=TEKST.trim().split('\n').map(r=>{const [name,muscle,helpt,equip,ook]=r.split('|');return{name,muscle,helpt,equip,ook:splits(ook)}});
// Hoofdletters, accenten en streepjes maken bij het zoeken niet uit.
const plat=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const INDEX=new Map();
for(const o of LIJST)for(const n of o.ook)if(!INDEX.has(plat(n)))INDEX.set(plat(n),o);
for(const o of LIJST)INDEX.set(plat(o.name),o);
const vind=name=>INDEX.get(plat(name))||null;

// Hoe goed past een oefening bij wat je typt? 0 = niet. Elk woord moet ergens voorkomen.
function past(o,q){
  const n=plat(o.name),ook=(o.ook||[]).map(plat),rest=plat([o.muscle,o.helpt,o.equip].join(' '));
  const w=q.split(' '),in1=(t,x)=>(' '+t).includes(' '+x);
  if(n===q)return 9;
  if(ook.includes(q))return 8;
  if(n.startsWith(q))return 7;
  if(ook.some(t=>t.startsWith(q)))return 6;
  if(w.every(x=>in1(n,x)))return 5;
  if(ook.some(t=>w.every(x=>in1(t,x))))return 4;
  if(w.every(x=>in1(plat(o.muscle),x)))return 3;
  const al=[n,...ook,rest].join(' ');
  if(w.every(x=>in1(al,x)))return 2;
  return q.length>2&&w.every(x=>al.includes(x))?1:0;
}
// eigen: namen die je zelf al gebruikte, nieuwste eerst, als {name,muscle,equip}. Die staan bij gelijke score vooraan,
// en een standaardoefening die je al onder een andere naam gebruikt komt er niet nog eens bij.
function zoek(tekst,eigen=[]){
  const q=plat(tekst),al=new Set(),lijst=[];
  for(const e of eigen){
    const k=plat(e.name);if(!k||al.has(k))continue;al.add(k);
    const s=vind(e.name);
    lijst.push({name:e.name,muscle:e.muscle||s?.muscle||'',equip:e.equip||s?.equip||'',helpt:s?.helpt||'',ook:s?[s.name,...s.ook]:[],eigen:true});
  }
  for(const o of LIJST)if(![o.name,...o.ook].some(n=>al.has(plat(n))))lijst.push({...o,eigen:false});
  if(!q){const e=lijst.filter(o=>o.eigen),r=lijst.filter(o=>!o.eigen);return[...e,...r.sort((a,b)=>a.name.localeCompare(b.name))]}
  return lijst.map((o,i)=>({o,i,s:past(o,q)})).filter(x=>x.s).sort((a,b)=>b.s-a.s||b.o.eigen-a.o.eigen||a.i-b.i).map(x=>x.o);
}
root.Oefeningen={LIJST,vind,zoek,plat};
if(typeof module!=='undefined')module.exports=root.Oefeningen;
})(typeof window!=='undefined'?window:globalThis);
