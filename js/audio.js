// ELDVAKT — ljud, gjorda direkt i webbläsaren (inga ljudfiler).
let ctx = null, master = null, noiseBuf = null, fireGain = null, nightGain = null;

function init() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // eldens sprak: brus genom ett filter, styrkan sätts efter avståndet
  const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
  fireGain = ctx.createGain(); fireGain.gain.value = 0;
  n.connect(f).connect(fireGain).connect(master); n.start();
  // nattens dova ton
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 58;
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 87.5;
  nightGain = ctx.createGain(); nightGain.gain.value = 0;
  o.connect(nightGain); o2.connect(nightGain); nightGain.connect(master); o.start(); o2.start();
}
function tone(freq, dur, type = 'sine', vol = 0.25, slide = 0, delay = 0, out = master) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, freq, vol = 0.3, type = 'lowpass', delay = 0, out = master, attack = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  if (attack) { g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); }
  else g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  n.connect(f).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + dur + 0.02);
}

// ---------------------------------------------------------------- Rået: ljud från ett håll, dämpat på avstånd
// Varje ljud går genom ett lågpassfilter (långt bort = dovt) och en panorering (vänster/höger).
function place(pan, d, hear) {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + 5000 * Math.pow(Math.max(0, 1 - d / hear), 2);
  let out = f;
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); f.connect(p); p.connect(master); }
  else f.connect(master);
  setTimeout(() => f.disconnect(), 4000);
  return out;
}
function loudness(d, hear) { const k = Math.max(0, 1 - d / hear); return 0.05 + 0.95 * k * k; }
// ett långt, sjunkande läte: två toner som slår mot varandra, med darr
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

export const sfx = {
  init,
  chop() { noise(0.09, 1800, 0.35); tone(150, 0.12, 'triangle', 0.3, -70); },
  fall() { noise(0.35, 500, 0.4); tone(90, 0.3, 'triangle', 0.3, -50); },
  clank() { tone(520, 0.08, 'square', 0.12, -200); noise(0.07, 4000, 0.2, 'highpass'); },
  pick() { tone(620, 0.08, 'sine', 0.2, 250); tone(930, 0.1, 'sine', 0.16, 150, 0.07); },
  eat() { tone(300, 0.07, 'square', 0.1, -80); tone(260, 0.07, 'square', 0.1, -80, 0.1); },
  feed() { noise(0.5, 1200, 0.35); tone(110, 0.4, 'sawtooth', 0.12, 120); },
  hurt() { tone(170, 0.22, 'sawtooth', 0.28, -90); noise(0.12, 700, 0.3); },
  hit() { noise(0.1, 900, 0.35); tone(110, 0.1, 'square', 0.15, -40); },
  growl() { tone(70, 0.5, 'sawtooth', 0.16, -25); },
  poof() { noise(0.4, 600, 0.3); tone(240, 0.35, 'sine', 0.12, -180); },
  lvl() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.28, 'triangle', 0.2, 0, i * 0.11)); },
  beacon() { [330, 440, 554, 659, 880].forEach((f, i) => tone(f, 0.4, 'triangle', 0.2, 0, i * 0.13)); },
  night() { tone(196, 1.2, 'sine', 0.2, -70); tone(147, 1.4, 'sine', 0.16, -50, 0.3); },
  day() { [523, 659, 784].forEach((f, i) => tone(f, 0.35, 'sine', 0.16, 0, i * 0.16)); },
  build() { tone(440, 0.1, 'square', 0.12); tone(660, 0.16, 'square', 0.12, 0, 0.1); },
  // anropas varje bild med alla Rån: {id, d (meter), pan (-1..1), st}
  rae(list) {
    if (!ctx) return;
    const now = ctx.currentTime, H = 75;
    for (const r of list) {
      let s = raeState.get(r.id);
      if (!s) { s = { step: now + 0.5, call: now + 1.5 + Math.random() * 2, breath: now }; raeState.set(r.id, s); }
      s.seen = now;
      if (r.d > H) continue;
      const v = loudness(r.d, H);
      if (r.st === 0) {                                   // smyger: knäckta kvistar och ett läte då och då
        if (now >= s.step) {
          s.step = now + 0.7 + Math.random() * 1.1;
          const o = place(r.pan, r.d, H);
          noise(0.05, 2600, 0.5 * v, 'highpass', 0, o); tone(700 + Math.random() * 500, 0.04, 'square', 0.12 * v, -300, 0, o);
          if (Math.random() < 0.45) noise(0.04, 3000, 0.35 * v, 'highpass', 0.09, o);
        }
        if (now >= s.call) {
          s.call = now + 7 + Math.random() * 5;
          const o = place(r.pan, r.d, H);
          if (Math.random() < 0.3) [0, 0.38, 0.62].forEach(dl => tone(190, 0.12, 'triangle', 0.4 * v, -60, dl, o));   // knackar på en stam
          else moan(o, 0.28 * v, 0.9 + Math.random() * 0.2);
        }
      } else if (r.st === 1) {                            // stirrar: tung andning
        if (now >= s.breath) {
          s.breath = now + 2.3;
          const o = place(r.pan, r.d, H);
          noise(1.0, 420, 0.5 * v, 'lowpass', 0, o, 0.45); noise(0.9, 300, 0.4 * v, 'lowpass', 1.15, o, 0.2);
        }
      } else if (r.st === 2) {                            // rusar: tunga, snabba steg
        if (now >= s.step) {
          s.step = now + 0.27;
          const o = place(r.pan, r.d, H);
          tone(62, 0.14, 'sine', 0.55 * v, -20, 0, o); noise(0.08, 380, 0.4 * v, 'lowpass', 0, o);
        }
      }
    }
    for (const [id, s] of raeState) if (now - s.seen > 2) raeState.delete(id);
  },
  raeStare(pan, d) { if (!ctx) return; const o = place(pan, d, 75); tone(46, 2.2, 'sine', 0.5 * loudness(d, 75), -8, 0, o); noise(0.5, 5200, 0.12 * loudness(d, 75), 'highpass', 0.05, o, 0.3); },
  raeRun(pan, d) {                                        // skriket när det börjar rusa
    if (!ctx) return;
    const o = place(pan, d, 75), v = loudness(d, 75), t = ctx.currentTime;
    const os = ctx.createOscillator(), g = ctx.createGain(), bp = ctx.createBiquadFilter();
    os.type = 'sawtooth'; os.frequency.setValueAtTime(260, t); os.frequency.exponentialRampToValueAtTime(880, t + 0.35); os.frequency.exponentialRampToValueAtTime(180, t + 1.1);
    bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.9;
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
    os.connect(bp).connect(g).connect(o); os.start(t); os.stop(t + 1.2);
    noise(0.9, 2200, 0.35 * v, 'bandpass', 0, o, 0.05);
  },
  raeShy(pan, d) { if (!ctx) return; moan(place(pan, d, 75), 0.3 * loudness(d, 75), 1.35); },
  horn() { tone(98, 1.6, 'sawtooth', 0.14, 6); tone(147, 1.4, 'sawtooth', 0.08, 4, 0.05); noise(1.2, 400, 0.08, 'lowpass', 0, master, 0.3); },
  twang() { tone(420, 0.12, 'triangle', 0.14, -260); noise(0.08, 3500, 0.12, 'highpass'); },
  roar() { tone(55, 0.9, 'sawtooth', 0.22, -18); noise(0.8, 300, 0.3, 'lowpass', 0, master, 0.1); },
  ambience(fireVol, nightVol) {
    if (!ctx) return;
    fireGain.gain.setTargetAtTime(fireVol * (0.75 + Math.random() * 0.5), ctx.currentTime, 0.08);
    nightGain.gain.setTargetAtTime(nightVol, ctx.currentTime, 0.5);
  },
};
