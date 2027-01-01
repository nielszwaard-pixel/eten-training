# Eten & training

Een eet- en trainingsdagboek als webapp. Alle gegevens die je invoert blijven op je eigen toestel.

Installeren op een iPhone: open de site in Safari, tik op Deel en kies "Zet op beginscherm".

## Eten, zonder training
In `eten/` staat een losse versie met alleen Eten, Recepten en Gewicht, met een eigen opslag en een eigen Google Sheet. Die map wordt gemaakt door `python3 eten-bron/maak.py` uit de bestanden in de hoofdmap. Pas `eten/` dus niet met de hand aan. Test: `node test/eten.cjs`.

## Recepten toevoegen via de Sheet
`gereedschap/recepten.py` zet recepten in het tabblad Recepten van de gekoppelde Sheet. De app haalt ze daar zelf op. De koppelcode komt uit de omgevingsvariabele `ETEN_KOPPELCODE` en hoort nooit in deze repo. Test: `python3 test/gereedschap_recepten.py`.

## Bronnen
- Productgegevens in `voeding/producten.csv`: [Open Food Facts](https://nl.openfoodfacts.org), onder de [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
- Basisproducten in `voeding/basis.csv` met een NEVO-code: Nederlands Voedingsstoffenbestand, [NEVO-online](https://nevo-online.rivm.nl) versie 2025/9.0, Rijksinstituut voor Volksgezondheid en Milieu (RIVM). Licentie: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.nl). De cijfers zijn een selectie en niet gewijzigd. Zout is berekend uit natrium. Regels zonder NEVO-code zijn geschatte gemiddelden.
- Kant-en-klare schema's in `schemas.js`: oefeningen, sets en herhalingen van vrij gepubliceerde programma's. De bron staat bij elk schema in het bestand en in de app. De uitleg is zelf geschreven.
- Oefeningenlijst in `oefeningen.js`: zelf samengesteld. De spiergroepen zijn vergeleken met [free-exercise-db](https://github.com/yuhonas/free-exercise-db).
- Barcodelezer: [ZXing](https://github.com/zxing-js/library).
- Lettertype: [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans), onder de SIL Open Font License.
