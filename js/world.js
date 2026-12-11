// ELDVAKT — skogen. Samma frö ger samma skog hos alla spelare, så bara ändringar skickas över nätet.
import { C, TREES } from './config.js';

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function makeWorld(seed) {
  const rnd = mulberry32(seed);
  const objs = [];     // sådant man kan hugga, plocka eller krocka med (id = index)
  const decor = [];    // gräs, ormbunkar, blommor – bara att titta på
  const fixtures = []; // lägret och vårdkasarna
  const beacons = [];

  fixtures.push({ type: 'campfire', x: 0, z: 0, rot: 0, r: 1.2 });
  fixtures.push({ type: 'tent', x: -6.6, z: -3.6, rot: 2.1, r: 1.8 });
  fixtures.push({ type: 'tent', x: 5.8, z: -5.6, rot: -2.4, r: 1.8 });
  fixtures.push({ type: 'workbench', x: 6.2, z: 3.4, rot: -1.0, r: 1.05 });
  fixtures.push({ type: 'logpile', x: -5.2, z: 4.6, rot: 0.5, r: 0.95 });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const b = { x: Math.cos(a) * C.BEACON_DIST, z: Math.sin(a) * C.BEACON_DIST };
    beacons.push(b);
    fixtures.push({ type: 'beacon', x: b.x, z: b.z, rot: a, r: 1.65, beacon: i });
    fixtures.push({ type: 'runestone', x: b.x + Math.cos(a + 1.9) * 3.6, z: b.z + Math.sin(a + 1.9) * 3.6, rot: -a + 0.6, r: 0.7, rune: i });
  }

  // fyra delar av skogen, en per vårdkase: en gravhög med skattkista, vakter och en boss längre ut
  const ITEMS = ['lantern', 'mail', 'boots', 'amulet'];
  const BOSSES = ['stentroll', 'vattekung', 'raemor', 'skuggfurste'];
  const areas = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, bc = beacons[i];
    const ta = a - 0.6 - rnd() * 0.15, tr = 50 + rnd() * 6;
    const tx = Math.cos(ta) * tr, tz = Math.sin(ta) * tr;
    const dx = -tx / tr, dz = -tz / tr;                     // gravhögens port vänd mot lägret
    fixtures.push({ type: 'barrow', x: tx, z: tz, rot: Math.atan2(dx, dz), r: 2.3 });
    const chest = { x: tx + dx * 3.2, z: tz + dz * 3.2 };
    const la = a + 0.5 + rnd() * 0.15, lr = 95;
    const lair = { x: Math.cos(la) * lr, z: Math.sin(la) * lr };
    fixtures.push({ type: 'lair', x: lair.x, z: lair.z, rot: rnd() * 6.283, r: 0.45 });
    const posts = [];
    const nb = 2 + i;                                       // vårdkasarna vaktas av 2, 3, 4 och 5 vättar
    for (let k = 0; k < nb; k++) { const pa = a + Math.PI + (k - (nb - 1) / 2) * 0.55; posts.push({ x: bc.x + Math.cos(pa) * 6.5, z: bc.z + Math.sin(pa) * 6.5, type: 'vatte', beacon: i }); }
    if (i >= 2) posts.push({ x: bc.x + Math.cos(a) * 4, z: bc.z + Math.sin(a) * 4, type: 'troll', beacon: i });
    for (let k = 0; k < 3; k++) { const pa = k * 2.1 + a; posts.push({ x: chest.x + Math.cos(pa) * 4.2, z: chest.z + Math.sin(pa) * 4.2, type: 'vatte' }); }
    posts.push({ x: lair.x, z: lair.z, type: BOSSES[i], boss: i });
    areas.push({ i, chest, lair, posts, item: ITEMS[i], boss: BOSSES[i] });
  }

  // rutnät för avståndskoll
  const cell = 4, grid = new Map();
  const key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  const put = (x, z, r) => { const k = key(x, z); (grid.get(k) || grid.set(k, []).get(k)).push([x, z, r]); };
  const free = (x, z, r) => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = grid.get((cx + i) + ',' + (cz + j));
      if (l) for (const [px, pz, pr] of l) if (Math.hypot(px - x, pz - z) < r + pr) return false;
    }
    return true;
  };
  for (const f of fixtures) put(f.x, f.z, f.r + (f.type === 'beacon' ? 3.2 : f.type === 'lair' ? 6 : f.type === 'barrow' ? 3 : 1.2));
  for (const ar of areas) put(ar.chest.x, ar.chest.z, 2.2);

  function scatter(count, spacing, minD, maxD, make, dense) {
    let placed = 0, tries = 0;
    while (placed < count && tries++ < count * 40) {
      const d = Math.sqrt(rnd()) * maxD, a = rnd() * Math.PI * 2;
      if (d < minD) continue;
      if (dense && rnd() > Math.min(1, 0.22 + (d - minD) / 34)) continue;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!free(x, z, spacing)) continue;
      put(x, z, spacing);
      make(x, z);
      placed++;
    }
  }
  const add = (o) => { o.id = objs.length; objs.push(o); return o; };

  const treeTypes = ['pine_a', 'pine_a', 'pine_b', 'pine_b', 'pine_c', 'birch'];
  scatter(560, 1.35, C.CAMP_R + 1, C.WORLD_R, (x, z) => {
    const type = treeTypes[Math.floor(rnd() * treeTypes.length)], t = TREES[type];
    const s = 0.85 + rnd() * 0.4;
    add({ type, kind: 'tree', x, z, rot: rnd() * 6.283, s, r: t.r * s, hp: t.hp, wood: t.wood });
  }, true);
  scatter(80, 1.4, C.CAMP_R + 2, C.WORLD_R, (x, z) => {
    const big = rnd() < 0.55, s = 0.8 + rnd() * 0.7;
    add({ type: big ? 'rock_a' : 'rock_b', kind: 'rock', x, z, rot: rnd() * 6.283, s, r: (big ? 1.1 : 0.62) * s, hp: 0 });
  });
  scatter(48, 1.1, C.CAMP_R + 1, C.WORLD_R - 4, (x, z) => {
    add({ type: 'bush_berries', kind: 'bush', x, z, rot: rnd() * 6.283, s: 0.9 + rnd() * 0.3, r: 0, hp: 1 });
  });
  scatter(44, 0.7, C.CAMP_R + 3, C.WORLD_R - 4, (x, z) => {
    add({ type: 'mushroom', kind: 'mush', x, z, rot: rnd() * 6.283, s: 1.2 + rnd() * 0.5, r: 0, hp: 1 });
  });
  scatter(26, 1.3, 24, C.WORLD_R - 6, (x, z) => {
    add({ type: 'scrap', kind: 'scrap', x, z, rot: rnd() * 6.283, s: 1, r: 0.75, hp: 3 });
  });
  scatter(11, 1.2, 30, C.WORLD_R - 6, (x, z) => {
    add({ type: 'chest', kind: 'chest', x, z, rot: rnd() * 6.283, s: 1, r: 0.6, hp: 1 });
  });
  for (const ar of areas) ar.chestId = add({ type: 'treasure', kind: 'treasure', x: ar.chest.x, z: ar.chest.z, rot: Math.atan2(-ar.chest.x, -ar.chest.z), s: 1, r: 0.85, hp: 1, item: ar.item }).id;
  // två skrothögar och bär nära lägret så första dagen kommer igång
  for (const [x, z] of [[13, -9], [-12, 12]]) add({ type: 'scrap', kind: 'scrap', x, z, rot: rnd() * 6, s: 1, r: 0.75, hp: 3 });
  for (const [x, z] of [[-11, -10], [10, 11], [-14, 2]]) add({ type: 'bush_berries', kind: 'bush', x, z, rot: rnd() * 6, s: 1, r: 0, hp: 1 });

  const dec = (type, n, minD) => {
    for (let i = 0; i < n; i++) {
      const d = minD + Math.sqrt(rnd()) * (C.WORLD_R + 6 - minD), a = rnd() * 6.283;
      decor.push({ type, x: Math.cos(a) * d, z: Math.sin(a) * d, rot: rnd() * 6.283, s: 0.8 + rnd() * 0.7 });
    }
  };
  dec('grass', 1100, 3); dec('fern', 260, 12); dec('flower_w', 70, 5); dec('flower_b', 60, 5); dec('flower_y', 70, 5);

  // tät granvägg runt skogen
  const wall = [];
  for (let i = 0; i < 300; i++) {
    const a = rnd() * 6.283, d = C.WORLD_R + 2.5 + rnd() * 20;
    wall.push({ type: rnd() < 0.6 ? 'pine_b' : 'pine_a', x: Math.cos(a) * d, z: Math.sin(a) * d, rot: rnd() * 6.283, s: 1.1 + rnd() * 0.7 });
  }

  // rutnät för krockar och för att hitta närmaste sak
  const og = new Map(), OC = 6;
  const okey = (x, z) => Math.floor(x / OC) * 4096 + Math.floor(z / OC);
  for (const o of objs) { const k = okey(o.x, o.z); (og.get(k) || og.set(k, []).get(k)).push(o); }
  function near(x, z, cb) {
    const cx = Math.floor(x / OC), cz = Math.floor(z / OC);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = og.get((cx + i) * 4096 + (cz + j));
      if (l) for (const o of l) cb(o);
    }
  }
  const runes = fixtures.filter(f => f.type === 'runestone').sort((a, b) => a.rune - b.rune);
  return { seed, objs, decor, fixtures, beacons, wall, near, areas, runes };
}
