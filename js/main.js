// Huvudprogrammet: meny, spelslinga, det spelaren gör, mätare på skärmen, butiken, betalrutan och vännerna.
// All text spelaren ser går genom t() (js/sprak.js, docs/SPRAK.md). Spelets namn står i config.js (NAME).
import { C, CRAFTS, COLORS, VERSION, GUARD, ITEMS, CR_TYPES, DIFF, NAME, SHOP, SILVER_PACKS, FULL_GAME } from './config.js';
import { makeWorld } from './world.js';
import { Sim } from './sim.js';
import { Net, makeCode } from './net.js';
import { Gfx } from './gfx.js';
import { Input } from './input.js';
import { sfx } from './audio.js';
import { t, SPRAK, sattSprak, sprak, telefonensSprak } from './sprak.js';
import { laddaSprak, sattSidansSprak } from './i18n/ladda.js';
import * as Kop from './kop.js';
import * as Van from './vanner.js';

const $ = id => document.getElementById(id);
const LS = 'eldvakt_';
const lsGet = k => { try { return localStorage.getItem(LS + k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(LS + k, v); } catch (e) { /* spärrat */ } };

// språket: spelarens val (menyn) eller telefonens, laddat innan något ritas
const valtSprak = lsGet('lang');
sattSprak(valtSprak || null);
await laddaSprak(valtSprak || telefonensSprak());
sattSidansSprak();

const myKey = lsGet('key') || (() => { const k = Math.random().toString(36).slice(2, 12); lsSet('key', k); return k; })();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readSave = () => { try { const s = JSON.parse(lsGet('save')); return s && s.v === 1 && s.sim ? s : null; } catch (e) { return null; } };
const canvas = $('c');
const gfx = new Gfx(canvas);
const input = new Input(canvas);
if (input.touch) document.body.classList.add('touch');
const Q = new URLSearchParams(location.search);
// ett värde som själv är ett par { sv, en } (namn på saker, väderstreck) visas också på spelarens språk
const tv = v => v && Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x && typeof x === 'object' ? t(x) : x]));
const evText = ev => (ev.k ? t(ev.k[0], ev.k[1], tv(ev.v)) : ev.text);

const G = {
  mode: null, sim: null, net: null, world: null, S: null, myId: null,
  me: { x: 0, z: 0, r: 0, mv: 0, sw: 0, tool: 'axe' },
  target: null, useCd: 0, pending: [], snapT: 0, posT: 0, craftOpen: false, panel: false, lastTick: 0, started: false,
};
window.__eldvakt = { G, gfx, input, saveGame: () => saveGame(), Kop, Van };

// ------------------------------------------------------------------ texterna
function texter() {
  document.title = NAME;
  $('title').textContent = NAME;
  $('tagline').textContent = t('Håll elden vid liv. Överlev natten. Tänd de fyra vårdkasarna.', 'Keep the fire alive. Survive the night. Light the four beacons.');
  $('optNew').textContent = t('Nytt spel', 'New game');
  $('loadTxt').textContent = t('Laddar skogen …', 'Loading the forest …');
  $('nameLbl').textContent = t('Ditt namn', 'Your name');
  for (const b of $('diffRow').children) b.textContent = t(DIFF[b.dataset.d].name);
  $('playSolo').textContent = t('Spela ensam', 'Play alone');
  $('playHost').textContent = t('Starta spel ihop', 'Host a game together');
  $('code').placeholder = t('KOD', 'CODE');
  $('playJoin').textContent = t('Gå med', 'Join');
  $('keys').textContent = t('Tangenter: WASD eller pilar för att gå · mellanslag eller klick för att använda · F för att äta', 'Keys: WASD or arrows to walk · space or click to use · F to eat');
  $('ver').textContent = t('version {v}', 'version {v}', { v: VERSION });
  $('btnShopLbl').textContent = t('Butik', 'Shop');
  $('btnFriendsLbl').textContent = t('Vänner', 'Friends');
  $('craftTitle').textContent = t('Arbetsbänken', 'The workbench');
  $('craftClose').textContent = t('Stäng', 'Close');
  $('endAgain').textContent = t('Spela igen', 'Play again');
  $('goalLbl').textContent = t('Vårdkasar', 'Beacons');
  $('payRestore').textContent = t('Återställ köp', 'Restore purchases');
  $('payMenu').textContent = t('Till menyn (spelet är sparat)', 'Back to the menu (the game is saved)');
  $('shopTitle').textContent = t('Butiken', 'The shop');
  $('shopKitTitle').textContent = t('Packa inför nästa spel', 'Pack for your next game');
  $('shopPackTitle').textContent = t('Köp silver', 'Buy silver');
  $('shopPackText').textContent = t(Kop.PACK_TEXT);
  $('shopRestore').textContent = t('Återställ köp', 'Restore purchases');
  $('shopFine').textContent = t('Hela spelet är ett engångsköp som följer ditt Apple-konto. Silver förbrukas och sparas i den här telefonen. Inga prenumerationer.', 'The full game is a one-time purchase that follows your Apple ID. Silver is consumable and saved on this phone. No subscriptions.');
  $('frTitle').textContent = t('Vänner', 'Friends');
  $('frMyLbl').textContent = t('Din vänkod:', 'Your friend code:');
  $('frCopy').textContent = t('Kopiera', 'Copy');
  $('frAddBtn').textContent = t('Lägg till', 'Add');
  $('frNotif').textContent = t('🔔 Slå på notiser, så att vänner kan bjuda in dig', '🔔 Turn on notifications so friends can invite you');
  // språkvalet
  const sel = $('lang'); sel.innerHTML = '';
  const auto = document.createElement('option'); auto.value = ''; auto.textContent = '🌐 ' + t('Telefonens', 'Phone'); sel.appendChild(auto);
  for (const s of SPRAK) { const o = document.createElement('option'); o.value = s.id; o.textContent = s.namn; sel.appendChild(o); }
  sel.value = valtSprak || '';
}
texter();
$('lang').onchange = () => { const v = $('lang').value; if (v) lsSet('lang', v); else try { localStorage.removeItem(LS + 'lang'); } catch (e) { /* ok */ } location.reload(); };

// ------------------------------------------------------------------ meny
let color = +(lsGet('color') || 0) % COLORS.length;
$('name').value = lsGet('name') || '';
COLORS.forEach((c, i) => {
  const b = document.createElement('button');
  b.style.background = c; b.className = i === color ? 'on' : '';
  b.onclick = () => { color = i; lsSet('color', i); [...$('colors').children].forEach((x, j) => x.className = j === i ? 'on' : ''); };
  $('colors').appendChild(b);
});
const myName = () => {
  const n = ($('name').value || '').trim().slice(0, 12) || t('Vandrare', 'Wanderer');
  lsSet('name', n);
  return n;
};
const menuMsg = txt => { $('menuMsg').textContent = txt; };
const busy = on => ['playSolo', 'playHost', 'playJoin'].forEach(id => $(id).disabled = on);

// svårighet: gäller nya spel (ett sparat spel behåller sin)
let diff = DIFF[lsGet('diff')] ? lsGet('diff') : 'normal';
const showDiff = () => [...$('diffRow').children].forEach(b => b.classList.toggle('on', b.dataset.d === diff));
[...$('diffRow').children].forEach(b => b.onclick = () => { diff = b.dataset.d; lsSet('diff', diff); showDiff(); });
showDiff();

let save = readSave(), resume = !!save;
if (save) {
  $('resumeRow').hidden = false;
  const sd = save.sim.diff, ph = save.sim.phase === 'night';
  const txt = ph ? t('Fortsätt natt {n}', 'Continue night {n}', { n: save.sim.day }) : t('Fortsätt dag {n}', 'Continue day {n}', { n: save.sim.day });
  $('optResume').textContent = txt + (DIFF[sd] && sd !== 'normal' ? ` (${t(DIFF[sd].name)})` : '');
  const pick = r => { resume = r; $('optResume').classList.toggle('on', r); $('optNew').classList.toggle('on', !r); $('diffRow').hidden = r; };
  $('optResume').onclick = () => pick(true); $('optNew').onclick = () => pick(false);
  $('diffRow').hidden = true;
}
const useSave = () => (resume ? save : null);
$('playSolo').onclick = () => { sfx.init(); startHost(false, useSave()); };
$('playHost').onclick = async () => {
  sfx.init(); busy(true); menuMsg(t('Öppnar ett spel …', 'Opening a game …'));
  for (let i = 0; i < 4; i++) {
    const code = makeCode(), net = new Net();
    try { await net.host(code); G.net = net; G.code = code; break; }
    catch (e) { if (e.type !== 'unavailable-id') { busy(false); return menuMsg(t('Det gick inte att öppna ett spel. Finns det internet?', 'Could not open a game. Is there an internet connection?')); } }
  }
  if (!G.net) { busy(false); return menuMsg(t('Det gick inte att öppna ett spel. Försök igen.', 'Could not open a game. Try again.')); }
  startHost(true, useSave());
};
$('playJoin').onclick = () => joinRoom($('code').value.trim().toUpperCase());
async function joinRoom(code) {
  if (code.length !== 4) return menuMsg(t('Skriv de fyra bokstäverna i koden.', 'Type the four letters of the code.'));
  sfx.init(); busy(true); menuMsg(t('Kopplar upp …', 'Connecting …'));
  const net = new Net();
  net.onData = (_, m) => clientData(m);
  net.onClose = () => rejoin();
  try { await net.join(code); }
  catch (e) {
    busy(false);
    return menuMsg(e.type === 'peer-unavailable' ? t('Hittar inget spel med den koden.', 'No game found with that code.') : t('Det gick inte att koppla upp. Prova ett annat nät om det inte hjälper att försöka igen.', 'Could not connect. Try another network if trying again does not help.'));
  }
  G.net = net; G.mode = 'client'; G.code = code;
  net.toHost(hello());
}
const hello = () => ({ t: 'hello', n: myName(), c: COLORS[color], k: myKey, kit: Kop.kit(), v: Van.minKod() || undefined });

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
      net.toHost(hello());
      return;                                   // klart när värden skickar init
    } catch (e) { net.close(); await sleep(3000); }
  }
  if (G.rejoining) { G.rejoining = false; endScreen(t('Värden försvann', 'The host disappeared'), t('Det gick inte att få kontakt med den som startade spelet. Be hen starta igen och gå med med den nya koden – dina saker finns kvar hos värden.', 'Could not reach the player who started the game. Ask them to start again and join with the new code – your things are kept by the host.')); }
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
  // hela spelet: värdens köp gäller rummet (docs/KOP.md)
  G.sim = new Sim(G.world, ev => {
    if (ev.to === undefined || ev.to === G.myId) handleEvent(ev);
    if (G.net) { if (ev.to === undefined) G.net.broadcast({ t: 'e', ev }); else if (ev.to !== G.myId) G.net.send(ev.to, { t: 'e', ev }); }
  }, { diff: saved ? saved.sim.diff : diff, full: Kop.helaSpelet() });
  if (saved) {
    G.sim.load(saved.sim);
    for (const id of G.sim.goneList()) gfx.setGone(id, true);
    G.sim.beacons.forEach((b, i) => gfx.setBeacon(i, b.lit));
    document.body.classList.toggle('night', G.sim.phase === 'night');
  }
  G.myId = 'host';
  const p = G.sim.addPlayer('host', myName(), COLORS[color], myKey, Kop.kit());
  p.v = Van.minKod() || undefined;
  G.me.x = p.x; G.me.z = p.z;
  if (multi) {
    const net = G.net, waiting = new Set();
    net.onJoin = id => waiting.add(id);
    net.onLeave = id => { waiting.delete(id); const q = G.sim.pl[id]; if (q) { G.sim.removePlayer(id); toast(t('{namn} lämnade spelet.', '{namn} left the game.', { namn: q.n })); } };
    net.onData = (id, m) => {
      if (m.t === 'hello' && waiting.has(id)) {
        waiting.delete(id);
        if (Object.keys(G.sim.pl).length >= C.MAX_PLAYERS) return net.send(id, { t: 'full' });
        const k = typeof m.k === 'string' ? m.k.slice(0, 20) : undefined;
        if (k) for (const [pid, o] of Object.entries(G.sim.pl)) if (o.k === k && pid !== 'host') G.sim.removePlayer(pid);   // gammal koppling som inte hunnit stängas
        const kit = Array.isArray(m.kit) ? m.kit.slice(0, 10).map(String) : [];
        const q = G.sim.addPlayer(id, String(m.n || '?').slice(0, 12), COLORS.includes(m.c) ? m.c : COLORS[0], k, kit);
        if (typeof m.v === 'string' && /^[0-9A-Z]{8}$/.test(m.v)) q.v = m.v;
        net.send(id, { t: 'init', seed, id, x: q.x, z: q.z, gone: G.sim.goneList(), s: G.sim.snapshot() });
        if (q.back) G.sim.say(undefined, '{namn} är tillbaka.', '{namn} is back.', { namn: q.n });
        else G.sim.say(undefined, '{namn} kom till lägret.', '{namn} came to the camp.', { namn: q.n });
      } else if (m.t === 'p') G.sim.setPos(id, m);
      else if (m.t === 'a') G.sim.action(id, m.a);
    };
  }
  G.S = G.sim.snapshot();
  begin();
}

function clientData(m) {
  if (m.t === 'full') { busy(false); return menuMsg(t('Spelet är fullt (sex spelare).', 'The game is full (six players).')); }
  if (m.t === 'init' && G.started) {                 // tillbaka efter tappad kontakt: samma skog, nytt läge
    G.myId = m.id; G.me.x = m.x; G.me.z = m.z;
    const g = new Set(m.gone);
    for (const o of G.world.objs) if (!!o.gone !== g.has(o.id)) gfx.setGone(o.id, g.has(o.id));
    G.S = m.s; G.lastSnap = performance.now();
    G.S.beacons.forEach((b, i) => gfx.setBeacon(i, b.lit));
    G.rejoining = false;
    toast(t('Tillbaka i spelet!', 'Back in the game!'));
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
  $('room').textContent = G.mode === 'solo' ? '' : t('Kod: {kod}', 'Code: {kod}', { kod: G.code });
  $('roomBtns').hidden = G.mode === 'solo';
  if (G.mode !== 'solo') { Van.sattRum(G.code); Van.uppdatera(); }
  if (G.pendingInvite && G.code) { const k = G.pendingInvite; G.pendingInvite = null; Van.bjud(k, G.code).then(r => r?.ok && toast(t('Inbjudan skickad!', 'Invitation sent!'))); }
  toast(t('Hugg träd och lägg veden på elden.', 'Chop trees and put the wood on the fire.'), 7000);
  setTimeout(() => toast(t('Tänd de fyra vårdkasarna långt ute i skogen. Pilarna visar vägen.', 'Light the four beacons far out in the forest. The arrows show the way.'), 8000), 5000);
  setTimeout(() => toast(t('När natten kommer: stanna i eldens ljus.', 'When night falls: stay in the light of the fire.'), 7000), 11000);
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
  if (G.sim.over) { try { localStorage.removeItem(LS + 'save'); } catch (e) { /* ok */ } return; }
  lsSet('save', JSON.stringify({ v: 1, seed: G.seed, at: Date.now(), sim: G.sim.save() }));
}

// ------------------------------------------------------------------ händelser från spelreglerna
function handleEvent(ev) {
  const mine = ev.pid === G.myId;
  switch (ev.e) {
    case 'msg': toast(evText(ev)); break;
    case 'gain': floater(evText(ev)); sfx.pick(); break;
    case 'silver': Kop.laggTillSilver(ev.n); floater(`+${ev.n} 🪙`); break;
    case 'kit': Kop.anvandKit(ev.used || []); toast(t('Din packning är med: {saker}', 'Your pack is here: {saker}', { saker: (ev.used || []).map(id => SHOP.find(s => s.id === id)?.icon || '').join(' ') })); break;
    case 'paywall': showPay(ev.on); break;
    case 'hit': gfx.shake(ev.id); near(G.world.objs[ev.id], 30) && (G.world.objs[ev.id].kind === 'scrap' ? sfx.clank() : sfx.chop()); break;
    case 'gone': { const o = G.world.objs[ev.id]; gfx.setGone(ev.id, true); if (o.kind === 'tree' && near(o, 30)) sfx.fall(); break; }
    case 'back': gfx.setGone(ev.id, false); break;
    case 'feed': sfx.feed(); break;
    case 'lvl': sfx.lvl(); gfx.fireBurst(); break;
    case 'treasure': sfx.beacon(); if (mine) { renderCraft(); } break;
    case 'boss': toast(t('⚠️ {namn} har sett dig!', '⚠️ {namn} has seen you!', { namn: t(GUARD[ev.type]?.name || '') })); sfx.roar(); break;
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
      if (G.sim) try { localStorage.removeItem(LS + 'save'); } catch (e) { /* ok */ }
      if (ev.won) endScreen(t('Ni klarade den sista natten!', 'You survived the last night!'), t('Natt {n} är över och mörkret har dragit sig undan. Lägerelden brinner vidare.', 'Night {n} is over and the darkness has withdrawn. The campfire burns on.', { n: G.S.day }));
      else endScreen(t('Elden slocknade', 'The fire went out'), t('Mörkret tog lägret natt {n}. Försök igen – håll elden vid liv och stanna i ljuset.', 'The darkness took the camp on night {n}. Try again – keep the fire alive and stay in the light.', { n: G.S.day }));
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
  const me = G.me, frozen = my.down || G.S.over || G.craftOpen || G.panel || G.S.pay;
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
    const tg = G.target;
    if (tg.t === 'bench') { openCraft(); G.useCd = 0.4; input.use = false; return; }
    if (tg.x !== undefined) me.r = Math.atan2(tg.x - me.x, tg.z - me.z);
    if (tg.swing) {
      G.useCd = 0.46; me.sw++; gfx.swing(G.myId);
      G.pending.push({ at: performance.now() + 190, a: { k: 'use', t: tg.t, id: tg.id } });
    } else { G.useCd = 0.35; send({ k: 'use', t: tg.t, id: tg.id, i: tg.i }); }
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
const LABEL = {
  treasure: [() => t('Öppna skattkistan', 'Open the treasure chest'), '👑'], tree: [() => t('Hugg', 'Chop'), '🪓'], bush: [() => t('Plocka bär', 'Pick berries'), '🍓'],
  mush: [() => t('Plocka svamp', 'Pick mushrooms'), '🍄'], scrap: [() => t('Samla skrot', 'Collect scrap'), '⚙️'], chest: [() => t('Öppna kistan', 'Open the chest'), '🧰'],
};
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
    consider(x, z, reach, -4, () => ({ t: 'cre', id, act: true, swing: true, label: t('Slå!', 'Strike!'), icon: '⚔️', mr }));
  }
  G.world.near(p.x, p.z, o => {
    if (o.gone || o.kind === 'rock') return;
    const [label, icon] = LABEL[o.kind];
    consider(o.x, o.z, o.r + 2.0, 0, () => ({ t: 'obj', id: o.id, act: true, swing: o.kind === 'tree' || o.kind === 'scrap', label: label(), icon, mr: Math.max(0.75, o.r + 0.45) }));
  });
  const fr = C.FIRE_R[S.fire.lvl - 1];
  consider(0, 0, 2.7 + fr, my.wood || my.souls ? -2 : 0.5, () => my.souls
    ? { t: 'fire', act: true, label: my.wood ? t('Ge elden {n} × eldsjäl och {m} ved', 'Give the fire {n} × fire spirit and {m} wood', { n: my.souls, m: my.wood }) : t('Ge elden {n} × eldsjäl', 'Give the fire {n} × fire spirit', { n: my.souls }), icon: '✨', mr: fr + 0.3 }
    : my.wood
    ? { t: 'fire', act: true, label: t('Lägg {n} ved på elden', 'Put {n} wood on the fire', { n: my.wood }), icon: '🔥', mr: fr + 0.3 }
    : { t: 'fire', act: false, label: S.fire.fuel > 0 ? t('Elden brinner. Hämta mer ved innan den falnar.', 'The fire is burning. Fetch more wood before it dies down.') : t('Elden är släckt! Hämta ved.', 'The fire is out! Fetch wood.'), icon: '🔥', mr: fr + 0.3 });
  for (const f of G.world.fixtures) {
    if (f.type === 'workbench') consider(f.x, f.z, 2.9, -0.5, () => ({ t: 'bench', act: true, label: t('Bygg vid arbetsbänken', 'Build at the workbench'), icon: '🔨', mr: 1.35 }));
    if (f.type === 'beacon' && !S.beacons[f.beacon].lit) {
      const b = S.beacons[f.beacon];
      consider(f.x, f.z, 4.4, my.wood ? -2 : 0.5, () => my.wood
        ? { t: 'beacon', i: f.beacon, act: true, label: t('Lägg ved i vårdkasen ({n}/{m})', 'Put wood in the beacon ({n}/{m})', { n: b.w, m: S.need }), icon: '🔥', mr: 2.0 }
        : { t: 'beacon', i: f.beacon, act: false, label: t('Vårdkasen behöver ved ({n}/{m})', 'The beacon needs wood ({n}/{m})', { n: b.w, m: S.need }), icon: '🔥', mr: 2.0 });
    }
  }
  return best;
}

// ------------------------------------------------------------------ mätare och meddelanden
const el = {};
for (const id of ['hpBar', 'huBar', 'dayLbl', 'clockBar', 'fireLvl', 'fuelBar', 'fireNext', 'wood', 'food', 'scrap', 'lit', 'hint', 'btnUse', 'btnEat', 'fire', 'arrows', 'downMsg', 'vignette', 'room', 'dread', 'boss', 'bossName', 'bossBar', 'souls', 'silverNum']) el[id] = $(id);
let lastHint = '', arrowEls = [];
function hud(S, me) {
  if (!me) return;
  el.hpBar.style.width = me.hp + '%'; el.huBar.style.width = me.hu + '%';
  el.dayLbl.textContent = S.finale && S.phase === 'night' ? t('🔥 Sista natten', '🔥 The last night')
    : S.phase === 'night' ? t('🌙 Natt {n}/{m}', '🌙 Night {n}/{m}', { n: S.day, m: C.LAST_NIGHT }) : t('☀️ Dag {n}', '☀️ Day {n}', { n: S.day });
  G.fireFix = G.fireFix || G.world.fixtures.find(f => f.type === 'campfire');
  G.fireFix.r = C.FIRE_R[S.fire.lvl - 1];
  // närmaste boss som slåss: namn och liv
  let boss = null, bd = 28;
  for (const c of S.cr) if (c[7]) { const d = Math.hypot(c[2] - me.x, c[3] - me.z); if (d < bd) { bd = d; boss = c; } }
  el.boss.hidden = !boss;
  if (boss) { el.bossName.textContent = t(GUARD[CR_TYPES[boss[1]]].name); el.bossBar.style.width = Math.max(0, boss[7] * 100) + '%'; }
  el.souls.hidden = !me.souls; el.souls.textContent = `✨ ${me.souls}`;
  el.clockBar.style.width = (100 - S.pt * 100) + '%';
  el.fireLvl.textContent = t('Nivå {n}', 'Level {n}', { n: S.fire.lvl });
  el.fuelBar.style.width = S.fire.fuel + '%';
  el.fire.classList.toggle('low', S.fire.fuel < 22);
  el.fireNext.textContent = S.fire.next ? t('{n}/{m} ved', '{n}/{m} wood', { n: S.fire.fed, m: S.fire.next }) : t('max', 'max');
  el.wood.textContent = `${me.wood}/${me.cap}`; el.wood.classList.toggle('full', me.wood >= me.cap);
  el.food.textContent = me.food; el.scrap.textContent = me.scrap;
  el.silverNum.textContent = Kop.silver();
  el.lit.textContent = `${S.beacons.filter(b => b.lit).length}/${S.beacons.length}`;
  if (G.mode !== 'solo') el.room.textContent = t('Kod: {kod} · spelare: {n}', 'Code: {kod} · players: {n}', { kod: G.code, n: Object.keys(S.pl).length });
  const tg = G.target, text = tg ? tg.label : '';
  if (text !== lastHint) {
    lastHint = text;
    el.hint.innerHTML = '';
    if (tg && tg.act) { const k = document.createElement('kbd'); k.textContent = t('mellanslag', 'space'); el.hint.appendChild(k); }
    el.hint.appendChild(document.createTextNode(text));
    el.hint.classList.toggle('on', !!text);
    el.btnUse.textContent = tg && tg.act ? tg.icon : '✋';
  }
  el.btnEat.innerHTML = `🍓<b>${me.food}</b>`;
  el.vignette.classList.toggle('cold', !!me.down);
  el.downMsg.hidden = !me.down;
  const lost = G.mode === 'client' && !S.over && (G.rejoining || performance.now() - G.lastSnap > 3500);
  $('wait').hidden = !lost;
  if (lost) $('wait').textContent = G.rejoining ? t('Tappade kontakten med värden. Försöker igen …', 'Lost contact with the host. Trying again …') : t('Väntar på värden …', 'Waiting for the host …');
  if (me.down) el.downMsg.textContent = S.fire.fuel > 0 ? t('Du föll i mörkret. Elden väcker dig om {n} …', 'You fell in the dark. The fire wakes you in {n} …', { n: Math.max(0, me.downT) }) : t('Du föll i mörkret, och elden är släckt. Någon måste tända den.', 'You fell in the dark, and the fire is out. Someone must light it.');
  if (!!S.pay !== !$('pay').hidden && !G.payClosed) showPay(!!S.pay);    // gästen som kommer in medan rutan står uppe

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
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = text;
  const box = $('toasts');
  box.appendChild(d);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 500); }, ms);
}
function floater(text) {
  if (!G.started) return;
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
    d.innerHTML = `<div class="ic">${c.icon}</div><div class="tx"><span class="nm"></span><small></small><div class="cost">${have || locked ? '<span class="no"></span>' : cost}</div></div>`;
    d.querySelector('.nm').textContent = t(c.name); d.querySelector('small').textContent = t(c.desc);
    if (have) d.querySelector('.cost').textContent = t('Du har den', 'You have it');
    else if (locked) d.querySelector('.cost .no').textContent = t('Kräver eld nivå {n}', 'Needs fire level {n}', { n: c.lvl });
    if (!have) {
      const b = document.createElement('button');
      b.className = 'btn'; b.textContent = t('Bygg', 'Build'); b.disabled = !can;
      b.onclick = () => { send({ k: 'craft', id: c.id }); setTimeout(renderCraft, 250); };
      d.appendChild(b);
    }
    box.appendChild(d);
  }
  // skatter: syns när man hittat dem, annars en ledtråd
  for (const [id, it] of Object.entries(ITEMS)) {
    const have = me.tools[id], d = document.createElement('div');
    d.className = 'craft' + (have ? ' have' : '');
    d.innerHTML = `<div class="ic">${have ? it.icon : '❔'}</div><div class="tx"><span class="nm"></span><small></small>${have ? '<div class="cost"></div>' : ''}</div>`;
    d.querySelector('.nm').textContent = have ? t(it.name) : t('Okänd skatt', 'Unknown treasure');
    d.querySelector('small').textContent = have ? t(it.desc) : t('Ligger i en skattkista vid en gravhög ute i skogen. Vättar vaktar den.', 'Lies in a treasure chest by a burial mound out in the forest. Goblins guard it.');
    if (have) d.querySelector('.cost').textContent = t('Hittad i en skattkista', 'Found in a treasure chest');
    box.appendChild(d);
  }
}
addEventListener('keydown', e => { if (e.code === 'Escape') { if (G.craftOpen) closeCraft(); if (!$('shop').hidden) closeShop(); if (!$('friends').hidden) closeFriends(); } });

// ------------------------------------------------------------------ betalrutan (docs/KOP.md)
function showPay(on) {
  $('pay').hidden = !on;
  if (!on) { G.payClosed = false; return; }
  closeCraft();
  const host = !!G.sim;
  $('payTitle').textContent = t('Ni har klarat {n} nätter!', 'You have survived {n} nights!', { n: C.FREE_NIGHTS });
  $('payText').textContent = host
    ? t('Gratisdelen slutar här. Med hela spelet fortsätter skogen till natt {m}: starkare väsen, fler rövare och den sista natten. Spelet är sparat – du fortsätter här efter köpet.', 'The free part ends here. With the full game the forest goes on to night {m}: stronger creatures, more raiders and the last night. The game is saved – you continue from here after buying.', { m: C.LAST_NIGHT })
    : t('Värden har gratisdelen, som slutar efter natt {n}. Spelet fortsätter när värden köper hela spelet. Den som har hela spelet kan också starta ett eget rum.', 'The host has the free part, which ends after night {n}. The game continues when the host buys the full game. Anyone with the full game can also host their own room.', { n: C.FREE_NIGHTS });
  $('payBuy').hidden = !host || Kop.helaSpelet(); $('payRestore').hidden = !host;
  $('payMsg').textContent = '';
  const p = Kop.pris(FULL_GAME);
  $('payBuy').textContent = t('Köp hela spelet – {pris}', 'Buy the full game – {pris}', { pris: p || '…' });
  if (!p) Kop.hamtaPriser().then(() => { const q = Kop.pris(FULL_GAME); if (q) $('payBuy').textContent = t('Köp hela spelet – {pris}', 'Buy the full game – {pris}', { pris: q }); });
}
$('payBuy').onclick = async () => {
  $('payBuy').disabled = true;
  const r = await Kop.kopa('full');
  $('payBuy').disabled = false;
  $('payMsg').textContent = r.text;
  if (Kop.helaSpelet() && G.sim) G.sim.unlock();
};
$('payRestore').onclick = async () => { const r = await Kop.aterstall(); $('payMsg').textContent = r.text; if (Kop.helaSpelet() && G.sim) G.sim.unlock(); };
$('payMenu').onclick = () => { saveGame(); G.payClosed = true; location.href = location.pathname; };
Kop.vidAndring(() => { if (Kop.helaSpelet() && G.sim && G.sim.paywall) G.sim.unlock(); renderShop(); menuSilver(); });

// ------------------------------------------------------------------ butiken
const menuSilver = () => {
  $('menuSilver').textContent = Kop.silver();
  const k = Kop.kit();
  $('kitRow').textContent = k.length ? t('Packning: {saker}', 'Pack: {saker}', { saker: k.map(id => SHOP.find(s => s.id === id)?.icon || '').join(' ') }) : '';
};
menuSilver();
function openShop(msg = '') { G.panel = true; $('shop').hidden = false; $('shopMsg').textContent = msg; renderShop(); Kop.hamtaPriser().then(renderShop); }
function closeShop() { $('shop').hidden = true; G.panel = !$('friends').hidden; }
$('btnShop').onclick = () => openShop();
$('shopClose').onclick = closeShop;
$('shopRestore').onclick = async () => { const r = await Kop.aterstall(); $('shopMsg').textContent = r.text; };
function renderShop() {
  if ($('shop').hidden) return;
  $('shopSilver').textContent = Kop.silver();
  const items = $('shopItems'); items.innerHTML = '';
  for (const s of SHOP) {
    const have = Kop.iKit(s.id), poor = !have && Kop.silver() < s.price;
    const b = document.createElement('button');
    b.className = 'item' + (have ? ' have' : poor ? ' poor' : ''); b.dataset.id = s.id;
    b.innerHTML = `<span class="ic">${s.icon}</span><span class="nm"></span><small></small><span class="pr"></span>`;
    b.querySelector('.nm').textContent = t(s.name); b.querySelector('small').textContent = t(s.desc);
    b.querySelector('.pr').textContent = have ? t('✓ Packad', '✓ Packed') : `🪙 ${s.price}`;
    b.onclick = () => {
      const r = Kop.kopSak(s.id);
      $('shopMsg').textContent = r.text;
      if (r.ok) sfx.init && (sfx.init(), sfx.pick());
      if (r.brist) $('shopPacks').scrollIntoView({ behavior: 'smooth', block: 'center' });
      renderShop(); menuSilver();
    };
    items.appendChild(b);
  }
  const packs = $('shopPacks'); packs.innerHTML = '';
  for (const p of SILVER_PACKS) {
    const b = document.createElement('button'), pr = Kop.pris(p);
    b.className = 'item'; b.dataset.id = p.id;
    b.innerHTML = `<span class="ic">🪙</span><span class="nm">${p.silver} ${p.bonus ? `<span class="bonus">+${p.bonus} %</span>` : ''}</span><span class="pr"></span>`;
    b.querySelector('.pr').textContent = pr || '…';
    b.onclick = async () => { b.disabled = true; const r = await Kop.kopa(p.id); b.disabled = false; $('shopMsg').textContent = r.text; renderShop(); menuSilver(); };
    packs.appendChild(b);
  }
  const full = $('shopFull'); full.innerHTML = '';
  const box = document.createElement('div'), own = Kop.helaSpelet() && Kop.medLas();
  box.className = 'fullBox' + (own ? ' have' : '');
  box.innerHTML = '<span class="ic" style="font-size:34px">🔥</span><div class="tx"><b></b><small></small></div>';
  box.querySelector('b').textContent = own ? t('✓ Hela spelet är ditt', '✓ You own the full game') : t('Hela spelet: natt 16–{m}', 'Full game: nights 16–{m}', { m: C.LAST_NIGHT });
  box.querySelector('small').textContent = t('Gratis till och med natt {n}. Ett köp låser upp resten av skogen, också för dem du spelar med i ditt rum.', 'Free up to and including night {n}. One purchase unlocks the rest of the forest, also for those you play with in your room.', { n: C.FREE_NIGHTS });
  if (!own && Kop.medLas()) {
    const b = document.createElement('button'); b.className = 'btn'; b.id = 'shopBuyFull';
    b.textContent = Kop.pris(FULL_GAME) || '…';
    b.onclick = async () => { b.disabled = true; const r = await Kop.kopa('full'); b.disabled = false; $('shopMsg').textContent = r.text; renderShop(); };
    box.appendChild(b);
  }
  full.appendChild(box);
}

// ------------------------------------------------------------------ vänner
function openFriends() {
  G.panel = true; $('friends').hidden = false; $('frMsg').textContent = '';
  renderFriends(Van.lage());
  if (!Van.finnsServer()) { $('frMsg').textContent = t('Vänner finns i appen.', 'Friends are in the app.'); return; }
  Van.jag().then(e => { $('frMyCode').textContent = e ? Van.visaKod(e.vid) : '–'; if (!e) $('frMsg').textContent = t('Ingen kontakt med servern. Finns det internet?', 'No contact with the server. Is there an internet connection?'); Van.uppdatera(); });
  Van.notisLage().then(l => { $('frNotif').hidden = l !== 'prompt' && l !== 'prompt-with-rationale'; });
}
function closeFriends() { $('friends').hidden = true; G.panel = !$('shop').hidden; }
$('btnFriends').onclick = openFriends;
$('btnInvite').onclick = openFriends;
$('frClose').onclick = closeFriends;
$('frNotif').onclick = async () => { await Van.fragaOmNotiser(); $('frNotif').hidden = true; };
$('frCopy').onclick = () => { const k = $('frMyCode').textContent; try { navigator.clipboard.writeText(k); $('frMsg').textContent = t('Koden är kopierad.', 'The code is copied.'); } catch (e) { /* ok */ } };
$('frAddBtn').onclick = async () => {
  const kod = Van.renKod($('frCode').value);
  if (kod.length !== 8) return ($('frMsg').textContent = t('En vänkod har åtta tecken.', 'A friend code has eight characters.'));
  const r = await Van.laggTill(kod);
  $('frMsg').textContent = !r ? t('Ingen kontakt med servern.', 'No contact with the server.')
    : r.ok ? (r.van ? t('Ni är vänner nu: {namn}', 'You are friends now: {namn}', { namn: r.namn }) : t('Förfrågan skickad till {namn}.', 'Request sent to {namn}.', { namn: r.namn }))
    : t('Hittar ingen spelare med den koden.', 'No player found with that code.');
  if (r?.ok) $('frCode').value = '';
};
$('btnShare').onclick = async () => {
  const url = (Van.SERVER || 'https://lastfire.8bitcat.io') + '/r/' + G.code, text = t('Spela {spel} med mig! Rumskod: {kod}', 'Play {spel} with me! Room code: {kod}', { spel: NAME, kod: G.code });
  try { if (navigator.share) await navigator.share({ title: NAME, text, url }); else { await navigator.clipboard.writeText(text + ' ' + url); toast(t('Länken är kopierad.', 'The link is copied.')); } } catch (e) { /* avbrutet */ }
};
function vanRad(namn, under, dot) {
  const d = document.createElement('div'); d.className = 'fr';
  d.innerHTML = `<span class="dot${dot ? ' on' : ''}"></span><span class="nm"><span></span><small></small></span>`;
  d.querySelector('.nm span').textContent = namn; d.querySelector('small').textContent = under;
  return d;
}
const knapp = (txt, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = txt; b.onclick = fn; return b; };
function renderFriends(L) {
  const online = L.vanner.filter(v => v.online).length;
  $('frOnline').hidden = !online; $('frOnline').textContent = online;
  renderInvites(L);
  if ($('friends').hidden) return;
  const box = $('frList'); box.innerHTML = '';
  const iRum = G.started && G.mode !== 'solo' && G.code;
  for (const f of L.fragor) {
    const d = vanRad(f.namn, t('vill bli din vän', 'wants to be your friend'), false);
    d.append(knapp(t('Ja', 'Yes'), 'go', () => Van.laggTill(f.kod)), knapp(t('Nej', 'No'), 'no', () => Van.taBort(f.kod)));
    box.appendChild(d);
  }
  // de som är i samma rum men inte vänner än: «Bli vänner» med ett tryck
  if (iRum && G.S) for (const [id, p] of Object.entries(G.S.pl)) {
    if (id === G.myId || !p.v || L.vanner.some(v => v.kod === p.v)) continue;
    const d = vanRad(p.n, t('i ditt rum', 'in your room'), true);
    d.append(knapp(t('Bli vänner', 'Be friends'), 'go', async () => { const r = await Van.laggTill(p.v); $('frMsg').textContent = r?.ok ? t('Förfrågan skickad till {namn}.', 'Request sent to {namn}.', { namn: p.n }) : ''; }));
    box.appendChild(d);
  }
  for (const v of L.vanner) {
    const under = !v.van ? t('väntar på svar', 'waiting for an answer') : v.rum ? t('spelar i rum {kod}', 'playing in room {kod}', { kod: v.rum }) : v.online ? t('inne nu', 'online now') : '';
    const d = vanRad(v.namn, under, v.online);
    if (v.van && v.rum && v.rum !== G.code) d.append(knapp(t('Gå med', 'Join'), 'go', () => oppnaRum(v.rum)));
    if (v.van && (!v.rum || v.rum !== G.code)) d.append(knapp(t('Bjud in', 'Invite'), '', async () => {
      if (iRum) { const r = await Van.bjud(v.kod, G.code); $('frMsg').textContent = r?.ok ? t('Inbjudan skickad till {namn}.', 'Invitation sent to {namn}.', { namn: v.namn }) : t('Det gick inte att bjuda in just nu.', 'Could not invite right now.'); }
      else { G.pendingInvite = v.kod; closeFriends(); $('playHost').click(); }      // i menyn: starta ett rum och bjud in
    }));
    d.append(knapp('✕', 'no', () => { if (confirm(t('Ta bort {namn} som vän?', 'Remove {namn} as a friend?', { namn: v.namn }))) Van.taBort(v.kod); }));
    box.appendChild(d);
  }
  if (!box.children.length) box.textContent = t('Inga vänner än. Ge din kod till en vän, eller skriv in hens kod ovan.', 'No friends yet. Give your code to a friend, or type theirs above.');
}
// inbjudningar: i menyn som en rad överst, i spelet som en notis
const sedda = new Set();
function renderInvites(L) {
  const box = $('invites'); box.innerHTML = '';
  for (const i of L.inbjudningar) {
    if (G.started) { if (!sedda.has(i.id) && i.rum !== G.code) toast(t('{namn} bjuder in dig till rum {kod} – öppna Vänner.', '{namn} invites you to room {kod} – open Friends.', { namn: i.namn, kod: i.rum }), 7000); sedda.add(i.id); continue; }
    const d = document.createElement('div'); d.className = 'inv';
    d.innerHTML = '<span></span>'; d.firstChild.textContent = t('🔥 {namn} bjuder in dig (rum {kod})', '🔥 {namn} invites you (room {kod})', { namn: i.namn, kod: i.rum });
    d.append(knapp(t('Gå med', 'Join'), '', () => oppnaRum(i.rum, i.id)));
    box.appendChild(d);
  }
}
Van.vidLage(renderFriends);
// en inbjudan (notisen, en länk eller knappen): gå med i rummet. Mitt i ett annat spel: spara och börja om i rummet.
function oppnaRum(kod, id) {
  kod = String(kod || '').toUpperCase();
  if (!/^[A-Z]{4}$/.test(kod)) return;
  if (id) Van.kvittera(id);
  if (G.started) { if (G.code === kod) return; saveGame(); location.href = location.pathname + '?join=' + kod; return; }
  closeFriends(); closeShop();
  $('code').value = kod;
  if (!$('menuMain').hidden) joinRoom(kod); else G.joinAfterLoad = kod;
}

// ------------------------------------------------------------------ ladda
addEventListener('resize', () => gfx.resize());
gfx.resize();
Kop.startKop(ny => { if (ny.full && G.sim) G.sim.unlock(); renderShop(); menuSilver(); });
Van.startaVanner({ namn: () => myName(), oppnaRum });
gfx.load(p => { $('loadBar').style.width = (p * 100) + '%'; }).then(() => {
  $('loading').hidden = true; $('menuMain').hidden = false;
  if (Q.get('auto') === 'solo') startHost(false);
  const j = G.joinAfterLoad || (Q.get('join') || '').toUpperCase();
  if (/^[A-Z]{4}$/.test(j)) { $('code').value = j; joinRoom(j); }
}).catch(e => { $('loadTxt').textContent = t('Kunde inte ladda spelet: {fel}', 'Could not load the game: {fel}', { fel: e.message }); });
