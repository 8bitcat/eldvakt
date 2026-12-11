// OBS: provar menyn som den såg ut före 0.7.0 (#optResume, #resumeRow …). Menyn provas nu av tools/test-v7.mjs.
// Provar 0.2: sparfil + fortsätt, och att en gäst som tappar kontakten kommer tillbaka med sina saker.
import { createRequire } from 'node:module';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const out = new URL('../shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = [], res = {};
const watch = (p, tag) => { p.on('pageerror', e => errs.push(tag + ' PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(tag + ': ' + m.text()); }); };
const ready = p => p.waitForSelector('#menuMain:not([hidden])', { timeout: 60000 });
const started = p => p.waitForFunction(() => window.__eldvakt.G.started, null, { timeout: 30000 });

// 1. sparfil
const c1 = await b.newContext({ viewport: { width: 1280, height: 720 } });
const p1 = await c1.newPage(); watch(p1, 'spara');
await p1.goto('http://localhost:8931/?seed=7'); await ready(p1);
res.resumeFore = await p1.isVisible('#resumeRow');
await p1.click('#playSolo'); await started(p1);
await p1.evaluate(() => { const { G, saveGame } = window.__eldvakt; G.sim.day = 3; G.sim.pl.host.wood = 7; G.sim.pl.host.tools.torch = 1; G.sim.beacons[2].lit = true; G.sim.gone[5] = 1; saveGame(); });
await p1.reload(); await ready(p1);
res.resumeEfter = [await p1.isVisible('#resumeRow'), await p1.textContent('#optResume')];
await p1.click('#playSolo'); await started(p1); await p1.waitForTimeout(500);
res.laddat = await p1.evaluate(() => { const { G } = window.__eldvakt; const p = G.S.pl.host; return { day: G.S.day, wood: p.wood, torch: !!p.tools.torch, lit: G.S.beacons.map(b => b.lit), gone5: !!G.world.objs[5].gone }; });
await p1.screenshot({ path: out + 'v2-fortsatt.png' });
await c1.close();

// 2. återanslutning
const host = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); watch(host, 'värd');
const guest = await (await b.newContext({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true })).newPage(); watch(guest, 'gäst');
await host.goto('http://localhost:8931/?seed=7'); await guest.goto('http://localhost:8931/?seed=7'); await ready(host); await ready(guest);
if (await host.isVisible('#resumeRow')) await host.click('#optNew');
await host.fill('#name', 'Carl'); await host.click('#playHost'); await started(host);
const code = await host.evaluate(() => window.__eldvakt.G.code);
await guest.fill('#name', 'William'); await guest.fill('#code', code); await guest.click('#playJoin'); await started(guest);
await guest.waitForTimeout(800);
await host.evaluate(() => { const { G } = window.__eldvakt; const id = Object.keys(G.sim.pl).find(k => k !== 'host'); G.sim.pl[id].wood = 6; G.sim.pl[id].scrap = 4; });
await guest.waitForTimeout(600);
const id1 = await guest.evaluate(() => window.__eldvakt.G.myId);
// värden stänger kopplingen till gästen (som när nätet hackar)
await host.evaluate(() => { for (const c of window.__eldvakt.G.net.conns.values()) c.close(); });
await guest.waitForTimeout(1200);
res.venteruta = await guest.isVisible('#wait');
await guest.screenshot({ path: out + 'v2-tappat.png' });
await guest.waitForFunction(() => !window.__eldvakt.G.rejoining, null, { timeout: 40000 });
await guest.waitForTimeout(800);
res.tillbaka = await guest.evaluate(() => { const { G } = window.__eldvakt; const p = G.S.pl[G.myId]; return { nyttId: G.myId, wood: p.wood, scrap: p.scrap, spelare: Object.keys(G.S.pl).length, vanta: !document.getElementById('wait').hidden }; });
res.tillbaka.bytteId = res.tillbaka.nyttId !== id1;
res.vardSer = await host.evaluate(() => Object.values(window.__eldvakt.G.S.pl).map(p => `${p.n}:${p.wood}`));
// natt med troll – den röda ringen
await host.evaluate(() => { const { G } = window.__eldvakt; G.sim.day = 4; G.sim.pt = 0.999; });
await host.waitForTimeout(2500);
await host.evaluate(() => { const { G } = window.__eldvakt; G.sim.spawns = []; G.sim.spawn('troll', []); const c = G.sim.cr.at(-1); c.x = 11; c.z = 4; G.sim.spawn('skugga', []); const d = G.sim.cr.at(-1); d.x = 10; d.z = -4; G.me.x = 5; G.me.z = 1; });
await host.waitForTimeout(1500);
await host.screenshot({ path: out + 'v2-troll.png' });
console.log(JSON.stringify({ ...res, errs }, null, 1));
await b.close();
