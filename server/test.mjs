// Provar vänservern lokalt (wrangler dev, egen port, APNS_TEST = notiserna sparas i stället för att skickas).
//   cd server && node test.mjs
// Startar och stoppar sin egen wrangler (bara den processen, med sitt PID).
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
const PORT = 8798, U = `http://127.0.0.1:${PORT}`;
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'FEL  ') + name, extra); if (!cond) process.exitCode = 1; };
fs.rmSync('.wrangler-test', { recursive: true, force: true });
const w = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--var', 'APNS_TEST:1', '--persist-to', '.wrangler-test'], { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
let logg = ''; w.stdout.on('data', (d) => { logg += d; }); w.stderr.on('data', (d) => { logg += d; });
const stopp = () => { try { if (process.platform === 'win32') execSync(`taskkill /PID ${w.pid} /T /F`, { stdio: 'ignore' }); else w.kill(); } catch { /* redan borta */ } };
const post = async (p, d) => { const r = await fetch(U + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
try {
  for (let i = 0; i < 90; i++) { try { if ((await fetch(U + '/')).ok) break; } catch { /* startar */ } await new Promise((r) => setTimeout(r, 1000)); }
  const g = await (await fetch(U + '/')).json();
  ok('servern svarar', g.ok, JSON.stringify(g));
  const A = await post('/ny', { namn: 'Ada', lang: 'sv' }), B = await post('/ny', { namn: 'Bo', lang: 'de' }), Cc = await post('/ny', { namn: 'Cid', lang: 'en' });
  ok('/ny ger vänkod och nyckel', A.ok && /^[0-9A-Z]{8}$/.test(A.vid) && A.hemlig.length === 32, A.vid);
  const a = { vid: A.vid, hemlig: A.hemlig, namn: 'Ada', lang: 'sv' }, b = { vid: B.vid, hemlig: B.hemlig, namn: 'Bo', lang: 'de' }, c = { vid: Cc.vid, hemlig: Cc.hemlig, namn: 'Cid', lang: 'en' };
  ok('fel nyckel → 403', (await post('/lage', { ...a, hemlig: 'x' })).status === 403);
  await post('/push', { ...b, token: 'ab'.repeat(32) });
  await post('/push', { ...a, token: 'cd'.repeat(32) });
  const r1 = await post('/lagg-till', { ...a, kod: B.vid });
  ok('Ada lägger till Bo → förfrågan', r1.ok && !r1.van && r1.namn === 'Bo');
  let lb = await post('/lage', { ...b, rum: null });
  ok('Bo ser Adas förfrågan', lb.fragor.length === 1 && lb.fragor[0].namn === 'Ada', JSON.stringify(lb.fragor));
  ok('bjud innan vänner → 403', (await post('/bjud', { ...a, till: B.vid, rum: 'ABCD' })).status === 403);
  const r2 = await post('/lagg-till', { ...b, kod: A.vid });
  ok('Bo säger ja → vänner', r2.ok && r2.van);
  await post('/lage', { ...b, rum: 'QRST' });
  const la = await post('/lage', { ...a, rum: null });
  const bo = la.vanner.find((v) => v.kod === B.vid);
  ok('Ada ser Bo inne i rum QRST', bo && bo.van && bo.online && bo.rum === 'QRST', JSON.stringify(bo));
  const inv = await post('/bjud', { ...a, till: B.vid, rum: 'ABCD' });
  ok('Ada bjuder in Bo → en notis', inv.ok && inv.skickade === 1, JSON.stringify(inv));
  lb = await post('/lage', { ...b, rum: null });
  ok('Bo har inbjudan till ABCD', lb.inbjudningar.length === 1 && lb.inbjudningar[0].rum === 'ABCD' && lb.inbjudningar[0].namn === 'Ada');
  await post('/kvittera', { ...b, id: lb.inbjudningar[0].id });
  ok('kvitterad inbjudan försvinner', (await post('/lage', { ...b })).inbjudningar.length === 0);
  ok('Cid kan inte bjuda in Bo', (await post('/bjud', { ...c, till: B.vid, rum: 'ABCD' })).status === 403);
  // inne: Bo är online (sedd nyss) → ingen notis; efter att Bo «gått» skulle det bli en, men spärren gäller 30 min
  const inne = await post('/inne', a);
  ok('/inne till en vän som redan är inne → ingen notis', inne.ok && inne.skickade === 0, JSON.stringify(inne));
  ok('/inne igen inom 30 min → spärr', (await post('/inne', a)).sparr === true);
  await post('/ta-bort', { ...b, kod: A.vid });
  ok('borttagen åt båda hållen', (await post('/lage', a)).vanner.length === 0);
  const sida = await (await fetch(U + '/r/abcd')).text();
  ok('/r/ABCD öppnar spelet', sida.includes('lastfire://rum/ABCD'));
  ok('okänd kod → 404', (await post('/lagg-till', { ...a, kod: 'ZZZZZZZZ' })).status === 404);
} catch (e) {
  ok('körningen', false, e.message + '\n' + logg.slice(-1500));
} finally { stopp(); }
