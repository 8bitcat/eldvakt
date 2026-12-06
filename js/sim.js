// ELDVAKT — spelreglerna. Körs bara hos värden (den som spelar ensam är sin egen värd).
// Värden äger elden, tiden, skogens saker och väsendena. Varje spelare äger sin egen position.
import { C, CRAFTS, CR_TYPES, RAE } from './config.js';

export class Sim {
  constructor(world, emit) {
    this.w = world;
    this.emit = emit;            // (händelse) → skickas till alla
    this.t = 0; this.day = 1; this.phase = 'day'; this.pt = 0;
    this.fire = { fuel: C.FUEL_START, fed: 0, lvl: 1 };
    this.beacons = world.beacons.map(() => ({ w: 0, lit: false }));
    this.hp = world.objs.map(o => o.hp);
    this.gone = new Uint8Array(world.objs.length);
    this.regrow = [];
    this.pl = {};
    this.cr = []; this.cid = 1; this.spawns = [];
    this.over = null; this.winT = 0; this.fireOutSaid = false;
    this.left = {};               // spelare som tappat kontakten, efter nyckel – får tillbaka sina saker
  }

  // ---------------------------------------------------------------- spelare
  addPlayer(id, name, color, key) {
    const n = Object.keys(this.pl).length, a = n * 1.1 + 0.6;
    this.pl[id] = { k: key, n: name, c: color, x: Math.cos(a) * 3.2, z: Math.sin(a) * 3.2, r: 0, mv: 0, sw: 0, tool: 'axe',
      hp: 100, hu: 100, wood: 0, food: 1, scrap: 0, cap: C.WOOD_CAP, tools: {}, down: false, downT: 0 };
    const p = this.pl[id], s = key && this.left[key];
    if (s) { delete this.left[key]; Object.assign(p, { hp: s.hp, hu: s.hu, wood: s.wood, food: s.food, scrap: s.scrap, cap: s.cap, tools: { ...s.tools } }); p.back = true; }
    return p;
  }
  removePlayer(id) { const p = this.pl[id]; if (p && p.k) this.left[p.k] = this.keep(p); delete this.pl[id]; }
  keep(p) { return { n: p.n, hp: Math.max(40, p.hp), hu: Math.max(30, p.hu), wood: p.wood, food: p.food, scrap: p.scrap, cap: p.cap, tools: { ...p.tools } }; }
  save() {
    const players = { ...this.left };
    for (const id in this.pl) { const p = this.pl[id]; if (p.k) players[p.k] = this.keep(p); }
    return { t: this.t, day: this.day, phase: this.phase, pt: this.pt, fire: { ...this.fire }, beacons: this.beacons.map(b => ({ ...b })),
      hp: Array.from(this.hp), gone: this.goneList(), regrow: this.regrow.map(r => ({ ...r })), players,
      cr: this.cr.map(c => ({ ...c })), cid: this.cid, spawns: this.spawns.map(s => ({ ...s })) };
  }
  load(o) {
    Object.assign(this, { t: o.t, day: o.day, phase: o.phase, pt: o.pt, fire: o.fire, beacons: o.beacons, regrow: o.regrow,
      cr: o.cr, cid: o.cid, spawns: o.spawns, left: o.players || {} });
    o.hp.forEach((v, i) => { if (i < this.hp.length) this.hp[i] = v; });
    for (const i of o.gone) if (i < this.gone.length) this.gone[i] = 1;
  }
  setPos(id, m) {
    const p = this.pl[id];
    if (!p || p.down) return;
    p.x = m.x; p.z = m.z; p.r = m.r; p.mv = m.mv; p.sw = m.sw; p.tool = m.tool;
  }
  say(id, text) { this.emit({ e: 'msg', to: id, text }); }
  gain(id, text) { this.emit({ e: 'gain', to: id, text }); }

  fireRadius() {
    const f = this.fire;
    return f.fuel <= 0 ? 0 : (7 + f.lvl * 2.2) * (0.55 + 0.45 * Math.min(1, f.fuel / 60));
  }
  litCount() { return this.beacons.filter(b => b.lit).length; }
  beaconNeed() { return C.BEACON_COST[Math.min(this.litCount(), C.BEACON_COST.length - 1)]; }

  // ---------------------------------------------------------------- det spelarna gör
  action(id, a) {
    const p = this.pl[id];
    if (!p || p.down || this.over) return;
    if (a.k === 'eat') {
      if (p.food > 0 && p.hu < 96) { p.food--; p.hu = Math.min(100, p.hu + C.FOOD_VALUE); this.emit({ e: 'eat', pid: id }); }
      return;
    }
    if (a.k === 'craft') {
      const c = CRAFTS.find(x => x.id === a.id);
      if (!c || p.tools[c.id]) return;
      if (this.fire.lvl < c.lvl) return this.say(id, `Elden måste vara nivå ${c.lvl} först.`);
      if (p.wood < c.wood || p.scrap < c.scrap) return this.say(id, 'Du har inte allt som behövs.');
      p.wood -= c.wood; p.scrap -= c.scrap; p.tools[c.id] = 1;
      if (c.id === 'bag') p.cap = C.WOOD_CAP_BAG;
      this.emit({ e: 'craft', pid: id, id: c.id });
      this.say(id, `Du byggde: ${c.name}.`);
      return;
    }
    if (a.k !== 'use') return;
    const dist = (x, z) => Math.hypot(p.x - x, p.z - z);
    if (a.t === 'fire') {
      if (dist(0, 0) > 5 || p.wood <= 0) return;
      const n = p.wood; p.wood = 0;
      this.feed(n, id);
    } else if (a.t === 'beacon') {
      const b = this.beacons[a.i], pos = this.w.beacons[a.i];
      if (!b || b.lit || dist(pos.x, pos.z) > 6 || p.wood <= 0) return;
      const lvlNeed = this.litCount() + 1;
      if (this.fire.lvl < lvlNeed) return this.say(id, `Lägerelden måste vara nivå ${lvlNeed} innan nästa vårdkase kan tändas.`);
      const need = this.beaconNeed(), n = Math.min(p.wood, need - b.w);
      p.wood -= n; b.w += n;
      if (b.w >= need) {
        b.lit = true;
        this.emit({ e: 'beacon', i: a.i, lit: true });
        const left = this.beacons.length - this.litCount();
        this.say(undefined, left ? `En vårdkase brinner! ${left} kvar.` : 'Alla fyra vårdkasar brinner!');
      } else {
        this.emit({ e: 'beacon', i: a.i, lit: false });
        this.gain(id, `${b.w}/${need} ved i vårdkasen`);
      }
    } else if (a.t === 'cre') {
      const c = this.cr.find(x => x.id === a.id);
      if (!c || dist(c.x, c.z) > 4.5) return;
      const dmg = p.tools.spear ? 3 : p.tools.axe2 ? 2 : 1;
      c.hp -= dmg; c.stun = 0.35;
      if (c.type === 'rae') { c.st = RAE.FLEE; c.tt = 4; c.stun = 0.2; }   // ett slag driver bort det en stund
      const d = dist(c.x, c.z) || 1, kb = c.type === 'troll' ? 0.5 : c.type === 'rae' ? 0.4 : 1.6;
      c.x += (c.x - p.x) / d * kb; c.z += (c.z - p.z) / d * kb;
      this.emit({ e: 'chit', id: c.id });
    } else if (a.t === 'obj') {
      const o = this.w.objs[a.id];
      if (!o || this.gone[o.id] || dist(o.x, o.z) > 5.5) return;
      if (o.kind === 'tree') {
        if (p.wood >= p.cap) return this.say(id, 'Ryggsäcken är full. Lämna veden vid elden.');
        this.hp[o.id] -= p.tools.axe2 ? 2 : 1;
        this.emit({ e: 'hit', id: o.id });
        if (this.hp[o.id] <= 0) {
          const n = Math.min(o.wood, p.cap - p.wood);
          p.wood += n; this.remove(o, C.REGROW_TREE); this.gain(id, `+${n} ved`);
        }
      } else if (o.kind === 'bush') {
        if (p.food >= C.FOOD_CAP) return this.say(id, 'Du kan inte bära mer mat.');
        p.food = Math.min(C.FOOD_CAP, p.food + 2); this.remove(o, C.REGROW_BUSH); this.gain(id, '+2 bär');
      } else if (o.kind === 'mush') {
        if (p.food >= C.FOOD_CAP) return this.say(id, 'Du kan inte bära mer mat.');
        p.food++; this.remove(o, C.REGROW_MUSH); this.gain(id, '+1 svamp');
      } else if (o.kind === 'scrap') {
        this.hp[o.id]--; this.emit({ e: 'hit', id: o.id });
        if (this.hp[o.id] <= 0) { p.scrap += 2; this.remove(o, 0); this.gain(id, '+2 skrot'); }
      } else if (o.kind === 'chest') {
        p.scrap += 3; p.food = Math.min(C.FOOD_CAP, p.food + 2); this.remove(o, 0); this.gain(id, '+3 skrot, +2 mat');
      }
    }
  }
  remove(o, regrow) {
    this.gone[o.id] = 1;
    if (regrow) this.regrow.push({ id: o.id, at: this.t + regrow });
    this.emit({ e: 'gone', id: o.id });
  }
  feed(n, id) {
    const f = this.fire;
    f.fuel = Math.min(C.FUEL_MAX, f.fuel + n * C.WOOD_FUEL);
    f.fed += n;
    this.fireOutSaid = false;
    this.emit({ e: 'feed', n });
    this.gain(id, `+${n} ved på elden`);
    while (f.lvl < C.FIRE_LEVELS.length && f.fed >= C.FIRE_LEVELS[f.lvl]) {
      f.lvl++;
      this.emit({ e: 'lvl', lvl: f.lvl });
      this.say(undefined, `Elden växer! Nivå ${f.lvl}. Titta vad du kan bygga vid arbetsbänken.`);
    }
  }

  // ---------------------------------------------------------------- ljus
  lights(forType) {
    const l = [];
    const r = this.fireRadius();
    if (r > 0) l.push({ x: 0, z: 0, r });
    this.beacons.forEach((b, i) => { if (b.lit) l.push({ x: this.w.beacons[i].x, z: this.w.beacons[i].z, r: C.BEACON_R }); });
    return l;
  }
  lightAt(L, x, z, margin) {
    for (const l of L) if (Math.hypot(x - l.x, z - l.z) < l.r + margin) return l;
    return null;
  }

  // ---------------------------------------------------------------- tiden går
  step(dt) {
    if (this.over) return;
    this.t += dt;
    const len = this.phase === 'day' ? C.DAY_LEN : C.NIGHT_LEN;
    this.pt += dt / len;
    if (this.pt >= 1) {
      this.pt = 0;
      if (this.phase === 'day') {
        this.phase = 'night';
        this.planNight();
        this.emit({ e: 'phase', phase: 'night', day: this.day });
        this.say(undefined, `Natt ${this.day}. Håll dig i ljuset.`);
      } else {
        this.phase = 'day'; this.day++;
        this.emit({ e: 'phase', phase: 'day', day: this.day });
        this.say(undefined, `Gryning. Dag ${this.day}.`);
      }
    }
    const night = this.phase === 'night';
    const f = this.fire;
    if (f.fuel > 0) {
      f.fuel = Math.max(0, f.fuel - dt * (night ? C.BURN_NIGHT : C.BURN_DAY));
      if (f.fuel <= 0 && !this.fireOutSaid) { this.fireOutSaid = true; this.say(undefined, 'Elden har slocknat! Lägg på ved.'); }
    }
    const L = this.lights(), ids = Object.keys(this.pl);
    let allDown = ids.length > 0;
    for (const id of ids) {
      const p = this.pl[id];
      if (p.down) {
        p.downT -= dt;
        if (p.downT <= 0 && f.fuel > 0) {
          p.down = false; p.hp = 60; p.hu = Math.max(p.hu, 40); p.x = 2.4; p.z = 2.4;
          f.fuel = Math.max(1, f.fuel - C.RESPAWN_FUEL);
          this.emit({ e: 'up', pid: id });
          this.say(id, 'Elden väckte dig. Det kostade lite av glöden.');
        }
        continue;
      }
      allDown = false;
      p.hu = Math.max(0, p.hu - dt * C.HUNGER_RATE);
      if (p.hu <= 0) this.hurt(id, dt * 0.8, true);
      else if (p.hp < 100 && p.hu > 15 && this.lightAt(L, p.x, p.z, 0)) p.hp = Math.min(100, p.hp + dt * 3);
    }
    if (allDown && f.fuel <= 0) { this.over = 'lost'; this.emit({ e: 'over', won: false }); return; }
    if (this.litCount() === this.beacons.length) {
      this.winT += dt;
      if (this.winT > 2.5) { this.over = 'won'; this.emit({ e: 'over', won: true }); return; }
    }
    while (this.regrow.length && this.regrow[0].at <= this.t) {
      const r = this.regrow.shift(), o = this.w.objs[r.id];
      // växer inte tillbaka mitt framför någon
      if (ids.some(id => Math.hypot(this.pl[id].x - o.x, this.pl[id].z - o.z) < 9)) { r.at = this.t + 20; this.regrow.push(r); this.regrow.sort((a, b) => a.at - b.at); continue; }
      this.gone[o.id] = 0; this.hp[o.id] = o.hp; this.emit({ e: 'back', id: o.id });
    }
    this.stepCreatures(dt, night, L);
  }

  hurt(id, dmg, quiet) {
    const p = this.pl[id];
    if (!p || p.down) return;
    p.hp -= dmg;
    if (!quiet) this.emit({ e: 'hurt', pid: id });
    if (p.hp <= 0) {
      p.hp = 0; p.down = true; p.downT = C.RESPAWN_S;
      this.emit({ e: 'down', pid: id });
      this.say(undefined, `${p.n} föll i mörkret.`);
    }
  }

  // ---------------------------------------------------------------- skogens väsen
  planNight() {
    const n = this.day, players = Math.max(1, Object.keys(this.pl).length);
    const skuggor = Math.min(26, 3 + n * 2 + (players - 1) * 2);
    const troll = n >= 3 ? Math.min(4, Math.floor((n - 1) / 2)) : 0;
    this.spawns = []; this.raeSaid = false;
    for (let i = 0; i < skuggor; i++) this.spawns.push({ at: 0.04 + 0.6 * i / skuggor, type: 'skugga' });
    for (let i = 0; i < troll; i++) this.spawns.push({ at: 0.25 + 0.4 * i / troll, type: 'troll' });
    // Rået: första natten bara tittar det, sedan jagar det – två stycken från natt 5
    if (n === 1) this.spawns.push({ at: 0.22, type: 'rae', shy: true });
    else { this.spawns.push({ at: 0.06, type: 'rae' }); if (n >= 5) this.spawns.push({ at: 0.45, type: 'rae' }); }
    this.spawns.sort((a, b) => a.at - b.at);
  }
  spawn(type, L, shy) {
    const ids = Object.keys(this.pl).filter(id => !this.pl[id].down);
    const tid = ids.length ? ids[Math.floor(Math.random() * ids.length)] : null;
    const t = tid ? this.pl[tid] : { x: 0, z: 0 };
    const rae = type === 'rae';
    for (let k = 0; k < 16; k++) {
      const a = Math.random() * 6.283, d = rae ? 52 + Math.random() * 12 : 30 + Math.random() * 14;
      const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
      if (Math.hypot(x, z) > C.WORLD_R + 6 || this.lightAt(L, x, z, 6)) continue;
      this.cr.push({ id: this.cid++, type, x, z, rot: 0, hp: type === 'troll' ? 12 + this.day : rae ? 30 + this.day * 3 : 3 + Math.floor(this.day / 4),
        cd: 1, stun: 0, dir: Math.random() < 0.5 ? 1 : -1, dash: 2 + Math.random() * 3, dashing: 0, flee: 0,
        ...(rae ? { st: RAE.STALK, tt: 0, stareT: 0, tgt: tid, shy: !!shy } : {}) });
      if (rae && !this.raeSaid) { this.raeSaid = true; this.say(undefined, shy ? 'Hör du? Något går i skogen …' : 'Det knakar i skogen. Rået är på väg.'); }
      return;
    }
  }

  // Rået: hörs på långt håll, smyger närmare, stannar och stirrar med röda ögon, rusar sedan fram.
  // Ljuset stoppar det. Ett slag eller en fackla nära driver bort det en stund.
  stepRae(c, dt, L) {
    let t = c.tgt && this.pl[c.tgt];
    if (!t || t.down) {
      const ids = Object.keys(this.pl).filter(id => !this.pl[id].down);
      c.tgt = ids.length ? ids[Math.floor(Math.random() * ids.length)] : null;
      t = c.tgt && this.pl[c.tgt];
      if (!t) { c.st = RAE.AWAY; c.tt = 5; return; }
    }
    const dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz) || 1;
    const tLit = this.lightAt(L, t.x, t.z, 0.6);
    let vx = 0, vz = 0, sp = 0;
    c.flee = 0;
    if (c.st !== RAE.FLEE && c.st !== RAE.AWAY && this.lightAt(L, c.x, c.z, 0)) { c.st = RAE.FLEE; c.tt = 4; c.hp -= 2; }
    if (c.st === RAE.STALK) {
      // går mot en plats snett åt sidan om spelaren, så att det står i bild (kameran tittar alltid norrut)
      sp = C.RAE_STALK;
      const side = c.x >= t.x ? 1 : -1, gx = t.x + side * 9.5 - c.x, gz = t.z + 0.5 - c.z, gd = Math.hypot(gx, gz) || 1;
      vx = gx / gd; vz = gz / gd;
      if (d < 26 && gd < 1.5) { vx = 0; vz = 0; }
      const block = this.lightAt(L, c.x + vx * 3, c.z + vz * 3, 1.5);
      if (block) {                         // stryker runt ljuset i stället för att gå in
        const rx = c.x - block.x, rz = c.z - block.z, rd = Math.hypot(rx, rz) || 1;
        vx = -rz / rd * c.dir; vz = rx / rd * c.dir;
      }
      if (d < C.RAE_STARE_D + (c.shy ? 2 : 0) && (Math.abs(dz) < 4.5 || d < 9)) {
        c.st = RAE.STARE; c.tt = c.shy ? 7 : 3.2 + Math.random() * 3; c.stareT = 0;
        this.emit({ e: 'rae', k: 'stare', id: c.id });
      }
      if (vx || vz) c.rot = Math.atan2(vx, vz);
    } else if (c.st === RAE.STARE) {
      c.tt -= dt; c.stareT += dt;
      c.rot = Math.atan2(dx, dz);
      if (c.shy) { if (c.tt <= 0) { c.st = RAE.FLEE; c.tt = 6; } }
      else if (!tLit && (c.tt <= 0 || d < 7)) {
        c.st = RAE.RUN; c.tt = 5; c.roll = Math.random();
        this.emit({ e: 'rae', k: 'run', id: c.id });
      } else if (tLit && c.stareT > 13) { c.st = RAE.FLEE; c.tt = 5; }   // ger upp när man stannar i ljuset
      if (d > C.RAE_STARE_D + 9) c.st = RAE.STALK;
    } else if (c.st === RAE.RUN) {
      c.tt -= dt;
      sp = C.RAE_RUN + Math.min(2, this.day * 0.15);
      vx = dx / d; vz = dz / d;
      c.rot = Math.atan2(dx, dz);
      if (this.lightAt(L, c.x + vx * 1.2, c.z + vz * 1.2, 0)) { c.st = RAE.STARE; c.tt = 2.5; c.stareT = 6; sp = 0; }   // tvärstannar vid ljuskanten
      else if (t.tools.torch && d < C.TORCH_R + 1.5 && c.roll < 0.7) { c.st = RAE.FLEE; c.tt = 4; this.emit({ e: 'rae', k: 'shy', id: c.id }); }   // facklan skrämmer bort det oftast
      else if (d < 1.8) {
        this.emit({ e: 'catk', id: c.id });
        this.hurt(c.tgt, C.RAE_DMG);
        c.st = RAE.FLEE; c.tt = 5;
      } else if (c.tt <= 0) { c.st = RAE.STARE; c.tt = 2; }
    } else if (c.st === RAE.FLEE) {
      c.tt -= dt; c.flee = 1;
      sp = 7;
      vx = -dx / d; vz = -dz / d;
      c.rot = Math.atan2(vx, vz);
      if (c.tt <= 0 && d > 30) { c.st = RAE.AWAY; c.tt = 14 + Math.random() * 14; c.tgt = null; }
    } else {                               // borta en stund, sedan börjar det om
      c.tt -= dt;
      if (c.tt <= 0) { c.st = RAE.STALK; c.dir = Math.random() < 0.5 ? 1 : -1; }
    }
    c.x += vx * sp * dt; c.z += vz * sp * dt;
    const r = Math.hypot(c.x, c.z);
    if (r > C.WORLD_R + 8) { c.x *= (C.WORLD_R + 8) / r; c.z *= (C.WORLD_R + 8) / r; }
  }
  stepCreatures(dt, night, L) {
    if (night) while (this.spawns.length && this.spawns[0].at <= this.pt) { const s = this.spawns.shift(); this.spawn(s.type, L, s.shy); }
    const pls = Object.entries(this.pl).filter(([, p]) => !p.down);
    for (const c of this.cr) {
      const troll = c.type === 'troll';
      if (!night) {                       // gryningen bränner bort dem
        c.hp -= dt * (troll ? 5 : c.type === 'rae' ? 14 : 3); c.flee = 1;
        if (c.type === 'rae') c.st = RAE.FLEE;
        const d = Math.hypot(c.x, c.z) || 1;
        c.x += c.x / d * 3 * dt; c.z += c.z / d * 3 * dt; c.rot = Math.atan2(c.x, c.z);
        continue;
      }
      c.cd -= dt;
      if (c.stun > 0) { c.stun -= dt; continue; }
      if (c.type === 'rae') { this.stepRae(c, dt, L); continue; }
      let best = null, bid = null, bd = 1e9;
      for (const [id, p] of pls) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < bd) { bd = d; best = p; bid = id; } }
      const sp = troll ? 2.4 : 3.9 + Math.min(1.3, this.day * 0.12);
      let vx = 0, vz = 0;
      const inL = this.lightAt(L, c.x, c.z, 0);
      c.flee = 0;
      if (inL) {                          // hamnat i ljuset: ut igen, och det svider
        const dx = c.x - inL.x, dz = c.z - inL.z, d = Math.hypot(dx, dz) || 1;
        vx = dx / d * sp * 1.4; vz = dz / d * sp * 1.4;
        c.hp -= dt * (troll ? 1.5 : 3); c.flee = 1;
      } else if (best) {
        const dx = best.x - c.x, dz = best.z - c.z, d = bd || 1;
        if (d > 1.15) { vx = dx / d * sp; vz = dz / d * sp; }
        // facklan: skuggorna tvekar och gör bara utfall då och då
        let block = this.lightAt(L, c.x + vx * 0.4, c.z + vz * 0.4, 0.5);
        if (!block && !troll && best.tools.torch && d < C.TORCH_R) {
          c.dash -= dt;
          if (c.dash <= 0) { c.dashing = 1.1; c.dash = 3 + Math.random() * 2.5; }
          if (c.dashing > 0) c.dashing -= dt; else block = { x: best.x, z: best.z };
        }
        if (block) {                      // stryker runt ljuskanten
          const rx = c.x - block.x, rz = c.z - block.z, rd = Math.hypot(rx, rz) || 1;
          vx = -rz / rd * sp * 0.55 * c.dir; vz = rx / rd * sp * 0.55 * c.dir;
          if (Math.random() < dt * 0.25) c.dir *= -1;
        } else if (d < 1.7 && c.cd <= 0) {
          c.cd = troll ? 1.8 : 1.25;
          this.emit({ e: 'catk', id: c.id });
          this.hurt(bid, troll ? 24 : 10);
        }
        c.rot = Math.atan2(dx, dz);
      }
      c.x += vx * dt; c.z += vz * dt;
      if (c.flee) c.rot = Math.atan2(vx, vz);
    }
    for (let i = 0; i < this.cr.length; i++) for (let j = i + 1; j < this.cr.length; j++) {   // trängs inte
      const a = this.cr[i], b = this.cr[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = 1.3;
      if (d < m && d > 0.001) { const k = (m - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
    }
    for (let i = this.cr.length - 1; i >= 0; i--) if (this.cr[i].hp <= 0) {
      const c = this.cr[i];
      this.emit({ e: 'cdie', id: c.id, x: c.x, z: c.z });
      this.cr.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- det som skickas till alla
  snapshot() {
    const r1 = v => Math.round(v * 100) / 100;
    const pl = {};
    for (const id in this.pl) {
      const p = this.pl[id];
      pl[id] = { n: p.n, c: p.c, x: r1(p.x), z: r1(p.z), r: r1(p.r), mv: p.mv, sw: p.sw, tool: p.tool, hp: Math.round(p.hp), hu: Math.round(p.hu),
        wood: p.wood, food: p.food, scrap: p.scrap, cap: p.cap, tools: p.tools, down: p.down, downT: Math.ceil(p.downT) };
    }
    return {
      t: r1(this.t), day: this.day, phase: this.phase, pt: Math.round(this.pt * 1000) / 1000,
      fire: { fuel: r1(this.fire.fuel), lvl: this.fire.lvl, fed: this.fire.fed, r: r1(this.fireRadius()),
        next: C.FIRE_LEVELS[this.fire.lvl] || 0 },
      beacons: this.beacons.map(b => ({ w: b.w, lit: b.lit })), need: this.beaconNeed(),
      pl, cr: this.cr.map(c => [c.id, CR_TYPES.indexOf(c.type), r1(c.x), r1(c.z), r1(c.rot), c.flee, c.st || 0]),
      over: this.over,
    };
  }
  goneList() { const l = []; for (let i = 0; i < this.gone.length; i++) if (this.gone[i]) l.push(i); return l; }
}
