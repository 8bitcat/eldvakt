// OBS: provar menyn som den såg ut före 0.7.0 (#optResume, #resumeRow …). Menyn provas nu av tools/test-v7.mjs.
// Provar 0.5.0 i Chromium: svårighetsvalet i menyn, att det följer med i spelet och sparfilen, och en flock i natten.
// node tools/serve.mjs & node tools/test-v5.mjs
import { createRequire } from 'node:module';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const out = new URL('../shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = [];
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'FEL  ') + name, extra); if (!cond) process.exitCode = 1; };
const ctx = await b.newContext({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'sv-SE' });
const p = await ctx.newPage();
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await p.goto('http://localhost:8931/?seed=7');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.waitForSelector('#menuMain:not([hidden])', { timeout: 60000 });
ok('svårighetsraden syns vid nytt spel', await p.isVisible('#diffRow'));
await p.click('#diffRow [data-d="svar"]');
await p.screenshot({ path: out + 'v5-meny.png' });
await p.fill('#name', 'Carl'); await p.click('#playSolo');
await p.waitForFunction(() => window.__eldvakt.G.started, null, { timeout: 30000 });
ok('spelet startar på Svår', await p.evaluate(() => window.__eldvakt.G.sim.dk) === 'svar');
// natt 5 ute i mörkret med en flock skuggor
await p.evaluate(() => {
  const { G } = window.__eldvakt, s = G.sim;
  s.day = 5; s.phase = 'night'; s.pt = 0.4; s.spawns = []; s.cr = s.cr.filter(c => c.guard);
  G.me.x = 0; G.me.z = 30; s.pl.host.x = 0; s.pl.host.z = 30;
  const L = s.lights();
  for (let i = 0; i < 4; i++) s.spawn('skugga', L, false, { pack: 0 });
  for (const c of s.cr) if (c.type === 'skugga') { c.x = (Math.random() - 0.5) * 10; c.z = 30 + 9 + Math.random() * 3; }
  document.body.classList.add('night');
});
await p.waitForTimeout(2500);
await p.screenshot({ path: out + 'v5-flock.png' });
const hp = await p.evaluate(() => window.__eldvakt.G.sim.pl.host.hp);
ok('flocken når fram och gör skada', hp < 100, `liv ${Math.round(hp)}`);
await p.evaluate(() => window.__eldvakt.saveGame());
const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('eldvakt_save')).sim.diff);
ok('sparfilen minns svårigheten', saved === 'svar');
await p.reload(); await p.waitForSelector('#menuMain:not([hidden])', { timeout: 60000 });
ok('fortsätt-knappen visar svårigheten', (await p.textContent('#optResume')).includes('Svår'), await p.textContent('#optResume'));
ok('svårighetsraden göms när man fortsätter', !(await p.isVisible('#diffRow')));
ok('inga fel i konsolen', errs.length === 0, errs.slice(0, 3).join(' | '));
await b.close();
