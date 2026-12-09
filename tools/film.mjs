// Skärminspelningen till App Review (samma upplägg som moondust/tools/film.mjs). Apple vill se köpen: var de finns, att
// de går att köpa och «Restore purchases», och spelets funktioner. Filmen visar spelet på engelska, iPhone liggande:
//   menyn → Shop: köp en fackla för silver, köp 300 silver ($0.99), hela spelet ($1.99), Restore purchases →
//   Friends: vänkoden, lägg till en vän, vännen säger ja och syns inne med «Invite» → Play alone: facklan från
//   butiken följer med, hugga ved, lägga på elden → natten: Rået stirrar ur mörkret → gryningen efter natt 15:
//   betalrutan, Restore purchases, Buy the full game → natt 16.
//   node tools/serve.mjs &   sedan   node tools/film.mjs     → store/film/granskning.mp4 (gitignorerad)
//   --sek N   bara de första N sekunderna (prov)              --behall   spara bildrutorna i shots/film/
// Bildruta för bildruta: Playwrights låtsade klocka (page.clock) stegar spelet 1/30 s åt gången och varje ruta är en
// egen skärmbild, så filmen flyter i 30 bilder/s fast Chromium ritar i mjukvara. Ett låtsat NativePurchases
// (window.__test.plugg i js/kop.js) gör att köpen går den riktiga vägen genom kop.js. Vännerna går mot en egen
// wrangler dev (server/, port 8797) som skriptet startar och stoppar med sitt PID. En ring visar var fingret trycker.
// Noterna till granskaren säger bara att en skärminspelning av appen är bifogad.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');

const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv.slice(2), val = (n, d) => { const i = arg.indexOf('--' + n); return i >= 0 ? arg[i + 1] : d; };
const MAX_SEK = +val('sek', 0) || Infinity, BEHALL = arg.includes('--behall');
const W = 852, H = 393, FPS = 30;                       // iPhone liggande, 2× → 1704 × 786
const RUTOR = path.join(ROT, 'shots', 'film'), UT = path.join(ROT, 'store', 'film');
fs.rmSync(RUTOR, { recursive: true, force: true }); fs.mkdirSync(RUTOR, { recursive: true }); fs.mkdirSync(UT, { recursive: true });
const SKU = 'io.eightbitcat.eldvakt.';
const PRISER = { [SKU + 'fullgame']: '$1.99', [SKU + 'silver300']: '$0.99', [SKU + 'silver1000']: '$2.99', [SKU + 'silver2000']: '$4.99' };

// vänservern lokalt (som tools/vanner-test.mjs)
const VPORT = 8797, VS = `http://127.0.0.1:${VPORT}`, SRV = path.join(ROT, 'server');
fs.rmSync(path.join(SRV, '.wrangler-film'), { recursive: true, force: true });
const w = spawn('npx', ['wrangler', 'dev', '--port', String(VPORT), '--var', 'APNS_TEST:1', '--persist-to', '.wrangler-film'], { cwd: SRV, shell: true, stdio: 'ignore' });
const stoppaServern = () => { try { execSync(`taskkill /PID ${w.pid} /T /F`, { stdio: 'ignore' }); } catch { /* borta */ } };
const vpost = async (p, d) => (await fetch(VS + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) })).json();

let browser = null, n = 0, finger = null;
const sidfel = [];
try {
  for (let i = 0; i < 90; i++) { try { if ((await fetch(VS + '/')).ok) break; } catch { /* startar */ } await new Promise((r) => setTimeout(r, 1000)); }
  const astrid = await vpost('/ny', { namn: 'Astrid', lang: 'en' });
  if (!astrid.ok) throw new Error('vänservern svarar inte');

  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-US' });
  await ctx.addInitScript((pr) => {
    try { localStorage.setItem('eldvakt_lang', 'en'); localStorage.setItem('eldvakt_kop', JSON.stringify({ v: 1, full: false, silver: 60, kit: [], tx: [] })); } catch { /* ok */ }
    const agt = new Set();
    let tx = 0;
    window.__test = { plugg: {
      getProducts: async ({ productIdentifiers }) => ({ products: productIdentifiers.map((id) => ({ identifier: id, priceString: pr[id] })) }),
      purchaseProduct: async ({ productIdentifier }) => { if (productIdentifier.endsWith('fullgame')) agt.add(productIdentifier); return { productIdentifier, transactionId: 'film-' + (++tx) }; },
      restorePurchases: async () => ({}),
      getPurchases: async () => ({ purchases: [...agt].map((productIdentifier) => ({ productIdentifier, transactionId: 'film-full' })) }),
      addListener: () => ({ remove() {} }),
    } };
  }, PRISER);
  const p = await ctx.newPage();
  await p.clock.install();
  p.on('pageerror', (e) => sidfel.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/404|AudioContext/.test(m.text())) sidfel.push(m.text()); });
  await p.goto(`http://localhost:8931/?seed=7&vanserver=${encodeURIComponent(VS)}`, { timeout: 120000 });
  // laddningen: klockan går fram tills menyn syns
  for (let i = 0; i < 600 && !(await p.locator('#menuMain:not([hidden])').count()); i++) { await p.clock.runFor(100); await new Promise((r) => setTimeout(r, 50)); }
  await p.evaluate(() => {
    const r = document.createElement('div'); r.id = 'filmFinger';
    Object.assign(r.style, { position: 'fixed', left: '0', top: '0', width: '44px', height: '44px', margin: '-22px 0 0 -22px', borderRadius: '50%',
      border: '3px solid rgba(255,255,255,0.95)', background: 'rgba(255,255,255,0.28)', boxShadow: '0 0 12px rgba(0,0,0,0.5)', pointerEvents: 'none',
      zIndex: '2147483647', display: 'none' });
    document.body.appendChild(r);
  });

  const klar = () => n / FPS >= MAX_SEK;
  let bot = null;          // en funktion som körs i sidan före varje ruta (styr figuren)
  async function ruta(k = 1) {
    for (let i = 0; i < k && !klar(); i++) {
      await p.evaluate(([fi, b]) => {
        if (b) (0, eval)(`(${b})`)();
        const r = document.getElementById('filmFinger');
        if (!fi) { r.style.display = 'none'; return; }
        r.style.display = 'block'; r.style.left = fi.x + 'px'; r.style.top = fi.y + 'px';
        r.style.transform = `scale(${fi.s})`; r.style.opacity = String(fi.o);
      }, [finger, bot]);
      await p.clock.runFor(1000 / FPS);
      await p.screenshot({ path: path.join(RUTOR, `r${String(n++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 88 });
      if (finger) { finger.t++; finger.s = finger.t < 4 ? 1 - finger.t * 0.06 : 0.82 + (finger.t - 4) * 0.05; finger.o = Math.max(0, 1 - Math.max(0, finger.t - 6) * 0.2); if (finger.o <= 0) finger = null; }
    }
  }
  const sek = (s) => ruta(Math.round(s * FPS));
  async function tryck(sel, efter = 0.6) {
    if (klar()) return;
    const el = p.locator(sel).first();
    await el.evaluate((e) => e.scrollIntoView({ block: 'nearest' }));
    const b = await el.boundingBox(); if (!b) throw new Error('syns inte: ' + sel);
    finger = { x: b.x + b.width / 2, y: b.y + b.height / 2, t: 0, s: 1, o: 1 };
    await ruta(3);
    await el.dispatchEvent('click');
    await sek(efter);
  }
  async function rulla(sel, till, s = 1.2) {
    const steg = Math.round(s * FPS);
    const [fran, mal] = await p.evaluate(([sl, t]) => {
      const box = document.querySelector(sl), e = document.querySelector(t);
      const max = box.scrollHeight - box.clientHeight;
      const m = t === 'botten' ? max : t === 'toppen' ? 0 : box.scrollTop + e.getBoundingClientRect().top - box.getBoundingClientRect().top - 12;
      return [box.scrollTop, Math.max(0, Math.min(max, m))];
    }, [sel, till]);
    for (let i = 1; i <= steg && !klar(); i++) {
      const k = i / steg, y = fran + (mal - fran) * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
      await p.evaluate(([sl, yy]) => { document.querySelector(sl).scrollTop = yy; }, [sel, y]);
      await ruta(1);
    }
  }
  async function skriv(sel, text) {
    if (klar()) return;
    const b = await p.locator(sel).boundingBox();
    finger = { x: b.x + b.width / 2, y: b.y + b.height / 2, t: 0, s: 1, o: 1 };
    await ruta(3);
    for (let i = 1; i <= text.length; i++) { await p.locator(sel).fill(text.slice(0, i)); await ruta(3); }
  }

  // ---- menyn och namnet
  await p.locator('#name').fill('');
  await sek(1.5);
  await skriv('#name', 'Ada');
  await sek(1);
  // ---- butiken: en fackla för silver, 300 silver för $0.99, hela spelet, Restore purchases
  await tryck('#btnShop', 2);
  await tryck('#shopItems [data-id="torch"]', 2);
  await rulla('#shop', '#shopPackTitle', 1.5); await sek(1);
  await tryck('#shopPacks .item', 0.8);
  await rulla('#shop', 'toppen', 1); await sek(2);                         // «+300 silver – thank you!» och silvret överst
  await rulla('#shop', 'botten', 1.5); await sek(1.5);
  await tryck('#shopRestore', 0.5);
  await rulla('#shop', 'toppen', 1); await sek(1.5);
  await tryck('#shopClose', 1);
  // ---- vänner: vänkoden, lägg till Astrid, hon säger ja
  await tryck('#btnFriends', 2.5);
  await skriv('#frCode', astrid.vid.slice(0, 4) + '-' + astrid.vid.slice(4));
  await tryck('#frAddBtn', 2);
  const min = await p.evaluate(() => JSON.parse(localStorage.getItem('eldvakt_van')).vid);
  await vpost('/lagg-till', { vid: astrid.vid, hemlig: astrid.hemlig, namn: 'Astrid', lang: 'en', kod: min });
  await vpost('/lage', { vid: astrid.vid, hemlig: astrid.hemlig, namn: 'Astrid', lang: 'en', rum: null });
  await p.evaluate(() => window.__eldvakt.Van.uppdatera()); await sek(3);
  await tryck('#frClose', 1);
  // ---- ensam: facklan följer med, hugga ved och lägga på elden
  await tryck('#playSolo', 0.3);
  for (let i = 0; i < 100 && !(await p.evaluate(() => !!(window.__eldvakt.G.started && window.__eldvakt.G.sim))); i++) await p.clock.runFor(100);
  await sek(2.5);
  bot = (() => {
    const { G, input } = window.__eldvakt, s = G.sim, me = G.me, my = s.pl[G.myId];
    const mot = (x, z, d) => { const dx = x - me.x, dz = z - me.z, l = Math.hypot(dx, dz); if (l < d) { input.stick.x = input.stick.z = 0; return true; } input.stick.x = dx / l; input.stick.z = dz / l; return false; };
    input.btnUse = false;
    if (my.wood >= Math.min(my.cap, 6)) { if (mot(0, 0, 3.2) && G.target && G.target.t === 'fire') input.btnUse = true; return; }
    let best = null, bd = 1e9;
    G.world.objs.forEach((o, i) => { if (o.kind !== 'tree' || s.gone[i]) return; const d = Math.hypot(o.x - me.x, o.z - me.z); if (d < bd) { bd = d; best = o; } });
    if (best && mot(best.x, best.z, 1.7)) input.btnUse = true;
  }).toString();
  await sek(26);
  bot = null;
  await p.evaluate(() => { const i = window.__eldvakt.input; i.stick.x = i.stick.z = 0; i.btnUse = false; });
  // ---- natten: Rået stirrar ur mörkret
  await p.evaluate(() => {
    const { G } = window.__eldvakt, s = G.sim;
    s.day = 3; s.phase = 'night'; s.pt = 0.4; s.spawns = []; s.planNight = () => {}; document.body.classList.add('night');
    s.cr = s.cr.filter((c) => c.guard);
    s.cr.push({ id: s.cid++, type: 'rae', x: G.me.x - 3, z: G.me.z - 9, rot: 0.3, hp: 60, cd: 9, stun: 0, flee: 0, fa: 0, dir: 1, dash: 9, dashing: 0, st: 1, tt: 99, stareT: 0, tgt: G.myId, shy: false });
    window.__steg = s.stepCreatures; s.stepCreatures = () => {};
  });
  await sek(5);
  // ---- gryningen efter natt 15: betalrutan
  await p.evaluate(() => { const s = window.__eldvakt.G.sim; s.stepCreatures = window.__steg; s.cr = s.cr.filter((c) => c.guard); s.day = 16; s.phase = 'day'; s.pt = 0; document.body.classList.remove('night'); });
  await sek(3);
  await tryck('#payRestore', 2.5);
  await tryck('#payBuy', 3);
  await sek(3);
} finally {
  if (browser) await browser.close().catch(() => {});
  stoppaServern();
}
if (sidfel.length) { console.error('Fel i sidan:\n  ' + sidfel.join('\n  ')); process.exitCode = 1; }
const mp4 = path.join(UT, 'granskning.mp4');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(RUTOR, 'r%05d.jpg'),
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-preset', 'slow', '-movflags', '+faststart', mp4]);
console.log(`→ ${path.relative(ROT, mp4)}  ${(n / FPS).toFixed(1)} s, ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB`);
if (!BEHALL) fs.rmSync(RUTOR, { recursive: true, force: true });
