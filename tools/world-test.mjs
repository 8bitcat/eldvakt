// Provar vakter, skatter, bossar, rövare (med pilbågar) och sista natten, utan grafik.
import { makeWorld } from '../js/world.js';
import { Sim } from '../js/sim.js';
const w = makeWorld(7);
const ev = {}, msgs = [];
const sim = new Sim(w, e => { ev[e.e] = (ev[e.e] || 0) + 1; if (e.e === 'msg') msgs.push(e.text); });
const p = sim.addPlayer('a', 'Test', '#f00');
const at = (x, z) => sim.setPos('a', { x, z, r: 0, mv: 0, sw: 0, tool: 'spear' });
const run = (sec, fn) => { for (let i = 0; i < sec * 20; i++) { fn && fn(i); sim.step(0.05); if (p.down) { p.down = false; p.hp = 100; } } };
const ok = (name, cond, extra = '') => console.log((cond ? 'OK   ' : 'FEL  ') + name, extra);
console.log('vakter och bossar från start:', sim.cr.length, sim.cr.map(c => c.type).join(','));

// 1. vakter vid vårdkase 0
const b0 = w.beacons[0]; p.tools.spear = 1;
let hits = 0;
run(25, i => {
  at(b0.x - 3, b0.z - 3);
  if (i % 9 === 0) { const g = sim.cr.filter(c => c.guard && c.beacon === 0).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (g) { sim.action('a', { k: 'use', t: 'cre', id: g.id }); hits++; } }
});
ok('vättarna vid vårdkasen anfaller och kan fällas', sim.cr.filter(c => c.beacon === 0).length === 0, `anfall ${ev.catk || 0}, kvar ${sim.cr.filter(c => c.beacon === 0).length}, skrot ${p.scrap}`);

// 2. skattkista
const ar = w.areas[1]; const chest = w.objs[ar.chestId];
at(chest.x + 1, chest.z); sim.action('a', { k: 'use', t: 'obj', id: chest.id });
ok('skattkistan ger ' + ar.item, p.tools[ar.item] === 1, msgs[msgs.length - 1]);

// 3. boss
p.tools.sword = 1;
const lair = w.areas[0].lair; const boss = sim.cr.find(c => c.boss === 0);
let bossHits = 0;
run(60, i => { if (!sim.cr.includes(boss)) return; at(lair.x + 2, lair.z); if (i % 9 === 0) { sim.action('a', { k: 'use', t: 'cre', id: boss.id }); bossHits++; } });
ok('Stentrollet fälls och ger en eldsjäl', p.souls === 1 && !sim.cr.includes(boss), `slag ${bossHits}, eldsjälar ${p.souls}`);
sim.fire.fed = 20;   // nästan nivå 2: eldsjälen (12) ska ta den över
const lvl0 = sim.fire.lvl; at(1, 1); sim.action('a', { k: 'use', t: 'fire' });
ok('eldsjälen får elden att växa', sim.fire.lvl > lvl0, `nivå ${lvl0} → ${sim.fire.lvl}, bränsle ${Math.round(sim.fire.fuel)}`);

// 4. rövare: inga natt 3, de kommer natt 4 (Carl 2026-12-09), pilbågar natt 7
for (const night of [3, 4, 7]) {
  sim.day = night; sim.phase = 'night'; sim.pt = 0; sim.planNight(); sim.spawns = sim.spawns.filter(s => s.type === 'rovare' || s.type === 'bagskytt');
  const n = sim.spawns.length, archers = sim.spawns.filter(s => s.type === 'bagskytt').length;
  const arrows0 = ev.shoot || 0, fuel0 = sim.fire.fuel; let minHp = 100;
  sim.cr = sim.cr.filter(c => c.guard);
  run(60, () => { at(30, 30); minHp = Math.min(minHp, p.hp); });
  ok(`natt ${night}: ${n} rövare varav ${archers} bågskyttar`, night === 3 ? n === 0 : night === 4 ? n >= 2 && archers === 0 : archers > 0, `skott ${(ev.shoot || 0) - arrows0}, elden ${Math.round(fuel0)} → ${Math.round(sim.fire.fuel)}, lägsta liv ${Math.round(minHp)}`);
}

// 5. sista natten
sim.phase = 'day'; sim.pt = 0.5; sim.day = 8; sim.cr = sim.cr.filter(c => c.guard); sim.fire.fuel = 100;
for (let i = 0; i < 4; i++) { const pos = w.beacons[i]; at(pos.x + 2, pos.z); sim.fire.lvl = 5; p.wood = 90; sim.action('a', { k: 'use', t: 'beacon', i }); }
ok('alla fyra vårdkasar dag 8 → sista natten väntar till natt 99', !sim.finale && sim.finalePending && /natt 99/.test(msgs[msgs.length - 1]), msgs[msgs.length - 1]);
// hela spelet köpt: hoppa fram till dag 98 och se natt 99 bli den sista
sim.full = true; sim.day = 98; sim.phase = 'day'; sim.pt = 0.5;
let fin = 0;
run(1200, () => { at(1, 1); sim.fire.fuel = 100; if (sim.finale && !fin) fin = sim.day; });
ok('sista natten kommer natt 99', fin === 99, `kom natt ${fin}`);
let won = false;
run(400, () => { at(1, 1); sim.fire.fuel = 100; if (sim.over === 'won') won = true; });
ok('klarar man sista natten vinner man', won, `över: ${sim.over}, dag ${sim.day}`);
console.log('snapshot', JSON.stringify(sim.snapshot()).length, 'tecken');
