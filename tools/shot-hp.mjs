// Provar livsstaplarna över väsendena (0.7.1): skadade skuggor, ett troll, en rövare, en boss och Rået, i skymningen.
//   node tools/serve.mjs & node tools/shot-hp.mjs     → shots/hp-*.png
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const out = fileURLToPath(new URL('../shots/', import.meta.url));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'sv' });
const p = await ctx.newPage();
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await p.goto('http://localhost:8931/?seed=7');
await p.evaluate(() => localStorage.clear()); await p.reload();
await p.waitForSelector('#menuMain:not([hidden])', { timeout: 90000 });
await p.click('#btnNew'); await p.waitForTimeout(300);
await p.click('#playSolo');
await p.waitForFunction(() => window.__eldvakt.G.started, null, { timeout: 30000 });
await p.evaluate(() => { for (const id of ['chapterCard', 'dawnCard']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.body.classList.remove('kort'); });
await p.evaluate(() => {
  const { G } = window.__eldvakt, s = G.sim, me = s.pl[G.myId];
  me.x = 18; me.z = 0; G.me.x = 18; G.me.z = 0; s.phase = 'night'; s.pt = 0.5; document.body.classList.add('night'); s.spawns = []; s.wx = { k: 'clear', i: 0, tk: 'clear', left: 999 }; s.stepWeather = () => {};
  const add = (type, dx, dz, f, o = {}) => { const hp = 20; s.cr.push({ id: s.cid++, type, x: me.x + dx, z: me.z + dz, rot: 0, hp: hp * f, mhp: hp, cd: 99, stun: 99, flee: 0, fa: 0, dir: 1, dash: 2, dashing: 0, ...o }); };
  add('skugga', 4, -3, 0.35); add('skugga', 5, 1, 1); add('troll', 7, 4, 0.7); add('rovare', 3, 4, 0.15, { raider: 1 });
  add('rae', 8, -6, 0.5, { st: 1, tt: 99, stareT: 0, tgt: G.myId });
});
await p.waitForTimeout(2500);
await p.screenshot({ path: out + 'hp-1.png' });
console.log(errs.length ? 'FEL ' + errs.join('\n') : 'inga fel');
await b.close();
