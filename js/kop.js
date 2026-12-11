// Köpen i appen och silvret (docs/KOP.md, Carls beställning 2026-12-09):
//   • Hela spelet (FULL_GAME, NON_CONSUMABLE, $1.99): natt 16–99. Gratis till och med natt 15. Engångsköp som följer
//     Apple-kontot («Återställ köp»). I ett rum gäller värdens köp (sim.js full, main.js).
//   • Silver (SILVER_PACKS, CONSUMABLE): spelets valuta, som också tjänas genom att spela. Silvret ligger i telefonen
//     (localStorage) och kan inte återställas – som alla förbrukningsköp. Varje köp räknas en gång (transaktions-id).
//   • Startbutiken (SHOP i config.js): saker för silver som följer med in i nästa spel (kit).
// Mönstret är Moon Dusts köp (D:\GamesProjects\moondust\www\js\kop.js): @capgo/native-purchases = StoreKit 2, i
// iPhone-appen window.Capacitor.Plugins.NativePurchases. Inga prenumerationer.
//
// I webbläsaren är hela spelet upplåst (utveckling, tester, bilder) och silverpaketen går inte att köpa. Testerna
// styr med window.__test (sätt det före sidans moduler, page.addInitScript):
//   las: true                       låset som i appen
//   priser: { sku: '$1.99', … }     priser utan Apple
//   plugg: { … }                    ett låtsat NativePurchases (samma metoder som nedan)
import { t, tt } from './sprak.js';
import { FULL_GAME, SILVER_PACKS, SHOP } from './config.js';

const NYCKEL = 'eldvakt_kop';       // { v: 1, full: bool, silver: n, kit: [id], tx: [transaktions-id som räknats] }
// statistiken (js/stats8.js): 'kop' när ett köp blivit klart (inte när köp återställs)
const stats = (n) => { try { window.stats8?.h(n); } catch { /* ok */ } };
let L = null;
function las() {
  if (L) return L;
  let p = null;
  try { p = JSON.parse(localStorage.getItem(NYCKEL) || 'null'); } catch { /* trasigt eller spärrat */ }
  L = { v: 1, full: !!p?.full, silver: Math.max(0, Math.floor(+p?.silver || 0)), kit: Array.isArray(p?.kit) ? p.kit.filter((x) => SHOP.some((s) => s.id === x)) : [],
    tx: Array.isArray(p?.tx) ? p.tx.slice(-200).map(String) : [] };
  return L;
}
const lyssnare = new Set();
export const vidAndring = (f) => { lyssnare.add(f); return () => lyssnare.delete(f); };
function spara() {
  try { localStorage.setItem(NYCKEL, JSON.stringify(las())); } catch { /* fullt eller spärrat */ }
  for (const f of lyssnare) try { f(); } catch (e) { console.error(e); }
}

const plugg = () => {
  if (window.__test?.plugg) return window.__test.plugg;
  try { return window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.NativePurchases || null : null; } catch { return null; }
};
export const medLas = () => !!plugg() || !!window.__test?.las;
/** Hela spelet: köpt, eller inget lås (webbläsaren). */
export const helaSpelet = () => !medLas() || las().full;

// ---------- silver och startpaketet ----------
export const silver = () => las().silver;
export function laggTillSilver(n) { n = Math.floor(+n || 0); if (n <= 0) return; las().silver += n; spara(); }
export const kit = () => [...las().kit];
export const iKit = (id) => las().kit.includes(id);
/** Köper en sak ur startbutiken för silver: { ok, text }. Varje sak en gång per spel. */
export function kopSak(id) {
  const s = SHOP.find((x) => x.id === id), l = las();
  if (!s) return { ok: false, text: '' };
  if (l.kit.includes(id)) return { ok: false, text: t('Den ligger redan i packningen.', 'It is already in your pack.') };
  if (l.silver < s.price) return { ok: false, brist: true, text: t('Du har inte silver nog.', 'You do not have enough silver.') };
  l.silver -= s.price; l.kit.push(id); spara();
  return { ok: true, text: t('{sak} ligger i packningen till nästa spel.', '{sak} is packed for your next game.', { sak: t(s.name) }) };
}
/** Värden har gett spelaren sakerna (sim.js 'kit'): de är använda. */
export function anvandKit(used) { const l = las(); const n = l.kit.length; l.kit = l.kit.filter((x) => !used.includes(x)); if (l.kit.length !== n) spara(); }

// ---------- Apple ----------
const ALLA = [FULL_GAME, ...SILVER_PACKS];
let prisMap = null;
export const priser = () => prisMap;
export const pris = (p) => (prisMap && prisMap[p.sku]) || (medLas() ? null : '$' + p.usd);
export async function hamtaPriser() {
  if (prisMap && ALLA.every((p) => prisMap[p.sku])) return prisMap;
  const P = plugg();
  if (!P) { if (window.__test?.priser) prisMap = { ...window.__test.priser }; return prisMap; }
  try {
    const m = {};
    for (const typ of ['inapp']) {
      const r = await P.getProducts({ productIdentifiers: ALLA.map((p) => p.sku), productType: typ });
      for (const x of r?.products || []) if (x?.identifier && x.priceString) m[x.identifier] = String(x.priceString);
    }
    if (Object.keys(m).length) prisMap = { ...prisMap, ...m };
  } catch { /* nästa gång */ }
  return prisMap;
}

/** En transaktion från Apple. Ger { full: true } eller { silver: n } när något nytt kom, annars null. */
export function bokfor(tx) {
  const l = las(), sku = tx?.productIdentifier;
  if (sku === FULL_GAME.sku) {
    if (tx.revocationDate) { if (l.full) { l.full = false; spara(); } return null; }
    if (l.full) return null;
    l.full = true; spara(); return { full: true };
  }
  const pk = SILVER_PACKS.find((p) => p.sku === sku);
  if (!pk || tx.revocationDate) return null;
  const id = String(tx.transactionId || '');
  if (id && l.tx.includes(id)) return null;              // redan räknat (samma köp kommer både som svar och som händelse)
  if (id) l.tx = [...l.tx, id].slice(-200);
  l.silver += pk.silver; spara();
  return { silver: pk.silver };
}

let upptagen = false;
/** Köper hela spelet ('full') eller ett silverpaket ('silver1' …): { ok, text }. */
export async function kopa(id) {
  const P = plugg(), prod = ALLA.find((p) => p.id === id);
  if (!P) return { ok: false, text: t('Köpen finns i iPhone-appen.', 'Purchases are in the iPhone app.') };
  if (!prod || upptagen) return { ok: false, text: '' };
  upptagen = true;
  const consumable = prod !== FULL_GAME;
  try {
    const tx = await P.purchaseProduct({ productIdentifier: prod.sku, productType: 'inapp', quantity: 1, isConsumable: consumable });
    const ny = bokfor(tx);
    if (ny) stats('kop');
    if (ny?.full) return { ok: true, text: t('Hela spelet är upplåst – tack! Nu väntar natt 16 till 99.', 'The full game is unlocked – thank you! Nights 16 to 99 await.') };
    if (ny?.silver) return { ok: true, text: t('+{n} silver – tack!', '+{n} silver – thank you!', { n: ny.silver }) };
    return { ok: true, text: consumable ? '' : t('Det köpet har du redan.', 'You already own that.') };
  } catch (e) {
    const msg = String(e?.message || e || '');
    if (/pending/i.test(msg)) return { ok: false, text: t('Köpet väntar på att bli godkänt.', 'The purchase is waiting for approval.') };
    if (/cancel/i.test(msg)) return { ok: false, text: '' };
    return { ok: false, text: t('Köpet gick inte igenom. Försök igen om en stund.', 'The purchase did not go through. Try again in a moment.') };
  } finally { upptagen = false; }
}

/** Återställ köp: hela spelet från Apple-kontot (silver är förbrukat och kommer inte tillbaka). */
export async function aterstall({ tyst = false } = {}) {
  const P = plugg();
  if (!P) return { n: 0, text: t('Köpen finns i iPhone-appen.', 'Purchases are in the iPhone app.') };
  try {
    if (!tyst) await P.restorePurchases();
    const r = await P.getPurchases({ productType: 'inapp', onlyCurrentEntitlements: true });
    let n = 0;
    for (const tx of r?.purchases || []) if (!tx.revocationDate && tx.productIdentifier === FULL_GAME.sku && bokfor(tx)) n++;
    return { n, text: n ? t('Hela spelet är återställt.', 'The full game is restored.') : t('Allt du köpt finns redan här.', 'Everything you bought is already here.') };
  } catch {
    return { n: 0, text: t('Det gick inte att återställa just nu. Försök igen om en stund.', 'Could not restore right now. Try again in a moment.') };
  }
}

// Vid start: köp som godkänns senare (Köp-frågan i Familjedelning) och återbetalningar kommer som transactionUpdated,
// och hela spelet hämtas tyst från Apple-kontot efter 3 s (ny telefon, appen installerad igen).
let startad = false;
export function startKop(nar) {
  const P = plugg();
  if (!P || startad) return;
  startad = true;
  // (ett köp som godkänns senare räknas i statistiken när det kommer; återställda köp räknas inte)
  try { P.addListener?.('transactionUpdated', (tx) => { const ny = bokfor(tx); if (ny) stats('kop'); if (ny && nar) nar(ny); }); } catch { /* äldre app */ }
  setTimeout(() => { aterstall({ tyst: true }).catch(() => {}); }, 3000);
}
export const PACK_TEXT = tt('Silver köper startsaker i butiken. Du tjänar också silver varje natt du klarar.', 'Silver buys starting gear in the shop. You also earn silver for every night you survive.');
