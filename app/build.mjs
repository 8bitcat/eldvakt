// Bygger app/www/ – spelet som det ligger i appen (Capacitor, iOS). Spelet har inga byggsteg, så det här
// kopierar bara filerna och kontrollerar att inget hämtas utifrån (three.js och PeerJS ligger i vendor/).
//   node build.mjs       (körs av "npm run sync" och i codemagic.yaml)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const APP = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(APP, '..'), WWW = path.join(APP, 'www');
fs.rmSync(WWW, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });
for (const f of ['index.html', 'css', 'js', 'vendor', 'models', 'audio']) {
  if (!fs.existsSync(path.join(ROOT, f))) throw new Error(`saknas i spelet: ${f}`);
  fs.cpSync(path.join(ROOT, f), path.join(WWW, f), { recursive: true });
}
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
if (/(src|href)="https?:\/\//.test(html)) throw new Error('index.html hämtar något utifrån');
const antal = (function n(d) { let k = 0; for (const e of fs.readdirSync(d, { withFileTypes: true })) k += e.isDirectory() ? n(path.join(d, e.name)) : 1; return k; })(WWW);
const cfg = fs.readFileSync(path.join(ROOT, 'js', 'config.js'), 'utf8');
const ver = cfg.match(/VERSION = '([^']+)'/)?.[1];
// namnet under ikonen kommer från js/config.js (SHORT_NAME), det enda stället där namnet står
const kort = cfg.match(/SHORT_NAME = '([^']+)'/)?.[1];
if (!kort) throw new Error('SHORT_NAME saknas i js/config.js');
const capFil = path.join(APP, 'capacitor.config.json'), cap = JSON.parse(fs.readFileSync(capFil, 'utf8'));
if (cap.appName !== kort) { cap.appName = kort; fs.writeFileSync(capFil, JSON.stringify(cap, null, 2) + '\n'); }
const plistFil = path.join(APP, 'ios', 'App', 'App', 'Info.plist');
if (fs.existsSync(plistFil)) {
  const p = fs.readFileSync(plistFil, 'utf8'), ny = p.replace(/(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/, `$1${kort}$2`);
  if (ny !== p) fs.writeFileSync(plistFil, ny);
}
console.log(`✓ app/www byggd: ${antal} filer, spelversion ${ver}`);
