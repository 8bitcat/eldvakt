// Rået: följer dess lägen för en spelare i mörkret och en i ljuset (utan grafik).
import { makeWorld } from '../js/world.js';
import { Sim } from '../js/sim.js';
import { RAE } from '../js/config.js';
const names = Object.fromEntries(Object.entries(RAE).map(([k, v]) => [v, k]));
function run(label, pos, day, secs, torch) {
  const w = makeWorld(77), evs = [];
  const sim = new Sim(w, e => { if (['rae', 'catk', 'hurt', 'msg', 'cdie'].includes(e.e)) evs.push(e); });
  const p = sim.addPlayer('a', 'Test', '#f00');
  if (torch) p.tools.torch = 1;
  sim.day = day; sim.phase = 'night'; sim.pt = 0; sim.planNight();
  sim.spawns = sim.spawns.filter(s => s.type === 'rae'); sim.cr = [];
  const log = []; let last = null, minD = 1e9;
  for (let i = 0; i < secs * 20; i++) {
    sim.setPos('a', { x: pos[0], z: pos[1], r: 0, mv: 0, sw: 0, tool: 'axe' });
    if (p.down) { p.down = false; p.hp = 100; }
    sim.step(0.05);
    const c = sim.cr.find(c => c.type === 'rae');
    if (!c) continue;
    const d = Math.hypot(c.x - pos[0], c.z - pos[1]); minD = Math.min(minD, d);
    if (c.st !== last) { log.push(`${(sim.pt * 105).toFixed(1)}s ${names[c.st]} d=${d.toFixed(1)}`); last = c.st; }
  }
  console.log(`\n${label}:`, log.slice(0, 14).join(' → '));
  console.log('  minsta avstånd', minD.toFixed(1), '· anfall', evs.filter(e => e.e === 'catk').length, '·', evs.filter(e => e.e === 'msg').map(e => e.text).join(' | '));
}
run('Natt 1, i mörkret (bara tittar)', [38, 0], 1, 100);
run('Natt 2, i mörkret', [38, 0], 2, 90);
run('Natt 2, i ljuset vid elden', [2, 2], 2, 90);
run('Natt 2, i mörkret med fackla', [38, 0], 2, 90, true);
