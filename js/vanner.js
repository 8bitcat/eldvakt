// Vänner och inbjudningar (Carl 2026-12-09: «viktigt … så att det är lätt att spela ihop»). Mönstret är Pixelcitys
// vänner (D:\GamesProjects\snabbfilen\js\net\vanpush.js) och servern ligger i server/ (lastfire.8bitcat.io).
//   • Varje spelare har en vänkod (vid, 8 tecken, visas XXXX-XXXX) och en hemlig nyckel som bara finns i telefonen;
//     servern sparar bara nyckelns SHA-256, spelarnamnet och vännerna.
//   • Man lägger till en vän med koden (eller med «Bli vänner» i ett rum). Vänner är man när båda har lagt till
//     varandra; en förfrågan syns hos den andra med Ja/Nej.
//   • Medan appen är öppen säger den «här» till servern varje minut (och vilket rum man är i), så att vännerna ser
//     vem som är inne nu. «Bjud in» skickar en notis med rumskoden; ett tryck på notisen öppnar spelet i rummet.
//   • När man öppnar appen får vännerna en notis (högst var 30:e minut, bara vänner åt båda hållen).
// Testrobotarna pratar aldrig med den riktiga servern (?vanserver=<adress> pekar dem mot en provserver).
import { sprak } from './sprak.js';

const robot = () => typeof navigator !== 'undefined' && !!navigator.webdriver;
export const SERVER = (() => {
  try { const q = new URLSearchParams(location.search).get('vanserver'); if (q) return q.replace(/\/+$/, ''); } catch { /* ok */ }
  return robot() ? null : 'https://lastfire.8bitcat.io';
})();
const NYCKEL = 'eldvakt_van';        // { vid, hemlig, push }
const ls = {
  get() { try { const v = JSON.parse(localStorage.getItem(NYCKEL) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } },
  set(v) { try { localStorage.setItem(NYCKEL, JSON.stringify(v)); } catch { /* ok */ } },
};
// statistiken (js/stats8.js): notis_ja / notis_nej (pushens lov) och notis_oppnad (tryck på en inbjudan)
const stats = (n) => { try { window.stats8?.h(n); } catch { /* ok */ } };
const PUSH = () => { try { const C = window.Capacitor; return C?.isNativePlatform?.() ? C.Plugins?.PushNotifications || null : null; } catch { return null; } };
const APP = () => { try { const C = window.Capacitor; return C?.isNativePlatform?.() ? C.Plugins?.App || null : null; } catch { return null; } };

async function post(path, data) {
  if (!SERVER) return null;
  try {
    const r = await fetch(SERVER + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    return await r.json().catch(() => null);
  } catch { return null; }   // offline: nästa varv försöker igen
}

export const visaKod = (vid) => (vid ? vid.slice(0, 4) + '-' + vid.slice(4) : '');
export const renKod = (s) => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
export const minKod = () => ls.get()?.vid || null;
export const finnsServer = () => !!SERVER;

let namnNu = () => 'Vandrare';
const auth = () => { const e = ls.get(); return e?.vid ? { vid: e.vid, hemlig: e.hemlig, namn: String(namnNu() || '?').slice(0, 12), lang: sprak() } : null; };

/** Ser till att spelaren har en vänkod (frågar servern första gången). null = ingen server/offline. */
// Ett enda anrop åt gången: start och «Vänner» frågar samtidigt, och två /ny gav förut två olika koder.
let nyPa = null;
export async function jag() {
  const e = ls.get();
  if (e?.vid && e?.hemlig) return e;
  nyPa ??= (async () => {
    const r = await post('/ny', { namn: namnNu(), lang: sprak() });
    if (!r?.ok || !r.vid) return null;
    ls.set({ vid: r.vid, hemlig: r.hemlig });
    return ls.get();
  })().finally(() => { nyPa = null; });
  return nyPa;
}

// ---------- läget: vänner, förfrågningar, inbjudningar ----------
let senast = { vanner: [], fragor: [], inbjudningar: [] };
const lyssnare = new Set();
export const vidLage = (f) => { lyssnare.add(f); return () => lyssnare.delete(f); };
export const lage = () => senast;
let rumNu = null;
export function sattRum(kod) { rumNu = kod || null; }
/** «Här»: talar om att appen är öppen (och rummet) och hämtar vännerna. */
export async function uppdatera() {
  const a = auth();
  if (!a) return senast;
  const r = await post('/lage', { ...a, rum: rumNu });
  if (r?.ok) {
    senast = { vanner: r.vanner || [], fragor: r.fragor || [], inbjudningar: r.inbjudningar || [] };
    for (const f of lyssnare) try { f(senast); } catch (e) { console.error(e); }
  }
  return senast;
}
export async function laggTill(kod) {
  const a = auth(); if (!a) return null;
  const r = await post('/lagg-till', { ...a, kod: renKod(kod) });
  if (r?.ok) { uppdatera(); fragaOmNotiser(); }
  return r;
}
export async function taBort(kod) { const a = auth(); if (!a) return null; const r = await post('/ta-bort', { ...a, kod }); if (r?.ok) uppdatera(); return r; }
export async function bjud(kod, rum) { const a = auth(); if (!a) return null; return post('/bjud', { ...a, till: kod, rum }); }
export async function kvittera(id) { const a = auth(); if (!a) return null; return post('/kvittera', { ...a, id }); }

// ---------- notiser (appen) ----------
let lyssnar = false;
async function registrera(fraga) {
  const P = PUSH();
  if (!P || !ls.get()?.vid) return false;
  try {
    let perm = await P.checkPermissions();
    if (perm.receive !== 'granted' && perm.receive !== 'denied' && fraga) {
      perm = await P.requestPermissions();
      stats(perm.receive === 'granted' ? 'notis_ja' : 'notis_nej');   // telefonens fråga visades (samma lov som påminnelserna)
    }
    if (perm.receive !== 'granted') return false;
    if (!lyssnar) {
      lyssnar = true;
      await P.addListener('registration', async ({ value } = {}) => {
        const a = auth(), e = ls.get();
        if (!a || !value || e.push === value + '|' + a.lang) return;            // redan registrerad
        const r = await post('/push', { ...a, token: value });
        if (r?.ok) ls.set({ ...ls.get(), push: value + '|' + a.lang });
      });
      await P.addListener('pushNotificationReceived', () => uppdatera());
    }
    await P.register();
    return true;
  } catch { return false; }
}
/** Lov att visa notiser: frågas när man lägger till sin första vän (inte vid första start). */
export const fragaOmNotiser = () => registrera(true);
export async function notisLage() { const P = PUSH(); if (!P) return null; try { return (await P.checkPermissions()).receive; } catch { return null; } }

/**
 * En gång vid start. namn() = spelarnamnet just nu, oppnaRum(kod) anropas när spelaren trycker på en inbjudan
 * (notisen, eller en länk lastfire://rum/KOD).
 */
let startad = false, klocka = null;
export async function startaVanner({ namn, oppnaRum }) {
  if (startad) return;
  startad = true;
  namnNu = namn;
  const P = PUSH(), A = APP();
  // trycket på notisen: Capacitor sparar händelsen tills någon lyssnar, så den kommer också när notisen startade appen
  try { P?.addListener('pushNotificationActionPerformed', (h) => { stats('notis_oppnad'); const d = h?.notification?.data || {}; if (d.rum) oppnaRum(String(d.rum), d.id); }); } catch { /* ok */ }
  try { A?.addListener('appUrlOpen', ({ url } = {}) => { const m = /rum\/([A-Z]{4})/i.exec(String(url || '')); if (m) oppnaRum(m[1].toUpperCase()); }); } catch { /* ok */ }
  if (!SERVER) return;
  const e = await jag();
  if (!e) return;
  const r = await uppdatera();
  if (r.vanner.some((v) => v.van)) { post('/inne', auth()); registrera(false); }
  klocka = setInterval(() => { if (!document.hidden) uppdatera(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) uppdatera(); });
}
