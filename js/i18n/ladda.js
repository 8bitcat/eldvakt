// Laddar ett språks tabell (js/i18n/<id>.js, export default { 'English': 'översättning' }) och registrerar den i
// js/sprak.js med laggTillTabell. Svenska och engelska står i koden och har ingen tabell.
//
//   await laddaSprak(id)   → true när språket går att visa (sv, en eller en laddad tabell), annars false.
//                           Saknas filen, är den trasig eller tar den för lång tid blir det engelska: inget kastas och
//                           spelet skriver inget i konsolen (en fil som saknas ger bara webbläsarens egen 404-rad).
//                           En tabell som kommer efter tidsgränsen registreras inte (sidan byter aldrig språk mitt i);
//                           nästa laddaSprak(id) försöker igen.
//   sattSidansSprak()      → <html lang> och dir ('rtl' för arabiska) efter spelarens språk just nu (sprak(), arRtl()).
//
// main.js laddar spelarens språk med top-level await innan menyn och lobbyn skapas; menyn laddar det valda språket
// när spelaren byter. Varje tabell hämtas högst en gång (löftet sparas).
import { SPRAK, laggTillTabell, harTabell, sprak, arRtl } from '../sprak.js';

const VANTA_MS = 6000;                                            // längre än så: spelet startar på engelska
const pagar = new Map();                                          // id → löftet för den tabell som hämtas

export function laddaSprak(id) {
  if (!SPRAK.some((s) => s.id === id)) return Promise.resolve(false);
  if (harTabell(id)) return Promise.resolve(true);                // sv, en eller redan laddad
  if (!pagar.has(id)) {
    // försent: timern vann och spelet har redan startat på engelska. En tabell som kommer efter det registreras inte,
    // annars byter sidan språk mitt i (en del texter på det nya språket, resten och <html dir> kvar på engelska).
    // Nästa försök (språkvalet i menyn, nästa start) hämtar den igen, och då ligger filen redan i webbläsarens minne
    let klocka = null, forSent = false;
    const hamta = import(`./${id}.js`)
      .then((m) => {
        const tab = m && m.default;
        if (forSent || !tab || typeof tab !== 'object') return false;
        laggTillTabell(id, tab);
        return true;
      })
      .catch(() => false);
    const sent = new Promise((klar) => { klocka = setTimeout(() => { forSent = true; klar(false); }, VANTA_MS); });
    pagar.set(id, Promise.race([hamta, sent]).then((ok) => {
      clearTimeout(klocka);
      if (!ok) pagar.delete(id);                                  // ett nytt försök nästa gång språket väljs
      return ok;
    }));
  }
  return pagar.get(id);
}

export function sattSidansSprak() {
  const el = globalThis.document?.documentElement; if (!el) return;
  el.lang = sprak();
  el.dir = arRtl() ? 'rtl' : 'ltr';
}
