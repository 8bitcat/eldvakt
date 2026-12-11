// Framsteg i telefonen (0.7.0): siffror över alla spel, rangen, bedrifterna och dagens gåva.
// Allt räknas här av det spelaren ser hända (händelserna i main.js), så att det fungerar lika för värden och gästerna.
//   add(stat, n)      räkna upp (nights, kills, bosses, beacons, treasures, wood, runes, lord, wins, together, chTotal, games)
//   max(stat, v)      högsta värdet (best = högsta natten, chapters = högsta delen man klarat)
//   rank()            { i, name, xp, at, next, frac }      feats() → [{ f, have, done, claimed }]
//   claim(id)         hämtar en bedrifts silver → antal (0 om den inte är klar eller redan hämtad)
//   daily()           { ready, streak, silver }             claimDaily() → silver (0 om den redan är hämtad i dag)
//   vidNyRang(f)      f({ i, name, silver }) när rangen går upp (silver delas ut av main.js)
import { RANKS, XP, FEATS, DAILY } from './config.js';

const KEY = 'eldvakt_framsteg';
const tom = () => ({ s: {}, claimed: {}, daily: { last: null, streak: 0 }, rankSeen: 0 });
let D = (() => { try { const d = JSON.parse(localStorage.getItem(KEY)); return d && d.s ? { ...tom(), ...d } : tom(); } catch (e) { return tom(); } })();
const spara = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* ok */ } };
const lyss = new Set();
export const vidNyRang = f => { lyss.add(f); return () => lyss.delete(f); };

export const stat = k => D.s[k] || 0;
export const stats = () => ({ ...D.s });
function koll() {
  const r = rank();
  if (r.i > D.rankSeen) { const i = D.rankSeen = r.i; spara(); for (const f of lyss) f({ i, name: RANKS[i].name, silver: 25 * i }); }
}
export function add(k, n = 1) { if (!(n > 0)) return; D.s[k] = (D.s[k] || 0) + n; spara(); koll(); }
export function max(k, v) { if (v > (D.s[k] || 0)) { D.s[k] = v; spara(); koll(); } }

export function xp() {
  const s = D.s;
  return Math.floor((s.nights || 0) * XP.night + (s.kills || 0) * XP.kill + (s.bosses || 0) * XP.boss + (s.beacons || 0) * XP.beacon
    + (s.chTotal || 0) * XP.chapter + (s.treasures || 0) * XP.treasure + (s.wood || 0) * XP.wood + (s.runes || 0) * XP.rune
    + (s.lord || 0) * XP.lord + (s.wins || 0) * XP.win);
}
export function rank() {
  const x = xp();
  let i = 0; while (i + 1 < RANKS.length && x >= RANKS[i + 1].xp) i++;
  const at = RANKS[i].xp, next = RANKS[i + 1] ? RANKS[i + 1].xp : null;
  return { i, name: RANKS[i].name, xp: x, at, next, frac: next ? (x - at) / (next - at) : 1 };
}

export function feats() {
  return FEATS.map(f => { const have = stat(f.stat); return { f, have: Math.min(have, f.n), done: have >= f.n, claimed: !!D.claimed[f.id] }; });
}
export const unclaimed = () => feats().filter(x => x.done && !x.claimed).length;
export function claim(id) {
  const x = feats().find(y => y.f.id === id);
  if (!x || !x.done || x.claimed) return 0;
  D.claimed[id] = 1; spara();
  return x.f.silver;
}

// dagens gåva: en gång per kalenderdag i telefonens tid. Missar man en dag börjar serien om.
const dag = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const igar = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dag(d); };
export function daily() {
  const L = D.daily, ready = L.last !== dag();
  const streak = !ready ? L.streak : L.last === igar() ? L.streak + 1 : 1;
  return { ready, streak, silver: DAILY[Math.min(streak, DAILY.length) - 1] };
}
export function claimDaily() {
  const d = daily();
  if (!d.ready) return 0;
  D.daily = { last: dag(), streak: d.streak }; spara();
  return d.silver;
}
// morgondagens gåva (till påminnelsen)
export function tomorrow() { const L = D.daily; const s = L.last === dag() ? L.streak + 1 : 1; return { streak: s, silver: DAILY[Math.min(s, DAILY.length) - 1] }; }
