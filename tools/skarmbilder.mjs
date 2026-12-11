// Skärmbilderna till App Store ur det riktiga spelet: iPhone 6,3" liggande, 874 × 402 punkter × 3 = 2622 × 1206
// (APP_IPHONE_61). En mapp per språk, store/skarmbilder/<spelets språk-id>/iphone-<n>.png, som
// `node tools/asc-app.mjs bilder` laddar upp i nummerordning. Spelets egen HUD på bildens språk, inga tips.
//   node tools/serve.mjs &   sedan
//   node tools/skarmbilder.mjs                         engelska och svenska
//   node tools/skarmbilder.mjs --lang alla             alla 15 språk (--lang de,fr för några)
//   node tools/skarmbilder.mjs --lang en --bild 1,3    bara de bilderna      --ut shots/skarm   provbilder
// Varje bild är en egen sidladdning med frö 7. Scenen ställs upp direkt i reglerna (window.__eldvakt.G.sim): väsendena
// fryses (stepCreatures), så att bilden blir som den är tänkt. Ett fel i sidan gör körningen röd.
// Bilderna (de tre första syns i sökresultatet; Carl 2026-12-09: Rået ska synas tydligt, med glödande ögon i mörkret):
//   1 rae        natt: Rået står i skogsbrynet och stirrar med glödande ögon mot lägret, elden brinner bakom spelaren
//   2 natt       natt 6: tre spelare försvarar elden mot skuggor, ett troll och rövare med pilbåge
//   3 rusar      natt ute i skogen med fackla: Rået rusar fram ur mörkret
//   4 dag        dagen: hugga ved vid lägret, arbetsbänken, tälten
//   5 boss       Stentrollet vid sin gravhög
//   6 butik      butiken i menyn (startsaker och silver)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');

const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = 874, H = 402, SKALA = 3;
const arg = process.argv.slice(2), val = (n, d) => { const i = arg.indexOf('--' + n); return i >= 0 ? arg[i + 1] : d; };
const ALLA = ['en', 'sv', 'da', 'de', 'es', 'fr', 'id', 'it', 'nb', 'nl', 'pl', 'pt', 'tr', 'vi', 'ar'];
const SPRAK = val('lang', 'en,sv') === 'alla' ? ALLA : val('lang', 'en,sv').split(',');
const LOCALE = { sv: 'sv-SE', en: 'en-US', da: 'da-DK', de: 'de-DE', es: 'es-ES', fr: 'fr-FR', id: 'id-ID', it: 'it-IT', nb: 'nb-NO', nl: 'nl-NL', pl: 'pl-PL', pt: 'pt-BR', tr: 'tr-TR', vi: 'vi-VN', ar: 'ar-SA' };
const BARA = val('bild', '') ? val('bild', '').split(',').map(Number) : null;
const UTROT = path.resolve(ROT, val('ut', 'store/skarmbilder'));

// ---------------------------------------------------------------- scenerna (körs i sidan)
// Gemensamt: natt eller dag, eldens nivå, spelarens läge och saker. Väsendena läggs dit med cr() och fryses.
const FORBERED = () => {
  const { G, gfx } = window.__eldvakt, s = G.sim;
  s.spawns = []; s.planNight = () => {}; s.stepCreatures = () => {}; s.cr = s.cr.filter((c) => c.guard);
  s.wx = { k: 'clear', i: 0, tk: 'clear', left: 1e9 }; s.stepWeather = () => {};   // samma väder på alla språk
  window.__cr = (type, x, z, rot, extra = {}) => { const c = { id: s.cid++, type, x, z, rot, hp: 50, mhp: 50, cd: 9, stun: 0, flee: 0, fa: 0, dir: 1, dash: 9, dashing: 0, ...extra }; s.cr.push(c); return c; };
  window.__natt = (day, pt) => { s.day = day; s.phase = 'night'; s.pt = pt; document.body.classList.add('night'); };
  window.__spelare = (id, namn, farg, x, z, r, tools = {}) => { s.addPlayer(id, namn, farg, null, []); const p = s.pl[id]; Object.assign(p, { x, z, r, tools: { ...p.tools, ...tools } }); s.setPos(id, { x, z, r, mv: 0, sw: 0, tool: Object.keys(tools)[0] || 'axe' }); return p; };
  window.__jag = (x, z, r, tools = {}) => { G.me.x = x; G.me.z = z; G.me.r = r; Object.assign(s.pl[G.myId].tools, tools); if (tools.bag) s.pl[G.myId].cap = 20; };
  window.__kam = (pos, look) => { gfx.camOverride = pos ? { pos, look } : null; document.getElementById('arrows').style.display = 'none'; };
};
const SCENER = {
  rae: () => {
    const s = window.__eldvakt.G.sim;
    window.__natt(3, 0.45); s.fire.lvl = 3; s.fire.fuel = 90;
    window.__jag(-4.6, 3.4, -1.45, { torch: 1 });
    s.pl[window.__eldvakt.G.myId].wood = 6;
    window.__cr('rae', -11.5, 2.2, 1.45, { st: 1, tt: 99, stareT: 0, tgt: window.__eldvakt.G.myId, shy: false });
    window.__kam([0.8, 4.6, 8.2], [-9.5, 1.6, 1.2]);
  },
  natt: () => {
    const s = window.__eldvakt.G.sim;
    window.__natt(6, 0.5); s.fire.lvl = 4; s.fire.fuel = 100;
    window.__jag(3.5, 3.0, 0.9, { spear: 1 });
    window.__spelare('p2', 'Astrid', '#3b82f6', -3.0, 4.6, -1.9, { torch: 1 });
    window.__spelare('p3', 'Leo', '#22c55e', 0.8, 7.6, 0.3, { axe2: 1 });
    window.__cr('skugga', 8.2, 4.5, -1.9); window.__cr('skugga', 9.4, 2.0, -1.6); window.__cr('skugga', 7.0, 7.4, -2.4);
    window.__cr('troll', -6.2, 0.2, 2.0, { hp: 40, mhp: 40 });
    window.__cr('rovare', -5.6, 8.6, 2.2, { raider: 1 }); window.__cr('bagskytt', -7.6, 5.0, 1.7, { raider: 1 });
    window.__kam(null);
  },
  rusar: () => {
    const s = window.__eldvakt.G.sim;
    window.__natt(5, 0.6); s.fire.lvl = 2;
    window.__jag(28.5, 9.0, 3.0, { torch: 1 });
    window.__cr('rae', 31.0, 4.4, -0.4, { st: 2, tt: 1, stareT: 0, tgt: window.__eldvakt.G.myId, shy: false });
    window.__kam([26.0, 4.3, 14.4], [30.6, 1.7, 3.8]);
  },
  dag: () => {
    const s = window.__eldvakt.G.sim;
    s.day = 2; s.phase = 'day'; s.pt = 0.35; s.fire.lvl = 2; s.fire.fuel = 80;
    window.__jag(9, 6, 0.6, { bag: 1 });
    s.pl[window.__eldvakt.G.myId].wood = 14;
    window.__spelare('p2', 'Astrid', '#3b82f6', 5.5, 9.0, 1.2, { axe2: 1 });
    window.__kam(null);
  },
  boss: () => {
    const { G } = window.__eldvakt, s = G.sim;
    s.day = 4; s.phase = 'day'; s.pt = 0.8;
    const b = s.cr.find((c) => c.type === 'stentroll') || s.cr.find((c) => c.boss !== undefined);
    window.__boss = b && b.type;
    if (b) { b.angry = 1; window.__jag(b.x + 4.5, b.z + 4.5, -2.4, { spear: 1, leather: 1 }); b.rot = Math.atan2(G.me.x - b.x, G.me.z - b.z); }
    window.__kam(null);
  },
};

async function bild(browser, lang, nr, namn, ut) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SKALA, hasTouch: true, isMobile: true, locale: LOCALE[lang] });
  await ctx.addInitScript((l) => { try { localStorage.clear(); localStorage.setItem('eldvakt_lang', l); localStorage.setItem('eldvakt_kop', JSON.stringify({ v: 1, full: false, silver: 260, kit: [], tx: [] })); } catch { /* ok */ } }, lang);
  const p = await ctx.newPage();
  const fel = [];
  p.on('pageerror', (e) => fel.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/404|AudioContext/.test(m.text())) fel.push(m.text()); });
  try {
    if (namn === 'butik') {
      await p.goto('http://localhost:8931/?seed=7', { timeout: 120000 });
      await p.waitForSelector('#menuMain:not([hidden])', { timeout: 120000 });
      await p.click('#btnShop');
      await p.waitForSelector('#shop:not([hidden])');
      await p.waitForTimeout(800);
    } else {
      await p.goto('http://localhost:8931/?auto=solo&seed=7', { timeout: 120000 });
      await p.waitForFunction(() => window.__eldvakt && window.__eldvakt.G.started && window.__eldvakt.G.sim, null, { timeout: 120000 });
      await p.addStyleTag({ content: '#toasts,#floaters,.floater,#hint,#arrows,#chapterCard,#dawnCard,#ritual{display:none!important}' });
      await p.evaluate(() => { const { gfx } = window.__eldvakt; gfx.r.setPixelRatio(3); gfx.resize(); });
      await p.evaluate(FORBERED);
      await p.evaluate(SCENER[namn]);
      await p.waitForTimeout(3500);   // kameran, ljuset och väsendena hinner på plats
    }
    if (fel.length) throw new Error(fel.join(' | '));
    fs.mkdirSync(ut, { recursive: true });
    const fil = path.join(ut, `iphone-${nr}.png`);
    await p.screenshot({ path: fil });
    console.log(`✓ ${lang} ${nr} ${namn}${namn === 'boss' ? ' (' + (await p.evaluate(() => window.__boss)) + ')' : ''}`);
  } finally { await ctx.close(); }
}

const ORDNING = ['rae', 'natt', 'rusar', 'dag', 'boss', 'butik'];
let browser = null, kod = 0;
try {
  for (const lang of SPRAK) {
    // en ny webbläsare per språk: mjukvarurenderingen i 3× tål inte 90 bilder i samma process
    if (browser) await browser.close().catch(() => {});
    browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    for (const [i, namn] of ORDNING.entries()) {
      if (BARA && !BARA.includes(i + 1)) continue;
      try { await bild(browser, lang, i + 1, namn, path.join(UTROT, lang)); }
      catch (e) { console.log(`✗ ${lang} ${i + 1} ${namn}: ${e.message.split('\n')[0]}`); kod = 1; }
    }
  }
} finally { if (browser) await browser.close().catch(() => {}); }
process.exit(kod);
