// Huvudprogrammet: menyn, spelslingan, det spelaren gör, mätare på skärmen, uppdragen, butiken, betalrutan och vännerna.
// All text spelaren ser går genom t() (js/sprak.js, docs/SPRAK.md). Spelets namn står i config.js (NAME).
// 0.7.0: ny meny med lägret i 3D bakom, pausmeny, inställningar, framsteg (js/framsteg.js), påminnelser (js/notiser.js),
// huvuduppdragen i sex delar, vädret och AI-gjord musik och ljud (js/audio.js).
import { C, CRAFTS, COLORS, VERSION, GUARD, ITEMS, CR_TYPES, DIFF, NAME, SHOP, SILVER_PACKS, FULL_GAME, CHAPTERS, RUNES, RITE, WEATHER, WX_KINDS, RANKS, FEATS } from './config.js';
import { makeWorld } from './world.js';
import { Sim } from './sim.js';
import { Net, makeCode } from './net.js';
import { Gfx } from './gfx.js';
import { Input } from './input.js';
import { sfx } from './audio.js';
import { t, tt, SPRAK, sattSprak, telefonensSprak } from './sprak.js';
import { laddaSprak, sattSidansSprak } from './i18n/ladda.js';
import * as Kop from './kop.js';
import * as Van from './vanner.js';
import * as Fr from './framsteg.js';
import * as Notis from './notiser.js';

// Statistiken (js/stats8.js, laddad i index.html): anonym mätning till stats.8bitcat.io – ett slumpat id, dagarna appen
// används och händelserna. befintlig = det fanns sparad data från före statistiken (räknas inte som ny installation).
// Händelserna: spel_start (nytt spel), intro_klar (elden nivå 2 i det första spelet = första målet), forsta_vinst (den
// första överlevda natten), natt3_klar (natt 3 överlevd första gången), del1_klar (Vårdkasarna klara), betalvagg
// (betalrutan efter natt 15), notis_ja/notis_nej/notis_oppnad (notiser.js, vanner.js), kop (kop.js).
const st = n => { try { window.stats8?.h(n); } catch (e) { /* utan statistiken */ } };
try {
  let befintlig = false;
  for (let i = 0; i < localStorage.length; i++) if ((localStorage.key(i) || '').startsWith('eldvakt_')) befintlig = true;
  window.stats8?.start('last-fire', { version: VERSION, befintlig });
} catch (e) { /* privat läge */ }

const $ = id => document.getElementById(id);
const LS = 'eldvakt_';
const lsGet = k => { try { return localStorage.getItem(LS + k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(LS + k, v); } catch (e) { /* spärrat */ } };

// språket: spelarens val (inställningarna) eller telefonens, laddat innan något ritas
const valtSprak = lsGet('lang');
sattSprak(valtSprak || null);
await laddaSprak(valtSprak || telefonensSprak());
sattSidansSprak();

const myKey = lsGet('key') || (() => { const k = Math.random().toString(36).slice(2, 12); lsSet('key', k); return k; })();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readSave = () => { try { const s = JSON.parse(lsGet('save')); return s && s.v === 1 && s.sim ? s : null; } catch (e) { return null; } };
const canvas = $('c');
const gfx = new Gfx(canvas, { low: lsGet('low') === '1' });
const input = new Input(canvas);
if (input.touch) document.body.classList.add('touch');
const Q = new URLSearchParams(location.search);
// ett värde som själv är ett par { sv, en } (namn på saker, väderstreck) visas också på spelarens språk
const tv = v => v && Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x && typeof x === 'object' ? t(x) : x]));
const evText = ev => (ev.k ? t(ev.k[0], ev.k[1], tv(ev.v)) : ev.text);
sfx.boot();

const G = {
  mode: null, sim: null, net: null, world: null, S: null, myId: null,
  me: { x: 0, z: 0, r: 0, mv: 0, sw: 0, tool: 'axe' },
  target: null, useCd: 0, pending: [], snapT: 0, posT: 0, craftOpen: false, panel: false, lastTick: 0, started: false,
  paused: false, gameKills: 0,
};
window.__eldvakt = { G, gfx, input, saveGame: () => saveGame(), Kop, Van, Fr, sfx };

// målen i huvuduppdragen (sim.js questGoals ger id, har, behövs)
const GOAL = {
  fire2: tt('Få elden till nivå 2', 'Grow the fire to level 2'),
  beacons: tt('Tänd vårdkasarna', 'Light the beacons'),
  treasures: tt('Öppna skattkistorna vid gravhögarna', 'Open the treasure chests at the burial mounds'),
  runes: tt('Väck runstenarna på natten', 'Wake the rune stones at night'),
  bosses: tt('Fäll skogens härskare', 'Defeat the lords of the forest'),
  souls: tt('Bär eldsjälarna till lägerelden', 'Carry the fire spirits to the campfire'),
  lord: tt('Besegra Mörkrets herre', 'Defeat the Lord of Darkness'),
  night: tt('Överlev till den sista natten', 'Survive until the last night'),
};
const partName = ch => t('Del {n} · {namn}', 'Part {n} · {namn}', { n: ch + 1, namn: t(CHAPTERS[ch].name) });

// ------------------------------------------------------------------ texterna
function texter() {
  document.title = NAME;
  const [huvud, under] = NAME.split(':');
  $('title').textContent = huvud.trim();
  if (under) { const s = document.createElement('small'); s.textContent = under.trim(); $('title').appendChild(s); }
  $('tagline').textContent = t('Håll elden vid liv. Överlev natten.', 'Keep the fire alive. Survive the night.');
  $('loadTxt').textContent = t('Laddar skogen …', 'Loading the forest …');
  $('newLbl').textContent = t('Nytt spel', 'New game');
  $('newSub').textContent = t('Ensam i skogen', 'Alone in the forest');
  $('togLbl').textContent = t('Spela ihop', 'Play together');
  $('togSub').textContent = t('Upp till sex vänner', 'Up to six friends');
  $('newTitle').textContent = t('Nytt spel', 'New game');
  $('togTitle').textContent = t('Spela ihop', 'Play together');
  $('togNote').textContent = t('Starta ett rum och ge koden till dina vänner, eller skriv in en väns kod.', 'Start a room and give the code to your friends, or type in a friend\'s code.');
  $('togResume').textContent = t('Fortsätt det sparade spelet', 'Continue the saved game');
  $('togNew').textContent = t('Ny skog', 'New forest');
  $('togFriendsLbl').textContent = t('Vänner', 'Friends');
  $('nameLbl').textContent = t('Ditt namn', 'Your name');
  const DD = { normal: tt('Lagom svårt. Börja här.', 'Fair. Start here.'), svar: tt('Starkare väsen, sämre läkning.', 'Stronger creatures, slower healing.'), mardrom: tt('Bara för de modigaste.', 'Only for the bravest.') };
  for (const b of $('diffRow').children) { b.querySelector('b').textContent = t(DIFF[b.dataset.d].name); b.querySelector('small').textContent = t(DD[b.dataset.d]); }
  $('playSolo').textContent = t('Gå ut i skogen', 'Walk into the forest');
  $('playHost').textContent = t('Starta ett rum', 'Start a room');
  $('code').placeholder = t('KOD', 'CODE');
  $('playJoin').textContent = t('Gå med', 'Join');
  $('ver').textContent = t('version {v}', 'version {v}', { v: VERSION });
  $('btnShopLbl').textContent = t('Butik', 'Shop');
  $('btnFriendsLbl').textContent = t('Vänner', 'Friends');
  $('btnFeatsLbl').textContent = t('Framsteg', 'Progress');
  $('craftTitle').textContent = t('Arbetsbänken', 'The workbench');
  $('craftClose').textContent = t('Stäng', 'Close');
  $('endAgain').textContent = t('Till menyn', 'Back to the menu');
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
  $('pauseTitle').textContent = t('Paus', 'Paused');
  $('pauseResume').textContent = t('Fortsätt', 'Resume');
  $('pauseSettings').textContent = t('⚙️ Inställningar', '⚙️ Settings');
  $('pauseMenu').textContent = t('Spara och gå till menyn', 'Save and go to the menu');
  $('setTitle').textContent = t('Inställningar', 'Settings');
  $('setMusicLbl').textContent = t('🎵 Musik', '🎵 Music');
  $('setSfxLbl').textContent = t('🔊 Ljud', '🔊 Sound');
  $('setLangLbl').textContent = t('🌐 Språk', '🌐 Language');
  $('setGfxLbl').textContent = t('✨ Grafik', '✨ Graphics');
  $('gfxHigh').textContent = t('Snygg', 'Pretty');
  $('gfxLow').textContent = t('Snabb', 'Fast');
  $('setNotifLbl').textContent = t('🔔 Påminnelser', '🔔 Reminders');
  $('setRestore').textContent = t('Återställ köp', 'Restore purchases');
  $('setKeys').textContent = t('Tangenter: WASD eller pilar för att gå · mellanslag eller klick för att använda · F för att äta · Esc för paus', 'Keys: WASD or arrows to walk · space or click to use · F to eat · Esc to pause');
  $('setCredits').textContent = t('Musik och ljud är gjorda för {spel} med Stable Audio Open (Stability AI) och ACE-Step.', 'Music and sound were made for {spel} with Stable Audio Open (Stability AI) and ACE-Step.', { spel: NAME });
  $('ftTitle').textContent = t('Framsteg', 'Progress');
  $('ftListTitle').textContent = t('Bedrifter', 'Feats');
  $('saTitle').textContent = t('Ska vi påminna dig?', 'Shall we remind you?');
  $('saText').textContent = t('Vi säger till när dagens gåva väntar och när elden börjar falna. Inget annat.', 'We will tell you when your daily gift is waiting and when the fire starts to die down. Nothing else.');
  $('saYes').textContent = t('Ja, gärna', 'Yes, please');
  $('saNo').textContent = t('Inte nu', 'Not now');
  // språkvalet
  const sel = $('lang'); sel.innerHTML = '';
  const auto = document.createElement('option'); auto.value = ''; auto.textContent = '🌐 ' + t('Telefonens', 'Phone'); sel.appendChild(auto);
  for (const s of SPRAK) { const o = document.createElement('option'); o.value = s.id; o.textContent = s.namn; sel.appendChild(o); }
  sel.value = valtSprak || '';
}
texter();
$('lang').onchange = () => { const v = $('lang').value; if (v) lsSet('lang', v); else try { localStorage.removeItem(LS + 'lang'); } catch (e) { /* ok */ } location.reload(); };
// ett klick-ljud på alla knappar (inte styrknapparna i spelet)
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.classList.contains('rb')) sfx.ui(); }, true);

// ------------------------------------------------------------------ menyn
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
const busy = on => ['playSolo', 'playHost', 'playJoin', 'btnContinue'].forEach(id => $(id).disabled = on);
function showScr(id) {
  for (const s of document.querySelectorAll('#menuMain .scr')) s.classList.toggle('on', s.id === id);
  menuMsg('');
  if (id !== 'scrHome') sfx.uiOpen();
}
for (const b of document.querySelectorAll('#menuMain .back')) b.onclick = () => showScr('scrHome');

// svårighet: gäller nya spel (ett sparat spel behåller sin)
let diff = DIFF[lsGet('diff')] ? lsGet('diff') : 'normal';
const showDiff = () => [...$('diffRow').children].forEach(b => b.classList.toggle('on', b.dataset.d === diff));
[...$('diffRow').children].forEach(b => b.onclick = () => { diff = b.dataset.d; lsSet('diff', diff); showDiff(); });
showDiff();

const save = readSave();
let togResume = !!save;
if (save) {
  const sd = save.sim.diff, ph = save.sim.phase === 'night', ch = save.sim.ch;
  $('btnContinue').hidden = false;
  $('contLbl').textContent = t('Fortsätt', 'Continue');
  $('contSub').textContent = [ph ? t('Natt {n}', 'Night {n}', { n: save.sim.day }) : t('Dag {n}', 'Day {n}', { n: save.sim.day }),
    ch !== undefined && CHAPTERS[ch] ? t('Del {n}', 'Part {n}', { n: ch + 1 }) : '', DIFF[sd] && sd !== 'normal' ? t(DIFF[sd].name) : ''].filter(Boolean).join(' · ');
  $('newWarn').textContent = t('Ett nytt spel ersätter det sparade spelet.', 'A new game replaces the saved game.');
  $('togSave').hidden = false;
  const pick = r => { togResume = r; $('togResume').classList.toggle('on', r); $('togNew').classList.toggle('on', !r); };
  $('togResume').onclick = () => pick(true); $('togNew').onclick = () => pick(false);
}
$('btnContinue').onclick = () => { sfx.init(); startHost(false, save); };
$('btnNew').onclick = () => { sfx.init(); showScr('scrNew'); };
$('btnTogether').onclick = () => { sfx.init(); showScr('scrTogether'); };
$('togFriends').onclick = () => openFriends();
$('playSolo').onclick = () => { sfx.init(); startHost(false, null); };
$('playHost').onclick = async () => {
  sfx.init(); busy(true); menuMsg(t('Öppnar ett spel …', 'Opening a game …'));
  for (let i = 0; i < 4; i++) {
    const code = makeCode(), net = new Net();
    try { await net.host(code); G.net = net; G.code = code; break; }
    catch (e) { if (e.type !== 'unavailable-id') { busy(false); return menuMsg(t('Det gick inte att öppna ett spel. Finns det internet?', 'Could not open a game. Is there an internet connection?')); } }
  }
  if (!G.net) { busy(false); return menuMsg(t('Det gick inte att öppna ett spel. Försök igen.', 'Could not open a game. Try again.')); }
  startHost(true, togResume ? save : null);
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
$('endAgain').onclick = () => { location.href = location.pathname; };
$('craftClose').onclick = () => closeCraft();

// ------------------------------------------------------------------ menyns sidokort: rang, dagens gåva, sparat spel
function renderSide() {
  const r = Fr.rank();
  $('rankCard').innerHTML = '<div class="rk"><span class="ri">🏅</span><span class="rt"><small></small><b></b></span></div><div class="track"><i></i></div><small class="rx"></small>';
  $('rankCard').querySelector('small').textContent = t('Din rang', 'Your rank');
  $('rankCard').querySelector('b').textContent = t(r.name);
  $('rankCard').querySelector('.track i').style.width = Math.round(r.frac * 100) + '%';
  $('rankCard').querySelector('.rx').textContent = r.next ? t('{xp} / {nasta} XP till {rang}', '{xp} / {nasta} XP to {rang}', { xp: r.xp, nasta: r.next, rang: t(RANKS[r.i + 1].name) }) : t('{xp} XP – högsta rangen', '{xp} XP – the highest rank', { xp: r.xp });
  $('rankCard').onclick = openFeats;
  const d = Fr.daily(), dc = $('dailyCard');
  dc.hidden = false; dc.innerHTML = '';
  const h = document.createElement('div'); h.className = 'rk';
  h.innerHTML = '<span class="ri">🎁</span><span class="rt"><small></small><b></b></span>';
  h.querySelector('small').textContent = t('Dagens gåva', 'Daily gift');
  dc.appendChild(h);
  if (d.ready) {
    h.querySelector('b').textContent = t('Dag {n} i rad', 'Day {n} in a row', { n: d.streak });
    const b = document.createElement('button'); b.className = 'btn gold'; b.textContent = t('Hämta 🪙 {n}', 'Collect 🪙 {n}', { n: d.silver });
    b.onclick = () => { const n = Fr.claimDaily(); if (n) { Kop.laggTillSilver(n); sfx.coins(); menuSilver(); } renderSide(); };
    dc.appendChild(b); dc.classList.add('glow');
  } else {
    const m = Fr.tomorrow();
    h.querySelector('b').textContent = t('✓ Hämtad i dag', '✓ Collected today');
    const s = document.createElement('small'); s.className = 'rx'; s.textContent = t('I morgon: 🪙 {n}', 'Tomorrow: 🪙 {n}', { n: m.silver });
    dc.appendChild(s); dc.classList.remove('glow');
  }
  const sc = $('saveCard');
  sc.hidden = !save || save.sim.ch === undefined;
  if (!sc.hidden) {
    sc.innerHTML = '<div class="rk"><span class="ri">📜</span><span class="rt"><small></small><b></b></span></div>';
    sc.querySelector('small').textContent = t('Ditt äventyr', 'Your adventure');
    sc.querySelector('b').textContent = partName(Math.min(save.sim.ch, CHAPTERS.length - 1));
    const p = document.createElement('small'); p.className = 'rx'; p.textContent = t(CHAPTERS[Math.min(save.sim.ch, CHAPTERS.length - 1)].intro);
    sc.appendChild(p);
  }
  $('featDot').hidden = !(Fr.unclaimed() > 0);
}
Fr.vidNyRang(r => {
  Kop.laggTillSilver(r.silver);
  sfx.quest();
  if (G.started) toast(t('🏅 Ny rang: {rang}! +{n} 🪙', '🏅 New rank: {rang}! +{n} 🪙', { rang: t(r.name), n: r.silver }), 6000);
  else renderSide();
});

// ------------------------------------------------------------------ framsteg: rang, siffror och bedrifter
function openFeats() {
  G.panel = true; $('feats').hidden = false; sfx.uiOpen();
  renderFeats();
}
function closeFeats() { $('feats').hidden = true; G.panel = anyPanel(); renderSide(); }
$('ftClose').onclick = closeFeats;
$('btnFeats').onclick = openFeats;
function renderFeats() {
  $('ftSilver').textContent = Kop.silver();
  const r = Fr.rank(), s = Fr.stats();
  const rb = $('ftRank'); rb.innerHTML = '<span class="ri">🏅</span><div class="rt"><b></b><div class="track"><i></i></div><small></small></div>';
  rb.querySelector('b').textContent = t(r.name);
  rb.querySelector('i').style.width = Math.round(r.frac * 100) + '%';
  rb.querySelector('small').textContent = r.next ? t('{xp} / {nasta} XP till {rang}', '{xp} / {nasta} XP to {rang}', { xp: r.xp, nasta: r.next, rang: t(RANKS[r.i + 1].name) }) : t('{xp} XP – högsta rangen', '{xp} XP – the highest rank', { xp: r.xp });
  const ST = [['🌙', s.nights, tt('nätter', 'nights')], ['📅', s.best, tt('längsta', 'longest')], ['⚔️', s.kills, tt('väsen', 'creatures')], ['👑', s.bosses, tt('härskare', 'lords')],
    ['🪵', s.wood, tt('ved', 'wood')], ['🗼', s.beacons, tt('vårdkasar', 'beacons')], ['📜', s.chapters, tt('delar', 'parts')], ['🏆', s.wins, tt('vinster', 'wins')]];
  const sb = $('ftStats'); sb.innerHTML = '';
  for (const [ic, v, lbl] of ST) { const d = document.createElement('div'); d.innerHTML = '<span></span><b></b><small></small>'; d.firstChild.textContent = ic; d.querySelector('b').textContent = v || 0; d.querySelector('small').textContent = t(lbl); sb.appendChild(d); }
  const box = $('ftList'); box.innerHTML = '';
  const list = Fr.feats().sort((a, b) => (b.done && !b.claimed) - (a.done && !a.claimed) || a.claimed - b.claimed);
  for (const x of list) {
    const d = document.createElement('div'); d.className = 'feat' + (x.claimed ? ' have' : x.done ? ' ready' : '');
    d.innerHTML = '<div class="ic"></div><div class="tx"><span class="nm"></span><small></small><div class="track"><i></i></div></div>';
    d.querySelector('.ic').textContent = x.f.icon; d.querySelector('.nm').textContent = t(x.f.name); d.querySelector('small').textContent = t(x.f.desc) + ` (${x.have}/${x.f.n})`;
    d.querySelector('.track i').style.width = Math.round(x.have / x.f.n * 100) + '%';
    const b = document.createElement('button'); b.className = 'btn' + (x.done && !x.claimed ? ' gold' : '');
    b.textContent = x.claimed ? '✓' : `🪙 ${x.f.silver}`; b.disabled = !x.done || x.claimed;
    b.onclick = () => { const n = Fr.claim(x.f.id); if (n) { Kop.laggTillSilver(n); sfx.coins(); menuSilver(); } renderFeats(); };
    d.appendChild(b); box.appendChild(d);
  }
}

// ------------------------------------------------------------------ inställningar
function openSettings() {
  G.panel = true; $('settings').hidden = false; sfx.uiOpen();
  $('volMusic').value = Math.round(sfx.vol('m') * 100); $('volSfx').value = Math.round(sfx.vol('s') * 100);
  $('gfxHigh').classList.toggle('on', lsGet('low') !== '1'); $('gfxLow').classList.toggle('on', lsGet('low') === '1');
  $('setMsg').textContent = '';
  renderNotifSetting();
}
function closeSettings() { $('settings').hidden = true; G.panel = anyPanel(); }
$('btnSettings').onclick = openSettings;
$('setClose').onclick = closeSettings;
$('volMusic').oninput = () => sfx.setVol('m', $('volMusic').value / 100);
$('volSfx').oninput = () => { sfx.setVol('s', $('volSfx').value / 100); };
$('volSfx').onchange = () => sfx.chop();
const setGfx = low => { if ((lsGet('low') === '1') === low) return; lsSet('low', low ? '1' : '0'); if (G.started) { saveGame(); } location.href = location.pathname; };
$('gfxHigh').onclick = () => setGfx(false); $('gfxLow').onclick = () => setGfx(true);
$('setRestore').onclick = async () => { const r = await Kop.aterstall(); $('setMsg').textContent = r.text; };
async function renderNotifSetting() {
  const l = await Notis.lage(), b = $('setNotif');
  b.parentElement.hidden = l === null;
  b.disabled = l !== 'prompt';
  b.textContent = l === 'granted' ? t('På ✓', 'On ✓') : l === 'denied' ? t('Av – slå på i telefonens inställningar', 'Off – turn on in the phone\'s settings') : t('Slå på', 'Turn on');
}
$('setNotif').onclick = async () => { await Notis.fraga(); renderNotifSetting(); planeraNotiser(); };

// påminnelserna läggs om varje gång appen göms (js/notiser.js)
function planeraNotiser() {
  const s = G.sim ? { day: G.sim.day, ch: G.sim.ch, over: G.sim.over } : readSave()?.sim;
  const ch = s && !s.over && s.ch !== undefined ? Math.min(s.ch, CHAPTERS.length - 1) : null;
  Notis.planera({ gava: Fr.tomorrow(), natt: s && !s.over ? s.day : null, del: ch !== null ? { n: ch + 1, namn: t(CHAPTERS[ch].name) } : null });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) planeraNotiser(); });
// mjuk fråga om påminnelser efter den första natten man klarat (sedan telefonens egen fråga)
async function softAsk() {
  if (lsGet('askedNotif') || (await Notis.lage()) !== 'prompt') return;
  lsSet('askedNotif', '1');
  G.panel = true; $('softAsk').hidden = false;
}
const closeSoft = () => { $('softAsk').hidden = true; G.panel = anyPanel(); };
$('saYes').onclick = async () => { closeSoft(); await Notis.fraga(); planeraNotiser(); };
$('saNo').onclick = closeSoft;
const anyPanel = () => ['shop', 'friends', 'settings', 'feats', 'softAsk'].some(id => !$(id).hidden);

// ------------------------------------------------------------------ menyns skog i 3D
let menuS = null;
function menuScene() {
  const seed = save ? save.seed : +(Q.get('seed') || 0) || Math.floor(Math.random() * 1e9);
  G.menuSeed = seed;
  const w = makeWorld(seed);
  gfx.build(w);
  const sim = save && save.sim, lvl = sim ? sim.fire.lvl : 2;
  if (sim) { for (const id of sim.gone || []) if (id < w.objs.length) gfx.setGone(id, true); }
  const beacons = (sim ? sim.beacons : w.beacons.map(() => ({ lit: false }))).map(b => ({ lit: !!b.lit, w: 0 }));
  beacons.forEach((b, i) => b.lit && gfx.setBeacon(i, true));
  menuS = { pl: {}, cr: [], ar: [], phase: 'night', pt: 0.5, day: 1, fire: { fuel: 90, lvl, r: 8 + lvl * 1.6 }, beacons, runes: sim && sim.runes || [0, 0, 0, 0],
    wx: [WX_KINDS.indexOf('snow'), 0.45] };
  gfx.menuCam = true;
  let last = performance.now();
  const loop = () => {
    if (G.started) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    gfx.frame(dt, menuS, null, null);
    sfx.env({ fire: 0.55, dark: 1, wind: 0.2, snow: 0.45 });
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------------ start
function startHost(multi, saved) {
  const seed = saved ? saved.seed : (G.menuSeed && !save ? G.menuSeed : +(Q.get('seed') || 0) || Math.floor(Math.random() * 1e9));
  G.seed = seed;
  G.mode = multi ? 'host' : 'solo';
  G.world = makeWorld(seed);
  gfx.menuCam = false;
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
  begin(!saved);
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
    gfx.menuCam = false;
    gfx.build(G.world);
    G.myId = m.id; G.me.x = m.x; G.me.z = m.z;
    for (const id of m.gone) gfx.setGone(id, true);
    G.S = m.s;
    G.S.beacons.forEach((b, i) => gfx.setBeacon(i, b.lit));
    begin(false);
  } else if (!G.started) return;
  else if (m.t === 's') { G.S = m.s; G.lastSnap = performance.now(); }
  else if (m.t === 'e') handleEvent(m.ev);
}

function begin(fresh) {
  G.started = true;
  $('menu').hidden = true; $('hud').hidden = false;
  $('room').textContent = G.mode === 'solo' ? '' : t('Kod: {kod}', 'Code: {kod}', { kod: G.code });
  $('roomBtns').hidden = G.mode === 'solo';
  if (G.mode !== 'solo') { Van.sattRum(G.code); Van.uppdatera(); }
  if (G.pendingInvite && G.code) { const k = G.pendingInvite; G.pendingInvite = null; Van.bjud(k, G.code).then(r => r?.ok && toast(t('Inbjudan skickad!', 'Invitation sent!'))); }
  Fr.add('games');
  if (fresh) st('spel_start');
  // delen man är på, som ett kort över skärmen; i ett nytt spel sedan de första tipsen
  setTimeout(() => showChapter(G.S.ch || 0, !fresh), 700);
  if (fresh) {
    setTimeout(() => toast(t('Hugg träd och lägg veden på elden.', 'Chop trees and put the wood on the fire.'), 7000), 7500);
    setTimeout(() => toast(t('Pilarna visar vägen till vårdkasarna. Följ uppdraget uppe till vänster.', 'The arrows show the way to the beacons. Follow the quest in the top left.'), 8000), 13000);
    setTimeout(() => toast(t('När natten kommer: stanna i eldens ljus.', 'When night falls: stay in the light of the fire.'), 7000), 20000);
  }
  G.lastTick = G.lastSnap = performance.now();
  requestAnimationFrame(loop);
  if (G.sim) setInterval(saveGame, 10000);
  const wake = async () => { try { G.wake = await navigator.wakeLock.request('screen'); } catch (e) { /* stöds inte */ } };
  wake();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { saveGame(); if (G.mode === 'solo' && !G.S.over) openPause(); }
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

// ------------------------------------------------------------------ pausen
function openPause() {
  if (!G.started || G.S.over) return;
  G.paused = true; $('pause').hidden = false; closeCraft();
  $('pauseNote').textContent = G.mode === 'solo' ? t('Spelet står still medan du pausar.', 'The game stands still while you pause.') : t('Spelet fortsätter för de andra medan du pausar.', 'The game goes on for the others while you pause.');
  const box = $('pauseQuest'); box.innerHTML = '';
  if (G.S.q) {
    const h = document.createElement('b'); h.textContent = partName(G.S.ch); box.appendChild(h);
    const p = document.createElement('p'); p.textContent = t(CHAPTERS[G.S.ch].intro); box.appendChild(p);
    for (const [id, have, need] of G.S.q) box.appendChild(goalLine(id, have, need));
  }
  $('pauseMenu').textContent = G.sim ? t('Spara och gå till menyn', 'Save and go to the menu') : t('Lämna rummet', 'Leave the room');
}
function closePause() { G.paused = false; $('pause').hidden = true; G.lastTick = performance.now(); }
$('btnPause').onclick = openPause;
$('pauseResume').onclick = closePause;
$('pauseSettings').onclick = openSettings;
$('pauseMenu').onclick = () => { saveGame(); G.payClosed = true; location.href = location.pathname; };

// ------------------------------------------------------------------ händelser från spelreglerna
function handleEvent(ev) {
  const mine = ev.pid === G.myId;
  switch (ev.e) {
    case 'msg': toast(evText(ev)); break;
    case 'gain': floater(evText(ev)); sfx.pick(); break;
    case 'silver': Kop.laggTillSilver(ev.n); floater(`+${ev.n} 🪙`); if (ev.why !== 'dawn') sfx.coins(); break;
    case 'kit': Kop.anvandKit(ev.used || []); toast(t('Din packning är med: {saker}', 'Your pack is here: {saker}', { saker: (ev.used || []).map(id => SHOP.find(s => s.id === id)?.icon || '').join(' ') })); break;
    case 'paywall': showPay(ev.on); if (ev.on) st('betalvagg'); break;
    case 'hit': gfx.shake(ev.id); near(G.world.objs[ev.id], 30) && (G.world.objs[ev.id].kind === 'scrap' ? sfx.clank() : sfx.chop()); break;
    case 'gone': { const o = G.world.objs[ev.id]; gfx.setGone(ev.id, true); if (o.kind === 'tree' && near(o, 30)) sfx.fall(); break; }
    case 'back': gfx.setGone(ev.id, false); break;
    case 'feed': sfx.feed(); if (mine && !ev.soul) Fr.add('wood', ev.n); break;
    case 'lvl': sfx.lvl(); gfx.fireBurst(); if (ev.lvl === 2 && Fr.stat('games') <= 1) st('intro_klar'); break;
    case 'treasure': sfx.chest(); if (mine) { Fr.add('treasures'); renderCraft(); } break;
    case 'boss': toast(t('⚠️ {namn} har sett dig!', '⚠️ {namn} has seen you!', { namn: t(GUARD[ev.type]?.name || '') })); sfx.roar(); break;
    case 'raid': sfx.horn(); break;
    case 'shoot': gfx.creatureAttack(ev.id); sfx.twang(); break;
    case 'growl': sfx.roar(); break;
    case 'cpuff': gfx.puff(ev.x, ev.z, true); sfx.poof(); break;
    case 'finale': sfx.horn(); sfx.night(); break;
    case 'beacon': if (ev.lit) { gfx.setBeacon(ev.i, true); sfx.beacon(); Fr.add('beacons'); } break;
    case 'phase': document.body.classList.toggle('night', ev.phase === 'night'); ev.phase === 'night' ? sfx.night() : sfx.day(); break;
    case 'hurt': if (mine) { sfx.hurt(); const v = $('vignette'); v.classList.add('hurt'); setTimeout(() => v.classList.remove('hurt'), 120); } break;
    case 'down': if (mine) { closeCraft(); sfx.down(); } break;
    case 'up': if (mine) { G.me.x = 2.4; G.me.z = 2.4; } break;
    case 'eat': if (mine) sfx.eat(); break;
    case 'craft': if (mine) { sfx.build(); renderCraft(); } break;
    case 'catk': { gfx.creatureAttack(ev.id); const c = G.S.cr.find(x => x[0] === ev.id); sfx.growl(c && CR_TYPES[c[1]]); break; }
    case 'chit': gfx.creatureHit(ev.id); sfx.hit(); break;
    case 'cdie':
      gfx.puff(ev.x, ev.z, ev.big); sfx.poof(); if (ev.big) sfx.lvl();
      if (ev.by === G.myId) { Fr.add('kills'); G.gameKills++; if (ev.big && ev.type !== 'morkret') Fr.add('bosses'); }
      break;
    case 'rae': {
      const c = G.S.cr.find(x => x[0] === ev.id);
      if (!c) break;
      const dx = c[2] - G.me.x, d = Math.hypot(dx, c[3] - G.me.z), pan = dx / 15;
      if (ev.k === 'stare') sfx.raeStare(pan, d); else if (ev.k === 'run') sfx.raeRun(pan, d); else sfx.raeShy(pan, d);
      break;
    }
    // 0.7.0
    case 'chapter': Fr.max('chapters', ev.ch); Fr.add('chTotal'); showChapter(ev.ch); if (ev.done === 0) st('del1_klar'); break;
    case 'rune': gfx.setRune(ev.i, true); sfx.quest(); Fr.add('runes'); break;
    case 'rite': if (ev.on) sfx.horn(); break;
    case 'lord': sfx.roar(); setTimeout(() => sfx.horn(), 900); break;
    case 'lordDown': sfx.quest(); Fr.add('lord'); break;
    case 'bolt': {
      gfx.bolt(ev.x, ev.z);
      const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
      sfx.thunder(Math.hypot(ev.x - G.me.x, ev.z - G.me.z));
      break;
    }
    case 'dawn': {
      const basta = Fr.stat('best');                              // statistiken: första natten och natt 3 första gången
      Fr.add('nights'); Fr.max('best', ev.night); if (ev.n > 1) Fr.add('together');
      if (Fr.stat('nights') === 1) st('forsta_vinst');
      if (basta < 3 && ev.night >= 3) st('natt3_klar');
      showDawn(ev);
      if (Fr.stat('nights') >= 1) setTimeout(softAsk, 6500);
      break;
    }
    case 'over':
      if (G.sim) try { localStorage.removeItem(LS + 'save'); } catch (e) { /* ok */ }
      if (ev.won) { Fr.add('wins'); sfx.chapter(); endScreen(t('Ni klarade den sista natten!', 'You survived the last night!'), t('Natt {n} är över och mörkret har dragit sig undan. Lägerelden brinner vidare.', 'Night {n} is over and the darkness has withdrawn. The campfire burns on.', { n: G.S.day })); }
      else { sfx.lose(); endScreen(t('Elden slocknade', 'The fire went out'), t('Mörkret tog lägret natt {n}. Försök igen – håll elden vid liv och stanna i ljuset.', 'The darkness took the camp on night {n}. Try again – keep the fire alive and stay in the light.', { n: G.S.day })); }
      break;
  }
}
const near = (o, d) => Math.hypot(o.x - G.me.x, o.z - G.me.z) < d;
function send(a) { if (G.mode === 'client') G.net.toHost({ t: 'a', a }); else G.sim.action(G.myId, a); }

// kapitelkortet: «DEL 2 · Gravhögarnas skatter» och inledningen, en stund mitt på skärmen
function showChapter(ch, quiet) {
  const c = CHAPTERS[ch]; if (!c) return;
  $('ccPart').textContent = t('Del {n} av {m}', 'Part {n} of {m}', { n: ch + 1, m: CHAPTERS.length });
  $('ccName').textContent = t(c.name); $('ccIntro').textContent = t(c.intro);
  const el = $('chapterCard'); el.hidden = false; el.classList.remove('out'); void el.offsetWidth; el.classList.add('in');
  if (!quiet) sfx.chapter();
  document.body.classList.add('kort');
  clearTimeout(G.ccT); G.ccT = setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.hidden = true; el.classList.remove('in', 'out'); if ($('dawnCard').hidden) document.body.classList.remove('kort'); }, 900); }, quiet ? 4200 : 7000);
  G.qKey = null;
}
// gryningen: natten som gick
function showDawn(ev) {
  $('dcTitle').textContent = t('☀️ Natt {n} överlevd', '☀️ Night {n} survived', { n: ev.night });
  const box = $('dcStats'); box.innerHTML = '';
  for (const [ic, v, lbl] of [['⚔️', ev.kills, tt('väsen fällda', 'creatures defeated')], ['🪵', ev.wood, tt('ved på elden', 'wood on the fire')], ['🪙', '+' + ev.silver, tt('silver', 'silver')]]) {
    const d = document.createElement('div'); d.innerHTML = '<span></span><b></b><small></small>'; d.firstChild.textContent = ic; d.querySelector('b').textContent = v; d.querySelector('small').textContent = t(lbl); box.appendChild(d);
  }
  const el = $('dawnCard'); el.hidden = false; el.classList.remove('out'); void el.offsetWidth; el.classList.add('in');
  document.body.classList.add('kort');
  clearTimeout(G.dcT); G.dcT = setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.hidden = true; el.classList.remove('in', 'out'); if ($('chapterCard').hidden) document.body.classList.remove('kort'); }, 800); }, 5200);
}

// ------------------------------------------------------------------ spelslingan
function loop() { tick(true); requestAnimationFrame(loop); }

function tick(draw) {
  const now = performance.now();
  let dt = Math.min(0.1, (now - G.lastTick) / 1000);
  if (!draw) dt = Math.min(1, (now - G.lastTick) / 1000);
  G.lastTick = now;
  const frozenSolo = G.paused && G.mode === 'solo';
  const S0 = G.S, my = S0.pl[G.myId];
  if (draw && my && !frozenSolo) control(dt, my);
  if (G.sim) {
    G.sim.setPos(G.myId, G.me);
    if (!frozenSolo) { let left = dt; while (left > 0) { const h = Math.min(0.05, left); G.sim.step(h); left -= h; } }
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
  if (draw) { gfx.frame(frozenSolo ? 0 : dt, S, G.myId, G.target); hud(S, me); }
}

function control(dt, my) {
  const me = G.me, frozen = my.down || G.S.over || G.craftOpen || G.panel || G.S.pay || G.paused;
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
      G.useCd = 0.46; me.sw++; gfx.swing(G.myId); sfx.swing();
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
const CR_REACH = { skugga: [2.6, 1.0], troll: [3.4, 1.7], rae: [3.2, 1.25], vatte: [2.4, 0.8], rovare: [2.6, 1.0], bagskytt: [2.7, 1.0], morkret: [5.2, 2.6] };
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
    // Del 3: runstenen (sim.js kontrollerar natten, vårdkasen och offret)
    if (f.type === 'runestone' && S.runes && !S.runes[f.rune] && S.ch >= 2) {
      const R = RUNES[f.rune], ready = S.beacons[f.rune].lit && S.phase === 'night' && my.scrap >= RITE.SCRAP && !S.rite;
      const lbl = S.rite && S.rite[0] === f.rune ? t('Stå kvar – runstenen vaknar …', 'Stay close – the rune stone is waking …')
        : ready ? t('Väck runstenen {rune} (offra {n} ⚙️)', 'Wake the rune stone {rune} (offer {n} ⚙️)', { rune: R.rune, n: RITE.SCRAP })
        : S.phase !== 'night' ? t('Runstenen {rune} vaknar bara på natten', 'The rune stone {rune} only wakes at night', { rune: R.rune })
        : t('Runstenen vill ha {n} ⚙️ skrot', 'The rune stone wants {n} ⚙️ scrap', { n: RITE.SCRAP });
      consider(f.x, f.z, RITE.R + 0.6, -1, () => ({ t: 'rune', i: f.rune, act: true, label: lbl, icon: R.rune, mr: 1.3 }));
    }
  }
  return best;
}

// ------------------------------------------------------------------ mätare och meddelanden
const el = {};
for (const id of ['hpBar', 'huBar', 'dayLbl', 'clockBar', 'fireLvl', 'fuelBar', 'fireNext', 'wood', 'food', 'scrap', 'lit', 'hint', 'btnUse', 'btnEat', 'fire', 'arrows', 'downMsg', 'vignette', 'room', 'dread', 'boss', 'bossName', 'bossBar', 'souls', 'silverNum',
  'quest', 'qTitle', 'qGoals', 'wxIcon', 'ritual', 'ritualLbl', 'ritualBar']) el[id] = $(id);
let lastHint = '', arrowEls = [];
const toastsEl = $('toasts');
let hintTopPx = 0;
const hintTop = () => hintTopPx || (hintTopPx = parseFloat(getComputedStyle(el.hint).top) || 150);
addEventListener('resize', () => { hintTopPx = 0; el.hint.style.top = ''; });
function goalLine(id, have, need) {
  const d = document.createElement('div'); d.className = 'g' + (have >= need ? ' done' : '');
  d.textContent = `${have >= need ? '✓' : '○'} ${t(GOAL[id])}${need > 1 ? ` ${Math.min(have, need)}/${need}` : ''}`;
  return d;
}
el.quest.onclick = () => el.quest.classList.toggle('min');
el.quest.style.pointerEvents = 'auto';

function hud(S, me) {
  if (!me) return;
  el.hpBar.style.width = me.hp + '%'; el.huBar.style.width = me.hu + '%';
  el.dayLbl.textContent = S.finale && S.phase === 'night' ? t('🔥 Sista natten', '🔥 The last night')
    : S.phase === 'night' ? t('🌙 Natt {n}/{m}', '🌙 Night {n}/{m}', { n: S.day, m: C.LAST_NIGHT }) : t('☀️ Dag {n}', '☀️ Day {n}', { n: S.day });
  G.fireFix = G.fireFix || G.world.fixtures.find(f => f.type === 'campfire');
  G.fireFix.r = C.FIRE_R[S.fire.lvl - 1];
  // närmaste boss som slåss: namn och liv
  let boss = null, bd = 28;
  for (const c of S.cr) if (c[7]) { const d = Math.hypot(c[2] - me.x, c[3] - me.z); if (d < bd || CR_TYPES[c[1]] === 'morkret') { bd = Math.min(bd, d); boss = c; } }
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
  // vädret: en liten symbol vid klockan
  const wk = S.wx ? WX_KINDS[S.wx[0]] : 'clear';
  el.wxIcon.textContent = S.wx && S.wx[1] > 0.3 ? WEATHER[wk].icon : '';
  el.wxIcon.title = t(WEATHER[wk].name);
  // huvuduppdraget
  if (S.q) {
    const key = JSON.stringify([S.ch, S.q, S.runes && S.ch === 2 && S.phase]);
    if (key !== G.qKey) {
      G.qKey = key;
      el.qTitle.textContent = partName(S.ch);
      el.qGoals.innerHTML = '';
      for (const [id, have, need] of S.q) el.qGoals.appendChild(goalLine(id, have, need));
      if (CHAPTERS[S.ch].id === 'runor') { const s = document.createElement('small'); s.textContent = t('Ta med {n} ⚙️ skrot och kom på natten.', 'Bring {n} ⚙️ scrap and come at night.', { n: RITE.SCRAP }); el.qGoals.appendChild(s); }
      if (CHAPTERS[S.ch].id === 'morkret' && S.phase !== 'night') { const s = document.createElement('small'); s.textContent = t('Han kommer när natten faller.', 'He comes when night falls.'); el.qGoals.appendChild(s); }
    }
  }
  // ritualen vid runstenen
  el.ritual.hidden = !S.rite;
  if (S.rite) {
    el.ritualBar.style.width = Math.round(S.rite[1] * 100) + '%';
    const st = G.world.runes[S.rite[0]], far = S.rite[2] === G.myId && Math.hypot(st.x - me.x, st.z - me.z) > RITE.R;
    el.ritualLbl.textContent = far ? t('Gå tillbaka till stenen!', 'Go back to the stone!') : t('{rune} Runstenen vaknar … håll ut!', '{rune} The rune stone is waking … hold out!', { rune: RUNES[S.rite[0]].rune });
    el.ritual.classList.toggle('far', far);
  }
  const tg = G.target, text = tg ? tg.label : '';
  if (text !== lastHint) {
    lastHint = text;
    el.hint.innerHTML = '';
    if (tg && tg.act) { const k = document.createElement('kbd'); k.textContent = t('mellanslag', 'space'); el.hint.appendChild(k); }
    el.hint.appendChild(document.createTextNode(text));
    el.hint.classList.toggle('on', !!text);
    el.btnUse.textContent = tg && tg.act ? tg.icon : '✋';
  }
  // på pekskärm står tipset uppe: flytta ner det under toasterna så de aldrig ligger på varandra
  if (text && input.touch) {
    const tb = toastsEl.childElementCount ? Math.round(toastsEl.getBoundingClientRect().bottom + 8) : 0;
    const top = tb > hintTop() ? tb + 'px' : '';
    if (el.hint.style.top !== top) el.hint.style.top = top;
  }
  el.btnEat.innerHTML = `🍓<b>${me.food}</b>`;
  el.vignette.classList.toggle('cold', !!me.down);
  el.downMsg.hidden = !me.down;
  const lost = G.mode === 'client' && !S.over && (G.rejoining || performance.now() - G.lastSnap > 3500);
  $('wait').hidden = !lost;
  if (lost) $('wait').textContent = G.rejoining ? t('Tappade kontakten med värden. Försöker igen …', 'Lost contact with the host. Trying again …') : t('Väntar på värden …', 'Waiting for the host …');
  if (me.down) el.downMsg.textContent = S.fire.fuel > 0 ? t('Du föll i mörkret. Elden väcker dig om {n} …', 'You fell in the dark. The fire wakes you in {n} …', { n: Math.max(0, me.downT) }) : t('Du föll i mörkret, och elden är släckt. Någon måste tända den.', 'You fell in the dark, and the fire is out. Someone must light it.');
  if (!!S.pay !== !$('pay').hidden && !G.payClosed) showPay(!!S.pay);    // gästen som kommer in medan rutan står uppe

  // pilar mot elden, de otända vårdkasarna och det uppdraget pekar på
  const pts = [];
  const dF = Math.hypot(me.x, me.z);
  if (dF > 16) pts.push({ x: 0, z: 0, d: dF, icon: '🔥', cls: '' });
  G.world.beacons.forEach((b, i) => { if (!S.beacons[i].lit) { const d = Math.hypot(b.x - me.x, b.z - me.z); if (d > 14) pts.push({ x: b.x, z: b.z, d, icon: '🗼', cls: ' b' }); } });
  const qid = S.q && CHAPTERS[S.ch] && CHAPTERS[S.ch].id, qpt = (x, z, icon) => { const d = Math.hypot(x - me.x, z - me.z); if (d > 12) pts.push({ x, z, d, icon, cls: ' q' }); };
  if (qid === 'skatter') for (const a of G.world.areas) { if (!G.world.objs[a.chestId].gone) qpt(a.chest.x, a.chest.z, '👑'); }
  if (qid === 'runor') G.world.runes.forEach((r, i) => { if (!S.runes[i]) qpt(r.x, r.z, RUNES[i].rune); });
  if (qid === 'harskare' && S.bz) G.world.areas.forEach((a, i) => { if (S.bz[i]) qpt(a.lair.x, a.lair.z, '💀'); });
  let rv = null;                                  // rövare på väg: pil mot den närmaste
  for (const c of S.cr) if (c[1] === 4 || c[1] === 5 || c[1] === 10) { const d = Math.hypot(c[2] - me.x, c[3] - me.z); if (!rv || d < rv.d) rv = { x: c[2], z: c[3], d, lord: c[1] === 10 }; }
  if (rv && rv.d > 14) pts.push({ ...rv, icon: rv.lord ? '🌑' : '⚔️', cls: ' r' });
  while (arrowEls.length < pts.length) { const a = document.createElement('div'); el.arrows.appendChild(a); arrowEls.push(a); }
  const rx = innerWidth * 0.36, ry = Math.max(60, innerHeight / 2 - 120), placed = [];
  arrowEls.forEach((a, i) => {
    const p = pts[i];
    if (!p) { a.style.display = 'none'; return; }
    // pilar åt nästan samma håll vrids isär längs ellipsen, annars hamnar avstånden på varandra
    let ang = Math.atan2(p.z - me.z, p.x - me.x), sx, sy;
    for (let k = 0; k < 8; k++) {
      sx = innerWidth / 2 + Math.cos(ang) * rx; sy = innerHeight / 2 + 20 + Math.sin(ang) * ry;
      if (!placed.some(q => Math.abs(q[0] - sx) < 44 && Math.abs(q[1] - sy) < 40)) break;
      ang += 0.14;
    }
    placed.push([sx, sy]);
    a.style.display = ''; a.className = 'arrow' + p.cls;
    a.style.transform = `translate(${sx - 16}px, ${sy - 16}px)`;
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
  // ljudet runt spelaren: elden (lägerelden och tända vårdkasar), skogen dag och natt, vädret, stegen
  let fire = S.fire.fuel > 0 ? Math.max(0, 1 - Math.hypot(me.x, me.z) / (22 + S.fire.lvl * 3)) * (0.6 + S.fire.lvl * 0.08) : 0;
  G.world.beacons.forEach((b, i) => { if (S.beacons[i].lit) fire = Math.max(fire, 0.7 * Math.max(0, 1 - Math.hypot(b.x - me.x, b.z - me.z) / 22)); });
  const W = gfx.wxNow || {};
  sfx.env({ fire, dark: gfx.dark || 0, wind: W.wind || 0, rain: Math.min(1, W.rain || 0), storm: W.storm || 0, snow: W.snow || 0, moving: !!(me.mv && !me.down && !G.paused) });
  music(S, me);
}

// musiken följer läget: dag, natt, strid (boss, rövare eller Mörkrets herre nära) och den sista natten.
// Ett byte väntar tills läget hållit i sig en stund, så att musiken inte hoppar fram och tillbaka.
function music(S, me) {
  let want;
  if (S.over) want = null;
  else if (S.finale && S.phase === 'night') want = 'sista';
  else {
    let fight = false;
    for (const c of S.cr) {
      const kind = CR_TYPES[c[1]], d = Math.hypot(c[2] - me.x, c[3] - me.z);
      if (kind === 'morkret' || (c[7] && d < 26) || ((kind === 'rovare' || kind === 'bagskytt') && d < 22) || (S.rite && d < 20)) { fight = true; break; }
    }
    want = fight ? 'strid' : S.phase === 'night' ? 'natt' : 'dag';
  }
  const now = performance.now();
  if (want !== G.musWant) { G.musWant = want; G.musAt = now; }
  if (want !== G.musNow && now - G.musAt > (want === 'strid' || G.musNow === undefined ? 600 : 4000)) { G.musNow = want; sfx.music(want); }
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
  closeCraft(); closePause();
  $('endTitle').textContent = title; $('endText').textContent = text; $('end').hidden = false;
  const box = $('endStats'); box.innerHTML = '';
  const S = G.S || {};
  for (const [ic, v, lbl] of [['🌙', Math.max(0, (S.day || 1) - 1), tt('nätter', 'nights')], ['⚔️', G.gameKills, tt('väsen', 'creatures')], ['📜', (S.ch || 0) + 1, tt('del', 'part')]]) {
    const d = document.createElement('div'); d.innerHTML = '<span></span><b></b><small></small>'; d.firstChild.textContent = ic; d.querySelector('b').textContent = v; d.querySelector('small').textContent = t(lbl); box.appendChild(d);
  }
}

// ------------------------------------------------------------------ arbetsbänken
function openCraft() { G.craftOpen = true; $('craft').hidden = false; renderCraft(); sfx.uiOpen(); }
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
  // runornas välsignelser (Del 3)
  if (G.S.runes) RUNES.forEach((r, i) => {
    if (!G.S.runes[i]) return;
    const d = document.createElement('div'); d.className = 'craft rune';
    d.innerHTML = '<div class="ic"></div><div class="tx"><span class="nm"></span><small></small></div>';
    d.querySelector('.ic').textContent = r.rune; d.querySelector('.nm').textContent = t(r.name); d.querySelector('small').textContent = t(r.desc);
    box.appendChild(d);
  });
}
addEventListener('keydown', e => {
  if (e.code !== 'Escape') return;
  if (!$('settings').hidden) return closeSettings();
  if (!$('feats').hidden) return closeFeats();
  if (!$('shop').hidden) return closeShop();
  if (!$('friends').hidden) return closeFriends();
  if (G.craftOpen) return closeCraft();
  if (G.started) { if (G.paused) closePause(); else openPause(); }
  else showScr('scrHome');
});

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
function openShop(msg = '') { G.panel = true; $('shop').hidden = false; $('shopMsg').textContent = msg; renderShop(); Kop.hamtaPriser().then(renderShop); sfx.uiOpen(); }
function closeShop() { $('shop').hidden = true; G.panel = anyPanel(); }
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
      if (r.ok) { sfx.init(); sfx.coins(); }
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
  G.panel = true; $('friends').hidden = false; $('frMsg').textContent = ''; sfx.uiOpen();
  renderFriends(Van.lage());
  if (!Van.finnsServer()) { $('frMsg').textContent = t('Vänner finns i appen.', 'Friends are in the app.'); return; }
  Van.jag().then(e => { $('frMyCode').textContent = e ? Van.visaKod(e.vid) : '–'; if (!e) $('frMsg').textContent = t('Ingen kontakt med servern. Finns det internet?', 'No contact with the server. Is there an internet connection?'); Van.uppdatera(); });
  Van.notisLage().then(l => { $('frNotif').hidden = l !== 'prompt' && l !== 'prompt-with-rationale'; });
}
function closeFriends() { $('friends').hidden = true; G.panel = anyPanel(); }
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
sfx.music('meny');
planeraNotiser();
gfx.load(p => { $('loadBar').style.width = (p * 100) + '%'; }).then(() => {
  $('loading').hidden = true; $('menuMain').hidden = false; $('menuSide').hidden = false;
  renderSide();
  if (Q.get('auto') === 'solo') return startHost(false, null);
  menuScene();
  const j = G.joinAfterLoad || (Q.get('join') || '').toUpperCase();
  if (/^[A-Z]{4}$/.test(j)) { $('code').value = j; joinRoom(j); }
}).catch(e => { $('loadTxt').textContent = t('Kunde inte ladda spelet: {fel}', 'Could not load the game: {fel}', { fel: e.message }); });
