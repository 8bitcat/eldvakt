// Provar 0.6.0 i Chromium: språket, butiken (silver → startsaker → med i spelet), silverköp och betalrutan efter
// natt 15 med ett låtsat NativePurchases (window.__test), och att köpet låter spelet fortsätta.
//   node tools/serve.mjs & node tools/test-v6.mjs
import { createRequire } from 'node:module';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const out = new URL('../shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = [];
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'FEL  ') + name, extra); if (!cond) process.exitCode = 1; };
const ny = async (locale, init) => {
  const ctx = await b.newContext({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p.goto('http://localhost:8931/?seed=7');
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.waitForSelector('#menuMain:not([hidden])', { timeout: 60000 });
  return p;
};
// en låtsad Apple: köpen går igenom direkt
const APPLE = () => {
  let n = 0;
  window.__test = { las: true, priser: { 'io.eightbitcat.eldvakt.fullgame': '$1.99', 'io.eightbitcat.eldvakt.silver300': '$0.99', 'io.eightbitcat.eldvakt.silver1000': '$2.99', 'io.eightbitcat.eldvakt.silver2000': '$4.99' },
    plugg: {
      getProducts: async () => ({ products: Object.entries(window.__test.priser).map(([identifier, priceString]) => ({ identifier, priceString })) }),
      purchaseProduct: async ({ productIdentifier }) => ({ productIdentifier, transactionId: 'tx' + (++n) }),
      restorePurchases: async () => ({}), getPurchases: async () => ({ purchases: [] }), addListener: () => {},
    } };
};

// 1. engelska (telefonens språk) och svenska
let p = await ny('en-US');
ok('engelska: menyn', (await p.textContent('#playSolo')) === 'Walk into the forest' && (await p.textContent('#title')).startsWith('Last Fire'), await p.textContent('#playSolo'));
await p.close();
p = await ny('sv-SE');
ok('svenska: menyn', (await p.textContent('#playSolo')) === 'Gå ut i skogen');

// 2. butiken: silver → fackla och vedbörda, de följer med in i spelet
await p.evaluate(() => { window.__eldvakt.Kop.laggTillSilver(100); });
await p.click('#btnShop');
await p.waitForSelector('#shop:not([hidden])');
ok('butiken visar silvret', (await p.textContent('#shopSilver')) === '100');
await p.click('#shopItems [data-id="torch"]');
await p.click('#shopItems [data-id="wood"]');
ok('fackla + vedbörda köpta för 60 silver', (await p.textContent('#shopSilver')) === '40' && (await p.textContent('#shopItems [data-id="torch"] .pr')).includes('✓'), await p.textContent('#shopMsg'));
await p.click('#shopItems [data-id="leather"]');
ok('för lite silver → säger till, inget dras', (await p.textContent('#shopSilver')) === '40', await p.textContent('#shopMsg'));
await p.screenshot({ path: out + 'v6-butik-sv.png' });
await p.click('#shopClose');
await p.click('#btnNew');
ok('menyn visar packningen', (await p.textContent('#kitRow')).includes('🔥'), await p.textContent('#kitRow'));
await p.fill('#name', 'Carl'); await p.click('#playSolo');
await p.waitForFunction(() => window.__eldvakt.G.started, null, { timeout: 30000 });
await p.waitForTimeout(500);
const pl = await p.evaluate(() => { const q = window.__eldvakt.G.sim.pl.host; return { torch: q.tools.torch, wood: q.wood, kit: window.__eldvakt.Kop.kit() }; });
ok('startsakerna är med i spelet och förbrukade', pl.torch === 1 && pl.wood === 10 && pl.kit.length === 0, JSON.stringify(pl));
// silver i gryningen
const s0 = await p.evaluate(() => window.__eldvakt.Kop.silver());
await p.evaluate(() => { const s = window.__eldvakt.G.sim; s.phase = 'night'; s.pt = 0.999; s.spawns = []; });
await p.waitForTimeout(800);
const s1 = await p.evaluate(() => window.__eldvakt.Kop.silver());
ok('gryningen ger silver', s1 > s0, `${s0} → ${s1}`);
await p.close();

// 3. appen (låtsad Apple): silverköp, betalrutan efter natt 15, köpet låter spelet fortsätta
p = await ny('sv-SE', APPLE);
await p.click('#btnShop'); await p.waitForTimeout(300);
ok('silverpaketen visar Apples pris', (await p.textContent('#shopPacks [data-id="silver2"] .pr')) === '$2.99');
await p.click('#shopPacks [data-id="silver2"]'); await p.waitForTimeout(300);
ok('silverköp → +1000', (await p.evaluate(() => window.__eldvakt.Kop.silver())) === 1000, await p.textContent('#shopMsg'));
ok('hela spelet går att köpa i butiken', await p.isVisible('#shopBuyFull'));
await p.screenshot({ path: out + 'v6-butik-app.png' });
await p.click('#shopClose');
await p.click('#btnNew'); await p.click('#playSolo');
await p.waitForFunction(() => window.__eldvakt.G.started, null, { timeout: 30000 });
await p.evaluate(() => { const s = window.__eldvakt.G.sim; s.day = 15; s.phase = 'night'; s.pt = 0.995; s.spawns = []; s.cr = s.cr.filter(c => c.guard); s.fire.fuel = 100; });
await p.waitForSelector('#pay:not([hidden])', { timeout: 10000 });
ok('betalrutan efter natt 15', (await p.textContent('#payBuy')).includes('$1.99'), await p.textContent('#payTitle'));
await p.screenshot({ path: out + 'v6-betalruta.png' });
const t0 = await p.evaluate(() => window.__eldvakt.G.sim.t);
await p.waitForTimeout(800);
ok('spelet står still vid rutan', (await p.evaluate(() => window.__eldvakt.G.sim.t)) === t0);
await p.click('#payBuy'); await p.waitForTimeout(500);
ok('köpet → rutan stängs och spelet går vidare', await p.isHidden('#pay') && (await p.evaluate(() => window.__eldvakt.G.sim.t)) > t0 && (await p.evaluate(() => window.__eldvakt.G.sim.full)));
await p.close();

// 4. arabiska: höger till vänster
p = await ny('ar-SA');
const dir = await p.evaluate(() => document.documentElement.dir);
ok('arabiska skrivs från höger', dir === 'rtl' || !(await p.evaluate(() => !!window.__eldvakt)), dir);
await p.close();
ok('inga fel i konsolen', errs.length === 0, errs.slice(0, 4).join(' | '));
await b.close();
