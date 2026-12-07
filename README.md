# ELDVAKT

Överlevnadsspel i low poly för iPhone och webbläsare. Håll lägerelden vid liv, samla ved, mat och skrot,
stanna i ljuset när natten kommer och tänd de fyra vårdkasarna ute i skogen. Ensam eller upp till sex ihop.

- `index.html`, `js/`, `css/` – spelet (three.js, inga byggsteg)
- `art/build_models.py` – bygger alla modeller i Blender och exporterar `models/*.glb` (+ `art/eldvakt_models.blend`)
- `tools/run_blender.py` – kör Blender i bakgrunden med det delade låset (en tung process åt gången)
- `tools/serve.mjs` – lokal webbserver: `node tools/serve.mjs` → http://localhost:8931
- `tools/sim-test.mjs` – spelreglerna utan grafik · `tools/rae-test.mjs` – Rået · `tools/world-test.mjs` – vakter, skatter, bossar, rövare, sista natten
- `tools/shot.mjs`, `tools/shot2.mjs`, `tools/mp-test.mjs`, `tools/test-v2.mjs`, `tools/shot-rae.mjs`, `tools/shot-v4.mjs` – provkörning i Chromium med skärmbilder i `shots/`

## Så hänger det ihop

- `js/world.js` – skogen ur ett frö (samma hos alla spelare)
- `js/sim.js` – reglerna: eld, dag och natt, väsen, vårdkasar. Körs bara hos värden.
- `js/net.js` – spela ihop via PeerJS med en kod på fyra bokstäver
- `js/gfx.js` – allt som syns
- `js/main.js` – meny, styrning, mätare

Modellerna har färg per yta (inga texturer). Magenta i spelarmodellen byts mot spelarens färg.

## Väsendena

- **Skuggor** varje natt, fler för varje natt och spelare. Tvekar för facklan.
- **Troll** från natt 3: långsamma, tåliga och slår hårt.
- **Rået**: hörs långt innan det syns (knäckta kvistar, ett sjunkande läte, knackningar på stammar, ljudet kommer
  från rätt håll), smyger fram och ställer sig åt sidan och stirrar med röda ögon, och rusar sedan fram. Ljuset
  stoppar det, facklan skrämmer oftast bort det och ett slag driver bort det en stund. Natt 1 tittar det bara.
- **Vättar** vaktar vårdkasarna (2, 3, 4 och 5 st, troll vid de två sista) och skattkistorna. De vaktar dag som natt
  och flyr när vårdkasen tänds.
- **Bossar**, en i varje del av skogen: Stentrollet (slår i marken), Vättekungen (kallar på vättar), Råmodern
  (rusar) och Skuggfursten (dyker upp bakom en). Den som fäller en boss får en eldsjäl som får elden att växa.
- **Rövare** från natt 3: människor som inte är rädda för ljuset. Går på spelarna, annars på elden och släcker den.
  Några först, fler för varje natt; från natt 6 har några pilbåge.

## Striden och svårigheten (0.5.0)

- Ett slag knuffar bara fienden en liten bit (0,35 m, troll och bossar knappt alls) och stoppar den kort. Den hinner
  fram igen före nästa slag och slår tillbaka. Förut nådde den aldrig fram.
- Skuggorna jagar i flockar om tre–fyra från samma håll och sprider sig runt den de jagar. Rövare kommer från sidorna.
- Fiendernas liv och skada växer för varje natt, och en stor eld lockar mer (nattens styrka = dag + eldnivå − 2).
- Man läker 1,4 liv/s i ljuset, bara mätt och inte inom 5 s efter en träff. Mat läker 6. Den som faller tappar
  sin ved och halva skrotet, och det tar 14 s och 20 bränsle att vakna.
- Bossarna har mer liv och blir rasande vid halva livet.
- Svårighet väljs vid nytt spel: **Normal**, **Svår** och **Mardröm** (mer liv, skada, fler fiender, sämre läkning,
  snabbare hunger). Sista natten kommer tidigast natt 10, 12 eller 15, även om alla vårdkasar brinner tidigare.
- `tools/strid-test.mjs` mäter striden, `tools/test-v5.mjs` provar menyn och sparfilen i Chromium.

## Elden, skatterna och slutet

- Elden har fem nivåer och eldstaden byggs om för varje (större ring, härd, resta stenar, stort bål). Nivå 4 och 5
  ger nya saker vid arbetsbänken (läderrustning, glödsvärd).
- Fyra skattkistor vid gravhögar: Lyktan, Ringbrynjan, Vindkängorna, Bärnstensamuletten.
- När alla fyra vårdkasar brinner kommer den sista natten: längre, med allt på en gång. Klarar ni er till gryningen
  har ni vunnit.
