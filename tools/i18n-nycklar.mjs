// Språkens nycklar (docs/SPRAK.md, kontraktet i js/sprak.js): läser www/js/**/*.js och de inbäddade
// skripten i www/index.html, hittar varje t('svenska', 'English'[, värden]) och tt('svenska', 'English') och samlar
// dem. Nyckeln är den ENGELSKA texten med platshållarna ({n}); de tretton andra språken är tabeller
// www/js/i18n/<id>.js = export default { 'English': 'översättning' }.
//
//   node tools/i18n-nycklar.mjs                  → tools/i18n/nycklar.json  [{ k: engelska, sv, filer: ['ui/hud.js:120', …] }]
//                                                  sorterad, en rad per engelsk text, och täckningen per språk som har en tabell
//   node tools/i18n-nycklar.mjs --saknas <id>    nycklar som saknas (eller är tomma eller har fel platshållare) i
//                                                  www/js/i18n/<id>.js. Slutkod 1 om något saknas. --json: bara listan
//                                                  [{ k, sv, filer }] som JSON (till översättningen)
//   node tools/i18n-nycklar.mjs --kontroll [fil …]   slutkod 1 och en lista om ett t()/tt()-anrop inte går att översätta:
//                                                  första eller andra argumentet är inte en bokstavlig sträng (${}, en
//                                                  variabel, +), svenskan och engelskan har olika platshållare, eller
//                                                  t('… {n} …', '… {n} …') saknar värdet för en platshållare. Tillåtet:
//                                                  t(x) (ett redan valt par eller en färdig sträng) och t(par, värden).
//                                                  Filerna (sökvägar under www/js, eller index.html) begränsar listan.
//
// Läsaren är en liten JavaScript-lexer (strängar, mallar med ${} i flera nivåer, kommentarer, reguljära uttryck), så
// t() i en kommentar räknas inte, och t() inne i en mall (`${t('a', 'b')}`) räknas. Ingen paketberoende.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JS = path.join(ROT, 'js');
const HTML = path.join(ROT, 'index.html');
export const UT = path.join(ROT, 'tools', 'i18n', 'nycklar.json');

// ---------------------------------------------------------------------------------------------- lexern
// Ett tecken med escape (\n, \x41, \u00e5, \u{1F600}, radfortsättning) blir det JavaScript gör av det.
export function koka(raw) {
  return raw.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|\r\n|[\s\S])/g, (_, c) => {
    if (c[0] === 'u' && c.length > 1) return String.fromCodePoint(parseInt(c.replace(/[u{}]/g, ''), 16));
    if (c[0] === 'x' && c.length > 1) return String.fromCharCode(parseInt(c.slice(1), 16));
    if (c === '\n' || c === '\r\n' || c === '\r' || c === '\u2028' || c === '\u2029') return '';
    return { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' }[c] ?? c;
  });
}

const NYCKELORD_FORE_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const PUNKT = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.',
  '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'];
const ID_START = /[A-Za-z_$\u00C0-\uFFFF]/, ID_DEL = /[A-Za-z0-9_$\u00C0-\uFFFF]/;
const TAL = /0[xXbBoO][0-9a-fA-F_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?n?/y;

/**
 * Delar källkoden i tecken (tokens): { typ: 'str' | 'mall' | 'id' | 'tal' | 'regex' | 'p', v, a, b }.
 * a/b = start och slut i källan. En mall har `uttryck` (true när den har ${}) och `delar` (tokens för varje ${…}).
 * Med inneIMall slutar den vid den } som stänger ${ och ger { tokens, i }.
 */
export function lexa(src, i = 0, inneIMall = false) {
  const ut = [];
  let djup = 0;
  const forra = () => ut[ut.length - 1];
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\uFEFF' || c === '\u00A0' || c === '\u2028' || c === '\u2029') { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { const n = src.indexOf('\n', i); i = n < 0 ? src.length : n; continue; }
    if (c === '/' && src[i + 1] === '*') { const n = src.indexOf('*/', i + 2); i = n < 0 ? src.length : n + 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      ut.push({ typ: 'str', v: koka(src.slice(i + 1, j)), a: i, b: j + 1 }); i = j + 1; continue;
    }
    if (c === '`') { const m = lasMall(src, i); ut.push(m); i = m.b; continue; }
    if (ID_START.test(c)) {
      let j = i + 1; while (j < src.length && ID_DEL.test(src[j])) j++;
      ut.push({ typ: 'id', v: src.slice(i, j), a: i, b: j }); i = j; continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      TAL.lastIndex = i; const m = TAL.exec(src); const j = m ? i + m[0].length : i + 1;
      ut.push({ typ: 'tal', v: src.slice(i, j), a: i, b: j }); i = j; continue;
    }
    if (c === '/' && regexKanBorja(forra())) {
      const j = lasRegex(src, i);
      if (j > 0) { ut.push({ typ: 'regex', v: src.slice(i, j), a: i, b: j }); i = j; continue; }
    }
    if (c === '{') djup++;
    if (c === '}') { if (inneIMall && djup === 0) return { tokens: ut, i: i + 1 }; djup--; }
    let p = c;
    for (const q of PUNKT) if (src.startsWith(q, i)) { p = q; break; }
    if (p === '?.' && /[0-9]/.test(src[i + 2] || '')) p = '?';       // a?.5:1 är ett villkor, inte ?.
    ut.push({ typ: 'p', v: p, a: i, b: i + p.length }); i += p.length;
  }
  return inneIMall ? { tokens: ut, i } : ut;
}
function regexKanBorja(f) {
  if (!f) return true;
  if (f.typ === 'p') return f.v !== ')' && f.v !== ']' && f.v !== '++' && f.v !== '--';
  if (f.typ === 'id') return NYCKELORD_FORE_REGEX.has(f.v);
  return false;
}
// ger index efter regexens flaggor, eller -1 om det inte var en regex (radslut före det stängande /)
function lasRegex(src, i) {
  let j = i + 1, klass = false;
  while (j < src.length) {
    const c = src[j];
    if (c === '\n') return -1;
    if (c === '\\') { j += 2; continue; }
    if (c === '[') klass = true; else if (c === ']') klass = false; else if (c === '/' && !klass) break;
    j++;
  }
  if (j >= src.length) return -1;
  j++; while (j < src.length && /[a-z]/i.test(src[j])) j++;
  return j;
}
function lasMall(src, i) {
  let j = i + 1, raw = '';
  const delar = [];
  while (j < src.length && src[j] !== '`') {
    if (src[j] === '\\') { raw += src.slice(j, j + 2); j += 2; continue; }
    if (src[j] === '$' && src[j + 1] === '{') { const r = lexa(src, j + 2, true); delar.push(r.tokens); raw += '\u0000'; j = r.i; continue; }
    raw += src[j++];
  }
  return { typ: 'mall', v: delar.length ? null : koka(raw), uttryck: delar.length > 0, delar, a: i, b: j + 1 };
}

// ---------------------------------------------------------------------------------------------- anropen
const OPPNA = new Set(['(', '[', '{']), STANG = new Set([')', ']', '}']);
const harBokstav = (s) => /\p{L}/u.test(String(s).replace(/\{\w+\}/g, ''));
/** Platshållarna i en text, sorterade och utan dubbletter: 'Plats {n} av {m}' → ['m', 'n']. */
export const platshallare = (s) => [...new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

// ett arguments slag: 'lit' (en bokstavlig sträng, v = texten), 'strang' (text som byggs: ${}, +, ?: med strängar)
// eller 'uttryck' (en variabel, ett anrop, ett objekt: ett redan valt par eller värdena)
function slag(arg) {
  if (arg.length === 1 && arg[0].typ === 'str') return { typ: 'lit', v: arg[0].v };
  if (arg.length === 1 && arg[0].typ === 'mall' && !arg[0].uttryck) return { typ: 'lit', v: arg[0].v };
  let d = 0;
  for (const tk of arg) {
    if (tk.typ === 'p' && OPPNA.has(tk.v)) d++;
    else if (tk.typ === 'p' && STANG.has(tk.v)) d--;
    else if (d === 0 && (tk.typ === 'str' || tk.typ === 'mall' || (tk.typ === 'p' && (tk.v === '+' || tk.v === '+=')))) return { typ: 'strang' };
  }
  return { typ: 'uttryck' };
}
// nycklarna i ett objekt {a, b: 1, 'c': 2}, eller null när det inte går att veta (inget objekt, ...spridning, [beräknad])
function objektNycklar(arg) {
  if (arg.length < 2 || arg[0].typ !== 'p' || arg[0].v !== '{' || arg[arg.length - 1].v !== '}') return null;
  const n = new Set();
  let d = 0;
  for (let k = 0; k < arg.length; k++) {
    const tk = arg[k];
    if (tk.typ === 'p' && OPPNA.has(tk.v)) { d++; if (d === 2 && tk.v === '[' && (arg[k - 1].v === '{' || arg[k - 1].v === ',')) return null; continue; }
    if (tk.typ === 'p' && STANG.has(tk.v)) { d--; continue; }
    if (d !== 1) continue;
    const fore = arg[k - 1];
    if (!(fore.typ === 'p' && (fore.v === '{' || fore.v === ','))) continue;
    if (tk.typ === 'p' && tk.v === '...') return null;
    if (tk.typ === 'id' || tk.typ === 'str' || tk.typ === 'tal') n.add(tk.v);
  }
  return n;
}

/**
 * Går igenom tokens (och mallarnas ${…}) och anropar fn(namn, args, tok) för varje t(…) och tt(…).
 * args = en lista med tokens per argument. Hoppar över x.t(…), x?.t(…), function t(…) och metoden t(…) { … }.
 */
function anrop(tokens, fn) {
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    if (tk.typ === 'mall') { for (const del of tk.delar) anrop(del, fn); continue; }
    // this.say(id, 'svenska', 'English', värden) och this.gain(…) i sim.js räknas som t('svenska', 'English', värden)
    const simTal = tk.typ === 'id' && (tk.v === 'say' || tk.v === 'gain') && tokens[i - 1]?.v === '.' && tokens[i - 2]?.v === 'this';
    if (tk.typ !== 'id' || (tk.v !== 't' && tk.v !== 'tt' && !simTal)) continue;
    const nasta = tokens[i + 1];
    if (!nasta || nasta.typ !== 'p' || nasta.v !== '(') continue;
    const fore = tokens[i - 1];
    if (!simTal && fore && ((fore.typ === 'p' && (fore.v === '.' || fore.v === '?.')) || (fore.typ === 'id' && (fore.v === 'function' || fore.v === 'async' || fore.v === 'get' || fore.v === 'set')))) continue;
    const args = [[]];
    let d = 0, k = i + 2;
    for (; k < tokens.length; k++) {
      const x = tokens[k];
      if (x.typ === 'p' && OPPNA.has(x.v)) d++;
      else if (x.typ === 'p' && STANG.has(x.v)) { if (d === 0) break; d--; }
      else if (x.typ === 'p' && x.v === ',' && d === 0) { args.push([]); continue; }
      args[args.length - 1].push(x);
    }
    if (tokens[k + 1] && tokens[k + 1].typ === 'p' && tokens[k + 1].v === '{') continue;     // t(a, b) { … }: en metod
    if (!args[args.length - 1].length) args.pop();                                            // t(a, b,) och t()
    if (simTal) { if (args.length >= 3 && args[1].length === 1 && args[1][0].typ === 'str') fn('t', args.slice(1), tk); continue; }
    fn(tk.v, args, tk);
  }
}

// ---------------------------------------------------------------------------------------------- filerna
/** Alla filer som läses: www/js/**\/*.js (utom tabellerna i www/js/i18n) och www/index.html. */
export function allaFiler() {
  const ut = [];
  (function ga(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!(d === JS && e.name === 'i18n')) ga(p); } else if (e.name.endsWith('.js')) ut.push(p);
    }
  })(JS);
  if (fs.existsSync(HTML)) ut.push(HTML);
  return ut;
}
/** Filens namn i listorna: sökvägen under www/js ('ui/hud.js'), och 'index.html'. */
export const kortNamn = (fil) => (path.resolve(fil) === HTML ? 'index.html' : path.relative(JS, fil).split(path.sep).join('/'));

// index.html: bara de inbäddade skripten läses. Allt annat blir blanksteg (radbrytningarna står kvar), så att
// radnumren stämmer.
function kallkod(fil) {
  const s = fs.readFileSync(fil, 'utf8').replace(/\r\n?/g, '\n');
  if (!fil.endsWith('.html')) return s;
  const ut = s.replace(/[^\n]/g, ' ').split('');
  for (const m of s.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    const a = m.index + m[0].indexOf('>') + 1;
    for (let i = 0; i < m[1].length; i++) ut[a + i] = m[1][i];
  }
  return ut.join('');
}
function radAv(src) {
  const starter = [0];
  for (let i = 0; i < src.length; i++) if (src[i] === '\n') starter.push(i + 1);
  return (pos) => { let lo = 0, hi = starter.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starter[m] <= pos) lo = m; else hi = m - 1; } return lo + 1; };
}

/**
 * Läser filerna och ger { nycklar, fel }.
 *   nycklar = [{ k, sv, filer, svAven? }] sorterad på k. svAven = andra svenska texter med samma engelska (en tabell
 *             har bara en översättning per engelsk text, så de borde vara samma).
 *   fel     = [{ fil, rad, plats: 'ui/hud.js:120', text: 'utdrag', orsak }] i filordning
 */
export function samla(filer = allaFiler()) {
  const map = new Map(), fel = [];
  for (const fil of filer) lasIn(kallkod(fil), kortNamn(fil), map, fel);
  return { nycklar: sortera(map), fel };
}
/** Samma sak för en bit källkod (testerna): samlaText("t('Hej', 'Hello')", 'prov.js'). */
export function samlaText(src, namn = 'prov.js') {
  const map = new Map(), fel = [];
  lasIn(String(src).replace(/\r\n?/g, '\n'), namn, map, fel);
  return { nycklar: sortera(map), fel };
}
const sortera = (map) => [...map.values()].sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
function lasIn(src, namn, map, fel) {
  const rad = radAv(src);
  let tokens;
  try { tokens = lexa(src); } catch (e) { fel.push({ fil: namn, rad: 1, plats: namn + ':1', text: '', orsak: 'gick inte att läsa: ' + e.message }); return; }
  anrop(tokens, (vem, args, tk) => {
    const plats = `${namn}:${rad(tk.a)}`;
    const slut = args.length ? args[args.length - 1][args[args.length - 1].length - 1]?.b ?? tk.b : tk.b;
    const text = src.slice(tk.a, Math.min(slut + 1, tk.a + 140)).replace(/\s+/g, ' ');
    const nej = (orsak) => fel.push({ fil: namn, rad: rad(tk.a), plats, text, orsak });
    if (vem === 't' && args.length <= 1) return;                       // t(x): redan valt
    const a0 = slag(args[0] || []), a1 = slag(args[1] || []);
    if (vem === 'tt') {
      if (args.length !== 2) { nej(args.length < 2 ? 'tt() behöver två bokstavliga strängar: tt(\'svenska\', \'English\')' : 'tt() tar två argument – värdena ges när texten visas: t(par, { … })'); }
      if (a0.typ !== 'lit') nej('första argumentet (svenskan) är inte en bokstavlig sträng – skriv platshållare {namn}');
      if (a1.typ !== 'lit') nej('andra argumentet (engelskan) är inte en bokstavlig sträng – skriv platshållare {namn}');
    } else if (a0.typ === 'lit') {
      if (a1.typ !== 'lit') nej('andra argumentet (engelskan) är inte en bokstavlig sträng – skriv platshållare {namn}');
    } else if (a0.typ === 'strang') {
      nej('första argumentet byggs ihop (${} eller +) – skriv t(\'… {namn} …\', \'… {namn} …\', { namn })');
      return;
    } else {
      if (a1.typ !== 'uttryck') nej('första argumentet är inte en bokstavlig sträng (t(x, \'…\')) – skriv båda språken bokstavligt');
      return;                                                          // t(par, värden)
    }
    if (a0.typ !== 'lit' || a1.typ !== 'lit') return;
    const sv = a0.v, en = a1.v;
    const ps = platshallare(sv), pe = platshallare(en);
    if (ps.join() !== pe.join()) nej(`platshållarna skiljer: svenskan {${ps.join('} {')}}, engelskan {${pe.join('} {')}}`);
    if (vem === 't' && pe.length) {
      if (args.length < 3) nej(`platshållare utan värden: t('…', '…', { ${pe.join(', ')} })`);
      else { const n = objektNycklar(args[2]); const sakn = n ? pe.filter((p) => !n.has(p)) : []; if (sakn.length) nej(`värdet saknas för {${sakn.join('} {')}}`); }
    }
    if (!en.trim() || !harBokstav(en)) return;                         // inget att översätta ('→ 🏦', '{n} %')
    let x = map.get(en);
    if (!x) map.set(en, x = { k: en, sv, filer: [] });
    else if (sv !== x.sv && !(x.svAven || []).includes(sv)) (x.svAven || (x.svAven = [])).push(sv);
    if (!x.filer.includes(plats)) x.filer.push(plats);
  });
}

// ---------------------------------------------------------------------------------------------- tabellerna
export const tabellFil = (id) => path.join(JS, 'i18n', id + '.js');
/** Språkets tabell (export default), eller null om filen inte finns. */
export async function laddaTabell(id) {
  const f = tabellFil(id);
  if (!fs.existsSync(f)) return null;
  const m = await import(pathToFileURL(f).href + '?t=' + fs.statSync(f).mtimeMs);
  return m.default || {};
}
/** Jämför nycklarna med en tabell: { saknas, tomma, platshallare: [{ k, v }], overflodiga: [k] } (overflodiga = används inte i koden). */
export function jamfor(nycklar, tabell) {
  const tab = tabell || {}, ut = { saknas: [], tomma: [], platshallare: [], overflodiga: [] };
  const finns = new Set(nycklar.map((x) => x.k));
  for (const x of nycklar) {
    const v = Object.prototype.hasOwnProperty.call(tab, x.k) ? tab[x.k] : undefined;
    if (typeof v !== 'string') ut.saknas.push(x);
    else if (!v.trim()) ut.tomma.push(x);
    else if (platshallare(v).join() !== platshallare(x.k).join()) ut.platshallare.push({ ...x, v });
  }
  for (const k of Object.keys(tab)) if (!finns.has(k)) ut.overflodiga.push(k);
  return ut;
}
/** De 13 språken med tabell (alla i SPRAK utom svenska och engelska). */
export async function tabellSprak() {
  const { SPRAK } = await import(pathToFileURL(path.join(JS, 'sprak.js')).href);
  return SPRAK.filter((s) => s.id !== 'sv' && s.id !== 'en');
}

// ---------------------------------------------------------------------------------------------- kommandoraden
async function main(argv) {
  const json = argv.includes('--json');
  const iS = argv.indexOf('--saknas');
  if (argv.includes('--kontroll')) {
    const val = argv.filter((a) => !a.startsWith('--'));
    const filer = val.length ? allaFiler().filter((f) => val.some((v) => kortNamn(f) === v.replace(/\\/g, '/').replace(/^(\.\/)?(www\/)?(js\/)?/, ''))) : allaFiler();
    if (val.length && !filer.length) { console.error('Inga sådana filer: ' + val.join(', ')); return 2; }
    const { nycklar, fel } = samla(filer);
    if (json) { console.log(JSON.stringify(fel, null, 1)); return fel.length ? 1 : 0; }
    for (const f of fel) console.log(`${f.plats.padEnd(24)} ${f.orsak}\n${' '.repeat(25)}${f.text}`);
    const dubbel = nycklar.filter((x) => x.svAven);
    for (const x of dubbel) console.log(`(varning) samma engelska, olika svenska: «${x.k}» = «${x.sv}» / «${x.svAven.join('» / «')}»  ${x.filer.join(' ')}`);
    const perFil = {}; for (const f of fel) perFil[f.fil] = (perFil[f.fil] || 0) + 1;
    console.log(`\n${filer.length} filer, ${nycklar.length} nycklar: ${fel.length ? `${fel.length} anrop att göra om (${Object.entries(perFil).map(([f, n]) => `${f} ${n}`).join(', ')})` : 'alla t()/tt() går att översätta'}`);
    return fel.length ? 1 : 0;
  }
  const { nycklar } = samla();
  if (iS >= 0) {
    const id = argv[iS + 1];
    const sprak = await tabellSprak();
    if (!id || !sprak.some((s) => s.id === id)) { console.error(`Okänt språk «${id || ''}». Språken med tabell: ${sprak.map((s) => s.id).join(' ')}`); return 2; }
    const tab = await laddaTabell(id), r = jamfor(nycklar, tab);
    const brist = [...r.saknas, ...r.tomma, ...r.platshallare];
    if (json) { console.log(JSON.stringify(brist.map(({ k, sv, filer }) => ({ k, sv, filer })), null, 1)); return brist.length ? 1 : 0; }
    console.log(`${id}: ${tab ? '' : '(ingen fil js/i18n/' + id + '.js) '}${nycklar.length - brist.length}/${nycklar.length} översatta, ${r.saknas.length} saknas, ${r.tomma.length} tomma, ${r.platshallare.length} med fel platshållare${r.overflodiga.length ? `, ${r.overflodiga.length} i tabellen används inte längre` : ''}`);
    for (const x of r.saknas) console.log('  saknas:       ' + x.k);
    for (const x of r.tomma) console.log('  tom:          ' + x.k);
    for (const x of r.platshallare) console.log(`  platshållare: ${x.k}  →  ${x.v}`);
    for (const k of r.overflodiga) console.log('  används inte: ' + k);
    return brist.length ? 1 : 0;
  }
  fs.mkdirSync(path.dirname(UT), { recursive: true });
  fs.writeFileSync(UT, JSON.stringify(nycklar, null, 1) + '\n');
  console.log(`${nycklar.length} texter, ${nycklar.reduce((n, x) => n + x.k.length, 0)} tecken → ${path.relative(ROT, UT).split(path.sep).join('/')}`);
  for (const s of await tabellSprak()) {
    const tab = await laddaTabell(s.id);
    if (!tab) { console.log(`  ${s.id}: ingen tabell än`); continue; }
    const r = jamfor(nycklar, tab), ok = nycklar.length - r.saknas.length - r.tomma.length - r.platshallare.length;
    console.log(`  ${s.id}: ${ok}/${nycklar.length} översatta${r.platshallare.length ? `, ${r.platshallare.length} med fel platshållare` : ''}`);
  }
  return 0;
}

const sammaFil = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();   // Windows: d: och D:
if (process.argv[1] && sammaFil(process.argv[1], fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((kod) => { process.exitCode = kod; }, (e) => { console.error(e); process.exitCode = 2; });
}
