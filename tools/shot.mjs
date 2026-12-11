// Provkör ensam-läget i Chromium och tar skärmbilder: node tools/shot.mjs
import { createRequire } from 'node:module';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const port = 8931, out = new URL('../shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await pg.goto(`http://localhost:${port}/?auto=solo&seed=7`);
await pg.waitForFunction(() => window.__eldvakt && window.__eldvakt.G.started, null, { timeout: 60000 });
await pg.waitForTimeout(2500);
await pg.screenshot({ path: out + '1-start.png' });
// gå ut till skogen och hugg
await pg.keyboard.down('KeyD'); await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2600); await pg.keyboard.up('KeyW'); await pg.keyboard.up('KeyD');
await pg.evaluate(() => { const { G } = window.__eldvakt; const t = G.world.objs.filter(o => o.kind === 'tree').sort((a, b) => Math.hypot(a.x - G.me.x, a.z - G.me.z) - Math.hypot(b.x - G.me.x, b.z - G.me.z))[0]; G.me.x = t.x - 1.2; G.me.z = t.z + 0.9; G.me.r = Math.atan2(t.x - G.me.x, t.z - G.me.z); });
await pg.waitForTimeout(300);
await pg.keyboard.down('Space'); await pg.waitForTimeout(700);
await pg.screenshot({ path: out + '2-hugg.png' });
await pg.waitForTimeout(5000); await pg.keyboard.up('Space');
const bag = await pg.evaluate(() => window.__eldvakt.G.S.pl.host.wood);
// tillbaka till elden, lägg på ved
await pg.evaluate(() => { const { G } = window.__eldvakt; G.me.x = 2.2; G.me.z = 2.2; G.me.r = -2.3; });
await pg.waitForTimeout(300); await pg.keyboard.press('Space'); await pg.waitForTimeout(600);
await pg.screenshot({ path: out + '3-eld.png' });
// natt med väsen
await pg.evaluate(() => { const { G } = window.__eldvakt; G.sim.day = 3; G.sim.pt = 0.995; });
await pg.waitForTimeout(16000);
await pg.screenshot({ path: out + '4-natt.png' });
await pg.evaluate(() => { const { G } = window.__eldvakt; G.me.x = 13; G.me.z = 6; G.sim.pl.host.tools.torch = 1; });
await pg.waitForTimeout(5000);
await pg.screenshot({ path: out + '5-natt-ute.png' });
const st = await pg.evaluate(() => { const { G } = window.__eldvakt; return { phase: G.S.phase, cr: G.S.cr.length, hp: G.S.pl.host.hp, fire: G.S.fire }; });
console.log(JSON.stringify({ bag, st, errs }, null, 1));
await b.close();
