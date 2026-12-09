// Språket: all text som spelaren ser finns på 15 språk (Carl 2026-12-09, samma som Moon Dust).
// Svenska och engelska står direkt i koden som ett par: i data tt('svenska', 'English'), i ui t('svenska', 'English').
// De andra tretton språken ligger i tabeller js/i18n/<id>.js (export default { 'English': 'översättning' }), där
// den ENGELSKA texten är nyckeln. main.js laddar spelarens tabell innan menyn ritas och registrerar den med
// laggTillTabell. Saknas en nyckel i tabellen visas engelskan (testet tools/sprak-test.mjs ser till att ingen saknas).
//
// Text med tal eller namn i: skriv platshållare {namn} i båda språken och ge värdena som tredje argument:
//   t('Plats {n}', '{n} place', { n: plats })        tt('{n} kg damm', '{n} kg of dust')  →  t(par, { n })
// Nyckeln i tabellerna är den engelska texten MED platshållarna ('{n} place'), och översättningen har samma
// platshållare (ordningen får skilja). Bygg aldrig ihop en mening av flera t()-bitar – ordföljden skiljer mellan språk.
//
// Ren JavaScript utan DOM, så att simuleringen och testerna går i Node. Där finns navigator bara ibland (Node 21 och
// senare tar språket från datorn); ett språk vars tabell inte är laddad räknas inte, så testerna får svenska eller
// engelska som förut.

/** De 15 språken: id (spelets), namn (på språket självt), app (App Store-locale), rtl (skrivs från höger). */
export const SPRAK = [
  { id: 'en', namn: 'English', app: 'en-US' },
  { id: 'sv', namn: 'Svenska', app: 'sv' },
  { id: 'da', namn: 'Dansk', app: 'da' },
  { id: 'de', namn: 'Deutsch', app: 'de-DE' },
  { id: 'es', namn: 'Español', app: 'es-ES' },
  { id: 'fr', namn: 'Français', app: 'fr-FR' },
  { id: 'id', namn: 'Bahasa Indonesia', app: 'id' },
  { id: 'it', namn: 'Italiano', app: 'it' },
  { id: 'nb', namn: 'Norsk', app: 'no' },
  { id: 'nl', namn: 'Nederlands', app: 'nl-NL' },
  { id: 'pl', namn: 'Polski', app: 'pl' },
  { id: 'pt', namn: 'Português', app: 'pt-BR' },
  { id: 'tr', namn: 'Türkçe', app: 'tr' },
  { id: 'vi', namn: 'Tiếng Việt', app: 'vi' },
  { id: 'ar', namn: 'العربية', app: 'ar-SA', rtl: true },
];
const IDN = new Set(SPRAK.map((s) => s.id));
const tabeller = {};    // id → { engelska: översättning } för de språk som är laddade
let valt = null;        // ett id när någon har valt språk själv (inställning eller test), annars null

/** Registrerar ett språks tabell (main.js gör det efter import('./i18n/<id>.js')). */
export function laggTillTabell(id, tabell) { if (IDN.has(id) && id !== 'sv' && id !== 'en') tabeller[id] = tabell || {}; }
export const harTabell = (id) => id === 'sv' || id === 'en' || !!tabeller[id];

/** Telefonens språk som ett av de 15 ('no'/'nn' räknas som norska, okända blir engelska). */
export function telefonensSprak() {
  const l = String(globalThis.navigator?.language || 'en').toLowerCase();
  const k = l.slice(0, 2);
  if (k === 'no' || k === 'nn' || k === 'nb') return 'nb';
  return IDN.has(k) ? k : 'en';
}

/** Spelarens språk just nu. Ett språk vars tabell inte är laddad räknas som engelska (svenska kräver ingen tabell). */
export function sprak() {
  const s = valt || telefonensSprak();
  return harTabell(s) ? s : 'en';
}

// sattSprak(id) låser språket, sattSprak(null) följer telefonen igen. Okända id följer telefonen.
export function sattSprak(s) { valt = IDN.has(s) ? s : null; }

export const arRtl = (s = sprak()) => !!SPRAK.find((x) => x.id === s)?.rtl;

export const tt = (sv, en) => ({ sv, en });

// Höger till vänster: ett namn eller belopp mitt i en arabisk mening blir en egen bit (FSI … PDI, Unicodes isolering),
// så att det inte drar med sig skiljetecknen runt omkring och meningens delar står i rätt ordning. Riktningen inne i
// biten följer dess första bokstav (latinskt namn vänster till höger, arabiskt höger till vänster, ett belopp utan
// bokstäver vänster till höger). iso(s) gör det för text som inte går genom t() (namn och belopp som sätts ihop i ui),
// och t() gör det själv med värden som har en bokstav eller ett $ i. Ett tal ensamt isoleras inte: det hålls ihop med
// tecknen bredvid i mallen («{n}/{m}», «{p} %», «×{f}») av Unicodes vanliga regler för tal. Andra språk: oförändrat.
const FSI = '\u2068', PDI = '\u2069', ORD = /[\p{L}$]/u;
export const iso = (s) => (arRtl() ? FSI + s + PDI : String(s));
const fyll = (text, v) => {
  if (!v || typeof v !== 'object') return String(text);
  const rtl = arRtl();
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (!(k in v) ? m : rtl && ORD.test(String(v[k])) ? FSI + v[k] + PDI : String(v[k])));
};
function valj(sv, en) {
  const s = sprak();
  if (s === 'sv') return sv ?? en;
  if (s === 'en' || en == null) return en ?? sv;
  const tab = tabeller[s];
  return tab && typeof tab[en] === 'string' && tab[en] ? tab[en] : en;
}

// t(par[, värden]) → texten på spelarens språk. I ui-kod går det också att skriva t('svenska', 'English'[, värden]).
// En ensam sträng kommer tillbaka som den är (med värdena ifyllda), så att t() tål text som redan är vald.
export function t(a, b, c) {
  if (a && typeof a === 'object') return fyll(valj(a.sv, a.en) ?? '', b);
  if (b === undefined || (b && typeof b === 'object')) return a == null ? '' : fyll(a, b);
  return fyll(valj(a, b), c);
}
