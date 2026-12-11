// Provar spel ihop: en värd (dator) och en gäst (mobilskärm) via PeerJS. node tools/mp-test.mjs
import { createRequire } from 'node:module';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const out = new URL('../shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = [];
const mk = async (opts, tag) => { const c = await b.newContext(opts); const p = await c.newPage(); p.on('console', m => { if (m.type() === 'error') errs.push(tag + ': ' + m.text()); }); p.on('pageerror', e => errs.push(tag + ' PAGEERROR ' + e.message)); await p.goto('http://localhost:8931/?seed=7'); await p.waitForSelector('#menuMain:not([hidden])', { timeout: 60000 }); return p; };
const host = await mk({ viewport: { width: 1280, height: 720 } }, 'värd');
const guest = await mk({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, 'gäst');
await guest.screenshot({ path: out + 'm0-meny-mobil.png' });
await host.fill('#name', 'Carl'); await host.click('#playHost');
await host.waitForFunction(() => window.__eldvakt.G.started, null, { timeout: 30000 });
const code = await host.evaluate(() => window.__eldvakt.G.code);
await guest.fill('#name', 'William'); await guest.click('#colors button:nth-child(2)'); await guest.fill('#code', code.toLowerCase()); await guest.click('#playJoin');
await guest.waitForFunction(() => window.__eldvakt.G.started, null, { timeout: 30000 });
await guest.waitForTimeout(1500);
// gästen går med styrspaken och hugger med knappen
const gp0 = await guest.evaluate(() => ({ ...window.__eldvakt.G.me }));
await guest.touchscreen.tap(700, 300);   // knappen (inget mål än – ska inte krascha)
const cdp = await guest.context().newCDPSession(guest);
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
await touch('touchStart', 150, 250); await touch('touchMove', 210, 250); await guest.waitForTimeout(1500);
await guest.screenshot({ path: out + 'm1-gast-gar.png' });
await touch('touchEnd', 0, 0);
const gp1 = await guest.evaluate(() => ({ ...window.__eldvakt.G.me }));
await guest.evaluate(() => { const { G } = window.__eldvakt; const t = G.world.objs.filter(o => o.kind === 'tree').sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; G.me.x = t.x - 1.1; G.me.z = t.z + 0.8; G.me.r = Math.atan2(t.x - G.me.x, t.z - G.me.z); });
await guest.waitForTimeout(400);
const box = await guest.locator('#btnUse').boundingBox();
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 40, y: box.y + 40, id: 2 }] });
await guest.waitForTimeout(4500);
await guest.screenshot({ path: out + 'm2-gast-hugger.png' });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
const dbg = { guest: await guest.evaluate(() => { const { G, input } = window.__eldvakt; return { sw: G.me.sw, btn: input.btnUse, target: G.target && [G.target.label, G.target.id], pend: G.pending.length, open: G.net.hostConn.open }; }),
  host: await host.evaluate(() => { const { G } = window.__eldvakt; const t = G.world.objs.filter(o => o.kind === 'tree').sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; return { id: t.id, hp: G.sim.hp[t.id], gone: G.sim.gone[t.id], pl: Object.keys(G.sim.pl) }; }) };
console.log(JSON.stringify(dbg));
const seenByHost = await host.evaluate(() => { const { G } = window.__eldvakt; return Object.values(G.S.pl).map(p => ({ n: p.n, wood: p.wood, x: Math.round(p.x), z: Math.round(p.z) })); });
// värden: natt med troll, gästen ska se samma väsen
await host.evaluate(() => { const { G } = window.__eldvakt; G.sim.day = 4; G.sim.pt = 0.999; });
await host.waitForTimeout(3000);
await host.evaluate(() => { const { G } = window.__eldvakt; G.sim.spawn('troll', []); const c = G.sim.cr[G.sim.cr.length - 1]; c.x = 12; c.z = 5; G.sim.spawn('skugga', []); const d = G.sim.cr[G.sim.cr.length - 1]; d.x = 11; d.z = -4; G.me.x = 5; G.me.z = 1; });
await host.waitForTimeout(2500);
await host.screenshot({ path: out + 'm3-vard-natt-troll.png' });
await guest.evaluate(() => { const { G } = window.__eldvakt; G.me.x = 4; G.me.z = 3; });
await guest.waitForTimeout(1500);
await guest.screenshot({ path: out + 'm4-gast-natt.png' });
// rövare med pilbåge mot gästen: syns de och pilarna hos gästen?
await host.evaluate(() => { const { G } = window.__eldvakt, s = G.sim; s.spawnRaider({ type: 'bagskytt', dir: 0.3, wave: true }); const c = s.cr[s.cr.length - 1]; c.x = 14; c.z = 6; s.spawnRaider({ type: 'rovare', dir: 0.3 }); });
await guest.evaluate(() => { window.__arr = new Set(); setInterval(() => { for (const a of window.__eldvakt.G.S.ar || []) window.__arr.add(a[0]); }, 50); });
await guest.waitForTimeout(6000);
const g = await guest.evaluate(() => { const { G, gfx } = window.__eldvakt; return { phase: G.S.phase, cr: G.S.cr.length, types: [...new Set(G.S.cr.map(c => c[1]))], arrowsSeen: window.__arr.size, guestHp: G.S.pl[G.myId].hp, players: Object.keys(G.S.pl).length, wood: G.S.pl[G.myId].wood }; });
console.log(JSON.stringify({ code, moved: [gp0.x.toFixed(1), gp1.x.toFixed(1)], seenByHost, guest: g, errs }, null, 1));
await b.close();
