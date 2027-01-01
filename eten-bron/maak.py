"""Maakt de app "Eten" in de map eten/: de app uit de hoofdmap zonder Training en Dashboard, met een eigen opslag.
Verander eten/ dus niet met de hand. Pas de hoofdmap of eten-bron/ aan en draai daarna: python3 eten-bron/maak.py
Klopt een stuk tekst hieronder niet meer met de hoofdmap, dan stopt het script en blijft eten/ zoals het was."""
import hashlib, html, json, pathlib, re, shutil

BRON = pathlib.Path(__file__).resolve().parent
APP = BRON.parent
UIT = APP / 'eten'


def ruil(t, paren):
    for oud, nieuw in paren:
        assert t.count(oud) == 1, f'{t.count(oud)} keer gevonden: {oud[:90]}'
        t = t.replace(oud, nieuw)
    return t


def weg(t, begin, eind):
    assert t.count(begin) == 1, begin
    i = t.index(begin)
    return t[:i] + t[t.index(eind, i) + len(eind):]


lees = lambda f: (APP / f).read_text()

# Het scherm
h = lees('index.html')
h = weg(h, '<section class="dash" aria-label="Dashboard">', '</section>\n')
h = weg(h, '  <button type="button" role="tab" id="tab-training"', '</button>\n')
h = weg(h, '  <button type="button" role="tab" id="tab-dashboard"', '</button>\n')
for s in ('oefeningen.js', 'schemas.js', 'horloge.js', 'dashboard/gegevens.js'):
    h = ruil(h, [(f'<script src="{s}"></script>\n', '')])
h = ruil(h, [
    ('<title>Eten &amp; training</title>', '<title>Eten</title>'),
    ('name="apple-mobile-web-app-title" content="Eten &amp; training"', 'name="apple-mobile-web-app-title" content="Eten"'),
    ('<script src="dashboard.js"></script>', '<script src="gewicht.js"></script>'),
    ("['training','dashboard','gewicht','recepten'].includes(t)", "['gewicht','recepten'].includes(t)"),
    # Zonder workouts is er niets verbrand: rechts van de ring staat het doel.
    ('<div><b id="burned">–</b><span>verbrand</span></div>', '<div><b id="goal">–</b><span>doel</span></div>'),
    ('<div class="doel"><span>doel</span><b id="goal">–</b></div>', '<b id="burned" hidden></b>'),
    ('<label class="chk"><input type="checkbox" id="sburn">', '<label class="chk" hidden><input type="checkbox" id="sburn">'),
    ('.empty{color:var(--mut);font-size:14px;padding:8px 0}', '.empty{color:var(--mut);font-size:14px;padding:8px 0}.card.empty{padding:16px}'),
    # Nieuwe gebruiker: eerst een eigen doel.
    ('  <div id="meals" class="eat"></div>', '  <button type="button" id="begin" class="note eat" hidden>Dit is een voorbeelddoel. Tik om je eigen doel in te vullen.</button>\n  <div id="meals" class="eat"></div>'),
    ("doelGelezen=true;render();", "doelGelezen=true;$('begin').hidden=s.exists;render();"),
    ("$('gear').onclick=openSet;", "$('gear').onclick=$('begin').onclick=openSet;"),
    ("if(Object.keys(o).some(k=>o[k]!==cfg[k]))", "if(!$('begin').hidden||Object.keys(o).some(k=>o[k]!==cfg[k]))"),
    ('id="son">Koppelen</button></div><p id="slet" class="hint let" role="status" hidden></p></div>', 'id="son">Koppelen</button></div><p id="slet" class="hint let" role="status" hidden></p><p class="hint"><a href="koppelen.html" target="_blank" rel="noopener" style="color:var(--acc)">Zo maak je een eigen Google Sheet</a></p></div>'),
    ("localStorage.getItem('dashboard-garmin')", "localStorage.getItem('eten-garmin')"),
    ('<button type="button" class="sec" id="rcdeel" hidden>Recepten delen</button>', ''),
    ('    <div class="btns"><button type="button" class="sec" id="kcopie" hidden>Koppelcode kopiëren</button></div>\n', ''),
    ('<p id="rcdeelm" class="hint" role="status" style="overflow-wrap:anywhere" hidden></p>', '''<h3>Recepten van iemand anders</h3>
    <p id="rbmsg" class="hint" role="status"></p>
    <div id="rbnew"><label for="rbcode">Receptcode</label><div class="vrow"><input type="text" id="rbcode" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="vscan" id="rbon">Koppelen</button></div></div>
    <div class="btns"><button type="button" class="sec" id="rboff" hidden>Stoppen</button></div>'''),
    ('<script src="gewicht.js"></script>', '<script src="gewicht.js"></script>\n<script src="receptbron.js"></script>'),
    ("const HALTER='halter';", "const HALTER='eten-halter';"),
    ("const RUIL='loop-geruild';", "const RUIL='eten-loop-geruild';"),
])

# De opslag. Beide apps staan op hetzelfde adres (github.io), dus elke naam in de browser moet anders zijn.
o = lees('opslag.js').replace("'herstel'", "'eten-herstel'").replace("app!=='eten-training'", "app!=='eten-app'")
o = ruil(o, [
    ("indexedDB.open('eten-training',1)", "indexedDB.open('eten-app',1)"),
    ("SENT='sheet-verstuurd'", "SENT='eten-sheet-verstuurd'"),
    ("const name='eten-training-'+day", "const name='eten-'+day"),
    ("{app:'eten-training',versie:1", "{app:'eten-app',versie:1"),
    ("'plan','recepten'];", "'plan','recepten','gewicht'];"),
    ("'plan','products'];", "'plan','products','gewicht'];"),
    ("  // Trainingen en maaltijden, op naam.\n", """  // Gewicht, op datum.
  for(const r of hasGew?j.gewicht:[]){
    const id=str(r[0]),p='gewicht/'+id;here.add(p);
    const kg=Math.round(num(r[1])*10)/10;
    if(kg<30||kg>300||wait(p))continue;
    if(mem.gewicht.get(id)?.kg!==kg)quiet.push(['gewicht',id,{kg}]);
  }
  // Trainingen en maaltijden, op naam.
"""),
    ("const hasProd=Array.isArray(j.producten);", "const hasProd=Array.isArray(j.producten),hasGew=Array.isArray(j.gewicht);"),
    ("plan:hasPlan,products:hasProd}", "plan:hasPlan,products:hasProd,gewicht:hasGew}"),
])
v = ruil(lees('voeding/voeding.js'), [("KEEP='voeding-online'", "KEEP='eten-voeding-online'")])

for naam, t in (('index.html', h), ('opslag.js', o), ('voeding.js', v), ('gewicht.js', (BRON / 'gewicht.js').read_text()), ('receptbron.js', (BRON / 'receptbron.js').read_text())):
    for k in re.findall(r"localStorage\.\w+Item\('([^']+)'", t):
        assert k.startswith('eten-'), f'{naam}: sleutel {k} is niet eigen'

m = json.loads(lees('manifest.webmanifest'))
m.update(name='Eten', short_name='Eten')

script = (BRON / 'sheet-script.txt').read_text()
k = ruil((BRON / 'koppelen.html').read_text(), [('__SCRIPT__', html.escape(script))])

if UIT.exists():
    shutil.rmtree(UIT)
(UIT / 'voeding').mkdir(parents=True)
for f, t in {'index.html': h, 'opslag.js': o, 'voeding/voeding.js': v, 'koppelen.html': k,
             'manifest.webmanifest': json.dumps(m, indent=1, ensure_ascii=False)}.items():
    (UIT / f).write_text(t)
for f in ('vast.js', 'training.js', 'kracht.js', 'vegen.js', 'recepten.js', 'jakarta.woff2',
          'voeding/basis.csv', 'voeding/producten.csv', 'voeding/voeding.css', 'voeding/zxing.min.js'):
    shutil.copyfile(APP / f, UIT / f)
for f in ('gewicht.js', 'receptbron.js', 'icoon-180.png', 'icoon-192.png', 'icoon-512.png'):
    shutil.copyfile(BRON / f, UIT / f)

# De service worker van de hoofdmap, met een eigen cache.
som = lambda f: hashlib.sha256((UIT / f).read_bytes()).hexdigest()[:12]
lijst = {f: som(f) for f in sorted(p.relative_to(UIT).as_posix() for p in UIT.rglob('*') if p.is_file())}
lijst['./'] = lijst['index.html']
sw = lees('sw.js').replace('eten-training-', 'eten-app-')
sw = re.sub(r'const FILES=\{.*\};', lambda _: 'const FILES=' + json.dumps(lijst) + ';', sw)
versie = hashlib.sha256((json.dumps(lijst) + re.sub(r"const CACHE='.*'", '', sw)).encode()).hexdigest()[:10]
sw, n = re.subn(r"const CACHE='eten-app-\w+'", f"const CACHE='eten-app-{versie}'", sw)
assert n == 1
(UIT / 'sw.js').write_text(sw)
print(len(lijst) - 1, 'bestanden, versie', versie)
