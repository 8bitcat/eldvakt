// Betalväggen (gratis till och med natt 15), natt 99, silvret och startpaketet – spelreglerna utan grafik.
//   node tools/betal-test.mjs
import { makeWorld } from '../js/world.js';
import { Sim } from '../js/sim.js';
import { C, EARN } from '../js/config.js';

const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'FEL  ') + name, extra); if (!cond) process.exitCode = 1; };
const w = makeWorld(77);
const evs = [];
const mk = (opts) => { evs.length = 0; return new Sim(w, (e) => evs.push(e), opts); };
const run = (sim, sec, fn) => { for (let i = 0; i < sec * 20; i++) { fn && fn(i); sim.step(0.05); for (const p of Object.values(sim.pl)) if (p.down) { p.down = false; p.hp = 100; } } };
const calm = (sim) => { sim.cr = sim.cr.filter((c) => c.guard); sim.spawns = []; sim.fire.fuel = 100; for (const p of Object.values(sim.pl)) { p.x = 1; p.z = 1; p.hu = 100; } };

// 1. gratis: gryningen efter natt 15 stoppar spelet och visar betalrutan
let sim = mk({});
sim.addPlayer('a', 'Ada', '#f00', 'k1');
sim.day = 15; sim.phase = 'night'; sim.pt = 0.98; calm(sim);
run(sim, 4, () => calm(sim));
ok('gratis: natt 15 klarad → dag 16 och betalrutan', sim.day === 16 && sim.paywall && evs.some((e) => e.e === 'paywall' && e.on), `dag ${sim.day}, paywall ${sim.paywall}`);
const t0 = sim.t, f0 = sim.fire.fuel;
run(sim, 20);
ok('gratis: allt står still vid betalrutan', sim.t === t0 && sim.fire.fuel === f0 && sim.day === 16, `t ${t0} → ${sim.t}`);
ok('snapshot säger pay till gästerna', sim.snapshot().pay === 1);
// sparfilen: laddas den utan köpet kommer rutan igen, med köpet fortsätter det
const save = JSON.parse(JSON.stringify(sim.save()));
const s2 = mk({}); s2.load(save); s2.addPlayer('a', 'Ada', '#f00', 'k1'); run(s2, 1);
ok('sparfil utan köp → betalrutan igen', s2.paywall && s2.day === 16);
const s3 = mk({ full: true }); s3.load(save); s3.addPlayer('a', 'Ada', '#f00', 'k1'); calm(s3); run(s3, 1);
ok('sparfil med köpet → fortsätter dag 16', !s3.paywall && s3.t > save.t, `t ${save.t} → ${s3.t.toFixed(1)}`);
// köpet mitt vid rutan
sim.unlock(); run(sim, 2);
ok('köpet vid betalrutan → spelet går vidare', !sim.paywall && sim.t > t0 && evs.some((e) => e.e === 'paywall' && e.on === false));

// 2. med köpet: natt 14 → 16 utan stopp
sim = mk({ full: true }); sim.addPlayer('a', 'Ada', '#f00', 'k1');
sim.day = 15; sim.phase = 'night'; sim.pt = 0.98; calm(sim);
run(sim, 4, () => calm(sim));
ok('köpt: inget stopp efter natt 15', sim.day === 16 && !sim.paywall);

// 3. natt 99 är den sista, och vinsten ger silver
sim.day = 99; sim.phase = 'day'; sim.pt = 0.99; calm(sim); evs.length = 0;
run(sim, 2, () => calm(sim));
ok('natt 99 är den sista natten', sim.finale && sim.phase === 'night' && sim.day === 99);
sim.pt = 0.999; run(sim, 2, () => { sim.fire.fuel = 100; });
const winSilver = evs.filter((e) => e.e === 'silver' && e.why === 'win').reduce((a, e) => a + e.n, 0);
ok('natt 99 klarad → vunnet + silver', sim.over === 'won' && winSilver === EARN.win, `över ${sim.over}, silver ${winSilver}`);

// 4. styrkan växer långsammare efter natt 15
sim = mk({ full: true });
const pw = (d) => { sim.day = d; sim.fire.lvl = 1; return sim.power(); };
ok('power: natt 10 = 10, natt 15 = 15', pw(10) === 10 && pw(15) === 15);
ok('power: natt 30 och 99 växer långsamt', pw(30) > 20 && pw(30) < 28 && pw(99) > 30 && pw(99) < 45, `natt 30 ${pw(30).toFixed(1)}, natt 99 ${pw(99).toFixed(1)}`);

// 5. silver i gryningen till alla, och för en vårdkase
sim = mk({}); sim.addPlayer('a', 'Ada', '#f00', 'k1'); sim.addPlayer('b', 'Bo', '#00f', 'k2');
sim.day = 3; sim.phase = 'night'; sim.pt = 0.995; calm(sim); evs.length = 0;
run(sim, 1, () => calm(sim));
const dawn = evs.filter((e) => e.e === 'silver' && e.why === 'dawn');
ok('gryning → silver till båda', dawn.length === 2 && dawn.every((e) => e.n === EARN.dawn + 3), JSON.stringify(dawn.map((e) => [e.to, e.n])));

// 6. startpaketet: ges till en ny spelare, inte till en som kommer tillbaka
sim = mk({});
const p = sim.addPlayer('a', 'Ada', '#f00', 'k1', ['torch', 'bag', 'wood', 'food', 'nonsens']);
const kitEv = evs.find((e) => e.e === 'kit');
ok('startpaketet ger facklan, ryggsäcken, full ved och mat', p.tools.torch && p.tools.bag && p.cap === C.WOOD_CAP_BAG && p.wood === C.WOOD_CAP_BAG && p.food === 5, JSON.stringify({ tools: p.tools, wood: p.wood, food: p.food }));
ok('kit-händelsen säger vad som användes (bara kända saker)', kitEv && kitEv.to === 'a' && kitEv.used.join() === 'torch,bag,wood,food', JSON.stringify(kitEv));
sim.removePlayer('a'); evs.length = 0;
const back = sim.addPlayer('a2', 'Ada', '#f00', 'k1', ['spear']);
ok('tillbaka efter tappad kontakt: sina saker, inget nytt paket', back.back && !back.tools.spear && back.tools.torch && !evs.some((e) => e.e === 'kit'));

// 7. rövarna: inga natt 3, några natt 4
sim = mk({}); sim.addPlayer('a', 'Ada', '#f00', 'k1');
const raid = (d) => { sim.day = d; sim.phase = 'night'; sim.planNight(); return sim.spawns.filter((s) => s.type === 'rovare' || s.type === 'bagskytt').length; };
ok('rövare: natt 3 inga, natt 4 några', raid(3) === 0 && raid(4) >= 2, `natt 3: ${raid(3)}, natt 4: ${raid(4)}`);

// 8. meddelandena har nyckelpar och värden (för spelarens språk)
const m = evs.find((e) => e.e === 'msg') || (sim.say(undefined, 'Natt {n}.', 'Night {n}.', { n: 4 }), evs[evs.length - 1]);
ok('meddelanden skickas som par + värden', Array.isArray(m.k) && m.k.length === 2, JSON.stringify(m));
