// LAST FIRE — ljudet. Effekter, ambiens och musik är gjorda med våra lokala AI-modeller (tools/ljud/: Stable Audio Open
// för effekter och ambiens, ACE-Step för musiken) och ligger i audio/*.m4a. Varje ljud har en reserv gjord direkt i
// webbläsaren (syntes), så att spelet låter även innan filerna hunnit laddas. Råets ljud kommer från rätt håll (place).
//
//   sfx.boot()          skapar ljudet och börjar ladda filerna (vid start, innan någon tryckt – det är tyst tills dess)
//   sfx.init()          vid ett tryck: sätter igång ljudet (iOS kräver en gest)
//   sfx.music(namn)     'meny' | 'dag' | 'natt' | 'strid' | 'sista' | null – tonar över (3 s) och slingar
//   sfx.env({...})      varje bild: elden, mörkret, vädret och om man går
//   sfx.setVol('m'|'s', 0..1), sfx.vol('m'|'s')   musik och effekter (sparas i telefonen)
const LS = 'eldvakt_vol_';
const lsGet = k => { try { return localStorage.getItem(LS + k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(LS + k, v); } catch (e) { /* ok */ } };
const VOL = { m: lsGet('m') !== null ? +lsGet('m') : 0.6, s: lsGet('s') !== null ? +lsGet('s') : 0.9 };

// filerna i audio/ (tools/ljud/valj.py skriver dem). Ett namn med flera varianter: namn_1, namn_2 …
export const FILES = {
  sfx: ['chop_1', 'chop_2', 'tree_fall', 'rustle_1', 'rustle_2', 'clank_1', 'clank_2', 'eat', 'feed', 'fire_up', 'beacon', 'swing_1', 'swing_2',
    'hit_1', 'hit_2', 'hurt_1', 'hurt_2', 'down', 'poof_1', 'poof_2', 'growl_1', 'growl_2', 'goblin', 'roar', 'horn', 'twang', 'chest', 'craft', 'coins',
    'scream', 'wolf', 'thunder_1', 'thunder_2', 'thunder_3', 'thunder_4', 'ui_click', 'ui_open',
    'sting_night', 'sting_dawn', 'sting_quest', 'sting_chapter', 'sting_lose',
    // 0.7.1: skogen runt spelaren och Rået
    // riktiga inspelningar (tools/ljud/kalla.py, BigSoundBank CC0): rödhake, koltrast, gärdsmyg, kråka, uggla, kvistar
    ...[1, 2, 3, 4, 5, 6, 7].map(i => 'bird_' + i), ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => 'bird2_' + i), 'bird3_1', 'bird3_2', 'bird3_3',
    'crow_1', 'crow_2', 'owl_1', 'owl_2', 'owl_3', 'twig_1', 'twig_2', 'leaves_1', 'leaves_2',
    'rae_moan_1', 'rae_moan_2', 'rae_breath', 'rae_growl_1', 'rae_growl_2', 'rae_knock', 'rae_snap_1', 'rae_snap_2', 'rae_shriek_1', 'rae_shriek_2',
    'rae_hit', 'rae_drone'],
  loop: ['amb_fire', 'amb_day', 'amb_night', 'amb_wind', 'amb_rain', 'amb_storm', 'steps'],
  music: ['meny', 'dag', 'natt', 'strid', 'sista'],
};

let ctx = null, master = null, busS = null, busM = null, busA = null, noiseBuf = null;
const buf = {};            // namn → [AudioBuffer, …] (varianterna)
const layers = {};         // ambiensens slingor: namn → { src, g }
let loading = null;

function boot() {
  if (ctx) return loading;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return Promise.resolve();
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  busS = ctx.createGain(); busS.gain.value = VOL.s; busS.connect(master);
  busA = ctx.createGain(); busA.gain.value = VOL.s; busA.connect(master);
  busM = ctx.createGain(); busM.gain.value = VOL.m; busM.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  synthFire();
  const one = async (name, dir) => {
    try {
      const r = await fetch(`audio/${dir}/${name}.m4a`);
      if (!r.ok) return;
      const ab = await r.arrayBuffer();
      const b = await new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no));
      const base = name.replace(/_\d+$/, '');
      (buf[base] = buf[base] || []).push(b);
    } catch (e) { /* filen saknas eller går inte att avkoda: syntesen tar över */ }
  };
  // effekterna först (de hörs direkt), sedan ambiensen och sist musiken
  loading = Promise.all(FILES.sfx.map(n => one(n, 'sfx')))
    .then(() => Promise.all(FILES.loop.map(n => one(n, 'loop'))))
    .then(() => { startLayers(); return Promise.all(FILES.music.map(n => one(n, 'music'))); })
    .then(() => { if (wantMusic !== undefined) { const w = wantMusic; wantMusic = undefined; curMusic = null; music(w); } });
  // iOS stänger ljudet när appen göms: sätt igång det igen vid nästa tryck
  addEventListener('pointerdown', () => { if (ctx && ctx.state !== 'running' && !document.hidden) ctx.resume(); }, true);
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });
  return loading;
}
function init() {
  if (!ctx) boot();
  if (ctx && ctx.state !== 'running') ctx.resume();
}

// ---------------------------------------------------------------- spela en fil
function play(name, o = {}) {
  const l = buf[name];
  if (!ctx || !l || !l.length) return false;
  const b = l[Math.floor(Math.random() * l.length)];
  const t = ctx.currentTime + (o.delay || 0);
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = b; s.playbackRate.value = o.rate || 1 + (Math.random() - 0.5) * (o.vary ?? 0.1);
  g.gain.value = o.vol ?? 1;
  let out = o.out || busS;
  if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); p.connect(out); out = p; }
  if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.connect(out); out = f; }   // långt bort = dovare
  s.connect(g).connect(out); s.start(t);
  return s;
}
const has = name => !!(buf[name] && buf[name].length);
const duck = (k = 0.45, sec = 3) => { if (!busM) return; const t = ctx.currentTime; busM.gain.cancelScheduledValues(t); busM.gain.setTargetAtTime(VOL.m * k, t, 0.15); busM.gain.setTargetAtTime(VOL.m, t + sec, 0.8); };

// ---------------------------------------------------------------- syntes (reserv, och Råets ljud från rätt håll)
function tone(freq, dur, type = 'sine', vol = 0.25, slide = 0, delay = 0, out = busS) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, freq, vol = 0.3, type = 'lowpass', delay = 0, out = busS, attack = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  if (attack) { g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); }
  else g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  n.connect(f).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + dur + 0.02);
}
// eldens sprak och nattens dova ton som reserv tills slingorna finns
let synth = null;
function synthFire() {
  const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
  const g = ctx.createGain(); g.gain.value = 0;
  n.connect(f).connect(g).connect(busA); n.start();
  synth = { fire: g };
}
function startLayers() {
  for (const name of FILES.loop) {
    const l = buf[name];
    if (!l || layers[name]) continue;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = l[0]; s.loop = true; g.gain.value = 0;
    s.connect(g).connect(busA); s.start(0, Math.random() * l[0].duration);
    layers[name] = { s, g };
  }
  if (layers.amb_fire && synth) { synth.fire.gain.value = 0; synth = null; }
}

// Råets ljud: genom ett lågpassfilter (långt bort = dovt) och en panorering (vänster/höger)
function place(pan, d, hear) {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + 5000 * Math.pow(Math.max(0, 1 - d / hear), 2);
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); f.connect(p); p.connect(busS); }
  else f.connect(busS);
  setTimeout(() => f.disconnect(), 6000);
  return f;
}
function loudness(d, hear) { const k = Math.max(0, 1 - d / hear); return 0.05 + 0.95 * k * k; }
function moan(out, vol, pitch = 1) {
  const t = ctx.currentTime, dur = 2.6;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.5); g.gain.setValueAtTime(vol, t + 1.5); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 1.4;
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.5; lg.gain.value = 5;
  lfo.connect(lg);
  for (const f0 of [150, 157]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 0.85 * pitch, t); o.frequency.linearRampToValueAtTime(f0 * 1.05 * pitch, t + 0.6);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.58 * pitch, t + dur);
    lg.connect(o.frequency); o.connect(bp); o.start(t); o.stop(t + dur + 0.05);
  }
  lfo.start(t); lfo.stop(t + dur + 0.05);
  bp.connect(g).connect(out);
  noise(dur * 0.8, 700, vol * 0.35, 'bandpass', 0.2, out, 0.5);
}
const raeState = new Map();
// 0.7.1: Rået ska skrämmas. Hjärtat slår när det stirrar eller rusar (fortare ju närmare), en mörk ton sväller under,
// musiken och skogen tystnar.
let raeNear = false, heartT = 0, drone = null, lastRae = 0;
function heart(v) {
  tone(54, 0.17, 'sine', 0.6 * v, -12, 0, busA); noise(0.05, 160, 0.22 * v, 'lowpass', 0, busA);
  tone(49, 0.2, 'sine', 0.45 * v, -12, 0.21, busA);
}
function droneOn() {
  if (drone || !has('rae_drone')) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
  s.buffer = buf.rae_drone[0]; s.loop = true;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 1.6);
  s.connect(g).connect(busA); s.start(t);
  drone = { s, g };
}
function droneOff() {
  if (!drone) return;
  const t = ctx.currentTime;
  drone.g.gain.cancelScheduledValues(t); drone.g.gain.setTargetAtTime(0, t, 0.9); drone.s.stop(t + 5);
  drone = null;
}

// ---------------------------------------------------------------- musiken: övertoning och slinga
let curMusic = null, wantMusic, musicGen = 0;
function music(name) {
  if (!ctx) { wantMusic = name; return; }
  wantMusic = undefined;
  if (curMusic && curMusic.name === name) return;
  const old = curMusic, t = ctx.currentTime;
  if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, 0.9); old.s.stop(t + 4); clearTimeout(old.next); }
  curMusic = null;
  if (!name) return;
  if (!buf[name]) { wantMusic = name; return; }     // laddas fortfarande: spelas när den är klar
  const gen = ++musicGen;
  const start = (fade) => {
    if (gen !== musicGen) return;
    const b = buf[name][0], s = ctx.createBufferSource(), g = ctx.createGain(), t0 = ctx.currentTime;
    s.buffer = b; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(1, t0 + fade);
    s.connect(g).connect(busM); s.start(t0);
    const prev = curMusic;
    if (prev) { prev.g.gain.setTargetAtTime(0, t0, 1.2); prev.s.stop(t0 + 6); }
    curMusic = { name, s, g, next: setTimeout(() => start(4), Math.max(5, b.duration - 5) * 1000) };
  };
  start(3);
}

// ---------------------------------------------------------------- miljön, varje bild
// Skogen runt spelaren (0.7.1): en tyst bädd (fåglar/syrsor) och enstaka ljud som spelas slumpvis runt en, åt olika
// håll och på olika avstånd (långt bort = svagare och dovare). Ju längre från elden, desto mer skog hörs.
// [namn, vikt, styrka]. Namnen är basnamn (bird → bird_1/bird_2). Saknas en fil hoppas den över.
const SKOG_DAG = [['bird', 3, 0.5], ['bird2', 3, 0.5], ['bird3', 1.2, 0.4], ['crow', 1, 0.35],
  ['twig', 1.3, 0.45], ['leaves', 1.2, 0.45]];
const SKOG_NATT = [['twig', 2.2, 0.5], ['leaves', 1.2, 0.4], ['owl', 1.6, 0.4], ['wolf', 0.6, 0.3]];
let forestT = 2, lastEnv = 0, lastPick = '';
function forest(dt, o, away, wet) {
  if ((forestT -= dt) > 0) return;
  const night = o.dark > 0.55;
  // tätare ute i skogen än vid elden; regn och snö tystar fåglarna
  const rate = (0.3 + 0.7 * away) * (night ? 0.55 : 1) * (1 - wet * (night ? 0.5 : 0.85)) * (1 - (o.snow || 0) * 0.5);
  forestT = (1.6 + Math.random() * 3.8) / Math.max(0.08, rate);
  const list = (night ? SKOG_NATT : SKOG_DAG).filter(([n]) => has(n) && n !== lastPick);
  if (!list.length) return;
  let r = Math.random() * list.reduce((s, x) => s + x[1], 0), pick = list[0];
  for (const x of list) if ((r -= x[1]) <= 0) { pick = x; break; }
  lastPick = pick[0];
  const far = Math.random();                                   // 0 nära … 1 långt bort
  play(pick[0], { out: busA, vol: pick[2] * (1 - far * 0.65) * (0.45 + 0.55 * away), pan: (Math.random() * 2 - 1) * 0.9,
    lp: 9000 - far * 7200, vary: 0.12 });
}
function env(o) {
  if (!ctx) return;
  const t = ctx.currentTime, set = (name, v, k = 0.35) => { const l = layers[name]; if (l) l.g.gain.setTargetAtTime(v, t, k); };
  const wet = Math.max(o.rain || 0, o.storm || 0), away = 1 - Math.min(1, (o.fire || 0) * 1.5);
  set('amb_fire', (o.fire || 0) * 1.1, 0.15);
  set('amb_day', (1 - o.dark) * (0.2 + 0.32 * away) * (1 - wet * 0.7) * (1 - (o.snow || 0) * 0.6), 0.6);
  set('amb_night', o.dark * (0.16 + 0.3 * away) * (1 - wet * 0.6), 0.6);
  set('amb_wind', Math.min(1, (o.wind || 0) * 0.55 + (o.snow || 0) * 0.25), 0.8);
  set('amb_rain', (o.rain || 0) * 0.55, 0.8);
  set('amb_storm', (o.storm || 0) * 0.6, 0.8);
  set('steps', o.moving ? 0.3 : 0, 0.06);
  if (synth) synth.fire.gain.setTargetAtTime((o.fire || 0) * 0.16 * (0.75 + Math.random() * 0.5), t, 0.08);
  const dt = lastEnv ? Math.min(0.2, t - lastEnv) : 0; lastEnv = t;
  if (t - lastRae > 1) { raeNear = false; droneOff(); }        // ute ur spelet (menyn): ingen Rå
  if (!raeNear) forest(dt, o, away, wet);                      // skogen tystnar när Rået är nära
}

function setVol(k, v) {
  VOL[k] = Math.max(0, Math.min(1, v)); lsSet(k, VOL[k]);
  if (!ctx) return;
  const t = ctx.currentTime;
  if (k === 'm') busM.gain.setTargetAtTime(VOL.m, t, 0.05);
  else { busS.gain.setTargetAtTime(VOL.s, t, 0.05); busA.gain.setTargetAtTime(VOL.s, t, 0.05); }
}

export const sfx = {
  boot, init, music, env, setVol, vol: k => VOL[k], play,
  loaded: () => Object.keys(buf).length,
  ui() { play('ui_click', { vol: 0.5, vary: 0.04 }) || tone(660, 0.05, 'triangle', 0.08); },
  uiOpen() { play('ui_open', { vol: 0.45 }) || noise(0.12, 2400, 0.08, 'bandpass'); },
  chop() { play('chop', { vol: 0.8 }) || (noise(0.09, 1800, 0.35), tone(150, 0.12, 'triangle', 0.3, -70)); },
  fall() { play('tree_fall', { vol: 0.75 }) || (noise(0.35, 500, 0.4), tone(90, 0.3, 'triangle', 0.3, -50)); },
  clank() { play('clank', { vol: 0.7 }) || (tone(520, 0.08, 'square', 0.12, -200), noise(0.07, 4000, 0.2, 'highpass')); },
  pick() { play('rustle', { vol: 0.6 }); tone(620, 0.08, 'sine', 0.12, 250); tone(930, 0.1, 'sine', 0.1, 150, 0.07); },
  eat() { play('eat', { vol: 0.7 }) || (tone(300, 0.07, 'square', 0.1, -80), tone(260, 0.07, 'square', 0.1, -80, 0.1)); },
  feed() { play('feed', { vol: 0.8 }) || (noise(0.5, 1200, 0.35), tone(110, 0.4, 'sawtooth', 0.12, 120)); },
  swing() { play('swing', { vol: 0.45, vary: 0.2 }); },
  hurt() { play('hurt', { vol: 0.85 }) || (tone(170, 0.22, 'sawtooth', 0.28, -90), noise(0.12, 700, 0.3)); },
  down() { play('down', { vol: 0.8 }); },
  hit() { play('hit', { vol: 0.7 }) || (noise(0.1, 900, 0.35), tone(110, 0.1, 'square', 0.15, -40)); },
  growl(kind) {
    if ((kind === 'rae' || kind === 'raemor') && has('rae_hit')) {   // Råets hugg: klor, bett och ett skrik rakt i örat
      play('rae_hit', { vol: 1, vary: 0.1 }); play('rae_shriek', { vol: 0.55, vary: 0.15, delay: 0.05 });
      tone(48, 0.5, 'sine', 0.6, -20); duck(0.1, 2.5); return;
    }
    play(kind === 'vatte' || kind === 'vattekung' ? 'goblin' : 'growl', { vol: 0.5, vary: 0.25 }) || tone(70, 0.5, 'sawtooth', 0.16, -25);
  },
  poof() { play('poof', { vol: 0.6 }) || (noise(0.4, 600, 0.3), tone(240, 0.35, 'sine', 0.12, -180)); },
  lvl() { play('fire_up', { vol: 0.9 }); [392, 523, 659, 784].forEach((f, i) => tone(f, 0.28, 'triangle', 0.1, 0, i * 0.11)); },
  beacon() { play('beacon', { vol: 0.9 }) || [330, 440, 554, 659, 880].forEach((f, i) => tone(f, 0.4, 'triangle', 0.2, 0, i * 0.13)); },
  chest() { play('chest', { vol: 0.8 }) || this.beacon(); },
  coins() { play('coins', { vol: 0.5 }); },
  night() { duck(0.3, 4); play('sting_night', { vol: 0.85, vary: 0 }) || (tone(196, 1.2, 'sine', 0.2, -70), tone(147, 1.4, 'sine', 0.16, -50, 0.3)); },
  day() { duck(0.3, 4); play('sting_dawn', { vol: 0.8, vary: 0 }) || [523, 659, 784].forEach((f, i) => tone(f, 0.35, 'sine', 0.16, 0, i * 0.16)); },
  quest() { duck(0.25, 4); play('sting_quest', { vol: 0.9, vary: 0 }) || [392, 523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.2, 0, i * 0.12)); },
  chapter() { duck(0.15, 7); play('sting_chapter', { vol: 0.95, vary: 0 }) || [330, 440, 554, 659, 880].forEach((f, i) => tone(f, 0.5, 'triangle', 0.2, 0, i * 0.15)); },
  lose() { music(null); play('sting_lose', { vol: 0.9, vary: 0 }); },
  build() { play('craft', { vol: 0.8 }) || (tone(440, 0.1, 'square', 0.12), tone(660, 0.16, 'square', 0.12, 0, 0.1)); },
  thunder(d) { const v = Math.max(0.25, 1 - d / 90); play('thunder', { vol: v, delay: Math.min(2.2, d / 70), vary: 0.15 }) || noise(2.5, 200, 0.5 * v, 'lowpass', Math.min(2.2, d / 70), busS, 0.05); },
  // anropas varje bild med alla Rån: {id, d (meter), pan (-1..1), st}
  rae(list) {
    if (!ctx) return;
    const now = ctx.currentTime, H = 75;
    let threat = 0, tense = false;
    raeNear = false; lastRae = now;
    for (const r of list) {
      let s = raeState.get(r.id);
      if (!s) { s = { step: now + 0.5, call: now + 1.5 + Math.random() * 2, breath: now, n: 0 }; raeState.set(r.id, s); }
      s.seen = now;
      if (r.d > H) continue;
      if (r.st <= 2 && r.d < 45) raeNear = true;
      if ((r.st === 1 || r.st === 2) && r.d < 32) { tense = true; threat = Math.max(threat, (1 - r.d / 32) * (r.st === 2 ? 1 : 0.75)); }
      const v = loudness(r.d, H);
      if (r.st === 0) {                                   // smyger: grenar som knäcks under något tungt, ett läte då och då
        if (now >= s.step) {
          s.step = now + 0.8 + Math.random() * 1.5;
          const o = place(r.pan, r.d, H);
          if (!play(Math.random() < 0.6 ? 'rae_snap' : 'twig', { out: o, vol: 0.85 * v, vary: 0.25 })) {
            noise(0.05, 2600, 0.5 * v, 'highpass', 0, o); tone(700 + Math.random() * 500, 0.04, 'square', 0.12 * v, -300, 0, o);
          }
        }
        if (now >= s.call) {
          s.call = now + 6 + Math.random() * 6;
          const o = place(r.pan, r.d, H), k = Math.random();
          if (k < 0.25) play('rae_knock', { out: o, vol: 0.9 * v, vary: 0.05 }) || [0, 0.38, 0.62].forEach(dl => tone(190, 0.12, 'triangle', 0.4 * v, -60, dl, o));   // knackar på en stam
          else if (k < 0.45) play('rae_growl', { out: o, vol: 0.8 * v, vary: 0.2 }) || moan(o, 0.28 * v, 0.8);
          else play('rae_moan', { out: o, vol: 0.85 * v, rate: 0.8 + Math.random() * 0.25 }) || moan(o, 0.28 * v, 0.9 + Math.random() * 0.2);
        }
      } else if (r.st === 1) {                            // stirrar: tung, våt andning och ett morrande då och då
        if (now >= s.breath) {
          s.breath = now + 2.9 + Math.random() * 0.6; s.n++;
          const o = place(r.pan, r.d, H);
          if (s.n % 3 === 0 && play('rae_growl', { out: o, vol: 0.9 * v, rate: 0.85, vary: 0.1 })) { /* morrar */ }
          else if (!play('rae_breath', { out: o, vol: 1 * v, vary: 0.12 })) { noise(1.0, 420, 0.5 * v, 'lowpass', 0, o, 0.45); noise(0.9, 300, 0.4 * v, 'lowpass', 1.15, o, 0.2); }
        }
      } else if (r.st === 2) {                            // rusar: tunga, snabba steg och brakande grenar
        if (now >= s.step) {
          s.step = now + 0.26;
          const o = place(r.pan, r.d, H);
          tone(58, 0.16, 'sine', 0.7 * v, -22, 0, o); noise(0.08, 380, 0.45 * v, 'lowpass', 0, o);
          if (Math.random() < 0.3) play('rae_snap', { out: o, vol: 0.7 * v, vary: 0.3 });
        }
      }
    }
    for (const [id, s] of raeState) if (now - s.seen > 2) raeState.delete(id);
    // hjärtat och den mörka tonen
    if (tense) {
      droneOn();
      if (now >= heartT) { heartT = now + (1.05 - 0.62 * threat); heart(0.35 + 0.65 * threat); duck(0.2, 1.6); }
    } else droneOff();
  },
  raeStare(pan, d) {
    if (!ctx) return;
    const o = place(pan, d, 75), v = loudness(d, 75);
    droneOn(); duck(0.15, 3);
    tone(42, 2.6, 'sine', 0.6 * v, -8, 0, o);                                   // ett dovt tryck i magen
    play('rae_growl', { out: o, vol: 0.9 * v, rate: 0.75, vary: 0.05 }) || noise(0.5, 5200, 0.12 * v, 'highpass', 0.05, o, 0.3);
  },
  raeRun(pan, d) {                                        // skriket när det börjar rusa
    if (!ctx) return;
    const o = place(pan, d, 75), v = Math.max(0.55, loudness(d, 75));
    duck(0.05, 3); droneOn();
    if (play('rae_shriek', { out: o, vol: 1 * v, vary: 0.12 }) || play('scream', { out: o, vol: 0.9 * v, vary: 0.15 })) { play('rae_growl', { out: o, vol: 0.7 * v, delay: 0.25 }); return; }
    const t = ctx.currentTime, os = ctx.createOscillator(), g = ctx.createGain(), bp = ctx.createBiquadFilter();
    os.type = 'sawtooth'; os.frequency.setValueAtTime(260, t); os.frequency.exponentialRampToValueAtTime(880, t + 0.35); os.frequency.exponentialRampToValueAtTime(180, t + 1.1);
    bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.9;
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
    os.connect(bp).connect(g).connect(o); os.start(t); os.stop(t + 1.2);
    noise(0.9, 2200, 0.35 * v, 'bandpass', 0, o, 0.05);
  },
  raeShy(pan, d) { if (!ctx) return; const o = place(pan, d, 75), v = loudness(d, 75); play('rae_moan', { out: o, vol: 0.8 * v, rate: 1.3 }) || moan(o, 0.3 * v, 1.35); },
  horn() { play('horn', { vol: 0.85, vary: 0.05 }) || (tone(98, 1.6, 'sawtooth', 0.14, 6), tone(147, 1.4, 'sawtooth', 0.08, 4, 0.05), noise(1.2, 400, 0.08, 'lowpass', 0, busS, 0.3)); },
  twang() { play('twang', { vol: 0.6 }) || (tone(420, 0.12, 'triangle', 0.14, -260), noise(0.08, 3500, 0.12, 'highpass')); },
  roar() { play('roar', { vol: 0.85 }) || (tone(55, 0.9, 'sawtooth', 0.22, -18), noise(0.8, 300, 0.3, 'lowpass', 0, busS, 0.1)); },
  // äldre anrop (före 0.7.0)
  ambience(fireVol, nightVol) { env({ fire: fireVol / 0.16, dark: nightVol ? 1 : 0 }); },
};
