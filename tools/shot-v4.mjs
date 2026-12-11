// Bilder: eldens fem nivåer, vakter vid vårdkasen, skattkistan, en boss, rövare med pilbågar på natten.
import { createRequire } from 'node:module';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const out = new URL('../shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = [];
const c = await b.newContext({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:8931/?seed=7');
await p.waitForSelector('#menuMain:not([hidden])', { timeout: 60000 });
await p.click('#playSolo');
await p.waitForFunction(() => window.__eldvakt.G.started);
const shot = async (name, fn, arg, ms = 1500) => { if (fn) await p.evaluate(fn, arg); await p.waitForTimeout(ms); await p.screenshot({ path: out + name }); };

// elden, nivå 1–5 (dag)
const only = process.argv[2];
if (!only) for (const lvl of [1, 2, 3, 4, 5]) await shot(`v4-eld${lvl}.png`, l => { const { G } = window.__eldvakt; G.me.x = 0; G.me.z = 5.5; G.me.r = Math.PI; G.sim.fire.lvl = l; G.sim.fire.fuel = 90; }, lvl, 900);
// elden nivå 5 på natten
if (!only) await shot('v4-eld5-natt.png', () => { const { G } = window.__eldvakt; G.sim.phase = 'night'; G.sim.pt = 0.4; G.sim.spawns = []; G.sim.cr = G.sim.cr.filter(c => c.guard); }, null, 1500);
// vakter vid vårdkase 3 (5 vättar + troll), dag
if (!only) await shot('v4-vakter.png', () => { const { G } = window.__eldvakt, s = G.sim; s.phase = 'day'; s.pt = 0.4; const b = G.world.beacons[3]; G.me.x = b.x * 0.86; G.me.z = b.z * 0.86; }, null, 2500);
// skattkistan vid gravhögen
if (!only) await shot('v4-skatt.png', () => { const { G } = window.__eldvakt; const ar = G.world.areas[2]; G.me.x = ar.chest.x * 0.8; G.me.z = ar.chest.z * 0.8 + 2; }, null, 2000);
// bossen: Vättekungen
if (!only || only === 'boss') await shot('v4-boss.png', () => { const { G } = window.__eldvakt; const l = G.world.areas[1].lair; G.me.x = l.x + 5; G.me.z = l.z + 7; G.sim.pl.host.hp = 100; }, null, 3000);
// rövare med pilbågar natt 8, spelaren vid elden
await shot('v4-rovare.png', () => {
  const { G } = window.__eldvakt, s = G.sim; G.me.x = 3; G.me.z = 3; s.pl.host.hp = 100; s.pl.host.tools.mail = 1;
  s.day = 8; s.phase = 'night'; s.pt = 0.15; s.fire.lvl = 3; s.fire.fuel = 90; s.cr = s.cr.filter(c => c.guard); s.planNight(); s.spawns = s.spawns.filter(x => x.type === 'rovare' || x.type === 'bagskytt');
  s.spawns.forEach(x => { x.at = 0.16; x.dir = 0.9; });
  setInterval(() => { s.pl.host.hp = 100; }, 500);
}, null, 21000);
await p.waitForTimeout(3000); await p.screenshot({ path: out + 'v4-rovare2.png' });
console.log('fel', JSON.stringify(errs));
await b.close();
