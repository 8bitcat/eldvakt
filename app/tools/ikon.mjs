// Gör appikonen (1024×1024) och startbilden (2732×2732) ur spelet självt: lägerelden en natt, med en skugga i skogsbrynet.
//   node tools/serve.mjs &   sedan   node app/tools/ikon.mjs      → app/bilder/AppIcon.png, app/bilder/splash.png
import { createRequire } from 'node:module';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../tools/_npm/'));
const { chromium } = require('playwright');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function bild(size, fil, cam, text) {
  const p = await (await b.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })).newPage();
  await p.goto('http://localhost:8931/?auto=solo&seed=7');
  await p.waitForFunction(() => window.__eldvakt && window.__eldvakt.G.started, null, { timeout: 60000 });
  await p.addStyleTag({ content: '#hud{display:none!important}' + (text ? '' : '') });
  await p.evaluate((cam) => {
    const { G, gfx } = window.__eldvakt;
    G.sim.phase = 'night'; G.sim.pt = 0.4; G.sim.day = 2; G.sim.planNight = () => {}; G.sim.spawns = [];
    G.sim.fire.lvl = 4; G.sim.fire.fuel = 100; G.sim.pl.host.tools.torch = 1;
    G.me.x = 2.3; G.me.z = 1.2; G.me.r = -0.9;
    G.sim.spawn('skugga', []); const c = G.sim.cr[0]; c.x = -6.5; c.z = -9.5; G.sim.stepCreatures = () => {}; c.rot = 0.6;
    gfx.camOverride = cam;
  }, cam);
  await p.waitForTimeout(2500);
  await p.screenshot({ path: path.join(HERE, '../bilder', fil), omitBackground: false });
  await p.close();
}
await bild(1024, 'AppIcon-raw.png', { pos: [4.6, 3.4, 8.6], look: [0.2, 1.5, 0] });
await bild(1366, 'splash-raw.png', { pos: [7, 7, 15], look: [0, 1.2, 0] });
await b.close();
console.log('klart');
