# Test van gereedschap/recepten.py met een nagemaakte Sheet: python3 test/gereedschap_recepten.py
import hashlib, json, pathlib, sys, threading, unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / 'gereedschap'))
import recepten as R

KEY = 'k' * 32
LEES = hashlib.sha256(('recepten:' + KEY).encode()).hexdigest()
KERN = ['naam', 'categorie', 'porties', 'tijd', 'kcal', 'p', 'c', 'f', 'ingredienten', 'stappen', 'bron']
D = {'naam': 'Soep', 'categorie': ['Lunch'], 'porties': 2, 'kcal': 300, 'ingredienten': ['1 ui'], 'stappen': ['Kook.'], 'ondertitel': 'met ui'}


class Sheet(BaseHTTPRequestHandler):
    rijen, kwijt = {}, False

    def log_message(self, *a): pass

    def do_GET(self):  # Google stuurt na een POST door naar een ander adres
        self.uit(Sheet.antwoord)

    def uit(self, o):
        self.send_response(200); self.end_headers(); self.wfile.write(json.dumps(o).encode())

    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        if b.get('actie') == 'recepten':
            o = {'ok': True, 'stand': 'x', 'recepten': list(self.rijen.values())} if b['sleutel'] == LEES else {'ok': False, 'fout': 'sleutel'}
        elif b['sleutel'] != KEY:
            o = {'ok': False, 'fout': 'sleutel'}
        else:
            for x in [] if Sheet.kwijt else b['items']:
                d = x['d']
                self.rijen[x['id']] = [x['id'], *[d.get(k, '') for k in KERN], json.dumps({k: v for k, v in d.items() if k not in KERN})]
            o = {'ok': True}
        Sheet.antwoord = o
        self.send_response(302); self.send_header('Location', '/echo'); self.end_headers()


class Test(unittest.TestCase):
    @classmethod
    def setUpClass(c):
        c.s = HTTPServer(('127.0.0.1', 0), Sheet); threading.Thread(target=c.s.serve_forever, daemon=True).start()
        c.url = f'http://127.0.0.1:{c.s.server_port}/'

    @classmethod
    def tearDownClass(c): c.s.shutdown(); c.s.server_close()

    def setUp(self): Sheet.rijen.clear(); Sheet.kwijt = False

    def test_toevoegen(self):
        self.assertEqual(R.zet(self.url, KEY, {'soep': D}), (1, 1))
        self.assertEqual(R.extra(Sheet.rijen['soep'])['ondertitel'], 'met ui')

    def test_bestaand_geweigerd(self):
        R.zet(self.url, KEY, {'soep': D})
        with self.assertRaisesRegex(R.Fout, 'Staat er al'): R.zet(self.url, KEY, {'soep': {**D, 'naam': 'Anders'}})
        self.assertEqual(Sheet.rijen['soep'][1], 'Soep')

    def test_bijwerken_houdt_bewaard(self):
        R.zet(self.url, KEY, {'soep': {**D, 'bewaard': True}})
        R.zet(self.url, KEY, {'soep': {**D, 'naam': 'Uiensoep'}}, True)
        self.assertEqual(Sheet.rijen['soep'][1], 'Uiensoep'); self.assertTrue(R.extra(Sheet.rijen['soep'])['bewaard'])

    def test_veel(self):
        self.assertEqual(R.zet(self.url, KEY, {f's{i}': D for i in range(120)}), (120, 120))

    def test_niet_aangekomen(self):
        Sheet.kwijt = True
        with self.assertRaisesRegex(R.Fout, 'Niet goed aangekomen: soep'): R.zet(self.url, KEY, {'soep': D})

    def test_verkeerde_sleutel(self):
        with self.assertRaisesRegex(R.Fout, 'sleutel'): R.zet(self.url, 'x' * 32, {'soep': D})

    def test_fout_recept_gaat_niet_weg(self):
        for w in ({'naam': ''}, {'stappen': []}, {'categorie': ['Diner']}, {'kcal': '300'}):
            with self.assertRaises(R.Fout): R.zet(self.url, KEY, {'soep': {**D, **w}})
        self.assertEqual(Sheet.rijen, {})

    def test_koppelcode(self):
        self.assertEqual(R.koppel(' "https://script.google.com/macros/s/AB-c/exec#' + KEY + '" ')[1], KEY)
        for c in (None, '', 'https://script.google.com/macros/s/AB/exec', 'https://kwaad.nl/macros/s/AB/exec#' + KEY):
            with self.assertRaises(R.Fout): R.koppel(c)


unittest.main()
