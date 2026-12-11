// Lägger in nya översättningar i js/i18n/<id>.js: läser tools/i18n/ny/<id>.json = { 'English': 'översättning' },
// slår ihop med tabellen (en ny översättning ersätter en gammal med samma nyckel), sorterar nycklarna och skriver
// tillbaka filen med sin första kommentarsrad. Kontrollera sedan med  node tools/i18n-nycklar.mjs --saknas <id>.
//   node tools/i18n-in.mjs <id> [<id> …]     (eller  --alla  för alla filer som finns i tools/i18n/ny/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NY = path.join(ROT, 'tools', 'i18n', 'ny');
let ids = process.argv.slice(2);
if (ids[0] === '--alla') ids = fs.readdirSync(NY).filter(f => /^[a-z]{2}\.json$/.test(f)).map(f => f.slice(0, 2));
if (!ids.length) { console.error('ange språk-id'); process.exit(2); }

const ph = s => (s.match(/\{[a-zA-Z]+\}/g) || []).sort().join(',');
let fel = 0;
for (const id of ids) {
  const fil = path.join(ROT, 'js', 'i18n', id + '.js');
  const nyFil = path.join(NY, id + '.json');
  const gammal = (await import(pathToFileURL(fil).href + '?t=' + Date.now())).default;
  const ny = JSON.parse(fs.readFileSync(nyFil, 'utf8'));
  let n = 0;
  for (const [k, v] of Object.entries(ny)) {
    if (typeof v !== 'string' || !v.trim()) { console.log(`${id}: tom översättning: ${k}`); fel++; continue; }
    if (ph(k) !== ph(v)) { console.log(`${id}: fel platshållare: ${k} → ${v}`); fel++; continue; }
    gammal[k] = v; n++;
  }
  const keys = Object.keys(gammal).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const huvud = fs.readFileSync(fil, 'utf8').split('\n')[0];
  const rader = keys.map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(gammal[k])},`);
  fs.writeFileSync(fil, `${huvud}\nexport default {\n${rader.join('\n')}\n};\n`);
  console.log(`${id}: ${n} nya, ${keys.length} totalt`);
}
process.exit(fel ? 1 : 0);
