// Provar 0.7.0 utan grafik: huvuduppdragen (sex delar), runstenarnas ritual, Mörkrets herre, vädret och gryningen.
//   node tools/kapitel-test.mjs
import { makeWorld } from '../js/world.js';
import { Sim } from '../js/sim.js';
import { CHAPTERS, WEATHER } from '../js/config.js';

const w = makeWorld(11);
const ev = [], msgs = [];
const sim = new Sim(w, e => { ev.push(e); if (e.e === 'msg') msgs.push(e.text); });
const p = sim.addPlayer('a', 'Test', '#f00');
const at = (x, z) => sim.setPos('a', { x, z, r: 0, mv: 0, sw: 0, tool: 'spear' });
const run = (sec, fn) => { for (let i = 0; i < sec * 20; i++) { fn && fn(i); sim.step(0.05); if (p.down) { p.down = false; p.hp = 100; } } };
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'FEL  ') + name, extra); if (!cond) process.exitCode = 1; };
const has = (e) => ev.filter(x => x.e === e);

ok('spelet börjar i Del 1', sim.ch === 0 && sim.snapshot().q.length === 2, JSON.stringify(sim.snapshot().q));

// Del 1: eldnivå 2 och fyra vårdkasar
sim.fire.fed = 300; sim.feed(1, 'a');
sim.beacons.forEach(b => { b.lit = true; });
run(1);
ok('Del 1 klar → Del 2 börjar, med silver', sim.ch === 1 && has('chapter').length === 1 && ev.some(e => e.e === 'silver' && e.why === 'chapter'),
  msgs.find(m => m.startsWith('Del 1')));

// Del 2: fyra skattkistor
for (const ar of w.areas) { const o = w.objs[ar.chestId]; at(o.x + 1, o.z); sim.action('a', { k: 'use', t: 'obj', id: o.id }); }
run(1);
ok('Del 2 klar när alla skattkistor är öppnade', sim.ch === 2, `del ${sim.ch + 1}`);

// Del 3: ritualen. På dagen går det inte, på natten med skrot går det.
const st = w.runes[0];
at(st.x + 1, st.z); p.scrap = 20;
sim.action('a', { k: 'use', t: 'rune', i: 0 });
ok('runstenen vaknar inte på dagen', !sim.rite, msgs[msgs.length - 1]);
sim.phase = 'night'; sim.pt = 0.2; sim.spawns = [];
sim.action('a', { k: 'use', t: 'rune', i: 0 });
ok('ritualen börjar på natten och kostar skrot', !!sim.rite && p.scrap === 16, `rövare ${sim.cr.filter(c => c.raider).length}`);
p.tools.mail = 1;
run(10, () => { at(st.x + 1, st.z); for (const c of sim.cr) if (c.raider) c.hp = 0; });
ok('runstenen vaknar efter ritualen', sim.runes[0] === 1 && has('rune').length === 1, msgs.find(m => m.startsWith('Runstenen vaknar')));
// en ritual som bryts
const st1 = w.runes[1];
at(st1.x + 1, st1.z); sim.action('a', { k: 'use', t: 'rune', i: 1 });
run(1, () => at(st1.x + 1, st1.z)); run(0.5, () => at(st1.x + 30, st1.z));
ok('ritualen bryts när man går därifrån', !sim.rite && sim.runes[1] === 0, msgs[msgs.length - 1]);
sim.runes = [1, 1, 1, 1];
run(1);
ok('Del 3 klar med fyra runstenar', sim.ch === 3);
// välsignelserna
const fuel0 = (sim.fire.fuel = 80);
run(10, () => at(0, 3));
ok('Kenaz: elden brinner långsammare', 80 - sim.fire.fuel < 10 * 0.42 * 1.01, `förbrukat ${(80 - sim.fire.fuel).toFixed(2)} på 10 s`);

// Del 4: bossarna och eldsjälarna
for (const c of sim.cr) if (c.boss !== undefined) { c.hp = -999; c.lastHit = 'a'; }
run(0.5);
ok('fyra bossar ger fyra eldsjälar', p.souls === 4, `souls ${p.souls}`);
at(0, 2); sim.action('a', { k: 'use', t: 'fire' });
run(1);
ok('Del 4 klar när eldsjälarna är vid elden → Del 5', sim.ch === 4, `del ${sim.ch + 1}, matade ${sim.soulsFed}`);

// Del 5: Mörkrets herre kommer nästa natt
sim.phase = 'day'; sim.pt = 0.999;
run(1, () => at(0, 3));
run(20, () => at(0, 3));
const lord = sim.cr.find(c => c.lord);
ok('Mörkrets herre kommer på natten', !!lord && has('lord').length === 1, lord ? `liv ${lord.hp}` : '');
ok('han har en bossmätare i snapshot', sim.snapshot().cr.some(c => c[1] === 10 && c[7] > 0));
// gryningen: han drar sig undan och kommer tillbaka med sitt liv
lord.hp = 150;
sim.phase = 'night'; sim.pt = 0.999; sim.cr = sim.cr.filter(c => c.lord || c.guard);
run(30, () => at(0, 3));
ok('i gryningen drar han sig undan och minns sitt liv', !sim.cr.some(c => c.lord) && sim.lordHp === 150 && !sim.lordDead, `lordHp ${sim.lordHp}`);
sim.phase = 'day'; sim.pt = 0.999;
run(15, () => at(0, 3));
const lord2 = sim.cr.find(c => c.lord);
ok('nästa natt kommer han tillbaka med samma liv', lord2 && lord2.hp === 150, lord2 ? `liv ${lord2.hp}` : 'saknas');
lord2.hp = -999; lord2.lastHit = 'a';
run(1);
ok('han besegras → Del 6, den sista natten', sim.lordDead && sim.ch === 5 && has('lordDown').length === 1, msgs.find(m => m.startsWith('Mörkrets herre är besegrad')));

// sparfilen: allt kommer tillbaka, och ett äldre sparat spel räknas fram
const s = JSON.parse(JSON.stringify(sim.save()));
const sim2 = new Sim(w, () => {}); sim2.load(s);
ok('sparfilen minns delen, runorna och slutbossen', sim2.ch === 5 && sim2.runes.join('') === '1111' && sim2.lordDead);
delete s.ch; delete s.runes; delete s.lordDead; delete s.soulsFed;
const sim3 = new Sim(w, () => {}); sim3.load(s);
ok('ett äldre sparat spel hamnar i rätt del', sim3.ch === 2, `del ${sim3.ch + 1} (${CHAPTERS[sim3.ch].id})`);

// vädret
const sw = new Sim(makeWorld(3), () => {}); sw.addPlayer('b', 'B', '#0f0');
sw.day = 9;
const seen = new Set();
for (let i = 0; i < 20 * 60 * 40; i++) { sw.fire.fuel = 100; sw.pl.b.hp = 100; sw.pl.b.hu = 100; sw.step(0.05); seen.add(sw.wx.k); }
ok('vädret skiftar mellan flera sorter', seen.size >= 4, [...seen].join(', '));
const sr = new Sim(makeWorld(3), () => {}); sr.addPlayer('b', 'B', '#0f0');
sr.wx = { k: 'storm', i: 1, tk: 'storm', left: 999 }; sr.fire.fuel = 90;
const f0 = sr.fire.fuel; for (let i = 0; i < 200; i++) sr.step(0.05);
ok('stormen får elden att brinna fortare', f0 - sr.fire.fuel > 10 * 0.2 * (1 + (WEATHER.storm.burn - 1) * 0.9), `${(f0 - sr.fire.fuel).toFixed(2)} på 10 s`);
const bolts = []; const sb = new Sim(makeWorld(3), e => e.e === 'bolt' && bolts.push(e)); sb.addPlayer('b', 'B', '#0f0');
sb.pl.b.x = 30; sb.wx = { k: 'storm', i: 1, tk: 'storm', left: 999 };
for (let i = 0; i < 20 * 60; i++) sb.step(0.05);
ok('blixten slår ner i stormen', bolts.length >= 3, `${bolts.length} blixtar på en minut`);
ok('snapshot har vädret', Array.isArray(sb.snapshot().wx) && sb.snapshot().wx[0] === 4);

// gryningen
const sd = new Sim(makeWorld(5), e => e.e === 'dawn' && ev.push(e)); sd.addPlayer('b', 'B', '#0f0');
sd.phase = 'night'; sd.pt = 0.99999; sd.ns = { kills: 7, wood: 12 };
sd.step(0.05);
const dawn = ev.filter(e => e.e === 'dawn').pop();
ok('gryningen sammanfattar natten', dawn && dawn.night === 1 && dawn.kills === 7 && dawn.wood === 12 && dawn.silver > 0, JSON.stringify(dawn));
