// Vännerna i Chromium: två spelare mot en lokal vänserver (wrangler dev på port 8799, server/). Ada lägger till Bos
// kod, Bo säger ja, Ada startar ett rum och bjuder in Bo från Vänner, Bo ser inbjudan i menyn och hamnar i Adas rum
// med ett tryck. Rummet går över PeerJS som mp-test.mjs. Bilder: shots/v6-vanner-*.png.
//   node tools/serve.mjs & node tools/vanner-test.mjs
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
const require = createRequire(new URL('./_npm/', import.meta.url));
const { chromium } = require('playwright');
const out = new URL('../shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SRV = new URL('../server/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const PORT = 8799, VS = `http://127.0.0.1:${PORT}`;
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'FEL  ') + name, extra); if (!cond) process.exitCode = 1; };
fs.rmSync(SRV + '.wrangler-vt', { recursive: true, force: true });
const w = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--var', 'APNS_TEST:1', '--persist-to', '.wrangler-vt'], { cwd: SRV, shell: true, stdio: 'ignore' });
const stopp = () => { try { execSync(`taskkill /PID ${w.pid} /T /F`, { stdio: 'ignore' }); } catch { /* borta */ } };
const errs = [];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (let i = 0; i < 90; i++) { try { if ((await fetch(VS + '/')).ok) break; } catch { /* startar */ } await new Promise((r) => setTimeout(r, 1000)); }
  const ny = async (namn) => {
    const ctx = await b.newContext({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'sv-SE' });
    const p = await ctx.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(namn + ': ' + m.text()); }); p.on('pageerror', (e) => errs.push(namn + ' PAGEERROR ' + e.message));
    await p.goto(`http://localhost:8931/?seed=7&vanserver=${encodeURIComponent(VS)}`);
    await p.evaluate(() => localStorage.clear()); await p.reload();
    await p.waitForSelector('#menuMain:not([hidden])', { timeout: 60000 });
    await p.fill('#name', namn);
    await p.click('#btnFriends');
    await p.waitForFunction(() => /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(document.getElementById('frMyCode').textContent), null, { timeout: 15000 });
    return p;
  };
  const ada = await ny('Ada'), bo = await ny('Bo');
  const boKod = await bo.textContent('#frMyCode');
  ok('båda har en vänkod', /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(boKod), boKod);
  await ada.fill('#frCode', boKod.toLowerCase()); await ada.click('#frAddBtn');
  await ada.waitForFunction(() => /Bo/.test(document.getElementById('frMsg').textContent), null, { timeout: 10000 });
  ok('Ada skickar en förfrågan till Bo', (await ada.textContent('#frMsg')).includes('Bo'), await ada.textContent('#frMsg'));
  await bo.evaluate(() => window.__eldvakt.Van.uppdatera());
  await bo.waitForSelector('#frList .fr .btn.go', { timeout: 10000 });
  await bo.screenshot({ path: out + 'v6-vanner-fraga.png' });
  await bo.click('#frList .fr .btn.go');
  await bo.waitForFunction(() => window.__eldvakt.Van.lage().vanner.some((v) => v.van), null, { timeout: 10000 });
  await bo.click('#frClose');
  await ada.evaluate(() => window.__eldvakt.Van.uppdatera());
  await ada.waitForFunction(() => [...document.querySelectorAll('#frList .fr')].some((d) => /Bjud in/.test(d.textContent)), null, { timeout: 10000 });
  ok('Ada och Bo är vänner, Bo syns inne', await ada.evaluate(() => window.__eldvakt.Van.lage().vanner.some((v) => v.van && v.online)));
  await ada.screenshot({ path: out + 'v6-vanner-lista.png' });
  // «Bjud in» från menyn: startar ett rum och skickar inbjudan
  await ada.click('#frList .fr button:not(.go):not(.no)');
  await ada.waitForFunction(() => window.__eldvakt.G.started && window.__eldvakt.G.code, null, { timeout: 30000 });
  const kod = await ada.evaluate(() => window.__eldvakt.G.code);
  ok('Ada startar ett rum', /^[A-Z]{4}$/.test(kod), kod);
  await bo.waitForTimeout(1500);
  await bo.evaluate(() => window.__eldvakt.Van.uppdatera());
  await bo.waitForSelector('#invites .inv', { timeout: 10000 });
  ok('Bo ser inbjudan i menyn', (await bo.textContent('#invites')).includes(kod), await bo.textContent('#invites'));
  await bo.screenshot({ path: out + 'v6-vanner-inbjudan.png' });
  await bo.click('#invites .inv .btn');
  await bo.waitForFunction(() => window.__eldvakt.G.started, null, { timeout: 40000 });
  await bo.waitForTimeout(2000);
  const spelare = await ada.evaluate(() => Object.values(window.__eldvakt.G.S.pl).map((p) => p.n));
  ok('Bo är i Adas rum', spelare.includes('Bo') && (await bo.evaluate(() => window.__eldvakt.G.code)) === kod, spelare.join(','));
  ok('vänkoden följer med i rummet', await ada.evaluate(() => Object.values(window.__eldvakt.G.S.pl).every((p) => /^[0-9A-Z]{8}$/.test(p.v || ''))));
  await ada.screenshot({ path: out + 'v6-vanner-ihop.png' });
  ok('inga fel i konsolen', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) {
  ok('körningen', false, e.message.split('\n')[0]);
  for (const p of b.contexts().flatMap((c) => c.pages())) console.log(await p.evaluate(() => JSON.stringify({ kod: localStorage.getItem('eldvakt_van'), lage: window.__eldvakt?.Van.lage(), fr: document.getElementById('frList')?.innerText, hid: document.getElementById('friends')?.hidden })).catch((x) => x.message));
  console.log(errs.slice(0, 5).join('\n'));
} finally { await b.close(); stopp(); }
