// Provar 0.7.0 i Chromium: menyn (3D-lägret bakom, undersidorna, framsteg, inställningar, dagens gåva), ett nytt spel
// med uppdragsrutan och kapitelkortet, pausen, vädret (regn, storm med blixt, snö, dimma), runstenens ritual,
// Mörkrets herre och gryningskortet. Skärmbilder i shots/v7-*.png.
//   node tools/serve.mjs & node tools/test-v7.mjs [en|sv|…]
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const out = fileURLToPath(new URL('../shots/', import.meta.url));
const lang = process.argv[2] || 'sv';
const pre = lang === 'sv' ? 'v7-' : `v7-${lang}-`;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errs = [];
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'FEL  ') + name, extra); if (!cond) process.exitCode = 1; };
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: lang });
const p = await ctx.newPage();
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await p.goto('http://localhost:8931/?seed=7');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.waitForSelector('#menuMain:not([hidden])', { timeout: 90000 });
await p.waitForTimeout(2500);
await p.screenshot({ path: out + pre + 'meny.png' });
ok('menyn: inget sparat spel → ingen Fortsätt-knapp', await p.isHidden('#btnContinue'));
ok('dagens gåva kan hämtas', await p.isVisible('#dailyCard .btn'));
const s0 = await p.evaluate(() => window.__eldvakt.Kop.silver());
await p.click('#dailyCard .btn');
ok('dagens gåva ger silver', await p.evaluate(() => window.__eldvakt.Kop.silver()) > s0, `${s0} → ${await p.evaluate(() => window.__eldvakt.Kop.silver())}`);
await p.click('#btnFeats'); await p.waitForTimeout(400);
await p.screenshot({ path: out + pre + 'framsteg.png' });
ok('framsteg visar rang och bedrifter', (await p.$$('#ftList .feat')).length >= 10);
await p.click('#ftClose');
await p.click('#btnSettings'); await p.waitForTimeout(300);
await p.screenshot({ path: out + pre + 'installningar.png' });
await p.fill('#volMusic', '30'); await p.dispatchEvent('#volMusic', 'input');
ok('musikvolymen sparas', await p.evaluate(() => localStorage.getItem('eldvakt_vol_m')) === '0.3');
await p.click('#setClose');
await p.click('#btnNew'); await p.waitForTimeout(400);
await p.screenshot({ path: out + pre + 'nytt.png' });
await p.click('#btnTogether').catch(() => {});
await p.click('#scrNew .back'); await p.click('#btnTogether'); await p.waitForTimeout(300);
await p.screenshot({ path: out + pre + 'ihop.png' });
await p.click('#scrTogether .back'); await p.click('#btnNew');
await p.fill('#name', 'Carl'); await p.click('#playSolo');
await p.waitForFunction(() => window.__eldvakt.G.started, null, { timeout: 30000 });
await p.waitForTimeout(1800);
await p.screenshot({ path: out + pre + 'kapitel.png' });
ok('kapitelkortet visas vid start', await p.isVisible('#chapterCard'));
ok('uppdragsrutan visar Del 1', (await p.textContent('#qTitle')).includes('1'), await p.textContent('#quest'));
// vädret: regn på dagen
await p.evaluate(() => { const s = window.__eldvakt.G.sim; s.wx = { k: 'rain', i: 1, tk: 'rain', left: 999 }; s.pt = 0.3; });
await p.waitForTimeout(2500);
await p.screenshot({ path: out + pre + 'regn.png' });
// storm på natten med blixt
await p.evaluate(() => { const s = window.__eldvakt.G.sim; s.phase = 'night'; s.pt = 0.3; s.spawns = []; s.wx = { k: 'storm', i: 1, tk: 'storm', left: 999 }; s.boltT = 0; document.body.classList.add('night'); });
await p.waitForTimeout(2400);
await p.screenshot({ path: out + pre + 'storm.png' });
// snö
await p.evaluate(() => { const s = window.__eldvakt.G.sim; s.phase = 'day'; s.pt = 0.4; s.wx = { k: 'snow', i: 1, tk: 'snow', left: 999 }; document.body.classList.remove('night'); });
await p.waitForTimeout(2500);
await p.screenshot({ path: out + pre + 'sno.png' });
// dimma
await p.evaluate(() => { const s = window.__eldvakt.G.sim; s.wx = { k: 'fog', i: 1, tk: 'fog', left: 999 }; });
await p.waitForTimeout(2500);
await p.screenshot({ path: out + pre + 'dimma.png' });
// Del 3: ritualen vid runstenen på natten
await p.evaluate(() => {
  const { G } = window.__eldvakt, s = G.sim;
  s.ch = 2; s.beacons.forEach((b, i) => { b.lit = true; window.__eldvakt.gfx.setBeacon(i, true); });
  s.phase = 'night'; s.pt = 0.3; s.spawns = []; s.wx = { k: 'clear', i: 0, tk: 'clear', left: 999 }; document.body.classList.add('night');
  const st = G.world.runes[0]; G.me.x = s.pl.host.x = st.x + 1.6; G.me.z = s.pl.host.z = st.z + 1.2; s.pl.host.scrap = 10; s.pl.host.tools.mail = 1; s.runes[1] = 1;
  s.action('host', { k: 'use', t: 'rune', i: 0 });
});
await p.waitForTimeout(3500);
await p.screenshot({ path: out + pre + 'ritual.png' });
ok('ritualen visas med mätare', await p.isVisible('#ritual'));
// Del 5: Mörkrets herre vid elden
await p.evaluate(() => {
  const { G } = window.__eldvakt, s = G.sim;
  s.ch = 4; s.rite = null; s.cr = s.cr.filter(c => c.guard); G.me.x = 0; G.me.z = 6; s.pl.host.hp = 100;
  s.spawnLord(); const l = s.cr.find(c => c.lord); l.x = 2; l.z = 14;
});
await p.waitForTimeout(2500);
await p.screenshot({ path: out + pre + 'morkret.png' });
ok('bossmätaren visar Mörkrets herre', await p.isVisible('#boss'), await p.textContent('#bossName'));
// gryningen
await p.evaluate(() => { const s = window.__eldvakt.G.sim; s.cr = s.cr.filter(c => c.guard); s.phase = 'night'; s.pt = 0.9999; s.ns = { kills: 9, wood: 31 }; });
await p.waitForTimeout(1500);
await p.screenshot({ path: out + pre + 'gryning.png' });
ok('gryningskortet visas', await p.isVisible('#dawnCard'));
// pausen
await p.click('#btnPause'); await p.waitForTimeout(300);
await p.screenshot({ path: out + pre + 'paus.png' });
const t0 = await p.evaluate(() => window.__eldvakt.G.sim.t);
await p.waitForTimeout(1000);
ok('pausen stoppar spelet när man spelar ensam', await p.evaluate(() => window.__eldvakt.G.sim.t) === t0);
await p.click('#pauseResume');
// sparat spel → menyn visar Fortsätt och äventyret
await p.evaluate(() => window.__eldvakt.saveGame());
await p.goto('http://localhost:8931/'); await p.waitForSelector('#menuMain:not([hidden])', { timeout: 90000 });
await p.waitForTimeout(2000);
await p.screenshot({ path: out + pre + 'meny-sparat.png' });
ok('Fortsätt visar natten och delen', (await p.textContent('#contSub')).length > 3, await p.textContent('#contSub'));
const ljud = await p.evaluate(() => window.__eldvakt.sfx.loaded());
console.log('ljudfiler laddade:', ljud);
ok('inga fel i konsolen', errs.length === 0, errs.slice(0, 5).join(' | '));
await b.close();
