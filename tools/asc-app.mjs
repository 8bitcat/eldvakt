// Last Fire: Survive the Night (io.eightbitcat.eldvakt) i App Store Connect via API – kopierad från
// moondust/tools/asc-app.mjs. Texterna läses ur store/appstore-en.md (en-US, huvudspråk) och store/sprak/<locale>.md,
// och {NAME} byts mot spelets namn ur js/config.js (det enda stället där namnet står).
// Nyckeln (p8 i Downloads) läses bara här och används bara för att signera; den skrivs aldrig ut.
//   node tools/asc-app.mjs koll        versioner, språk, bygge, pris, granskning, åldersgräns (läser bara)
//   node tools/asc-app.mjs push        Push Notifications på App ID:t (vännernas notiser, server/)
//   node tools/asc-app.mjs info        kategorier, innehållsrättigheter, åldersgräns, namn/undertitel/integritets-URL
//   node tools/asc-app.mjs version     copyright, manuell utgivning, beskrivning, nyckelord, promo, support-/marknads-URL
//   node tools/asc-app.mjs bilder      skärmbilderna i store/skarmbilder/<sv|en>/ (iPhone 6,3", LIGGANDE 2622×1206) [--om] [--sprak sv]
//   node tools/asc-app.mjs granskning  App Review: kontakt (kopieras från Pixelcity) + Notes
//   node tools/asc-app.mjs film <fil>  skärminspelningen (tools/film.mjs) som bilaga till App Review
//   node tools/asc-app.mjs pris        gratis, alla länder utom Kina
//   node tools/asc-app.mjs bygge       koppla senaste färdiga bygget i ASC till versionen
//   node tools/asc-app.mjs nyversion --version 1.1   ny App Store-version när den förra är ute
//   node tools/asc-app.mjs skicka      Add for Review (version + köpen) – körs BARA när Carl uttryckligen sagt till
//   node tools/asc-app.mjs slapp       släpp en godkänd version – körs BARA när Carl uttryckligen sagt till
//   node tools/asc-app.mjs autoslapp   släpps av sig själv när Apple godkänt – körs BARA när Carl uttryckligen sagt till
// Köpen (4 st, docs/KOP.md) sköts av tools/asc-iap.mjs; skicka lägger deras versioner i samma inskick som appversionen.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53';
const KEYFILE = 'C:/Users/palss/Downloads/AuthKey_94H7H2CY53.p8';
const PIXELCITY = '6818844405';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const BUNDLE = opt('bundle', 'io.eightbitcat.eldvakt');
const CFG = fs.readFileSync(path.join(APP, 'js', 'config.js'), 'utf8');
const NAME = CFG.match(/export const NAME = '([^']+)'/)?.[1];
if (!NAME) throw new Error('NAME saknas i js/config.js');
const cmd = args.find((a) => !a.startsWith('--') && a !== opt('bundle', '') && a !== opt('sprak', '') && a !== opt('version', '')) || 'koll';

const key = fs.readFileSync(KEYFILE, 'utf8');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function jwt() {
  const now = Math.floor(Date.now() / 1000) - 60;   // klockan kan gå före Apples (APPSTORE-AUTOMATION.md)
  const h = b64({ alg: 'ES256', kid: KID, typ: 'JWT' }), p = b64({ iss: ISS, iat: now, exp: now + 1200, aud: 'appstoreconnect-v1' });
  return `${h}.${p}.${crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
const API = 'https://api.appstoreconnect.apple.com';
async function call(method, p, body) {
  const r = await fetch(p.startsWith('http') ? p : API + p, { method, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch { /* tomt */ }
  if (!r.ok) { const e = new Error(`${method} ${p} → ${r.status}: ${txt.slice(0, 900)}`); e.status = r.status; throw e; }
  return j;
}
async function alla(p) { const out = []; let next = p; while (next) { const j = await call('GET', next); out.push(...(j.data || [])); next = j.links?.next || null; } return out; }
const tyst404 = (pr) => pr.catch((e) => { if (e.status === 404) return null; throw e; });
const rel = (type, id) => ({ data: { type, id } });

// ---------- texterna: store/appstore-en.md (en-US, huvudspråk) och store/sprak/sv.md ----------
function lasTexter(fil) {
  const MD = fs.readFileSync(path.join(APP, fil), 'utf8').replace(/\r\n/g, '\n').replaceAll('{NAME}', NAME);   // git på Windows kan ge CRLF
  const block = (rubrik, maste = true) => { const m = MD.match(new RegExp(`\\*\\*${rubrik}\\*\\*[^\\n]*\\n\`\`\`\\n([\\s\\S]*?)\\n\`\`\``)); if (!m && maste) throw new Error(`hittar inte kodblocket efter **${rubrik}** i ${fil}`); return m ? m[1].trim() : null; };
  return {
    namn: block('Name', false), undertitel: block('Subtitle', false) || (MD.match(/\*\*Subtitle\*\*[^`]*`([^`]+)`/) || [])[1],
    promo: block('Promotional Text'), beskrivning: block('Description'), nyckelord: block('Keywords'), nytt: block("What's New", false),
    support: block('Support URL', false), marknad: block('Marketing URL', false), noter: block('Notes', false), copyright: block('Copyright', false),
  };
}
const SPRAK = { 'en-US': lasTexter('store/appstore-en.md') };
const SPRAKMAPP = path.join(APP, 'store', 'sprak');
if (fs.existsSync(SPRAKMAPP)) for (const f of fs.readdirSync(SPRAKMAPP).filter((x) => x.endsWith('.md')).sort()) SPRAK[f.slice(0, -3)] = lasTexter(path.join('store', 'sprak', f));
for (const T of Object.values(SPRAK)) { T.support ||= SPRAK['en-US'].support; T.marknad ||= SPRAK['en-US'].marknad; T.namn ||= NAME; }
// spelets språk (SPRAK i js/sprak.js, 15 st, Carl 2026-12-09) per App Store-språk: skärmbilderna i
// store/skarmbilder/<spelets id>/ och texterna i store/sprak/<App Store-locale>.md (engelskan i store/appstore-en.md)
const SPELSPRAK = { 'en-US': 'en', sv: 'sv', da: 'da', 'de-DE': 'de', 'es-ES': 'es', 'fr-FR': 'fr', id: 'id', it: 'it', no: 'nb', 'nl-NL': 'nl', pl: 'pl', 'pt-BR': 'pt', tr: 'tr', vi: 'vi', 'ar-SA': 'ar' };
for (const loc of Object.keys(SPRAK)) if (!(loc in SPELSPRAK)) throw new Error(`store/sprak/${loc}.md: okänt App Store-språk (SPELSPRAK)`);
const TEXT = { integritet: 'https://8bitcat.github.io/lastfire/privacy.html', copyright: SPRAK['en-US'].copyright || '2026 8bitcat Productions', noter: SPRAK['en-US'].noter };
const granser = [['namn', 30], ['undertitel', 30], ['promo', 170], ['beskrivning', 4000], ['nyckelord', 100], ['noter', 4000], ['nytt', 4000]];
for (const [loc, T] of Object.entries(SPRAK)) for (const [k, max] of granser) if (T[k] && T[k].length > max) throw new Error(`${loc} ${k} är ${T[k].length} tecken (högst ${max})`);
// exakt språk – pt-BR och pt-PT är olika lokaliseringar (förr matchades på språket före bindestrecket)
const lokal = (lista, loc) => lista.find((l) => l.attributes.locale === loc);

// ---------- appen, info, version ----------
async function appen() {
  const j = await call('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`);
  const a = (j.data || []).find((d) => d.attributes.bundleId === BUNDLE);
  if (!a) throw new Error(`Ingen app med bundle-id ${BUNDLE} i App Store Connect`);
  return a;
}
async function infoAv(app) {
  const infos = await alla(`/v1/apps/${app.id}/appInfos?limit=10`);
  return infos.find((i) => /PREPARE_FOR_SUBMISSION|DEVELOPER_REJECTED|REJECTED|WAITING|READY_FOR_REVIEW/.test(i.attributes.state || i.attributes.appStoreState || '')) || infos[0];
}
async function versionAv(app) {
  const vs = await alla(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`);
  const v = vs.find((x) => /PREPARE_FOR_SUBMISSION|DEVELOPER_REJECTED|REJECTED|WAITING_FOR_REVIEW|READY_FOR_REVIEW|IN_REVIEW/.test(x.attributes.appStoreState || x.attributes.appVersionState || ''));
  if (!v) throw new Error('ingen iOS-version att fylla i (skapa den med nyversion --version X.Y)');
  return v;
}

// ---------- kommandon ----------
async function koll() {
  const app = await appen();
  console.log(`App: ${app.attributes.name} (${app.id}) ${app.attributes.bundleId} sku=${app.attributes.sku} språk=${app.attributes.primaryLocale} rättigheter=${app.attributes.contentRightsDeclaration}`);
  for (const i of await alla(`/v1/apps/${app.id}/appInfos?limit=10`)) {
    const inc = await call('GET', `/v1/appInfos/${i.id}?include=primaryCategory,primarySubcategoryOne,primarySubcategoryTwo,ageRatingDeclaration`);
    const kat = (inc.included || []).filter((x) => x.type === 'appCategories').map((x) => `kat:${x.id}`).join(' ');
    console.log(`  appInfo ${i.id} ${i.attributes.state || i.attributes.appStoreState}  ${kat || '(ingen kategori)'}`);
    const ald = (inc.included || []).find((x) => x.type === 'ageRatingDeclarations');
    if (ald) console.log('    åldersgräns:', JSON.stringify(ald.attributes));
    for (const l of await alla(`/v1/appInfos/${i.id}/appInfoLocalizations`)) console.log(`    ${l.attributes.locale}: "${l.attributes.name}" / "${l.attributes.subtitle || ''}" ${l.attributes.privacyPolicyUrl || '(ingen integritets-URL)'}`);
  }
  for (const v of await alla(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)) {
    console.log(`  version ${v.attributes.versionString} ${v.attributes.appStoreState || v.attributes.appVersionState} release=${v.attributes.releaseType} © ${v.attributes.copyright || ''}`);
    const b = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/build`));
    console.log(`    bygge: ${b?.data ? b.data.attributes.version + ' ' + b.data.attributes.processingState : 'inget'}`);
    for (const l of await alla(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)) {
      const sets = await alla(`/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets`);
      const bilder = [];
      for (const s of sets) bilder.push(`${s.attributes.screenshotDisplayType}=${(await alla(`/v1/appScreenshotSets/${s.id}/appScreenshots`)).length}`);
      console.log(`    ${l.attributes.locale}: beskrivning ${(l.attributes.description || '').length} tecken, nyckelord "${l.attributes.keywords || ''}", support ${l.attributes.supportUrl || '-'}, bilder ${bilder.join(' ') || 'inga'}`);
    }
    const rd = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/appStoreReviewDetail`));
    console.log(`    granskning: ${rd?.data ? `${rd.data.attributes.contactFirstName} ${rd.data.attributes.contactLastName} ${rd.data.attributes.contactEmail} tel ${rd.data.attributes.contactPhone ? 'ja' : 'saknas'} noter ${(rd.data.attributes.notes || '').length} tecken` : 'inget'}`);
  }
  const ps = await tyst404(call('GET', `/v1/appPriceSchedules/${app.id}/manualPrices?include=appPricePoint`));
  console.log(`  pris: ${ps?.data?.length ? (ps.included || []).map((p) => p.attributes.customerPrice).join(', ') : 'inget prisschema'}`);
  const av = await tyst404(call('GET', `/v2/appAvailabilities/${app.id}/territoryAvailabilities?include=territory&limit=200`));
  console.log(`  länder: ${av?.data ? av.data.filter((t) => t.attributes.available).length : '?'}`);
  const chn = av?.data?.find((t) => t.relationships?.territory?.data?.id === 'CHN');
  if (chn) console.log(`  Kina: ${chn.attributes.available ? 'TILLGÄNGLIG (ska vara av – kör pris)' : 'av'}`);
  const builds = await alla(`/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=5`);
  console.log(`  byggen i ASC: ${builds.map((b) => `${b.attributes.version} ${b.attributes.processingState} ${b.attributes.uploadedDate?.slice(0, 16)}`).join(' | ') || 'inga'}`);
  // texterna lokalt (längderna är redan kontrollerade när filen lästes)
  for (const [loc, T] of Object.entries(SPRAK)) console.log(`  lokalt ${loc}: "${T.namn}" / "${T.undertitel}", promo ${T.promo.length}, beskrivning ${T.beskrivning.length}, nyckelord ${T.nyckelord.length}${T.noter ? `, noter ${T.noter.length}` : ''}`);
}

// Åldersgränsen (Carl 2026-12-09: tecknat/fantasivåld). Svaren ska stämma med det granskaren ser (2.3.6):
//   tecknat/fantasivåld OFTA – man slåss varje natt med yxa och spjut mot väsen, vättar, troll och rövare (low poly,
//     inget blod, de faller och försvinner)
//   skräck LITE – Rået stirrar med lysande ögon ur mörkret och hörs innan det syns, mörka nätter
//   vapen LITE – yxa, spjut och några rövare med pilbåge (inga skjutvapen)
// Allt annat inget: ingen chatt (rummen och vännerna skickar bara spelhändelser och en inbjudan), inget
// användarinnehåll utöver spelarnamnet, ingen reklam, inga lådor (silver köps i bestämda mängder och saker i butiken
// har fasta priser), inget spel om pengar, ingen webbläsare. Alla fält sätts uttryckligen.
const ALDER_JANEJ = ['messagingAndChat', 'gambling', 'parentalControls', 'advertising', 'healthOrWellnessTopics', 'unrestrictedWebAccess', 'lootBox', 'socialMedia', 'ageAssurance', 'userGeneratedContent', 'socialMediaAgeRestricted'];
const ALDER_GRAD = ['sexualContentGraphicAndNudity', 'horrorOrFearThemes', 'violenceRealisticProlongedGraphicOrSadistic', 'matureOrSuggestiveThemes', 'violenceCartoonOrFantasy', 'medicalOrTreatmentInformation', 'alcoholTobaccoOrDrugUseOrReferences', 'gamblingSimulated', 'violenceRealistic', 'profanityOrCrudeHumor', 'contests', 'gunsOrOtherWeapons', 'sexualContentOrNudity'];
const ALDER_UNDANTAG = { violenceCartoonOrFantasy: 'FREQUENT_OR_INTENSE', horrorOrFearThemes: 'INFREQUENT_OR_MILD', gunsOrOtherWeapons: 'INFREQUENT_OR_MILD' };
// Nya fält (2026) som är tomma (null) i Pixelcity och Strength Stretching, som Apple tagit emot så: typen syns inte
// i API:t och ett fel värde fäller hela ändringen, så de lämnas tomma tills Apple kräver dem (läst 2026-12-07).
// De två sista gäller bara Korea (GRAC-nummer) och en egen sida om åldersgränsen.
const ALDER_TOMMA = ['datingAndRelationships', 'sharedLocation', 'gracRatingClassificationNumber', 'developerAgeRatingInfoUrl'];

async function info() {
  const app = await appen(), i = await infoAv(app);
  // modellerna är gjorda i Blender av oss (art/build_models.py) och ljuden görs i koden (js/audio.js);
  // three.js och PeerJS är kodbibliotek (MIT), inte innehåll
  await call('PATCH', `/v1/apps/${app.id}`, { data: { type: 'apps', id: app.id, attributes: { contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT' } } });
  console.log('✓ innehållsrättigheter: inget tredjepartsinnehåll');
  await call('PATCH', `/v1/appInfos/${i.id}`, { data: { type: 'appInfos', id: i.id, relationships: { primaryCategory: rel('appCategories', 'GAMES'), primarySubcategoryOne: rel('appCategories', 'GAMES_ACTION'), primarySubcategoryTwo: rel('appCategories', 'GAMES_ADVENTURE') } } });
  console.log('✓ kategori: Games – Action, Adventure');
  // Namnet först på huvudspråket: är det upptaget svarar Apple fel, och då ändras inget annat språk heller.
  const lok = await alla(`/v1/appInfos/${i.id}/appInfoLocalizations`);
  const ordning = Object.keys(SPRAK).sort((a, b) => (b === 'en-US') - (a === 'en-US'));
  for (const loc of ordning) {
    const T = SPRAK[loc], finns = lokal(lok, loc);
    const attr = { name: T.namn, subtitle: T.undertitel, privacyPolicyUrl: TEXT.integritet };
    try {
      if (finns) await call('PATCH', `/v1/appInfoLocalizations/${finns.id}`, { data: { type: 'appInfoLocalizations', id: finns.id, attributes: attr } });
      else await call('POST', '/v1/appInfoLocalizations', { data: { type: 'appInfoLocalizations', attributes: { locale: loc, ...attr }, relationships: { appInfo: rel('appInfos', i.id) } } });
    } catch (e) {
      console.log(`✗ ${loc}: "${T.namn}" gick inte: ${e.message.replace(/\s+/g, ' ').slice(0, 500)}`);
      process.exitCode = 1;
      if (loc === 'en-US') return;
      continue;
    }
    console.log(`✓ ${loc}: "${T.namn}" / "${T.undertitel}", integritets-URL`);
  }
  // Fälten läses först, så att nya fält i Apples schema också sätts (till inget) i stället för att lämnas tomma.
  const ald = await call('GET', `/v1/appInfos/${i.id}/ageRatingDeclaration`);
  const a = ald.data.attributes, ny = {};
  for (const k of ALDER_JANEJ) ny[k] = false;
  for (const k of ALDER_GRAD) ny[k] = ALDER_UNDANTAG[k] || 'NONE';
  for (const [k, v] of Object.entries(a)) {
    if (k in ny || ALDER_TOMMA.includes(k) || ['kidsAgeBand', 'ageRatingOverride', 'ageRatingOverrideV2', 'koreaAgeRatingOverride'].includes(k)) continue;
    if (typeof v === 'boolean') ny[k] = false; else if (typeof v === 'string' && /^(NONE|INFREQUENT_OR_MILD|FREQUENT_OR_INTENSE|INFREQUENT_MILD|FREQUENT_INTENSE)$/.test(v)) ny[k] = 'NONE';
    else console.log(`- okänt fält i åldersgränsen lämnas som det är: ${k}=${JSON.stringify(v)}`);
  }
  try {
    await call('PATCH', `/v1/ageRatingDeclarations/${ald.data.id}`, { data: { type: 'ageRatingDeclarations', id: ald.data.id, attributes: ny } });
    console.log(`✓ åldersgräns: ${Object.keys(ny).length} fält satta (tecknat våld ofta, skräck och vapen lite, resten inget)`);
  } catch (e) { console.log('✗ åldersgränsen gick inte att sätta:', e.message.slice(0, 400)); process.exitCode = 1; }
}

async function version() {
  const app = await appen(), v = await versionAv(app);
  // manuell utgivning: att släppa en version kräver Carls ja (autoslapp ändrar det när han sagt till)
  await call('PATCH', `/v1/appStoreVersions/${v.id}`, { data: { type: 'appStoreVersions', id: v.id, attributes: { copyright: TEXT.copyright, releaseType: 'MANUAL' } } });
  console.log(`✓ ${v.attributes.versionString}: copyright, manuell utgivning`);
  const lok = await alla(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`);
  for (const [loc, T] of Object.entries(SPRAK)) {
    const finns = lokal(lok, loc);
    const attr = { description: T.beskrivning, keywords: T.nyckelord, promotionalText: T.promo, supportUrl: T.support, marketingUrl: T.marknad };
    // What's New finns inte på första versionen (Apple svarar fel), bara på uppdateringar
    if (T.nytt && v.attributes.versionString !== '1.0') attr.whatsNew = T.nytt;
    if (finns) await call('PATCH', `/v1/appStoreVersionLocalizations/${finns.id}`, { data: { type: 'appStoreVersionLocalizations', id: finns.id, attributes: attr } });
    else await call('POST', '/v1/appStoreVersionLocalizations', { data: { type: 'appStoreVersionLocalizations', attributes: { locale: loc, ...attr }, relationships: { appStoreVersion: rel('appStoreVersions', v.id) } } });
    console.log(`✓ ${loc}: beskrivning (${T.beskrivning.length}), nyckelord (${T.nyckelord.length}), promo (${T.promo.length})${attr.whatsNew ? `, nytt (${attr.whatsNew.length})` : ''}`);
  }
}

// ---------- skärmbilder ----------
// Spelet är liggande, så bilderna är liggande: 874×402 punkter × 3 (iPhone 16 Pro/17 Pro). APP_IPHONE_61 tar
// liggande 2622×1206 (Console Empire har sådana, COMPLETE, kontrollerat 2026-12-07).
const BILDSET = [{ typ: 'APP_IPHONE_61', prefix: 'iphone-', mått: [2622, 1206] }];
function pngMatt(fil) {
  const b = fs.readFileSync(fil);
  if (b.length < 24 || b.toString('latin1', 1, 4) !== 'PNG') return null;
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
async function laddaUppBild(setId, fil) {
  const buf = fs.readFileSync(fil), fileName = path.basename(fil);
  const r = await call('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName, fileSize: buf.length }, relationships: { appScreenshotSet: rel('appScreenshotSets', setId) } } });
  for (const op of r.data.attributes.uploadOperations) {
    const h = {}; for (const x of op.requestHeaders) h[x.name] = x.value;
    const u = await fetch(op.url, { method: op.method, headers: h, body: buf.subarray(op.offset, op.offset + op.length) });
    if (!u.ok) throw new Error(`uppladdningen av ${fileName}: ${u.status} ${await u.text()}`);
  }
  await call('PATCH', `/v1/appScreenshots/${r.data.id}`, { data: { type: 'appScreenshots', id: r.data.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } });
  for (let i = 0; i < 30; i++) {
    await new Promise((res) => setTimeout(res, 3000));
    const st = (await call('GET', `/v1/appScreenshots/${r.data.id}`)).data.attributes.assetDeliveryState;
    if (st?.state === 'COMPLETE') return 'COMPLETE';
    if (st?.state === 'FAILED') return `FAILED ${JSON.stringify(st.errors)}`;
  }
  return 'väntar fortfarande';
}
async function bilder() {
  const app = await appen(), v = await versionAv(app);
  const lok = await alla(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`);
  // bilderna på spelets eget språk: store/skarmbilder/<sv|en>/. --sprak sv för bara ett språk
  const bara = opt('sprak', '') ? opt('sprak', '').split(',') : null;
  for (const loc of Object.keys(SPRAK).filter((l) => !bara || bara.includes(l))) {
    const under = SPELSPRAK[loc];
    const l = lokal(lok, loc);
    if (!l) { console.log(`✗ ingen lokalisering ${loc} – kör version först`); continue; }
    const mapp = path.join(APP, 'store', 'skarmbilder', under);
    if (!fs.existsSync(mapp)) { console.log(`✗ ${mapp} saknas – kör node tools/skarmbilder.mjs --lang ${under}`); continue; }
    console.log(`${loc}:`);
    await bilderFor(l, mapp);
  }
}
async function bilderFor(sv, mapp) {
  const sets = await alla(`/v1/appStoreVersionLocalizations/${sv.id}/appScreenshotSets`);
  for (const B of BILDSET) {
    const filer = fs.readdirSync(mapp).filter((f) => f.startsWith(B.prefix) && f.endsWith('.png')).sort((a, b) => +a.split('-')[1].split('.')[0] - +b.split('-')[1].split('.')[0]).slice(0, 10);
    if (!filer.length) { console.log(`✗ inga ${B.prefix}*.png i ${mapp} – kör tools/skarmbilder.mjs`); continue; }
    const fel = filer.filter((f) => { const m = pngMatt(path.join(mapp, f)); return !m || m[0] !== B.mått[0] || m[1] !== B.mått[1]; });
    if (fel.length) { console.log(`✗ ${B.typ}: ${fel.join(', ')} är inte ${B.mått.join('×')} – laddar inte upp`); process.exitCode = 1; continue; }
    let set = sets.find((s) => s.attributes.screenshotDisplayType === B.typ);
    if (!set) set = (await call('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: B.typ }, relationships: { appStoreVersionLocalization: rel('appStoreVersionLocalizations', sv.id) } } })).data;
    const gamla = await alla(`/v1/appScreenshotSets/${set.id}/appScreenshots`);
    if (gamla.length && !args.includes('--om')) { console.log(`- ${B.typ}: ${gamla.length} bilder finns redan (--om byter ut dem)`); continue; }
    for (const g of gamla) await call('DELETE', `/v1/appScreenshots/${g.id}`);
    for (const f of filer) console.log(`  ${B.typ} ${f}: ${await laddaUppBild(set.id, path.join(mapp, f))}`);
    console.log(`✓ ${B.typ}: ${filer.length} bilder`);
  }
}

// ---------- granskning, pris, bygge, skicka ----------
async function granskning() {
  const app = await appen(), v = await versionAv(app);
  if (!TEXT.noter) throw new Error('**Notes** saknas i store/appstore-en.md');
  // kontaktuppgifterna kopieras från Pixelcitys senaste version (samma person)
  const pv = (await alla(`/v1/apps/${PIXELCITY}/appStoreVersions?filter[platform]=IOS&limit=3`))[0];
  const prd = pv ? await tyst404(call('GET', `/v1/appStoreVersions/${pv.id}/appStoreReviewDetail`)) : null;
  const k = prd?.data?.attributes || {};
  const attr = { contactFirstName: k.contactFirstName || 'Carl', contactLastName: k.contactLastName || 'Palsson', contactEmail: k.contactEmail || 'hello@8bitcat.io', demoAccountRequired: false, notes: TEXT.noter };
  if (k.contactPhone) attr.contactPhone = k.contactPhone; else console.log('- telefonnumret lämnas inte ut av API:t – det behövs under App Review Information');
  const rd = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/appStoreReviewDetail`));
  if (rd?.data) await call('PATCH', `/v1/appStoreReviewDetails/${rd.data.id}`, { data: { type: 'appStoreReviewDetails', id: rd.data.id, attributes: attr } });
  else await call('POST', '/v1/appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes: attr, relationships: { appStoreVersion: rel('appStoreVersions', v.id) } } });
  console.log(`✓ granskning: ${attr.contactFirstName} ${attr.contactLastName}, ${attr.contactEmail}, noter ${TEXT.noter.length} tecken`);
}
async function pris() {
  const app = await appen();
  const punkter = await alla(`/v1/apps/${app.id}/appPricePoints?filter[territory]=SWE&limit=200`);
  const gratis = punkter.find((p) => +p.attributes.customerPrice === 0);
  if (!gratis) throw new Error('hittar ingen gratis-prispunkt för SWE');
  await call('POST', '/v1/appPriceSchedules', { data: { type: 'appPriceSchedules', relationships: { app: rel('apps', app.id), baseTerritory: rel('territories', 'SWE'), manualPrices: { data: [{ type: 'appPrices', id: '${gratis}' }] } } }, included: [{ type: 'appPrices', id: '${gratis}', attributes: { startDate: null }, relationships: { appPricePoint: rel('appPricePoints', gratis.id) } }] });
  console.log('✓ pris: gratis (basland Sverige)');
  const terr = await alla('/v1/territories?limit=200');
  // utom Kina (fastlandet): spel kräver licens där, och Apples Kina-deklarationer blockerar inskick och saknar API
  const ids = terr.map((t) => t.id);
  await call('POST', '/v2/appAvailabilities', { data: { type: 'appAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { app: rel('apps', app.id), territoryAvailabilities: { data: ids.map((t) => ({ type: 'territoryAvailabilities', id: '${' + t + '}' })) } } }, included: ids.map((t) => ({ type: 'territoryAvailabilities', id: '${' + t + '}', attributes: { available: t !== 'CHN' }, relationships: { territory: rel('territories', t) } })) });
  console.log(`✓ tillgänglig i ${ids.length - 1} länder, inte Kina (och nya länder automatiskt)`);
}
async function bygge() {
  const app = await appen(), v = await versionAv(app);
  const b = (await alla(`/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=3`)).find((x) => x.attributes.processingState === 'VALID');
  if (!b) { console.log('- inget färdigt bygge i ASC än (Codemagic → TestFlight först)'); return false; }
  await call('PATCH', `/v1/appStoreVersions/${v.id}/relationships/build`, { data: { type: 'builds', id: b.id } });
  console.log(`✓ bygge ${b.attributes.version} (${b.attributes.uploadedDate?.slice(0, 10)}) kopplat till ${v.attributes.versionString}`);
  return true;
}
// Add for Review – körs BARA när Carl uttryckligen sagt till (det skickar in till Apple och går inte att ångra från API:t)
async function skicka() {
  const app = await appen(), v = await versionAv(app);
  const b = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/build`));
  if (!b?.data) throw new Error('inget bygge kopplat – kör bygge först');
  // 1. ett utkast till inskick (återanvänd ett osänt, så att omförsök inte lämnar nya utkast efter sig)
  const utkast = (await alla(`/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&limit=50`)).filter((r) => r.attributes.state === 'READY_FOR_REVIEW');
  const rs = utkast[0] || (await call('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: rel('apps', app.id) } } })).data;
  // 2. versionen i utkastet
  const items = await alla(`/v1/reviewSubmissions/${rs.id}/items?include=appStoreVersion,inAppPurchaseVersion&limit=50`);
  if (!items.some((i) => i.relationships?.appStoreVersion?.data?.id === v.id)) await call('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: rel('reviewSubmissions', rs.id), appStoreVersion: rel('appStoreVersions', v.id) } } });
  console.log(`✓ version ${v.attributes.versionString} i inskicket ${rs.id.slice(0, 8)}`);
  // 3. köpen som är redo – deras "versioner" läggs i SAMMA inskick som appversionen (reviewSubmissionItems med
  //    inAppPurchaseVersion). Det är så första köpen av en typ följer med en appversion via det officiella API:t
  //    (inAppPurchaseSubmissions ger FIRST_..._MUST_BE_SUBMITTED_ON_VERSION; lärt av tddworks/asc-cli PR #27).
  const iInskick = new Set(items.map((i) => i.relationships?.inAppPurchaseVersion?.data?.id).filter(Boolean));
  // vart och ett av spelets köp (js/kop.js, docs/KOP.md) ska vara godkänt, granskas redan eller ligga i det här inskicket –
  // annars stannar verktyget innan något skickas (de första köpen måste granskas med appversionen, Apple 2.1)
  const MASTE = ['fullgame', 'silver300', 'silver1000', 'silver2000'].map((k) => `${BUNDLE}.${k}`), klart = new Set();
  for (const iap of await alla(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`)) {
    const pid = iap.attributes.productId;
    // nya köp (READY_TO_SUBMIT) och godkända köp med en ändrad version – men inte köp som redan granskas
    if (['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(iap.attributes.state)) { klart.add(pid); continue; }
    const iv = (await alla(`/v2/inAppPurchases/${iap.id}/versions?limit=20`)).find((x) => ['PREPARE_FOR_SUBMISSION', 'REJECTED', 'DEVELOPER_REJECTED'].includes(x.attributes.state));
    if (!iv) { console.log(`- ${pid}: ingen version att skicka (${iap.attributes.state})`); if (iap.attributes.state === 'APPROVED') klart.add(pid); continue; }
    if (iInskick.has(iv.id)) { console.log(`✓ köp redan i inskicket: ${pid}`); klart.add(pid); continue; }
    try { await call('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: rel('reviewSubmissions', rs.id), inAppPurchaseVersion: rel('inAppPurchaseVersions', iv.id) } } }); console.log(`✓ köp med i inskicket: ${pid}`); klart.add(pid); }
    catch (e) { throw new Error(`köpet ${pid} kunde inte läggas i inskicket – skickar INTE: ${e.message.replace(/\s+/g, ' ').slice(0, 400)}`); }
  }
  const saknas = MASTE.filter((p) => !klart.has(p));
  if (saknas.length) throw new Error(`köpen ${saknas.join(', ')} är varken godkända eller med i inskicket – skickar INTE (kör asc-iap.mjs allt och koll)`);
  // 4. skicka
  await call('PATCH', `/v1/reviewSubmissions/${rs.id}`, { data: { type: 'reviewSubmissions', id: rs.id, attributes: { submitted: true } } });
  console.log(`✓ inskickad till App Review: ${v.attributes.versionString} med bygge ${b.data.attributes.version}`);
}

//   node tools/asc-app.mjs film <fil.mov|mp4>   skärminspelningen till granskaren (tools/film.mjs: butiken, köpen, Återställ köp, vänner, en natt)
async function film() {
  const fil = args.find((a, i) => i > 0 && !a.startsWith('--') && a !== cmd);
  if (!fil || !fs.existsSync(fil)) throw new Error('ange filen: node tools/asc-app.mjs film <fil.mov>');
  const app = await appen(), v = await versionAv(app);
  const rd = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/appStoreReviewDetail`));
  if (!rd?.data) throw new Error('ingen App Review-information – kör granskning först');
  // de gamla bilagorna tas bort först när den nya är COMPLETE, så att noterna aldrig pekar på en film som saknas
  const gamla = await alla(`/v1/appStoreReviewDetails/${rd.data.id}/appStoreReviewAttachments`);
  const buf = fs.readFileSync(fil), fileName = path.basename(fil);
  const r = await call('POST', '/v1/appStoreReviewAttachments', { data: { type: 'appStoreReviewAttachments', attributes: { fileName, fileSize: buf.length }, relationships: { appStoreReviewDetail: rel('appStoreReviewDetails', rd.data.id) } } });
  for (const op of r.data.attributes.uploadOperations) {
    const h = {}; for (const x of op.requestHeaders) h[x.name] = x.value;
    const u = await fetch(op.url, { method: op.method, headers: h, body: buf.subarray(op.offset, op.offset + op.length) });
    if (!u.ok) throw new Error(`uppladdningen av ${fileName}: ${u.status} ${await u.text()}`);
  }
  await call('PATCH', `/v1/appStoreReviewAttachments/${r.data.id}`, { data: { type: 'appStoreReviewAttachments', id: r.data.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } });
  for (let i = 0; i < 40; i++) {
    await new Promise((res) => setTimeout(res, 3000));
    const st = (await call('GET', `/v1/appStoreReviewAttachments/${r.data.id}`)).data.attributes.assetDeliveryState;
    if (st?.state === 'COMPLETE') {
      console.log(`✓ film uppladdad: ${fileName} (${(buf.length / 1e6).toFixed(1)} MB)`);
      for (const g of gamla) { await call('DELETE', `/v1/appStoreReviewAttachments/${g.id}`); console.log(`- gammal bilaga borttagen: ${g.attributes.fileName}`); }
      return;
    }
    if (st?.state === 'FAILED') throw new Error(`filmen avvisades: ${JSON.stringify(st.errors)}`);
  }
  throw new Error('filmen blev inte klar inom två minuter – kör koll senare');
}

// ny App Store-version (t.ex. 1.1) när den förra är ute – texterna och bilderna fylls sedan med version/bilder
async function nyversion() {
  const app = await appen(), vs = opt('version', '');
  if (!/^\d+\.\d+(\.\d+)?$/.test(vs)) throw new Error('ange --version 1.1');
  const alla_ = await alla(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`);
  const f = alla_.find((x) => x.attributes.versionString === vs);
  if (f) { console.log(`- ${vs} finns redan (${f.attributes.appStoreState || f.attributes.appVersionState})`); return; }
  await call('POST', '/v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: vs, copyright: TEXT.copyright, releaseType: 'MANUAL' }, relationships: { app: rel('apps', app.id) } } });
  console.log(`✓ ${app.attributes.name} ${vs} skapad (PREPARE_FOR_SUBMISSION)`);
}
// släpp en godkänd version (PENDING_DEVELOPER_RELEASE) till App Store – körs BARA när Carl uttryckligen sagt till
async function slapp() {
  const app = await appen();
  const v = (await alla(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).find((x) => (x.attributes.appStoreState || x.attributes.appVersionState) === 'PENDING_DEVELOPER_RELEASE');
  if (!v) { console.log('- ingen godkänd version som väntar på släpp'); return; }
  await call('POST', '/v1/appStoreVersionReleaseRequests', { data: { type: 'appStoreVersionReleaseRequests', relationships: { appStoreVersion: rel('appStoreVersions', v.id) } } });
  console.log(`✓ ${app.attributes.name} ${v.attributes.versionString} släppt till App Store (syns inom några timmar)`);
}
// versionen går ut av sig själv när Apple godkänt den (i stället för manuellt släpp) – körs BARA när Carl uttryckligen sagt till
async function autoslapp() {
  const app = await appen(), v = await versionAv(app);
  await call('PATCH', `/v1/appStoreVersions/${v.id}`, { data: { type: 'appStoreVersions', id: v.id, attributes: { releaseType: 'AFTER_APPROVAL' } } });
  console.log(`✓ ${app.attributes.name} ${v.attributes.versionString} släpps automatiskt när den är godkänd`);
}

// Push Notifications på App ID:t (vännernas notiser). Signeringsprofilerna blir ogiltiga när en förmåga läggs till;
// Codemagic (fetch-signing-files --create) gör nya. Mönstret är mobilfabriken/app/tools/asc-app.mjs.
async function push() {
  const bid = (await call('GET', `/v1/bundleIds?filter[identifier]=${BUNDLE}`)).data.find((d) => d.attributes.identifier === BUNDLE);
  if (!bid) throw new Error(`App ID ${BUNDLE} saknas`);
  const caps = await alla(`/v1/bundleIds/${bid.id}/bundleIdCapabilities`);
  console.log(`- förmågor nu: ${caps.map((c) => c.attributes.capabilityType).join(', ') || 'inga'}`);
  if (!caps.some((c) => c.attributes.capabilityType === 'PUSH_NOTIFICATIONS')) {
    await call('POST', '/v1/bundleIdCapabilities', { data: { type: 'bundleIdCapabilities', attributes: { capabilityType: 'PUSH_NOTIFICATIONS' }, relationships: { bundleId: rel('bundleIds', bid.id) } } });
    console.log(`✓ ${BUNDLE}: pushnotiser påslagna`);
  } else console.log(`- ${BUNDLE}: pushnotiser redan på`);
  // gamla App Store-profiler saknar push: tas bort så att Codemagic gör en ny med push (de går inte att ändra)
  const profiler = await alla(`/v1/bundleIds/${bid.id}/profiles?limit=50`);
  for (const p of profiler) {
    console.log(`- profil ${p.attributes.name} ${p.attributes.profileType} ${p.attributes.profileState} skapad ${p.attributes.createdDate?.slice(0, 10)}`);
    if (args.includes('--nya-profiler')) { await call('DELETE', `/v1/profiles/${p.id}`); console.log('  borttagen (Codemagic gör en ny med push)'); }
  }
}

const K = { koll, push, info, version, bilder, granskning, film, pris, bygge, skicka, slapp, autoslapp, nyversion };
if (!K[cmd]) { console.log('okänt kommando', cmd); process.exit(1); }
await K[cmd]();
