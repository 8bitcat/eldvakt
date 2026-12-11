# Last Fire: Survive the Night

Arbetsnamnet var Eldvakt (repot, bundle-id `io.eightbitcat.eldvakt`). Namnet står på ett enda ställe: `NAME` och
`SHORT_NAME` i `js/config.js`.

Överlevnadsspel i low poly för iPhone och webbläsare. Håll lägerelden vid liv, samla ved, mat och skrot,
stanna i ljuset när natten kommer och tänd de fyra vårdkasarna ute i skogen. Ensam eller upp till sex ihop. Natt 1–15 är gratis, hela spelet (till natt 99) är ett köp i appen.
Femton språk: en, sv, da, de, es, fr, id, it, nb, nl, pl, pt, tr, vi och ar (höger till vänster).

- `index.html`, `js/`, `css/` – spelet (three.js, inga byggsteg)
- `art/build_models.py` – bygger alla modeller i Blender och exporterar `models/*.glb` (+ `art/eldvakt_models.blend`)
- `tools/run_blender.py` – kör Blender i bakgrunden med det delade låset (en tung process åt gången)
- `tools/serve.mjs` – lokal webbserver: `node tools/serve.mjs` → http://localhost:8931
- `tools/sim-test.mjs` – spelreglerna utan grafik · `tools/rae-test.mjs` – Rået · `tools/world-test.mjs` – vakter, skatter, bossar, rövare, sista natten
- `tools/betal-test.mjs` – betalväggen, natt 99, silvret och startsakerna · `tools/test-v7.mjs` – menyn, delarna, vädret och pausen i Chromium · `tools/test-v6.mjs` – språken, butiken,
  köpen och betalrutan i Chromium · `tools/vanner-test.mjs` – vänner och inbjudan i Chromium mot en lokal vänserver
- `server/` – vänservern (Cloudflare Worker, lastfire.8bitcat.io): `node server/test.mjs` provar den lokalt,
  `bash tools/server-deploy.sh` lägger ut den
- `tools/i18n-nycklar.mjs` – samlar alla texter som ska översättas (`js/i18n/<språk>.js`)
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
- **Rövare** från natt 4 (förut 3): människor som inte är rädda för ljuset. Går på spelarna, annars på elden och släcker den.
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
  snabbare hunger). Från 0.6.0 är natt 99 den sista natten, se nedan.
- `tools/strid-test.mjs` mäter striden, `tools/test-v5.mjs` provar menyn och sparfilen i Chromium.

## Elden, skatterna och slutet

- Elden har fem nivåer och eldstaden byggs om för varje (större ring, härd, resta stenar, stort bål). Nivå 4 och 5
  ger nya saker vid arbetsbänken (läderrustning, glödsvärd).
- Fyra skattkistor vid gravhögar: Lyktan, Ringbrynjan, Vindkängorna, Bärnstensamuletten.
- Natt 99 är den sista natten: längre, med allt på en gång. Klarar ni er till gryningen har ni vunnit.

## Köp, silver och butiken (0.6.0)

- Natt 1–15 är gratis. I gryningen efter natt 15 kommer betalrutan; hela spelet kostar $1.99 och sparfilen ligger kvar.
  I ett rum gäller värdens köp. Natt 99 är sista natten, och svårigheten växer långsammare efter natt 15.
- Silver tjänas i varje gryning, för vårdkasar, bossar och skatter, och kan köpas i tre paket. Det köper startsaker i
  butiken i menyn (fackla, ryggsäck, yxa, spjut, rustning, ved, mat). Allt står i [docs/KOP.md](docs/KOP.md).

## Vänner (0.6.0)

- Varje spelare har en vänkod (XXXX-XXXX). Lägg till en vän med koden eller med «Bli vänner» i ett rum; när båda sagt
  ja ser man när vännen är inne och i vilket rum.
- «Bjud in» skickar en notis med rumskoden. Ett tryck på notisen (eller länken `https://lastfire.8bitcat.io/r/KOD`,
  `lastfire://rum/KOD`) öppnar spelet i rummet. Vännerna får en notis när man öppnar appen (högst var 30:e minut).
- Servern sparar bara vänkoden, en hash av den hemliga nyckeln, spelarnamnet, språket, när appen senast var öppen,
  vännerna, telefonens push-token och inbjudningar i en timme. Se kommentaren överst i `server/src/index.js`.

## Sex delar, väder, ljud och den nya menyn (0.7.0, appversion 1.1)

- **Huvuduppdraget i sex delar** (`CHAPTERS` i `js/config.js`): Vårdkasarna → Gravhögarnas skatter → Runstenarna →
  Skogens härskare → Mörkrets herre → Den sista natten. Delen räknas fram ur världen (`checkQuest` i `js/sim.js`), så
  en gammal sparfil hamnar direkt i rätt del. Uppdragsrutan uppe till vänster visar målen, pilarna pekar dit, och ett
  kapitelkort visas när en ny del börjar.
- **Runstenarna** (en vid varje vårdkase): väcks på natten med 4 skrot genom att stå kvar i 8 s medan rövare anfaller.
  Varje sten ger en varaktig kraft: Fehu (mer mat), Kenaz (elden brinner långsammare), Algiz (mindre skada), Sowilo
  (snabbare läkning).
- **Mörkrets herre** kommer i del 5: inte rädd för ljuset, kallar på skuggor, hoppar, slår i marken och kväver elden.
  Han drar sig undan i gryningen och kommer tillbaka med samma liv.
- **Väder** (`WEATHER`): klart, blåst, dimma, regn, åska och snö. Värden väljer, gästerna får det i ögonblicksbilden.
  Blåst och regn bränner veden fortare (mindre vid en stor eld), snö gör en hungrig, och vid åska kan blixten fälla
  ett träd nära en spelare. Träden vajar i vinden.
- **Ljudet** är gjort med lokala AI-modeller på grafikkortet: effekter, stötar och ambiens med Stable Audio Open 1.0
  (`tools/ljud/gen_ljud.py`), musiken med ACE-Step (`tools/ljud/gen_musik.py`). `tools/ljud/valj.py` lyssnar på
  varianterna med AudioSet-klassaren (AST), väljer de bästa och lägger dem som AAC i `audio/sfx|loop|music/`.
  Ambiensen blandas efter var man står: elden nära lägret, skogen dag och natt, vind, regn, åska och stegen.
- **Framsteg** (`js/framsteg.js`, localStorage): XP för nätter, ved, väsen, vårdkasar, bossar och delar; åtta ranger
  (Vandrare → Eldens herre), 16 bedrifter med silver som belöning och dagens gåva (10–60 silver, stiger dag för dag).
- **Notiser** (`js/notiser.js`, @capacitor/local-notifications): frågas först efter en överlevd natt, och bara om
  spelaren säger ja i spelets egen ruta. Högst tre påminnelser när man är borta: gåvan nästa kväll, elden efter 3 dagar,
  nästa del efter 7. Planeras om varje gång appen göms.
- **Menyn**: lägret i 3D bakom, Fortsätt / Nytt spel / Spela ihop, rang och dagens gåva på sidan, inställningar (musik,
  ljud, grafik, språk, notiser, återställ köp), paus mitt i spelet (stannar spelet när man spelar ensam).
- Prov: `tools/kapitel-test.mjs` (delarna, ritualen, Mörkrets herre, vädret, sparfilen) och `tools/test-v7.mjs [språk]`
  (menyn och allt nytt i Chromium med skärmbilder `shots/v7-*.png`). Översättningar läggs in med `tools/i18n-in.mjs`.
