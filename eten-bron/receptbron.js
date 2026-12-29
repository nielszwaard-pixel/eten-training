// Recepten van iemand anders: komen vanzelf mee uit diens Google Sheet, met een code waarmee alleen recepten te lezen zijn.
// Ze krijgen gedeeld:true en een id dat met g_ begint. Eigen recepten blijven er los naast staan.
{
const $=i=>document.getElementById(i),KEY='eten-receptbron',O=window.Opslag;
let bron=null,bezig=false,op=0,fout='';
try{bron=JSON.parse(localStorage.getItem(KEY))}catch(e){}
const onthoud=()=>{try{bron?localStorage.setItem(KEY,JSON.stringify(bron)):localStorage.removeItem(KEY)}catch(e){}};
const alle=async()=>(await(await window.claude.use('db')).collection('recepten').get()).docs.map(d=>[d.id,d.data()]).filter(x=>x[1].gedeeld);
function toon(){
  $('rbnew').hidden=!!bron;$('rboff').hidden=!bron;
  $('rbmsg').textContent=fout||(!bron?'Plak een receptcode om de recepten van iemand anders hier vanzelf bij te houden.':bron.op?(bron.n===1?'1 recept':bron.n+' recepten')+', voor het laatst bijgewerkt op '+new Date(bron.op).toLocaleString('nl-NL',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+'.':'Recepten ophalen…');
}
async function haal(){
  if(!bron||bezig||!navigator.onLine||Date.now()-op<20000)return;
  bezig=true;op=Date.now();const van=bron;
  try{
    const j=await O.call(van,{actie:'recepten',stand:van.stand||''});
    if(bron!==van)return;
    if(!j.ok){fout=j.fout==='sleutel'?'Deze receptcode werkt niet. Vraag om een nieuwe code.':'De recepten zijn nu niet op te halen. De app probeert het vanzelf opnieuw.';return}
    if(Array.isArray(j.recepten)){
      const oud=new Map(await alle()),lijst=[];
      for(const r of j.recepten){
        const id='g_'+r[0],o=oud.get(id),d={...O.recept(r),gedeeld:true,...(o?.bewaard?{bewaard:true}:{})};
        if(!o||O.recTekst({...o,bewaard:!!o.bewaard})!==O.recTekst({...d,bewaard:!!d.bewaard}))lijst.push(['recepten',id,d]);
        oud.delete(id);
      }
      // In één keer helemaal leeg is eerder een vergissing bij de ander.
      if(j.recepten.length||oud.size<3)for(const id of oud.keys())lijst.push(['recepten',id,null]);
      if(bron!==van)return;
      if(lijst.length)await O.schrijf(lijst);
      van.stand=j.stand;van.n=j.recepten.length;
    }
    van.n??=0;van.op=Date.now();fout='';onthoud();
  }catch(e){if(!van.op)fout='De recepten zijn nu niet op te halen. De app probeert het vanzelf opnieuw.'}
  finally{bezig=false;toon()}
}
$('rbon').onclick=()=>{
  const l=O.parseLink($('rbcode').value);
  if(!l){fout='Deze receptcode klopt niet. Kopieer hem in zijn geheel en probeer het opnieuw.';toon();return}
  $('rbcode').value='';fout='';bron={url:l.url,key:l.key};onthoud();op=0;toon();haal();
};
// De recepten blijven staan en zijn daarna van jezelf.
$('rboff').onclick=async()=>{
  bron=null;fout='';onthoud();toon();
  const l=(await alle()).map(([id,{gedeeld,...d}])=>['recepten',id,d]);if(l.length)await O.schrijf(l);
};
$('gear').addEventListener('click',toon);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)haal()});
addEventListener('focus',haal);addEventListener('online',haal);
setInterval(()=>{if(!document.hidden)haal()},5*60000);
toon();haal();
}
