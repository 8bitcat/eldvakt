// Bilder på Rået: närmar sig i mörkret, stirrar, rusar (Chromium, mjukvarurendering).
import { createRequire } from 'node:module';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const out = new URL('../shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errs = [];
const c = await b.newContext({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:8931/?seed=7');
await p.waitForSelector('#menuMain:not([hidden])', { timeout: 60000 });
await p.click('#btnNew'); await p.click('#playSolo');
await p.waitForFunction(() => window.__eldvakt.G.started);
// natt 2, spelaren står i mörkret 36 m från elden, bara Rået i skogen
await p.evaluate(() => {
  const { G } = window.__eldvakt, s = G.sim;
  G.me.x = 36; G.me.z = 4; G.me.r = 0;
  s.day = 2; s.phase = 'night'; s.pt = 0.3; s.spawns = []; s.cr = [];
  s.spawn('rae', s.lights());
  const r = s.cr[0]; r.x = 36 + 30; r.z = 4 - 14;
  window.__st = [];
  setInterval(() => { const r = s.cr[0]; if (r) window.__st.push(r.st); }, 200);
});
await p.waitForTimeout(3000);
await p.screenshot({ path: out + 'r1-smyger.png' });
await p.waitForFunction(() => window.__eldvakt.G.sim.cr[0] && window.__eldvakt.G.sim.cr[0].st === 1, null, { timeout: 60000 });
await p.waitForTimeout(1500);
await p.screenshot({ path: out + 'r2-stirrar.png' });
await p.waitForFunction(() => window.__eldvakt.G.sim.cr[0] && window.__eldvakt.G.sim.cr[0].st === 2, null, { timeout: 30000 });
await p.waitForTimeout(250);
await p.screenshot({ path: out + 'r3-rusar.png' });
// nära, med elden i bakgrunden: ögonen i ljuset
await p.evaluate(() => { const { G } = window.__eldvakt, s = G.sim, r = s.cr[0]; s.cr[0].st = 1; r.tt = 99; r.stareT = 0; r.x = 18; r.z = -3; G.me.x = 12; G.me.z = 3; s.pl.host.hp = 100; });
await p.waitForTimeout(1500);
await p.screenshot({ path: out + 'r4-nara-elden.png' });
console.log('lägen', JSON.stringify([...new Set(await p.evaluate(() => window.__st))]), 'fel', JSON.stringify(errs));
await b.close();
