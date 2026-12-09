// Last Fires köp i App Store Connect via App Store Connect API – kopierad från moondust/tools/asc-iap.mjs.
// Produkterna, priserna och vad de låser upp: docs/KOP.md (Carls beställning 2026-12-09). Appens sida: js/kop.js och
// butiken/betalrutan i js/main.js. Hela spelet är ett engångsköp (NON_CONSUMABLE), silvret förbrukas (CONSUMABLE).
// USA är basland, alla länder utom Kina. Nyckelfilen läses bara här för att signera anropen – den skrivs aldrig ut.
// Verktyget skickar aldrig in något till granskning: köpen följer med appversionen när `node tools/asc-app.mjs skicka`
// körs (bara när Carl sagt till).
//   node tools/asc-iap.mjs lista              vad som finns: produkter, språk, pris, tillgänglighet, bild (läser bara)
//   node tools/asc-iap.mjs versioner          köpens versioner och deras läge (läser bara)
//   node tools/asc-iap.mjs prispunkter        Apples prispunkter i USD (läser bara, kräver en produkt)
//   node tools/asc-iap.mjs allt               skapa det som saknas: produkter, språk, pris, länder, bild, Review Notes
//   node tools/asc-iap.mjs bild <fil> [del av produkt-ID]   byt granskningsbild
// Granskningsbilden (butiken på engelska med priser) tas med `node tools/iap-bild.mjs` (tools/serve.mjs igång).
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53', APP = '6843512242';
const KEYFILE = 'C:/Users/palss/Downloads/AuthKey_94H7H2CY53.p8';
const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BILD = path.join(ROT, 'store', 'iap', 'butik.jpg');   // tools/iap-bild.mjs tar den
const key = fs.readFileSync(KEYFILE, 'utf8');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function jwt() {
  const now = Math.floor(Date.now() / 1000) - 60;   // klockan kan gå före Apples
  const h = b64({ alg: 'ES256', kid: KID, typ: 'JWT' }), p = b64({ iss: ISS, iat: now, exp: now + 1200, aud: 'appstoreconnect-v1' });
  const sig = crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${h}.${p}.${sig}`;
}
const API = 'https://api.appstoreconnect.apple.com';
async function call(method, p, body) {
  const r = await fetch(p.startsWith('http') ? p : API + p, { method, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text();
  let j = null; try { j = JSON.parse(txt); } catch { /* tomt svar */ }
  if (!r.ok) { const e = new Error(`${method} ${p} → ${r.status}: ${txt.slice(0, 700)}`); e.status = r.status; throw e; }
  return j;
}
async function alla(p) { const out = []; let next = p; while (next) { const j = await call('GET', next); out.push(...(j.data || [])); next = j.links?.next || null; } return out; }
const tyst404 = (pr) => pr.catch((e) => { if (e.status === 404) return null; throw e; });

// Review Notes på varje köp: var köpen finns i appen och hur man återställer dem (engelska, granskarna läser det).
const REVIEW = 'Where to find the purchases: on the main menu, tap "Shop" (top left, visible before starting a game). The shop lists the three silver packs and the full game with their App Store prices, one tap per purchase, and "Restore purchases" is at the bottom of the same screen. '
  + 'The full game also appears automatically at dawn after night 15 (nights 1–15 are free): the game pauses with a "You have survived 15 nights!" screen with "Buy the full game" and "Restore purchases" buttons, and the game is saved. '
  + 'Full Game is a one-time non-consumable purchase that follows the Apple ID; when that player hosts a room, the friends in the room can keep playing too. '
  + 'Silver packs are consumable in-game currency, credited immediately and saved on the device. Silver buys starting gear (torch, backpack, axe, spear, armour, wood, food) for the next game; players also earn silver by playing every night. There are no subscriptions, no ads and no random rewards.';
const SKU = 'io.eightbitcat.eldvakt.';
const LOC = { sv: 'sv', en: 'en-US' };
// namn ≤ 30, beskrivning ≤ 45 tecken. Priser i USD (USA är basland), Apple räknar om övriga länder. Ordningen = KOP.md.
const PRODUKTER = [
  { namn: 'Full Game', sku: SKU + 'fullgame', typ: 'NON_CONSUMABLE', pris: 1.99, loc: { sv: ['Hela spelet', 'Natt 16–99 och den sista natten.'], en: ['Full Game', 'Nights 16–99 and the last night.'] } },
  { namn: '300 Silver', sku: SKU + 'silver300', typ: 'CONSUMABLE', pris: 0.99, loc: { sv: ['300 silver', 'Silver till startsaker i butiken.'], en: ['300 Silver', 'Silver for starting gear in the shop.'] } },
  { namn: '1000 Silver', sku: SKU + 'silver1000', typ: 'CONSUMABLE', pris: 2.99, loc: { sv: ['1000 silver', '1000 silver (+10 %) till butiken.'], en: ['1000 Silver', '1000 silver (+10%) for the shop.'] } },
  { namn: '2000 Silver', sku: SKU + 'silver2000', typ: 'CONSUMABLE', pris: 4.99, loc: { sv: ['2000 silver', '2000 silver (+30 %) till butiken.'], en: ['2000 Silver', '2000 silver (+30%) for the shop.'] } },
];
// De andra 13 språken (Carl 2026-12-09): store/iap-sprak/<App Store-locale>.json =
// { "<sku-slut>": [namn, beskrivning] }, t.ex. store/iap-sprak/de-DE.json { "fullgame": ["Vollversion", "…"] }.
const IAP_SPRAK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'store', 'iap-sprak');
if (fs.existsSync(IAP_SPRAK)) {
  for (const f of fs.readdirSync(IAP_SPRAK).filter((x) => x.endsWith('.json')).sort()) {
    const locale = f.slice(0, -5), prod = JSON.parse(fs.readFileSync(path.join(IAP_SPRAK, f), 'utf8'));
    LOC[locale] = locale;
    for (const p of PRODUKTER) {
      const t = prod[p.sku.slice(SKU.length)];
      if (!Array.isArray(t) || t.length !== 2 || !t[0] || !t[1]) throw new Error(`store/iap-sprak/${f}: saknar [namn, beskrivning] för ${p.sku}`);
      p.loc[locale] = t;
    }
  }
}
for (const p of PRODUKTER) {
  if (p.namn.length > 30) throw new Error(`för långt referensnamn (${p.sku}): "${p.namn}" ${p.namn.length}/30`);
  for (const [l, [n, d]] of Object.entries(p.loc)) { if (n.length > 30 || d.length > 45) throw new Error(`för lång text (${p.sku} ${l}): "${n}" ${n.length}/30, "${d}" ${d.length}/45`); }
}
if (REVIEW.length > 4000) throw new Error(`Review Notes är ${REVIEW.length} tecken (högst 4000)`);

// bara läsning: köpens versioner och deras läge (en ändring i ett godkänt köp ger en ny version att granska)
async function versioner() { for (const iap of await befintliga()) { const v = await alla(`/v2/inAppPurchases/${iap.id}/versions?limit=20`).catch((e) => [{ attributes: { state: 'FEL ' + e.status } }]); console.log(iap.attributes.productId, iap.attributes.state, v.map((x) => x.attributes.state + (x.attributes.versionString ? ' ' + x.attributes.versionString : '')).join(' | ')); } }
const befintliga = () => alla(`/v1/apps/${APP}/inAppPurchasesV2?limit=200`);
async function status(iap) {
  const id = iap.id;
  const loc = await alla(`/v2/inAppPurchases/${id}/inAppPurchaseLocalizations?limit=50`);
  const sched = await tyst404(call('GET', `/v2/inAppPurchases/${id}/iapPriceSchedule`));
  const avail = await tyst404(call('GET', `/v2/inAppPurchases/${id}/inAppPurchaseAvailability`));
  const bild = await tyst404(call('GET', `/v2/inAppPurchases/${id}/appStoreReviewScreenshot`));
  let pris = '–', lander = '–';
  if (sched?.data) {
    const mp = await call('GET', `/v1/inAppPurchasePriceSchedules/${sched.data.id}/manualPrices?include=inAppPurchasePricePoint&limit=5`);
    const bas = await tyst404(call('GET', `/v1/inAppPurchasePriceSchedules/${sched.data.id}/baseTerritory`));
    const pp = (mp.included || []).find((x) => x.type === 'inAppPurchasePricePoints');
    pris = `${pp?.attributes?.customerPrice ?? 'satt'} (${bas?.data?.id || '?'})`;
  }
  if (avail?.data) {
    const t = await alla(`/v1/inAppPurchaseAvailabilities/${avail.data.id}/availableTerritories?limit=200`);
    lander = t.length + (avail.data.attributes.availableInNewTerritories ? '+nya' : '') + (t.some((x) => x.id === 'CHN') ? ' MED KINA' : ' utan Kina');
  }
  return { sku: iap.attributes.productId, namn: iap.attributes.name, typ: iap.attributes.inAppPurchaseType, state: iap.attributes.state, sprak: loc.map((l) => l.attributes.locale).sort().join(' ') || '–', pris, lander, bild: bild?.data ? (bild.data.attributes.assetDeliveryState?.state || 'finns') : '–', note: iap.attributes.reviewNote ? 'ja' : '–', id };
}

// Laddar upp en granskningsbild (jpg/png) till en produkt och väntar på Apples besked (COMPLETE eller FAILED + fel).
async function laddaUppBild(id, fil) {
  const buf = fs.readFileSync(fil), fileName = path.basename(fil);
  const r = await call('POST', '/v1/inAppPurchaseAppStoreReviewScreenshots', { data: { type: 'inAppPurchaseAppStoreReviewScreenshots', attributes: { fileName, fileSize: buf.length }, relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id } } } } });
  for (const op of r.data.attributes.uploadOperations) {
    const h = {}; for (const x of op.requestHeaders) h[x.name] = x.value;
    const u = await fetch(op.url, { method: op.method, headers: h, body: buf.subarray(op.offset, op.offset + op.length) });
    if (!u.ok) throw new Error(`uppladdningen: ${u.status} ${await u.text()}`);
  }
  await call('PATCH', `/v1/inAppPurchaseAppStoreReviewScreenshots/${r.data.id}`, { data: { type: 'inAppPurchaseAppStoreReviewScreenshots', id: r.data.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } });
  for (let i = 0; i < 20; i++) {
    await new Promise((res) => setTimeout(res, 3000));
    const j = await call('GET', `/v1/inAppPurchaseAppStoreReviewScreenshots/${r.data.id}`);
    const st = j.data.attributes.assetDeliveryState;
    if (st?.state === 'COMPLETE') return `COMPLETE (${fileName})`;
    if (st?.state === 'FAILED') return `FAILED ${JSON.stringify(st.errors)} (${fileName})`;
  }
  return 'väntar fortfarande';
}

const cmd = process.argv[2] || 'lista';
const KANDA = ['lista', 'versioner', 'prispunkter', 'allt', 'bild'];
if (!KANDA.includes(cmd)) { console.log(`okänt kommando ${cmd} (${KANDA.join(', ')})`); process.exit(1); }
if (cmd === 'bild') {   // node asc-iap.mjs bild <fil> [del av produkt-ID] – byter ut (misslyckad) granskningsbild
  const fil = process.argv[3], filt = process.argv[4] || '';
  if (!fil || !fs.existsSync(fil)) throw new Error('ange bilden: node tools/asc-iap.mjs bild store/iap/butik.jpg [fullgame]');
  for (const iap of (await befintliga()).filter((x) => x.attributes.productId.includes(filt))) {
    const bild = await tyst404(call('GET', `/v2/inAppPurchases/${iap.id}/appStoreReviewScreenshot`));
    if (bild?.data) { await call('DELETE', `/v1/inAppPurchaseAppStoreReviewScreenshots/${bild.data.id}`); console.log(`- gammal bild borttagen (${bild.data.attributes.assetDeliveryState?.state})`); }
    console.log(iap.attributes.productId, await laddaUppBild(iap.id, fil));
  }
}
if (cmd === 'versioner') { await versioner(); }
if (cmd === 'lista') {
  const list = await befintliga();
  for (const iap of list) console.log(await status(iap));
  if (!list.length) console.log('(inga produkter än)');
  const saknas = PRODUKTER.filter((P) => !list.some((x) => x.attributes.productId === P.sku)).map((P) => P.sku);
  if (saknas.length) console.log(`saknas (skapas med allt): ${saknas.join(', ')}`);
  console.log(`granskningsbild lokalt: ${fs.existsSync(BILD) ? BILD : 'SAKNAS – kör tools/iap-bild.mjs'}`);
}
if (cmd === 'prispunkter') {
  const list = await befintliga();
  if (!list.length) throw new Error('ingen produkt att läsa prispunkter för');
  const pts = await alla(`/v2/inAppPurchases/${list[0].id}/pricePoints?filter[territory]=USA&limit=200`);
  const pr = pts.map((p) => +p.attributes.customerPrice).sort((a, b) => a - b);
  console.log(`${pr.length} prispunkter i USD för ${list[0].attributes.productId}. De under 15:`, pr.filter((x) => x <= 15).join(', '));
}
if (cmd === 'allt') {
  if (!fs.existsSync(BILD)) throw new Error(`${BILD} saknas – ta den först: node tools/iap-bild.mjs`);
  const list = await befintliga();
  const terr = (await alla('/v1/territories?limit=200')).filter((t) => t.id !== 'CHN');   // utom Kina (se asc-app.mjs pris)
  for (const P of PRODUKTER) {
    let iap = list.find((x) => x.attributes.productId === P.sku);
    if (!iap) {
      const j = await call('POST', '/v2/inAppPurchases', { data: { type: 'inAppPurchases', attributes: { name: P.namn, productId: P.sku, inAppPurchaseType: P.typ, reviewNote: REVIEW }, relationships: { app: { data: { type: 'apps', id: APP } } } } });
      iap = j.data; console.log(`+ skapad: ${P.sku} (${iap.id})`);
    } else if (!iap.attributes.reviewNote) {   // (det Carl redan fyllt i rörs inte)
      await call('PATCH', `/v2/inAppPurchases/${iap.id}`, { data: { type: 'inAppPurchases', id: iap.id, attributes: { reviewNote: REVIEW } } });
      console.log(`~ Review Notes: ${P.sku}`);
    }
    const id = iap.id;
    // språken
    const har = await alla(`/v2/inAppPurchases/${id}/inAppPurchaseLocalizations?limit=50`);
    for (const [l, [name, description]] of Object.entries(P.loc)) {
      const locale = LOC[l], fin = har.find((x) => x.attributes.locale === locale);
      if (!fin) { await call('POST', '/v1/inAppPurchaseLocalizations', { data: { type: 'inAppPurchaseLocalizations', attributes: { locale, name, description }, relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id } } } } }); console.log(`  + ${locale}: ${name}`); }
      else if (fin.attributes.name !== name || fin.attributes.description !== description) { await call('PATCH', `/v1/inAppPurchaseLocalizations/${fin.id}`, { data: { type: 'inAppPurchaseLocalizations', id: fin.id, attributes: { name, description } } }); console.log(`  ~ ${locale}: ${name} / ${description}`); }
    }
    // priset: USA som basland, Apples prispunkt närmast vårt pris (sätts bara om inget pris finns – en prisändring är Carls)
    const sched = await tyst404(call('GET', `/v2/inAppPurchases/${id}/iapPriceSchedule`));
    if (!sched?.data) {
      const pts = await alla(`/v2/inAppPurchases/${id}/pricePoints?filter[territory]=USA&limit=200`);
      const pt = pts.map((p) => ({ id: p.id, pris: +p.attributes.customerPrice })).sort((a, b) => Math.abs(a.pris - P.pris) - Math.abs(b.pris - P.pris))[0];
      if (!pt) throw new Error(`inga prispunkter för ${P.sku}`);
      await call('POST', '/v1/inAppPurchasePriceSchedules', { data: { type: 'inAppPurchasePriceSchedules', relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id } }, baseTerritory: { data: { type: 'territories', id: 'USA' } }, manualPrices: { data: [{ type: 'inAppPurchasePrices', id: '${p0}' }] } } }, included: [{ type: 'inAppPurchasePrices', id: '${p0}', attributes: { startDate: null }, relationships: { inAppPurchasePricePoint: { data: { type: 'inAppPurchasePricePoints', id: pt.id } } } }] });
      console.log(`  + pris $${pt.pris}${pt.pris !== P.pris ? ` (närmaste Apple-pris till ${P.pris})` : ''}`);
    }
    // alla länder utom Kina, även nya
    const avail = await tyst404(call('GET', `/v2/inAppPurchases/${id}/inAppPurchaseAvailability`));
    if (!avail?.data) { await call('POST', '/v1/inAppPurchaseAvailabilities', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id } }, availableTerritories: { data: terr.map((t) => ({ type: 'territories', id: t.id })) } } } }); console.log(`  + ${terr.length} länder (utan Kina)`); }
    // granskningsbilden
    const bild = await tyst404(call('GET', `/v2/inAppPurchases/${id}/appStoreReviewScreenshot`));
    if (!bild?.data) console.log('  + granskningsbild:', await laddaUppBild(id, BILD));
  }
  console.log('--- läget nu:');
  for (const iap of await befintliga()) console.log(await status(iap));
}
