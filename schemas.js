// Kant-en-klare krachtschema's om uit te kiezen. Er komt pas iets in de eigen lijst als je een training toevoegt.
// Oefeningen, sets en herhalingen komen uit de bron die bij het schema staat. De Nederlandse uitleg is zelf geschreven.
// Schrijft de bron geen rust voor, of een marge, dan is hier een vaste waarde gekozen. kg blijft altijd leeg.
(root=>{
const low=s=>String(s??'').trim().toLowerCase();
// Naam, spiergroep, materiaal en andere namen voor dezelfde oefening. Gebruik je zo'n andere naam al, dan houdt de training die naam,
// zodat je geschiedenis en het gewichtsvoorstel doorlopen.
const OEF={
  squat:['Squat','Quadriceps','Barbell',['Barbell squat','Back squat']],
  front:['Front squat','Quadriceps','Barbell'],
  bench:['Bench Press','Borst','Barbell',['Bankdrukken','Barbell bench press']],
  ohp:['Overhead press','Schouders','Barbell',['Barbell overhead press']],
  dead:['Deadlift','Rug','Barbell',['Barbell deadlift']],
  row:['Barbell row','Rug','Barbell',['Bend over row','Bent over row','Bent-over row']],
  chin:['Chin-ups','Rug','Lichaamsgewicht',['Chin-up','Chinups']],
  pulldown:['Lat pulldown','Rug','Kabel',['Seated cable lateral pulldown']],
  cable:['Seated cable row','Rug','Kabel'],
  dbrow:['Roeien met halter','Rug','Dumbbell',['One-arm dumbbell row','Dumbbell row']],
  dbrow2:['Dumbbell bent-over row','Rug','Dumbbell'],
  incdb:['Incline dumbbell press','Bovenkant borst','Dumbbell'],
  incbb:['Incline bench press','Bovenkant borst','Barbell',['Incline barbell bench press']],
  floor:['Dumbbell floor press','Borst','Dumbbell'],
  fly:['Dumbbell fly','Borst','Dumbbell'],
  dbohp:['Seated dumbbell shoulder press','Schouders','Dumbbell',['Schouderpress dumbbell']],
  lat:['Lateral raise','Schouders','Dumbbell',['Dumbbell lateral raise']],
  face:['Rope face pull','Schouders','Kabel',['Face pull','Face pulls']],
  curl:['Biceps curl','Biceps','Dumbbell',['Dumbbell curl']],
  bbcurl:['Barbell curl','Biceps','Barbell'],
  hammer:['Hammer curl','Biceps','Dumbbell'],
  inccurl:['Incline dumbbell curl','Biceps','Dumbbell'],
  push:['Triceps pushdown','Triceps','Kabel'],
  over:['Overhead triceps extension','Triceps','Kabel'],
  skull:['Skull crusher','Triceps','Barbell',['Skullcrusher']],
  rdl:['Romanian deadlift','Hamstrings','Barbell',['Romanian deadlifts']],
  sldl:['Dumbbell stiff-leg deadlift','Hamstrings','Dumbbell'],
  press:['Leg press','Quadriceps','Machine'],
  legcurl:['Leg curl','Hamstrings','Machine',['Leg curls','Seated leg curl']],
  legext:['Leg extension','Quadriceps','Machine',['Leg extensions']],
  lunge:['Barbell lunge','Quadriceps','Barbell'],
  bulg:['Dumbbell Bulgarian split squat','Quadriceps','Dumbbell'],
  calf:['Standing calf raise','Kuiten','Machine',['Kuitheffen','Calf raises smith machine']],
  seatcalf:['Seated calf raise','Kuiten','Machine'],
  calfpress:['Calf press','Kuiten','Machine'],
  plank:['Plank','Core','Lichaamsgewicht'],
};
const MAX='Doe in je laatste set zoveel herhalingen als netjes lukt. Stop 1 of 2 herhalingen voor je niet meer kunt.';
const BEEN='Herhalingen per been.',ARM='Herhalingen per arm.',DUO='Wissel elke set af met Lateral raise.';
// Per oefening: sleutel, sets, herhalingen, rust in seconden, notitie.
const SCHEMAS=[
  {id:'basis',naam:'Basisschema',dagen:3,soort:'hele lichaam',niveau:'beginner',
    uitleg:'Wissel A en B af, met steeds een rustdag ertussen. Kort en simpel, met alleen grote oefeningen.',
    bron:'r/Fitness Basic Beginner Routine',url:'https://thefitness.wiki/routines/r-fitness-basic-beginner-routine/',
    trainingen:[
      ['Basis A',[['row',3,5,180,MAX],['bench',3,5,180,MAX],['squat',3,5,180,MAX]]],
      ['Basis B',[['chin',3,5,180,MAX+' Lukt het nog niet? Neem de lat pulldown.'],['ohp',3,5,180,MAX],['dead',3,5,180,MAX]]],
    ]},
  {id:'5x5',naam:'5x5',dagen:3,soort:'hele lichaam',niveau:'kracht',
    uitleg:'Wissel A en B af, met steeds een rustdag ertussen. Je squat elke training.',
    bron:'StrongLifts 5×5',url:'https://stronglifts.com/stronglifts-5x5/workout-program/',
    trainingen:[
      ['5x5 A',[['squat',5,5,180],['bench',5,5,180],['row',5,5,180]]],
      ['5x5 B',[['squat',5,5,180],['ohp',5,5,180],['dead',1,5,180]]],
    ]},
  {id:'dumbbell',naam:'Alleen dumbbells',dagen:3,soort:'hele lichaam',niveau:'beginner',
    uitleg:'Wissel A en B af. Handig voor thuis of een kleine sportschool.',
    bron:'Dumbbell Stopgap, u/Cammorak',url:'https://thefitness.wiki/reddit-archive/dumbbell-stopgap/',
    trainingen:[
      ['Dumbbells A',[['bulg',3,10,60,BEEN],['floor',3,10,60],['sldl',3,10,60],['plank',3,'30-60',60,'Tel seconden in plaats van herhalingen.']]],
      ['Dumbbells B',[['bulg',3,10,60,BEEN],['dbohp',3,10,60],['dbrow2',3,10,60],['plank',3,'30-60',60,'Tel seconden in plaats van herhalingen.']]],
    ]},
  {id:'gzclp',naam:'GZCLP',dagen:4,soort:'hele lichaam',niveau:'kracht',
    uitleg:'Elke training een zware, een middelzware en een lichte oefening. Doe de dagen op volgorde.',
    bron:'GZCLP, Cody Lefever',url:'https://thefitness.wiki/routines/gzclp/',
    trainingen:[
      ['GZCLP 1',[['squat',5,3,240,MAX],['bench',3,10,150],['pulldown',3,'15-25',90,MAX]]],
      ['GZCLP 2',[['ohp',5,3,240,MAX],['dead',3,10,150],['dbrow',3,'15-25',90,ARM+' '+MAX]]],
      ['GZCLP 3',[['bench',5,3,240,MAX],['squat',3,10,150],['pulldown',3,'15-25',90,MAX]]],
      ['GZCLP 4',[['dead',5,3,240,MAX],['ohp',3,10,150],['dbrow',3,'15-25',90,ARM+' '+MAX]]],
    ]},
  {id:'phul',naam:'PHUL',dagen:4,soort:'boven- en onderlichaam',niveau:'kracht en spiergroei',
    uitleg:'Twee zware dagen voor kracht en twee dagen met meer herhalingen voor spiergroei. Neem een rustdag na dag 2.',
    bron:'PHUL, Brandon Campbell',url:'https://www.muscleandstrength.com/workouts/phul-workout',
    trainingen:[
      ['PHUL Boven kracht',[['bench',3,'3-5',180],['incdb',3,'6-10',120],['row',3,'3-5',180],['pulldown',3,'6-10',120],['ohp',2,'5-8',120],['bbcurl',2,'6-10',90],['skull',2,'6-10',90]]],
      ['PHUL Benen kracht',[['squat',3,'3-5',180],['dead',3,'3-5',180],['press',3,'10-15',120],['legcurl',3,'6-10',90],['calf',4,'6-10',90]]],
      ['PHUL Boven spiergroei',[['incbb',3,'8-12',120],['fly',3,'8-12',90],['cable',3,'8-12',120],['dbrow',3,'8-12',90,ARM],['lat',3,'8-12',90],['inccurl',3,'8-12',90],['push',3,'8-12',90]]],
      ['PHUL Benen spiergroei',[['front',3,'8-12',120],['lunge',3,'8-12',120,BEEN],['legext',3,'10-15',90],['legcurl',3,'10-15',90],['seatcalf',3,'8-12',90],['calfpress',3,'8-12',90]]],
    ]},
  {id:'ppl',naam:'Push Pull Legs',dagen:6,soort:'trekken, duwen, benen',niveau:'spiergroei',
    uitleg:'Volgorde: Pull A, Push A, Benen, Pull B, Push B, Benen en dan een rustdag. Voor 3 dagen per week kan het ook.',
    bron:'Reddit PPL, u/Metallicadpa',url:'https://thefitness.wiki/reddit-archive/a-linear-progression-based-ppl-program-for-beginners/',
    trainingen:[
      ['PPL Pull A',[['dead',1,5,240,MAX],['pulldown',3,'8-12',120],['cable',3,'8-12',120],['face',5,'15-20',90],['hammer',4,'8-12',90],['curl',4,'8-12',90]]],
      ['PPL Push A',[['bench',5,5,240,MAX],['ohp',3,'8-12',120],['incdb',3,'8-12',120],['push',3,'8-12',60,DUO],['lat',3,'15-20',60],['over',3,'8-12',60,DUO],['lat',3,'15-20',60]]],
      ['PPL Benen',[['squat',3,5,240,MAX],['rdl',3,'8-12',120],['press',3,'8-12',120],['legcurl',3,'8-12',90],['calf',5,'8-12',90]]],
      ['PPL Pull B',[['row',5,5,240,MAX],['pulldown',3,'8-12',120],['cable',3,'8-12',120],['face',5,'15-20',90],['hammer',4,'8-12',90],['curl',4,'8-12',90]]],
      ['PPL Push B',[['ohp',5,5,240,MAX],['bench',3,'8-12',120],['incdb',3,'8-12',120],['push',3,'8-12',60,DUO],['lat',3,'15-20',60],['over',3,'8-12',60,DUO],['lat',3,'15-20',60]]],
    ]},
];
// De naam die je zelf al gebruikt gaat voor. namen: namen uit eerdere workouts, nieuwste eerst, en daarna uit je eigen trainingen.
function oefening(sleutel,namen=[]){
  const [name,muscle,equip,ook=[]]=OEF[sleutel],kan=[name,...ook].map(low);
  return{name:namen.map(n=>String(n).trim()).find(n=>kan.includes(low(n)))||name,muscle,equip};
}
// Een training zoals de app die opslaat.
function training([naam,lijst],namen){
  return{name:naam,type:'Kracht',exercises:lijst.map(([k,sets,reps,rest,note])=>({...oefening(k,namen),note:note||'',done:false,sets:Array.from({length:sets},()=>({reps,kg:0,rest}))}))};
}
root.Schemas={lijst:SCHEMAS,training};
if(typeof module!=='undefined')module.exports=root.Schemas;
})(typeof window!=='undefined'?window:globalThis);
