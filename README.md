# ELDVAKT

Överlevnadsspel i low poly för iPhone och webbläsare. Håll lägerelden vid liv, samla ved, mat och skrot,
stanna i ljuset när natten kommer och tänd de fyra vårdkasarna ute i skogen. Ensam eller upp till sex ihop.

- `index.html`, `js/`, `css/` – spelet (three.js, inga byggsteg)
- `art/build_models.py` – bygger alla modeller i Blender och exporterar `models/*.glb` (+ `art/eldvakt_models.blend`)
- `tools/run_blender.py` – kör Blender i bakgrunden med det delade låset (en tung process åt gången)
- `tools/serve.mjs` – lokal webbserver: `node tools/serve.mjs` → http://localhost:8931
- `tools/sim-test.mjs` – spelreglerna utan grafik · `tools/rae-test.mjs` – Rået i mörkret, i ljuset och mot facklan
- `tools/shot.mjs`, `tools/shot2.mjs`, `tools/mp-test.mjs`, `tools/test-v2.mjs`, `tools/shot-rae.mjs` – provkörning i Chromium med skärmbilder i `shots/`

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
