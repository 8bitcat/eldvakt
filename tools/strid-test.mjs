// Provar striden: en spelare i mörkret som slår så fort det går (var 0,46:e s) mot en flock.
// Förut knuffades fienden så långt att den aldrig nådde fram. Nu ska den slå tillbaka.
// node tools/strid-test.mjs
import { makeWorld } from '../js/world.js';
import { Sim } from '../js/sim.js';

function fight({ diff = 'normal', night = 2, type = 'skugga', count = 3, tool = null, lvl = 1, secs = 40 }) {
  const w = makeWorld(11);
  const sim = new Sim(w, () => {}, { diff });
  const p = sim.addPlayer('a', 'Test', '#f00');
  if (tool) p.tools[tool] = 1;
  sim.day = night; sim.phase = 'night'; sim.pt = 0.5; sim.spawns = []; sim.fire.lvl = lvl; sim.fire.fuel = 100;
  sim.cr = [];
  const px = 60, pz = 0;                    // ute i mörkret
  sim.setPos('a', { x: px, z: pz, r: 0, mv: 0, sw: 0, tool: 'spear' });
  const L = sim.lights();
  for (let i = 0; i < count; i++) {
    if (type === 'rovare') sim.spawnRaider({ type: 'rovare', dir: 0 });
    else sim.spawn(type, L, false, { pack: 0 });
  }
  if (type === 'rovare') for (const c of sim.cr) { c.x = px + 12 + Math.random() * 4; c.z = pz + (Math.random() - 0.5) * 8; }
  const hp0 = sim.cr.map(c => c.hp);
  let taken = 0, swings = 0, cd = 0, last = p.hp, falls = 0, killT = null;
  for (let i = 0; i < secs * 20; i++) {
    sim.setPos('a', { x: px, z: pz, r: 0, mv: 0, sw: 0, tool: 'spear' });
    cd -= 0.05;
    const tgt = sim.cr.filter(c => Math.hypot(c.x - px, c.z - pz) < 2.6).sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))[0];
    if (tgt && cd <= 0) { sim.action('a', { k: 'use', t: 'cre', id: tgt.id }); swings++; cd = 0.46; }
    sim.step(0.05);
    if (p.hp < last) taken += last - p.hp;
    if (p.down) { falls++; p.down = false; p.hp = 100; }
    last = p.hp;
    if (!sim.cr.length && killT === null) killT = i / 20;
  }
  return { diff, night, type, count, tool: tool || 'yxa', liv: hp0.join('/'), slag: swings, skadaTagen: Math.round(taken), föll: falls, klartEfter: killT === null ? `ej klart (${sim.cr.length} kvar)` : killT + ' s' };
}

const rows = [
  fight({ night: 1, count: 3 }),
  fight({ night: 2, count: 3, tool: 'spear' }),
  fight({ night: 5, count: 4, tool: 'spear', lvl: 3 }),
  fight({ night: 8, count: 4, tool: 'sword', lvl: 5 }),
  fight({ night: 4, type: 'rovare', count: 4, tool: 'spear', lvl: 3 }),
  fight({ night: 5, count: 4, tool: 'spear', lvl: 3, diff: 'svar' }),
  fight({ night: 5, count: 4, tool: 'spear', lvl: 3, diff: 'mardrom' }),
];
console.table(rows);
const hitBack = rows.every(r => r.skadaTagen > 0);
console.log(hitBack ? 'OK   fienderna når fram och slår tillbaka i alla strider' : 'FEL  någon strid gav ingen skada alls');
process.exit(hitBack ? 0 : 1);
