#!/usr/bin/env python3
"""Zet recepten in het tabblad Recepten van de Google Sheet. De app haalt ze daar zelf op.

  python3 gereedschap/recepten.py lijst                     toon wat er staat (id en naam)
  python3 gereedschap/recepten.py zet bestand.json          voeg toe; een bestaand id wordt geweigerd
  python3 gereedschap/recepten.py zet bestand.json --bijwerken   werk een bestaand id ook bij

Het bestand heeft dezelfde vorm als een back-up: {"data":{"recepten":{"<id>":{...}}}}.
De koppelcode staat in de omgevingsvariabele ETEN_KOPPELCODE, nooit in de repo of in een bestand.
"""
import hashlib, json, os, re, sys, time, urllib.request

CATS = ['Avondeten', 'Ontbijt', 'Lunch', 'Snacks', 'Borrel', 'Dessert']
GETALLEN = ['porties', 'tijd', 'wachttijd', 'kcal', 'kj', 'p', 'c', 'f']
MAX = 50  # per verzoek, zodat het script ruim binnen de tijd blijft


class Fout(Exception):
    pass


def koppel(code):
    m = re.fullmatch(r'["\'\s]*(https://script\.google\.com/macros/s/[\w-]+/exec)\s*#\s*([\w-]{16,})["\'\s]*', code or '')
    if not m:
        raise Fout('ETEN_KOPPELCODE ontbreekt of is niet de hele koppelcode (url, #, sleutel).')
    return m[1], m[2]


def vraag(url, sleutel, o):
    r = urllib.request.Request(url, json.dumps({'sleutel': sleutel, **o}).encode(), {'Content-Type': 'text/plain;charset=utf-8'})
    try:
        with urllib.request.urlopen(r, timeout=90) as x:
            j = json.load(x)
    except ValueError:
        raise Fout('De Sheet gaf geen geldig antwoord.')
    except OSError as e:
        raise Fout('De Sheet is niet bereikbaar: ' + type(e).__name__)
    if not isinstance(j, dict) or not j.get('ok'):
        raise Fout('De Sheet weigert het verzoek: ' + str(j.get('fout') if isinstance(j, dict) else 'onbekend'))
    return j


def haal(url, sleutel):
    # Met de afgeleide sleutel zijn alleen recepten te lezen, dus er komen geen andere gegevens mee.
    lees = hashlib.sha256(('recepten:' + sleutel).encode()).hexdigest()
    j = vraag(url, lees, {'actie': 'recepten', 'stand': ''})
    if not isinstance(j.get('recepten'), list):
        raise Fout('Het script in de Sheet kent nog geen recepten.')
    return {str(r[0]): r for r in j['recepten']}


def controleer(recepten):
    fout = []
    if not isinstance(recepten, dict) or not recepten:
        raise Fout('Geen recepten in het bestand.')
    for i, d in recepten.items():
        if not re.fullmatch(r'[\w-]{1,100}', i) or i.startswith('g_'):
            fout.append(f'{i}: ongeldig id')
        if not isinstance(d, dict):
            fout.append(f'{i}: geen recept')
            continue
        if not isinstance(d.get('naam'), str) or not d['naam'].strip():
            fout.append(f'{i}: naam ontbreekt')
        for k in ('ingredienten', 'stappen'):
            if not isinstance(d.get(k), list) or not d[k] or not all(isinstance(x, str) and x.strip() for x in d[k]):
                fout.append(f'{i}: {k} moet een gevulde lijst met tekst zijn')
        if not isinstance(d.get('categorie', []), list) or any(c not in CATS for c in d.get('categorie', [])):
            fout.append(f'{i}: categorie kan alleen zijn: ' + ', '.join(CATS))
        for k in GETALLEN:
            v = d.get(k)
            if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float)) or v < 0):
                fout.append(f'{i}: {k} is geen getal')
    if fout:
        raise Fout('\n'.join(fout))


def extra(rij):
    try:
        d = json.loads(rij[12])
        return d if isinstance(d, dict) else {}
    except (IndexError, TypeError, ValueError):
        return {}


def zet(url, sleutel, recepten, bijwerken=False):
    controleer(recepten)
    staat = haal(url, sleutel)
    dubbel = [i for i in recepten if i in staat]
    if dubbel and not bijwerken:
        raise Fout('Staat er al (gebruik --bijwerken): ' + ', '.join(dubbel))
    # Bij bijwerken blijft staan wat het bestand niet noemt, zoals of Niels het recept heeft bewaard.
    items = [{'c': 'recepten', 'id': i, 'd': {'ts': int(time.time() * 1000), **extra(staat.get(i, [])), **d}} for i, d in recepten.items()]
    for n in range(0, len(items), MAX):
        vraag(url, sleutel, {'items': items[n:n + MAX]})
    nu = haal(url, sleutel)
    mist = [i for i, d in recepten.items() if i not in nu or str(nu[i][1]).strip() != d['naam'].strip()]
    weg = [i for i in staat if i not in nu]
    if mist or weg:
        raise Fout('Niet goed aangekomen: ' + ', '.join(mist + weg))
    return len(recepten), len(nu)


def main(a):
    if not a or a[0] not in ('lijst', 'zet') or (a[0] == 'zet' and len(a) < 2):
        print(__doc__)
        return 2
    try:
        url, sleutel = koppel(os.environ.get('ETEN_KOPPELCODE'))
        if a[0] == 'lijst':
            for i, r in haal(url, sleutel).items():
                print(i, r[1], sep='\t')
        else:
            with open(a[1], encoding='utf-8') as f:
                n, totaal = zet(url, sleutel, json.load(f)['data']['recepten'], '--bijwerken' in a[2:])
            print(f'{n} gezet en teruggelezen; er staan nu {totaal} recepten in de Sheet.')
    except (Fout, OSError, KeyError, TypeError, ValueError) as e:
        print('Mislukt:', e, file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
