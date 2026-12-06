# ELDVAKT

Överlevnadsspel i low poly för iPhone och webbläsare. Håll lägerelden vid liv, samla ved, mat och skrot,
stanna i ljuset när natten kommer och tänd de fyra vårdkasarna ute i skogen. Ensam eller upp till sex ihop.

- `index.html`, `js/`, `css/` – spelet (three.js, inga byggsteg)
- `art/build_models.py` – bygger alla modeller i Blender och exporterar `models/*.glb` (+ `art/eldvakt_models.blend`)
- `tools/run_blender.py` – kör Blender i bakgrunden med det delade låset (en tung process åt gången)
- `tools/serve.mjs` – lokal webbserver: `node tools/serve.mjs` → http://localhost:8931
- `tools/sim-test.mjs` – spelreglerna utan grafik
- `tools/shot.mjs`, `tools/shot2.mjs`, `tools/mp-test.mjs` – provkörning i Chromium med skärmbilder i `shots/`

## Så hänger det ihop

- `js/world.js` – skogen ur ett frö (samma hos alla spelare)
- `js/sim.js` – reglerna: eld, dag och natt, väsen, vårdkasar. Körs bara hos värden.
- `js/net.js` – spela ihop via PeerJS med en kod på fyra bokstäver
- `js/gfx.js` – allt som syns
- `js/main.js` – meny, styrning, mätare

Modellerna har färg per yta (inga texturer). Magenta i spelarmodellen byts mot spelarens färg.
