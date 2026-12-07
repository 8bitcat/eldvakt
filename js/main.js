// ELDVAKT — huvudprogrammet: meny, spelslinga, det spelaren gör, mätare på skärmen.
import { C, CRAFTS, COLORS, VERSION, GUARD, ITEMS, CR_TYPES, DIFF } from './config.js';
import { makeWorld } from './world.js';
import { Sim } from './sim.js';
import { Net, makeCode } from './net.js';
import { Gfx } from './gfx.js';
import { Input } from './input.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const LS = 'eldvakt_';
const myKey = localStorage.getItem(LS + 'key') || (() => { const k = Math.random().toString(36).slice(2, 12); localStorage.setItem(LS + 'key', k); return k; })();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readSave = () => { try { const s = JSON.parse(localStorage.getItem(LS + 'save')); return s && s.v === 1 && s.sim ? s : null; } catch (e) { return null; } };
const canvas = $('c');
const gfx = new Gfx(canvas);
const input = new Input(canvas);
if (input.touch) document.body.classList.add('touch');
const Q = new URLSearchParams(location.search);

const G = {
  mode: null, sim: null, net: null, world: null, S: null, myId: null,
  me: { x: 0, z: 0, r: 0, mv: 0, sw: 0, tool: 'axe' },
  target: null, useCd: 0, pending: [], snapT: 0, posT: 0, craftOpen: false, lastTick: 0, started: false,
};
window.__eldvakt = { G, gfx, input, saveGame: () => saveGame() };

// ------------------------------------------------------------------ meny
let color = +(localStorage.getItem(LS + 'color') || 0) % COLORS.length;
$('ver').textContent = 'version ' + VERSION;
$('name').value = localStorage.getItem(LS + 'name') || '';
COLORS.forEach((c, i) => {
  const b = document.createElement('button');
  b.style.background = c; b.className = i === color ? 'on' : '';
  b.onclick = () => { color = i; localStorage.setItem(LS + 'color', i); [...$('colors').children].forEach((x, j) => x.className = j === i ? 'on' : ''); };
  $('colors').appendChild(b);
});
const myName = () => {
  const n = ($('name').value || '').trim().slice(0, 12) || 'Vandrare';
  localStorage.setItem(LS + 'name', n);
  return n;
};
const menuMsg = t => { $('menuMsg').textContent = t; };
const busy = on => ['playSolo', 'playHost', 'playJoin'].forEach(id => $(id).disabled = on);

// svårighet: gäller nya spel (ett sparat spel behåller sin)
let diff = DIFF[localStorage.getItem(LS + 'diff')] ? localStorage.getItem(LS + 'diff') : 'normal';
const showDiff = () => [...$('diffRow').children].forEach(b => b.classList.toggle('on', b.dataset.d === diff));
[...$('diffRow').children].forEach(b => b.onclick = () => { diff = b.dataset.d; localStorage.setItem(LS + 'diff', diff); showDiff(); });
showDiff();

let save = readSave(), resume = !!save;
if (save) {
  $('resumeRow').hidden = false;
  const sd = DIFF[save.sim.diff] && save.sim.diff !== 'normal' ? ` (${DIFF[save.sim.diff].name})` : '';
  $('optResume').textContent = `Fortsätt ${save.sim.phase === 'night' ? 'natt' : 'dag'} ${save.sim.day}${sd}`;
  const pick = r => { resume = r; $('optResume').classList.toggle('on', r); $('optNew').classList.toggle('on', !r); $('diffRow').hidden = r; };
  $('optResume').onclick = () => pick(true); $('optNew').onclick = () => pick(false);
  $('diffRow').hidden = true;
}
const useSave = () => (resume ? save : null);
$('playSolo').onclick = () => { sfx.init(); startHost(false, useSave()); };
$('playHost').onclick = async () => {
  sfx.init(); busy(true); menuMsg('Öppnar ett spel …');
  for (let i = 0; i < 4; i++) {
    const code = makeCode(), net = new Net();
    try { await net.host(code); G.net = net; G.code = code; break; }
    catch (e) { if (e.type !== 'unavailable-id') { busy(false); return menuMsg('Det gick inte att öppna ett spel. Finns det internet?'); } }
  }
  if (!G.net) { busy(false); return menuMsg('Det gick inte att öppna ett spel. Försök igen.'); }
  startHost(true, useSave());
};
$('playJoin').onclick = async () => {
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 4) return menuMsg('Skriv de fyra bokstäverna i koden.');
  sfx.init(); busy(true); menuMsg('Kopplar upp …');
  const net = new Net();
  net.onData = (_, m) => clientData(m);
  net.onClose = () => rejoin();
  try { await net.join(code); }
  catch (e) {
    busy(false);
    return menuMsg(e.type === 'peer-unavailable' ? 'Hittar inget spel med den koden.' : 'Det gick inte att koppla upp. Prova ett annat nät om det inte hjälper att försöka igen.');
  }
  G.net = net; G.mode = 'client'; G.code = code;
  net.toHost({ t: 'hello', n: myName(), c: COLORS[color], k: myKey });
};

// tappad kontakt med värden: försök igen i en minut, och få tillbaka sina saker
async function rejoin() {
  if (!G.started || G.S.over || G.rejoining) return;
  G.rejoining = true;
  for (let i = 0; i < 20 && G.rejoining; i++) {
    const net = new Net();
    net.onData = (_, m) => clientData(m);
    try {
      await net.join(G.code);
      const old = G.net; G.net = net; old && old.close();
      net.onClose = () => { if (G.net === net) { G.rejoining = false; rejoin(); } };
      net.toHost({ t: 'hello', n: myName(), c: COLORS[color], k: myKey });
      return;                                   // klart när värden skickar init
    } catch (e) { net.close(); await sleep(3000); }
  }
  if (G.rejoining) { G.rejoining = false; endScreen('Värden försvann', 'Det gick inte att få kontakt med den som startade spelet. Be hen starta igen och gå med med den nya koden – dina saker finns kvar hos värden.'); }
}
$('endAgain').onclick = () => location.reload();
$('craftClose').onclick = () => closeCraft();

// ------------------------------------------------------------------ start
function startHost(multi, saved) {
  const seed = saved ? saved.seed : +(Q.get('seed') || 0) || Math.floor(Math.random() * 1e9);
  G.seed = seed;
  G.mode = multi ? 'host' : 'solo';
  G.world = makeWorld(seed);
  gfx.build(G.world);
  G.sim = new Sim(G.world, ev => {
    if (ev.to === undefined || ev.to === G.myId) handleEvent(ev);
    if (G.net) { if (ev.to === undefined) G.net.broadcast({ t: 'e', ev }); else if (ev.to !== G.myId) G.net.send(ev.to, { t: 'e', ev }); }
  }, { diff: saved ? saved.sim.diff : diff });
  if (saved) {
    G.sim.load(saved.sim);
    for (const id of G.sim.goneList()) gfx.setGone(id, true);
    G.sim.beacons.forEach((b, i) => gfx.setBeacon(i, b.lit));
    document.body.classList.toggle('night', G.sim.phase === 'night');
  }
  G.myId = 'host';
  const p = G.sim.addPlayer('host', myName(), COLORS[color], myKey);
  G.me.x = p.x; G.me.z = p.z;
  if (multi) {
    const net = G.net, waiting = new Set();
    net.onJoin = id => waiting.add(id);
    net.onLeave = id => { waiting.delete(id); const q = G.sim.pl[id]; if (q) { G.sim.removePlayer(id); toast(`${q.n} lämnade spelet.`); } };
    net.onData = (id, m) => {
      if (m.t === 'hello' && waiting.has(id)) {
        waiting.delete(id);
        if (Object.keys(G.sim.pl).length >= C.MAX_PLAYERS) return net.send(id, { t: 'full' });
        const k = typeof m.k === 'string' ? m.k.slice(0, 20) : undefined;
        if (k) for (const [pid, o] of Object.entries(G.sim.pl)) if (o.k === k && pid !== 'host') G.sim.removePlayer(pid);   // gammal koppling som inte hunnit stängas
        const q = G.sim.addPlayer(id, String(m.n || 'Vandrare').slice(0, 12), COLORS.includes(m.c) ? m.c : COLORS[0], k);
        net.send(id, { t: 'init', seed, id, x: q.x, z: q.z, gone: G.sim.goneList(), s: G.sim.snapshot() });
        G.sim.say(undefined, q.back ? `${q.n} är tillbaka.` : `${q.n} kom till lägret.`);
      } else if (m.t === 'p') G.sim.setPos(id, m);
      else if (m.t === 'a') G.sim.action(id, m.a);
    };
  }
  G.S = G.sim.snapshot();
  begin();
}

function clientData(m) {
  if (m.t === 'full') { busy(false); return menuMsg('Spelet är fullt (sex spelare).'); }
  if (m.t === 'init' && G.started) {                 // tillbaka efter tappad kontakt: samma skog, nytt läge
    G.myId = m.id; G.me.x = m.x; G.me.z = m.z;
    const g = new Set(m.gone);
    for (const o of G.world.objs) if (!!o.gone !== g.has(o.id)) gfx.setGone(o.id, g.has(o.id));
    G.S = m.s; G.lastSnap = performance.now();
    G.S.beacons.forEach((b, i) => gfx.setBeacon(i, b.lit));
    G.rejoining = false;
    toast('Tillbaka i spelet!');
    return;
  }
  if (m.t === 'init') {
    G.world = makeWorld(m.seed);
    gfx.build(G.world);
    G.myId = m.id; G.me.x = m.x; G.me.z = m.z;
    for (const id of m.gone) gfx.setGone(id, true);
    G.S = m.s;
    G.S.beacons.forEach((b, i) => gfx.setBeacon(i, b.lit));
    begin();
  } else if (!G.started) return;
  else if (m.t === 's') { G.S = m.s; G.lastSnap = performance.now(); }
  else if (m.t === 'e') handleEvent(m.ev);
}

function begin() {
  G.started = true;
  $('menu').hidden = true; $('hud').hidden = false;
  $('room').textContent = G.mode === 'solo' ? '' : `Kod: ${G.code}`;
  toast('Hugg träd och lägg veden på elden.', 7000);
  setTimeout(() => toast('Tänd de fyra vårdkasarna långt ute i skogen. Pilarna visar vägen.', 8000), 5000);
  setTimeout(() => toast('När natten kommer: stanna i eldens ljus.', 7000), 11000);
  G.lastTick = G.lastSnap = performance.now();
  requestAnimationFrame(loop);
  if (G.sim) setInterval(saveGame, 10000);
  const wake = async () => { try { G.wake = await navigator.wakeLock.request('screen'); } catch (e) { /* stöds inte */ } };
  wake();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveGame();
    else { wake(); if (G.net && G.net.revive) G.net.revive(); G.lastTick = performance.now(); }
  });
  addEventListener('pagehide', saveGame);
  setInterval(() => { if (performance.now() - G.lastTick > 250) tick(false); }, 200);   // håller spelet igång för de andra om fliken göms
}

function saveGame() {
  if (!G.sim) return;
  if (G.sim.over) return localStorage.removeItem(LS + 'save');
  try { localStorage.setItem(LS + 'save', JSON.stringify({ v: 1, seed: G.seed, at: Date.now(), sim: G.sim.save() })); } catch (e) { /* fullt */ }
}

// ------------------------------------------------------------------ händelser från spelreglerna
function handleEvent(ev) {
  const mine = ev.pid === G.myId;
  switch (ev.e) {
    case 'msg': toast(ev.text); break;
    case 'gain': floater(ev.text); sfx.pick(); break;
    case 'hit': gfx.shake(ev.id); near(G.world.objs[ev.id], 30) && (G.world.objs[ev.id].kind === 'scrap' ? sfx.clank() : sfx.chop()); break;
    case 'gone': { const o = G.world.objs[ev.id]; gfx.setGone(ev.id, true); if (o.kind === 'tree' && near(o, 30)) sfx.fall(); break; }
    case 'back': gfx.setGone(ev.id, false); break;
    case 'feed': sfx.feed(); break;
    case 'lvl': sfx.lvl(); gfx.fireBurst(); break;
    case 'treasure': sfx.beacon(); if (mine) { renderCraft(); } break;
    case 'boss': toast(`⚠️ ${ev.n} har sett dig!`); sfx.roar(); break;
    case 'raid': sfx.horn(); break;
    case 'shoot': gfx.creatureAttack(ev.id); sfx.twang(); break;
    case 'growl': sfx.roar(); break;
    case 'cpuff': gfx.puff(ev.x, ev.z, true); sfx.poof(); break;
    case 'finale': sfx.horn(); sfx.night(); break;
    case 'beacon': if (ev.lit) { gfx.setBeacon(ev.i, true); sfx.beacon(); } break;
    case 'phase': document.body.classList.toggle('night', ev.phase === 'night'); ev.phase === 'night' ? sfx.night() : sfx.day(); break;
    case 'hurt': if (mine) { sfx.hurt(); const v = $('vignette'); v.classList.add('hurt'); setTimeout(() => v.classList.remove('hurt'), 120); } break;
    case 'down': if (mine) { closeCraft(); } break;
    case 'up': if (mine) { G.me.x = 2.4; G.me.z = 2.4; } break;
    case 'eat': if (mine) sfx.eat(); break;
    case 'craft': if (mine) { sfx.build(); renderCraft(); } break;
    case 'catk': gfx.creatureAttack(ev.id); sfx.growl(); break;
    case 'chit': gfx.creatureHit(ev.id); sfx.hit(); break;
    case 'cdie': gfx.puff(ev.x, ev.z, ev.big); sfx.poof(); if (ev.big) sfx.lvl(); break;
    case 'rae': {
      const c = G.S.cr.find(x => x[0] === ev.id);
      if (!c) break;
      const dx = c[2] - G.me.x, d = Math.hypot(dx, c[3] - G.me.z), pan = dx / 15;
      if (ev.k === 'stare') sfx.raeStare(pan, d); else if (ev.k === 'run') sfx.raeRun(pan, d); else sfx.raeShy(pan, d);
      break;
    }
    case 'over':
      if (G.sim) localStorage.removeItem(LS + 'save');
      if (ev.won) endScreen('Skogen är trygg!', `Alla fyra vårdkasar brinner och mörkret har dragit sig undan. Ni klarade det på ${G.S.day} ${G.S.day === 1 ? 'dag' : 'dagar'}.`);
      else endScreen('Elden slocknade', `Mörkret tog lägret natt ${G.S.day}. Försök igen – håll elden vid liv och stanna i ljuset.`);
      break;
  }
}
const near = (o, d) => Math.hypot(o.x - G.me.x, o.z - G.me.z) < d;
function send(a) { if (G.mode === 'client') G.net.toHost({ t: 'a', a }); else G.sim.action(G.myId, a); }

// ------------------------------------------------------------------ spelslingan
function loop() { tick(true); requestAnimationFrame(loop); }

function tick(draw) {
  const now = performance.now();
  let dt = Math.min(0.1, (now - G.lastTick) / 1000);
  if (!draw) dt = Math.min(1, (now - G.lastTick) / 1000);
  G.lastTick = now;
  const S0 = G.S, my = S0.pl[G.myId];
  if (draw && my) control(dt, my);
  if (G.sim) {
    G.sim.setPos(G.myId, G.me);
    let left = dt;
    while (left > 0) { const h = Math.min(0.05, left); G.sim.step(h); left -= h; }
    G.S = G.sim.snapshot();
    G.snapT -= dt;
    if (G.net && G.snapT <= 0) { G.snapT = 1 / C.SNAP_HZ; G.net.broadcast({ t: 's', s: G.S }); }
  } else {
    G.posT -= dt;
    if (G.posT <= 0) { G.posT = 1 / C.POS_HZ; const m = G.me; G.net.toHost({ t: 'p', x: m.x, z: m.z, r: m.r, mv: m.mv, sw: m.sw, tool: m.tool }); }
  }
  const S = G.S, me = S.pl[G.myId];
  if (me && !me.down) { me.x = G.me.x; me.z = G.me.z; me.r = G.me.r; me.mv = G.me.mv; me.tool = G.me.tool; }
  else if (me) { G.me.x = me.x; G.me.z = me.z; }
  if (draw) { gfx.frame(dt, S, G.myId, G.target); hud(S, me); }
}

function control(dt, my) {
  const me = G.me, frozen = my.down || G.S.over || G.craftOpen;
  const a = frozen ? { x: 0, z: 0 } : input.axis();
  const sp = Math.hypot(a.x, a.z);
  me.mv = sp > 0.05 ? 1 : 0;
  if (me.mv) {
    const sp = C.PLAYER_SPEED * (my.tools && my.tools.boots ? 1.2 : 1);
    me.x += a.x * sp * dt; me.z += a.z * sp * dt;
    me.r = Math.atan2(a.x, a.z);
    collide(me);
  }
  G.target = frozen ? null : findTarget(my);
  me.tool = G.target && G.target.t === 'cre' ? 'spear' : 'axe';
  G.useCd -= dt;
  if (input.takeEat() && !frozen) send({ k: 'eat' });
  if (!frozen && G.useCd <= 0 && input.using() && G.target && G.target.act) {
    const t = G.target;
    if (t.t === 'bench') { openCraft(); G.useCd = 0.4; input.use = false; return; }
    if (t.x !== undefined) me.r = Math.atan2(t.x - me.x, t.z - me.z);
    if (t.swing) {
      G.useCd = 0.46; me.sw++; gfx.swing(G.myId);
      G.pending.push({ at: performance.now() + 190, a: { k: 'use', t: t.t, id: t.id } });
    } else { G.useCd = 0.35; send({ k: 'use', t: t.t, id: t.id, i: t.i }); }
  }
  while (G.pending.length && G.pending[0].at <= performance.now()) send(G.pending.shift().a);
}

function collide(p) {
  const R = C.PLAYER_R;
  const push = (x, z, r) => {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = r + R;
    if (d < m && d > 0.0001) { p.x = x + dx / d * m; p.z = z + dz / d * m; }
  };
  for (let k = 0; k < 2; k++) {
    G.world.near(p.x, p.z, o => { if (!o.gone && o.r) push(o.x, o.z, o.r); });
    for (const f of G.world.fixtures) push(f.x, f.z, f.r);
  }
  const d = Math.hypot(p.x, p.z);
  if (d > C.WORLD_R) { p.x *= C.WORLD_R / d; p.z *= C.WORLD_R / d; }
}

// hur långt spelarens slag når mot varje sort (förut längre – man kunde slå utan att fienden nådde fram)
const CR_REACH = { skugga: [2.6, 1.0], troll: [3.4, 1.7], rae: [3.2, 1.25], vatte: [2.4, 0.8], rovare: [2.6, 1.0], bagskytt: [2.7, 1.0] };
const LABEL = { treasure: ['Öppna skattkistan', '👑'], tree: ['Hugg', '🪓'], bush: ['Plocka bär', '🍓'], mush: ['Plocka svamp', '🍄'], scrap: ['Samla skrot', '⚙️'], chest: ['Öppna kistan', '🧰'] };
function findTarget(my) {
  const p = G.me, fx = Math.sin(p.r), fz = Math.cos(p.r), S = G.S;
  let best = null, bs = 1e9;
  const consider = (x, z, reach, bias, mk) => {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d > reach) return;
    const dot = d > 0.01 ? ((x - p.x) * fx + (z - p.z) * fz) / d : 1;
    const s = d - dot * 0.9 + bias;
    if (s < bs) { bs = s; best = mk(); best.x = x; best.z = z; }
  };
  for (const [id, type, x, z] of S.cr) {
    const [reach, mr] = CR_REACH[CR_TYPES[type]] || [5.5, 2.4];
    consider(x, z, reach, -4, () => ({ t: 'cre', id, act: true, swing: true, label: 'Slå!', icon: '⚔️', mr }));
  }
  G.world.near(p.x, p.z, o => {
    if (o.gone || o.kind === 'rock') return;
    const [label, icon] = LABEL[o.kind];
    consider(o.x, o.z, o.r + 2.0, 0, () => ({ t: 'obj', id: o.id, act: true, swing: o.kind === 'tree' || o.kind === 'scrap', label, icon, mr: Math.max(0.75, o.r + 0.45) }));
  });
  const fr = C.FIRE_R[S.fire.lvl - 1];
  consider(0, 0, 2.7 + fr, my.wood || my.souls ? -2 : 0.5, () => my.souls
    ? { t: 'fire', act: true, label: `Ge elden ${my.souls === 1 ? 'eldsjälen' : my.souls + ' eldsjälar'}${my.wood ? ` och ${my.wood} ved` : ''}`, icon: '✨', mr: fr + 0.3 }
    : my.wood
    ? { t: 'fire', act: true, label: `Lägg ${my.wood} ved på elden`, icon: '🔥', mr: fr + 0.3 }
    : { t: 'fire', act: false, label: S.fire.fuel > 0 ? 'Elden brinner. Hämta mer ved innan den falnar.' : 'Elden är släckt! Hämta ved.', icon: '🔥', mr: fr + 0.3 });
  for (const f of G.world.fixtures) {
    if (f.type === 'workbench') consider(f.x, f.z, 2.9, -0.5, () => ({ t: 'bench', act: true, label: 'Bygg vid arbetsbänken', icon: '🔨', mr: 1.35 }));
    if (f.type === 'beacon' && !S.beacons[f.beacon].lit) {
      const b = S.beacons[f.beacon];
      consider(f.x, f.z, 4.4, my.wood ? -2 : 0.5, () => my.wood
        ? { t: 'beacon', i: f.beacon, act: true, label: `Lägg ved i vårdkasen (${b.w}/${S.need})`, icon: '🔥', mr: 2.0 }
        : { t: 'beacon', i: f.beacon, act: false, label: `Vårdkasen behöver ved (${b.w}/${S.need})`, icon: '🔥', mr: 2.0 });
    }
  }
  return best;
}

// ------------------------------------------------------------------ mätare och meddelanden
const el = {};
for (const id of ['hpBar', 'huBar', 'dayLbl', 'clockBar', 'fireLvl', 'fuelBar', 'fireNext', 'wood', 'food', 'scrap', 'lit', 'hint', 'btnUse', 'btnEat', 'fire', 'arrows', 'downMsg', 'vignette', 'room', 'dread', 'boss', 'bossName', 'bossBar', 'souls']) el[id] = $(id);
let lastHint = '', arrowEls = [];
function hud(S, me) {
  if (!me) return;
  el.hpBar.style.width = me.hp + '%'; el.huBar.style.width = me.hu + '%';
  el.dayLbl.textContent = S.finale && S.phase === 'night' ? '🔥 Sista natten' : (S.phase === 'night' ? '🌙 Natt ' : '☀️ Dag ') + S.day + (S.fd ? ` · sista natten: natt ${S.fd}` : '');
  G.fireFix = G.fireFix || G.world.fixtures.find(f => f.type === 'campfire');
  G.fireFix.r = C.FIRE_R[S.fire.lvl - 1];
  // närmaste boss som slåss: namn och liv
  let boss = null, bd = 28;
  for (const c of S.cr) if (c[7]) { const d = Math.hypot(c[2] - me.x, c[3] - me.z); if (d < bd) { bd = d; boss = c; } }
  el.boss.hidden = !boss;
  if (boss) { el.bossName.textContent = GUARD[CR_TYPES[boss[1]]].name; el.bossBar.style.width = Math.max(0, boss[7] * 100) + '%'; }
  el.souls.hidden = !me.souls; el.souls.textContent = `✨ ${me.souls}`;
  el.clockBar.style.width = (100 - S.pt * 100) + '%';
  el.fireLvl.textContent = 'Nivå ' + S.fire.lvl;
  el.fuelBar.style.width = S.fire.fuel + '%';
  el.fire.classList.toggle('low', S.fire.fuel < 22);
  el.fireNext.textContent = S.fire.next ? `${S.fire.fed}/${S.fire.next} ved` : 'max';
  el.wood.textContent = `${me.wood}/${me.cap}`; el.wood.classList.toggle('full', me.wood >= me.cap);
  el.food.textContent = me.food; el.scrap.textContent = me.scrap;
  el.lit.textContent = `${S.beacons.filter(b => b.lit).length}/${S.beacons.length}`;
  if (G.mode !== 'solo') el.room.textContent = `Kod: ${G.code} · ${Object.keys(S.pl).length} spelare`;
  const t = G.target, text = t ? t.label : '';
  if (text !== lastHint) {
    lastHint = text;
    el.hint.innerHTML = text ? (t.act ? '<kbd>mellanslag</kbd>' : '') + text : '';
    el.hint.classList.toggle('on', !!text);
    el.btnUse.textContent = t && t.act ? t.icon : '✋';
  }
  el.btnEat.innerHTML = `🍓<b>${me.food}</b>`;
  el.vignette.classList.toggle('cold', !!me.down);
  el.downMsg.hidden = !me.down;
  const lost = G.mode === 'client' && !S.over && (G.rejoining || performance.now() - G.lastSnap > 3500);
  $('wait').hidden = !lost;
  if (lost) $('wait').textContent = G.rejoining ? 'Tappade kontakten med värden. Försöker igen …' : 'Väntar på värden …';
  if (me.down) el.downMsg.textContent = S.fire.fuel > 0 ? `Du föll i mörkret. Elden väcker dig om ${Math.max(0, me.downT)} …` : 'Du föll i mörkret, och elden är släckt. Någon måste tända den.';

  // pilar mot elden och de otända vårdkasarna
  const pts = [];
  const dF = Math.hypot(me.x, me.z);
  if (dF > 16) pts.push({ x: 0, z: 0, d: dF, icon: '🔥', cls: '' });
  G.world.beacons.forEach((b, i) => { if (!S.beacons[i].lit) { const d = Math.hypot(b.x - me.x, b.z - me.z); if (d > 14) pts.push({ x: b.x, z: b.z, d, icon: '🗼', cls: ' b' }); } });
  let rv = null;                                  // rövare på väg: pil mot den närmaste
  for (const c of S.cr) if (c[1] === 4 || c[1] === 5) { const d = Math.hypot(c[2] - me.x, c[3] - me.z); if (!rv || d < rv.d) rv = { x: c[2], z: c[3], d }; }
  if (rv && rv.d > 14) pts.push({ ...rv, icon: '⚔️', cls: ' r' });
  while (arrowEls.length < pts.length) { const a = document.createElement('div'); el.arrows.appendChild(a); arrowEls.push(a); }
  const rx = innerWidth * 0.36, ry = Math.max(60, innerHeight / 2 - 120);
  arrowEls.forEach((a, i) => {
    const p = pts[i];
    if (!p) { a.style.display = 'none'; return; }
    const dx = (p.x - me.x) / p.d, dz = (p.z - me.z) / p.d;
    a.style.display = ''; a.className = 'arrow' + p.cls;
    a.style.transform = `translate(${innerWidth / 2 + dx * rx - 16}px, ${innerHeight / 2 + 20 + dz * ry - 16}px)`;
    a.innerHTML = `${p.icon}<small>${Math.round(p.d)} m</small>`;
  });
  // Rået: ljud från rätt håll och en röd skugga i kanten när det stirrar eller rusar nära
  const raes = [];
  let dread = 0;
  for (const c of S.cr) if (c[1] === 2) {
    const dx = c[2] - me.x, d = Math.hypot(dx, c[3] - me.z);
    raes.push({ id: c[0], d, pan: dx / 15, st: c[6] });
    if (c[6] === 1 || c[6] === 2) dread = Math.max(dread, Math.min(1, (24 - d) / 16) * (c[6] === 2 ? 1 : 0.6));
  }
  sfx.rae(raes);
  G.dread = (G.dread || 0) + (Math.max(0, dread) - (G.dread || 0)) * 0.08;
  el.dread.style.opacity = G.dread.toFixed(3);
  const fd = Math.hypot(me.x, me.z);
  sfx.ambience(S.fire.fuel > 0 ? Math.max(0, 0.16 * (1 - fd / 30)) : 0, S.phase === 'night' ? 0.05 : 0);
}

function toast(text, ms = 4500) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = text;
  const box = $('toasts');
  box.appendChild(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 500); }, ms);
}
function floater(text) {
  const p = gfx.project(G.me.x, 2.4, G.me.z);
  const f = document.createElement('div');
  f.className = 'floater'; f.textContent = text;
  f.style.left = p.x + 'px'; f.style.top = (p.y - $('floaters').children.length * 22) + 'px';
  $('floaters').appendChild(f);
  setTimeout(() => f.remove(), 1100);
}
function endScreen(title, text) {
  closeCraft();
  $('endTitle').textContent = title; $('endText').textContent = text; $('end').hidden = false;
}

// ------------------------------------------------------------------ arbetsbänken
function openCraft() { G.craftOpen = true; $('craft').hidden = false; renderCraft(); }
function closeCraft() { G.craftOpen = false; $('craft').hidden = true; }
function renderCraft() {
  const me = G.S.pl[G.myId], lvl = G.S.fire.lvl, box = $('craftList');
  if (!me) return;
  box.innerHTML = '';
  for (const c of CRAFTS) {
    const have = me.tools[c.id], locked = lvl < c.lvl, can = !have && !locked && me.wood >= c.wood && me.scrap >= c.scrap;
    const d = document.createElement('div');
    d.className = 'craft' + (have ? ' have' : '');
    const cost = [c.wood ? `<span class="${me.wood < c.wood ? 'no' : ''}">🪵 ${c.wood}</span>` : '', c.scrap ? `<span class="${me.scrap < c.scrap ? 'no' : ''}">⚙️ ${c.scrap}</span>` : ''].filter(Boolean).join(' · ');
    d.innerHTML = `<div class="ic">${c.icon}</div><div class="tx">${c.name}<small>${c.desc}</small><div class="cost">${have ? 'Du har den' : locked ? `<span class="no">Kräver eld nivå ${c.lvl}</span>` : cost}</div></div>`;
    if (!have) {
      const b = document.createElement('button');
      b.className = 'btn'; b.textContent = 'Bygg'; b.disabled = !can;
      b.onclick = () => { send({ k: 'craft', id: c.id }); setTimeout(renderCraft, 250); };
      d.appendChild(b);
    }
    box.appendChild(d);
  }
  // skatter: syns när man hittat dem, annars en ledtråd
  for (const [id, it] of Object.entries(ITEMS)) {
    const have = me.tools[id], d = document.createElement('div');
    d.className = 'craft' + (have ? ' have' : '');
    d.innerHTML = have ? `<div class="ic">${it.icon}</div><div class="tx">${it.name}<small>${it.desc}</small><div class="cost">Hittad i en skattkista</div></div>`
      : `<div class="ic">❔</div><div class="tx">Okänd skatt<small>Ligger i en skattkista vid en gravhög ute i skogen. Vättar vaktar den.</small></div>`;
    box.appendChild(d);
  }
}
addEventListener('keydown', e => { if (e.code === 'Escape' && G.craftOpen) closeCraft(); });

// ------------------------------------------------------------------ ladda
addEventListener('resize', () => gfx.resize());
gfx.resize();
gfx.load(p => { $('loadBar').style.width = (p * 100) + '%'; }).then(() => {
  $('loading').hidden = true; $('menuMain').hidden = false;
  if (Q.get('auto') === 'solo') startHost(false);
}).catch(e => { $('loading').querySelector('small').textContent = 'Kunde inte ladda spelet: ' + e.message; });
