// Granskningsbilden till köpen (App Review ser den på varje köp): butiken (#shop) på engelska med hela spelet, de tre
// silverpaketen och Apples priser, som den ser ut innan något är köpt. Liggande 736 × 414 punkter × 3 = 2208 × 1242.
//   node tools/serve.mjs & node tools/iap-bild.mjs [--ut store/iap/butik.jpg]
// Webbläsaren har allt upplåst, så låset slås på med window.__test.las och priserna ges med window.__test.priser
// (js/kop.js). Körningen blir röd (och ingen bild skrivs) om ett pris saknas, «Restore» saknas eller sidan får ett fel.
// Sedan: node tools/asc-iap.mjs allt (eller bild store/iap/butik.jpg).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');

const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv.slice(2), val = (n, d) => { const i = arg.indexOf('--' + n); return i >= 0 ? arg[i + 1] : d; };
const UT = path.resolve(ROT, val('ut', 'store/iap/butik.jpg'));
const SKU = 'io.eightbitcat.eldvakt.';
// samma priser som tools/asc-iap.mjs och docs/KOP.md (USD, USA basland)
const PRISER = { [SKU + 'fullgame']: '$1.99', [SKU + 'silver300']: '$0.99', [SKU + 'silver1000']: '$2.99', [SKU + 'silver2000']: '$4.99' };

let browser = null, kod = 0;
try {
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 736, height: 414 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: 'en-US' });
  await ctx.addInitScript((priser) => {
    window.__test = Object.assign(window.__test || {}, { las: true, priser });
    try { localStorage.setItem('eldvakt_lang', 'en'); localStorage.setItem('eldvakt_kop', JSON.stringify({ v: 1, full: false, silver: 120, kit: [], tx: [] })); } catch { /* ok */ }
  }, PRISER);
  const p = await ctx.newPage();
  const fel = [];
  p.on('pageerror', (e) => fel.push('sidan: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) fel.push(m.text()); });
  await p.goto('http://localhost:8931/?seed=7', { timeout: 120000 });
  await p.waitForSelector('#menuMain:not([hidden])', { timeout: 120000 });
  await p.click('#btnShop');
  await p.waitForSelector('#shop:not([hidden])', { timeout: 10000 });
  await p.waitForTimeout(800);
  // köpen med riktiga pengar (silverpaketen, hela spelet, Återställ) ligger under startsakerna: rulla dit
  await p.evaluate(() => document.getElementById('shopPackTitle').scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(500);
  const text = await p.locator('#shop').innerText();
  const saknas = [...new Set(Object.values(PRISER))].filter((pr) => !text.includes(pr));
  if (saknas.length) throw new Error(`priserna ${saknas.join(', ')} syns inte i butiken (window.__test.priser läses inte?)`);
  if (!/restore/i.test(text)) throw new Error('«Restore purchases» syns inte i butiken');
  if (fel.length) throw new Error(fel.join(' | '));
  fs.mkdirSync(path.dirname(UT), { recursive: true });
  await p.screenshot({ path: UT, type: 'jpeg', quality: 90 });
  console.log(`✓ ${path.relative(ROT, UT)} (2208×1242, ${(fs.statSync(UT).size / 1e3).toFixed(0)} kB)`);
} catch (e) {
  console.log('✗', e.message); kod = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
}
process.exit(kod);
