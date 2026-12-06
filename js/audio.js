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
function tone(freq, dur, type = 'sine', vol = 0.25, slide = 0, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, freq, vol = 0.3, type = 'lowpass') {
  if (!ctx) return;
  const t = ctx.currentTime, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  n.connect(f).connect(g).connect(master); n.start(t, Math.random()); n.stop(t + dur + 0.02);
}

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
  ambience(fireVol, nightVol) {
    if (!ctx) return;
    fireGain.gain.setTargetAtTime(fireVol * (0.75 + Math.random() * 0.5), ctx.currentTime, 0.08);
    nightGain.gain.setTargetAtTime(nightVol, ctx.currentTime, 0.5);
  },
};
