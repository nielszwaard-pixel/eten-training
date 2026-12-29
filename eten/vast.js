// Maaltijden vastzetten op momenten en weekdagen.
// Bij een maaltijd staat dan vast: {m:['lunch'],d:[1,3]}, met d van maandag (1) tot en met zondag (7). Is d leeg, dan geldt het elke dag.
// In de Sheet is dat een extra regel bij de maaltijd, zoals "Vast: lunch op ma, wo".
{
const MOMENTEN=[['ontbijt','ontbijt'],['lunch','lunch'],['diner','diner'],['snack','tussendoortje 1'],['snack2','tussendoortje 2'],['snack3','tussendoortje 3']];
const DAGEN=['ma','di','wo','do','vr','za','zo'];
const DAG='(ma|di|wo|do|vr|za|zo)(?:andag|nsdag|ensdag|nderdag|ijdag|terdag|ndag)?';
// Vaste volgorde, zodat twee gelijke keuzes ook gelijk zijn. Zonder moment is er niets vastgezet.
function net(v){
  const m=MOMENTEN.map(x=>x[0]).filter(x=>v?.m?.includes(x)),d=[1,2,3,4,5,6,7].filter(x=>v?.d?.includes(x));
  return m.length?{m,d:d.length===7?[]:d}:null;
}
const wanneer=v=>v.d.length?'op '+v.d.map(x=>DAGEN[x-1]).join(', '):'elke dag';
const tekst=v=>(v=net(v))?v.m.map(x=>MOMENTEN.find(y=>y[0]===x)[1]).join(', ')+' '+wanneer(v):'';
const isRegel=s=>/^\s*vast\s*:/i.test(String(s??''));
const regel=v=>{const t=tekst(v);return t&&'Vast: '+t};
// Leest ook wat je zelf in de Sheet typt, zoals "Vast: ontbijt op maandag t/m vrijdag".
function lees(s){
  if(!isRegel(s))return null;
  const t=String(s).toLowerCase(),m=[],d=[];
  for(const [,a,n] of t.matchAll(/\b(ontbijt|lunch|diner|avondeten|snack|tussendoortje|tussendoor)(?:\s*([123])\b)?/g))
    m.push(a==='avondeten'?'diner':/^(snack|tussen)/.test(a)?'snack'+(n>1?n:''):a);
  const dag=x=>DAGEN.indexOf(x)+1;
  for(const [,a,b] of t.matchAll(new RegExp('\\b'+DAG+'\\b(?:\\s*(?:t/m|tot en met|-)\\s*'+DAG+'\\b)?','g'))){
    d.push(dag(a));
    if(b)for(let i=dag(a);i!==dag(b);d.push(i))i=i%7+1;
  }
  if(/\bweekend\b/.test(t))d.push(6,7);
  if(/\b(werkdagen|doordeweeks)\b/.test(t))d.push(1,2,3,4,5);
  // Er staat wel een dag, maar die is niet te lezen: dan liever niet vast dan op elke dag.
  if(!d.length&&/\bop\b/.test(t))return null;
  return net({m,d});
}
const geldt=(v,moment,datum)=>!!(v=net(v))&&v.m.includes(moment)&&(!v.d.length||v.d.includes(datum.getDay()||7));
window.Vast={MOMENTEN,DAGEN,net,tekst,isRegel,regel,lees,geldt};
}
