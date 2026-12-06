// Kör spelreglerna utan grafik: en spelare som hugger, eldar och tänder vårdkasar.
import { makeWorld } from '../js/world.js';
import { Sim } from '../js/sim.js';
import { C } from '../js/config.js';
const w = makeWorld(1234);
const kinds = {}; for (const o of w.objs) kinds[o.kind] = (kinds[o.kind] || 0) + 1;
console.log('objekt', kinds, 'dekor', w.decor.length);
const ev = {}; const sim = new Sim(w, e => { ev[e.e] = (ev[e.e] || 0) + 1; if (e.e === 'msg') console.log('  [' + sim.day + ' ' + sim.phase + ']', e.text); });
const p = sim.addPlayer('a', 'Test', '#f00');
const trees = w.objs.filter(o => o.kind === 'tree').sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
let ti = 0, minHp = 100, maxCr = 0;
for (let step = 0; step < 20 * 60 * 20 && !sim.over; step++) {       // 20 minuter i 20 Hz
  sim.step(0.05);
  maxCr = Math.max(maxCr, sim.cr.length); minHp = Math.min(minHp, p.hp);
  if (step % 10 === 0 && !p.down) {
    if (p.hu < 50) sim.action('a', { k: 'eat' });
    if (sim.phase === 'night') { sim.setPos('a', { x: 1.5, z: 1.5, r: 0, mv: 0, sw: 0, tool: 'axe' }); if (p.wood) sim.action('a', { k: 'use', t: 'fire' }); continue; }
    if (p.wood >= p.cap) {
      const unlit = sim.beacons.findIndex(b => !b.lit);
      if (sim.fire.fuel < 70 || unlit < 0) { sim.setPos('a', { x: 1.5, z: 1.5, r: 0, mv: 0, sw: 0, tool: 'axe' }); sim.action('a', { k: 'use', t: 'fire' }); }
      else { const b = w.beacons[unlit]; sim.setPos('a', { x: b.x + 2, z: b.z, r: 0, mv: 0, sw: 0, tool: 'axe' }); sim.action('a', { k: 'use', t: 'beacon', i: unlit }); }
    } else {
      while (sim.gone[trees[ti % trees.length].id]) ti++;
      const o = trees[ti % trees.length];
      sim.setPos('a', { x: o.x + 1, z: o.z, r: 0, mv: 0, sw: 0, tool: 'axe' });
      sim.action('a', { k: 'use', t: 'obj', id: o.id });
    }
  }
}
console.log('slut', { over: sim.over, day: sim.day, t: Math.round(sim.t), fire: sim.fire, lit: sim.litCount(), minHp: Math.round(minHp), maxCr, ev });
console.log('snapshot-storlek', JSON.stringify(sim.snapshot()).length, 'tecken');
