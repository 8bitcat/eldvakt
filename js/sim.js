// Spelreglerna. Körs bara hos värden (den som spelar ensam är sin egen värd).
// Värden äger elden, tiden, skogens saker och väsendena. Varje spelare äger sin egen position.
// Text till spelarna skickas som ett par (svenska, engelska) med värden: varje spelare visar den på sitt eget språk
// (js/sprak.js). Ett värde som själv är ett par { sv, en } översätts också hos mottagaren. text = svenskan ifylld
// (för testerna och felsökning).
import { C, CRAFTS, CR_TYPES, RAE, GUARD, ITEMS, DIFF, EARN, SHOP, CHAPTERS, RUNES, RITE, WEATHER, WX_KINDS } from './config.js';
import { tt } from './sprak.js';

const fyllSv = (s, v) => !v ? s : s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? (v[k] && typeof v[k] === 'object' ? v[k].sv : String(v[k])) : m));
const DIRS = [tt('öster', 'the east'), tt('sydost', 'the south-east'), tt('söder', 'the south'), tt('sydväst', 'the south-west'), tt('väster', 'the west'),
  tt('nordväst', 'the north-west'), tt('norr', 'the north'), tt('nordost', 'the north-east')];

export class Sim {
  constructor(world, emit, opts = {}) {
    this.w = world;
    this.emit = emit;            // (händelse) → skickas till alla
    this.setDiff(opts.diff);
    this.full = !!opts.full;      // hela spelet köpt (värdens köp gäller rummet): annars stannar det efter natt 15
    this.paywall = false;         // gryningen efter natt 15 utan köpet: allt står still tills värden köper
    this.finalePending = false;   // alla vårdkasar brinner men det är för tidigt för den sista natten
    this.packA = {};              // flockarnas håll i natt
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
    this.finale = false;          // alla vårdkasar brinner: sista natten
    this.arrows = []; this.aid = 1;
    // 0.7.0: huvuduppdragen (CHAPTERS), runstenarna, slutbossen, vädret och nattens siffror till gryningen
    this.ch = 0; this.runes = [0, 0, 0, 0]; this.rite = null; this.soulsFed = 0; this.lordDead = false; this.lordHp = 0;
    this.wx = { k: 'clear', i: 0, tk: 'clear', left: 110 }; this.boltT = 8;
    this.ns = { kills: 0, wood: 0 }; this.qT = 0;
    this.spawnGuards();
  }

  // vakterna vid vårdkasarna och skatterna, och de fyra bossarna (står kvar tills de fälls)
  setDiff(k) { this.dk = DIFF[k] ? k : 'normal'; this.D = DIFF[this.dk]; }
  // nattens styrka: dagen, plus att en stor eld syns långt och lockar mer (som i genren: ju större eld, desto farligare skog).
  // Efter natt 15 växer den långsammare (logaritmiskt), så att natt 99 går att klara: natt 30 ≈ 25, natt 50 ≈ 30, natt 99 ≈ 37.
  power() {
    const n = this.day + Math.max(0, this.fire.lvl - 2), s = C.POWER_SOFT;
    return n <= s ? n : s + 8 * Math.log(1 + (n - s) / 6);
  }
  // hela spelet köpt medan spelet står vid betalrutan (eller innan): fortsätt
  unlock() { this.full = true; if (this.paywall) { this.paywall = false; this.emit({ e: 'paywall', on: false }); } }
  spawnGuards() {
    for (const ar of this.w.areas) for (const post of ar.posts) {
      if (post.beacon !== undefined && this.beacons[post.beacon].lit) continue;
      this.addGuard(post.type, post.x, post.z, { beacon: post.beacon, boss: post.boss });
    }
  }
  addGuard(type, x, z, o = {}) {
    const g = GUARD[type];
    const hp = Math.round(g.hp * this.D.hp);
    const c = { id: this.cid++, type, x, z, rot: Math.random() * 6.28, hp, mhp: hp, cd: 1, stun: 0, flee: 0,
      guard: 1, hx: x, hz: z, angry: 0, sk: 4 + Math.random() * 3, ...o };
    if (c.boss === undefined) delete c.boss;
    if (c.beacon === undefined) delete c.beacon;
    this.cr.push(c);
    return c;
  }

  // ---------------------------------------------------------------- spelare
  // kit = startsakerna spelaren köpt för silver i butiken (SHOP-id). De ges bara till en ny spelare, inte till en som
  // kommer tillbaka (sparfil, tappad kontakt): då emit 'kit' med det som användes, så att spelaren bockar av det.
  addPlayer(id, name, color, key, kit) {
    const n = Object.keys(this.pl).length, a = n * 1.1 + 0.6;
    this.pl[id] = { k: key, n: name, c: color, x: Math.cos(a) * 3.2, z: Math.sin(a) * 3.2, r: 0, mv: 0, sw: 0, tool: 'axe',
      hp: 100, hu: 100, wood: 0, food: 1, scrap: 0, cap: C.WOOD_CAP, tools: {}, down: false, downT: 0, souls: 0 };
    const p = this.pl[id], s = key && this.left[key];
    if (s) { delete this.left[key]; Object.assign(p, { hp: s.hp, hu: s.hu, wood: s.wood, food: s.food, scrap: s.scrap, cap: s.cap, tools: { ...s.tools }, souls: s.souls || 0 }); p.back = true; }
    else if (Array.isArray(kit) && kit.length) {
      const used = [];
      for (const it of SHOP) if (kit.includes(it.id)) {
        if (it.tool) { p.tools[it.tool] = 1; if (it.tool === 'bag') p.cap = C.WOOD_CAP_BAG; }
        used.push(it.id);
      }
      if (used.includes('wood')) p.wood = p.cap;
      if (used.includes('food')) p.food = Math.min(C.FOOD_CAP, p.food + 4);
      if (used.length) { p.kit = used; this.emit({ e: 'kit', to: id, used }); }
    }
    return p;
  }
  // silver till en spelare (sparas hos spelaren själv, i telefonen)
  silver(id, n, why) { if (n > 0 && this.pl[id]) this.emit({ e: 'silver', to: id, n: Math.round(n), why }); }
  silverAll(n, why) { for (const id in this.pl) this.silver(id, n, why); }
  removePlayer(id) { const p = this.pl[id]; if (p && p.k) this.left[p.k] = this.keep(p); delete this.pl[id]; }
  keep(p) { return { n: p.n, hp: Math.max(40, p.hp), hu: Math.max(30, p.hu), wood: p.wood, food: p.food, scrap: p.scrap, cap: p.cap, tools: { ...p.tools }, souls: p.souls || 0 }; }
  save() {
    const players = { ...this.left };
    for (const id in this.pl) { const p = this.pl[id]; if (p.k) players[p.k] = this.keep(p); }
    return { t: this.t, day: this.day, phase: this.phase, pt: this.pt, fire: { ...this.fire }, beacons: this.beacons.map(b => ({ ...b })),
      hp: Array.from(this.hp), gone: this.goneList(), regrow: this.regrow.map(r => ({ ...r })), players,
      cr: this.cr.map(c => ({ ...c })), cid: this.cid, spawns: this.spawns.map(s => ({ ...s })), finale: this.finale, guards: 1,
      diff: this.dk, finalePending: this.finalePending, packA: { ...this.packA }, v99: 1,
      ch: this.ch, runes: [...this.runes], soulsFed: this.soulsFed, lordDead: this.lordDead, lordHp: this.lordHp, wx: { ...this.wx }, ns: { ...this.ns } };
  }
  load(o) {
    Object.assign(this, { t: o.t, day: o.day, phase: o.phase, pt: o.pt, fire: o.fire, beacons: o.beacons, regrow: o.regrow,
      cr: o.cr, cid: o.cid, spawns: o.spawns, left: o.players || {} });
    this.setDiff(o.diff);
    this.finale = !!o.finale; this.finalePending = !!o.finalePending; this.packA = o.packA || {};
    if (!o.v99 && this.finalePending && this.day < C.LAST_NIGHT) this.finalePending = false;   // sparat när sista natten kom tidigare
    if (!o.guards) this.spawnGuards();          // sparat innan vakterna fanns
    o.hp.forEach((v, i) => { if (i < this.hp.length) this.hp[i] = v; });
    for (const i of o.gone) if (i < this.gone.length) this.gone[i] = 1;
    // 0.7.0: ett äldre sparat spel får sina delar räknade ur världen (utan fanfarer)
    this.runes = Array.isArray(o.runes) ? o.runes.slice(0, 4) : [0, 0, 0, 0];
    this.lordDead = !!o.lordDead; this.lordHp = o.lordHp || 0;
    this.soulsFed = o.soulsFed ?? this.bossesDown();
    if (o.wx && WEATHER[o.wx.k] && WEATHER[o.wx.tk]) this.wx = { ...o.wx };
    if (o.ns) this.ns = { ...o.ns };
    const lord = this.cr.find(c => c.lord);
    if (lord) { this.lordHp = lord.hp; this.cr = this.cr.filter(c => !c.lord); }   // slutbossen kommer tillbaka nästa natt
    this.ch = Math.min(CHAPTERS.length - 1, o.ch || 0);
    this.checkQuest(true);
  }

  // ---------------------------------------------------------------- huvuduppdragen
  bossesDown() { return 4 - this.cr.filter(c => c.guard && c.boss !== undefined).length; }
  // målen i en del: [id, har, behövs]. Texterna står i config.js (QUEST_GOALS).
  questGoals(ch = this.ch) {
    const id = CHAPTERS[ch] && CHAPTERS[ch].id;
    if (id === 'vardkasar') return [['fire2', Math.min(2, this.fire.lvl), 2], ['beacons', this.litCount(), 4]];
    if (id === 'skatter') return [['treasures', this.w.areas.filter(a => this.gone[a.chestId]).length, 4]];
    if (id === 'runor') return [['runes', this.runes.filter(Boolean).length, 4]];
    if (id === 'harskare') return [['bosses', this.bossesDown(), 4], ['souls', Math.min(4, this.soulsFed), 4]];
    if (id === 'morkret') return [['lord', this.lordDead ? 1 : 0, 1]];
    return [['night', Math.min(this.day, C.LAST_NIGHT), C.LAST_NIGHT]];
  }
  checkQuest(quiet) {
    while (this.ch < CHAPTERS.length - 1 && this.questGoals().every(g => g[1] >= g[2])) {
      const done = CHAPTERS[this.ch];
      this.ch++;
      if (quiet) continue;
      if (done.reward) this.silverAll(done.reward, 'chapter');
      this.emit({ e: 'chapter', ch: this.ch, done: this.ch - 1 });
      this.say(undefined, 'Del {n} klar: {namn}!', 'Part {n} complete: {namn}!', { n: this.ch, namn: done.name });
    }
  }
  runeOn(k) { return !!this.runes[RUNES.findIndex(r => r.id === k)]; }
  setPos(id, m) {
    const p = this.pl[id];
    if (!p || p.down) return;
    p.x = m.x; p.z = m.z; p.r = m.r; p.mv = m.mv; p.sw = m.sw; p.tool = m.tool;
  }
  say(id, sv, en, v) { this.emit({ e: 'msg', to: id, text: fyllSv(sv, v), k: [sv, en], ...(v ? { v } : {}) }); }
  gain(id, sv, en, v) { this.emit({ e: 'gain', to: id, text: fyllSv(sv, v), k: [sv, en], ...(v ? { v } : {}) }); }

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
      if (p.food > 0 && (p.hu < 96 || p.hp < 100)) { p.food--; p.hu = Math.min(100, p.hu + C.FOOD_VALUE); p.hp = Math.min(100, p.hp + C.EAT_HEAL); this.emit({ e: 'eat', pid: id }); }
      return;
    }
    if (a.k === 'craft') {
      const c = CRAFTS.find(x => x.id === a.id);
      if (!c || p.tools[c.id]) return;
      if (this.fire.lvl < c.lvl) return this.say(id, 'Elden måste vara nivå {n} först.', 'The fire must be level {n} first.', { n: c.lvl });
      if (p.wood < c.wood || p.scrap < c.scrap) return this.say(id, 'Du har inte allt som behövs.', 'You do not have everything you need.');
      p.wood -= c.wood; p.scrap -= c.scrap; p.tools[c.id] = 1;
      if (c.id === 'bag') p.cap = C.WOOD_CAP_BAG;
      this.emit({ e: 'craft', pid: id, id: c.id });
      this.say(id, 'Du byggde: {sak}.', 'You built: {sak}.', { sak: c.name });
      return;
    }
    if (a.k !== 'use') return;
    const dist = (x, z) => Math.hypot(p.x - x, p.z - z);
    if (a.t === 'fire') {
      if (dist(0, 0) > 3.8 + C.FIRE_R[this.fire.lvl - 1] || (p.wood <= 0 && !p.souls)) return;
      if (p.wood > 0) { const n = p.wood; p.wood = 0; this.feed(n, id); }
      if (p.souls) {                     // en eldsjäl från en boss: elden växer rejält
        const n = p.souls; p.souls = 0;
        this.soulsFed += n;
        this.fire.fuel = C.FUEL_MAX;
        this.say(undefined, '{namn} gav elden {n} × eldsjäl! Elden flammar upp.', '{namn} gave the fire {n} × fire spirit! The fire flares up.', { namn: p.n, n });
        this.feed(n * C.SOUL_FEED, id, true);
      }
    } else if (a.t === 'beacon') {
      const b = this.beacons[a.i], pos = this.w.beacons[a.i];
      if (!b || b.lit || dist(pos.x, pos.z) > 6 || p.wood <= 0) return;
      const lvlNeed = this.litCount() + 2;
      if (this.fire.lvl < lvlNeed) return this.say(id, 'Lägerelden måste vara nivå {n} innan nästa vårdkase kan tändas.', 'The campfire must be level {n} before the next beacon can be lit.', { n: lvlNeed });
      const need = this.beaconNeed(), n = Math.min(p.wood, need - b.w);
      p.wood -= n; b.w += n;
      if (b.w >= need) {
        b.lit = true;
        this.emit({ e: 'beacon', i: a.i, lit: true, pid: id });
        for (const c of this.cr) if (c.guard && c.beacon === a.i) { c.hp = 0; c.noLoot = 1; }   // ljuset driver bort vakterna
        const left = this.beacons.length - this.litCount();
        this.silverAll(EARN.beacon, 'beacon');
        if (left) this.say(undefined, 'En vårdkase brinner! Kvar: {n}.', 'A beacon is burning! Left: {n}.', { n: left });
        else this.startFinale();
      } else {
        this.emit({ e: 'beacon', i: a.i, lit: false });
        this.gain(id, '{n}/{m} ved i vårdkasen', '{n}/{m} wood in the beacon', { n: b.w, m: need });
      }
    } else if (a.t === 'rune') {             // Del 3: väck runstenen (en ritual på natten, en sten åt gången)
      const i = a.i, st = this.w.runes[i];
      if (!st || this.runes[i] || this.rite || dist(st.x, st.z) > RITE.R + 0.8) return;
      if (this.ch < 2) return this.say(id, 'Runorna sover djupt. Deras tid kommer senare.', 'The runes sleep deeply. Their time comes later.');
      if (!this.beacons[i].lit) return this.say(id, 'Tänd vårdkasen bredvid först.', 'Light the beacon next to it first.');
      if (this.phase !== 'night') return this.say(id, 'Runorna vaknar bara i mörkret. Kom tillbaka i natt.', 'The runes only wake in the dark. Come back tonight.');
      if (p.scrap < RITE.SCRAP) return this.say(id, 'Runstenen vill ha ett offer: {n} skrot.', 'The rune stone wants an offering: {n} scrap.', { n: RITE.SCRAP });
      p.scrap -= RITE.SCRAP;
      this.rite = { i, pid: id, t: 0 };
      this.emit({ e: 'rite', i, on: 1, pid: id });
      this.say(undefined, '{namn} väcker runstenen. Stå kvar och håll ut – skogen vaknar!', '{namn} is waking the rune stone. Stay close and hold out – the forest awakens!', { namn: p.n });
      // rövare kommer för att stoppa ritualen (de är inte rädda för vårdkasens ljus)
      const n = 2 + Math.round(this.power() / 4), dir = Math.random() * 6.283;
      for (let k = 0; k < n; k++) {
        const ang = dir + (k - n / 2) * 0.35, d = 17 + Math.random() * 4, archer = k % 3 === 2 && this.day >= C.ARCHER_DAY;
        this.cr.push({ id: this.cid++, type: archer ? 'bagskytt' : 'rovare', x: st.x + Math.cos(ang) * d, z: st.z + Math.sin(ang) * d, rot: 0, raider: 1,
          hp: Math.round(((archer ? 4 : 6) + this.power() * 0.6) * this.D.hp), cd: 1 + Math.random(), stun: 0, flee: 0, fa: archer ? 0 : (Math.random() - 0.5) * 2.2 });
      }
    } else if (a.t === 'cre') {
      const c = this.cr.find(x => x.id === a.id);
      if (!c || dist(c.x, c.z) > (c.boss !== undefined ? 6 : 4.5)) return;
      const dmg = p.tools.sword ? 5 : p.tools.spear ? 3 : p.tools.axe2 ? 2 : 1;
      // Liten knuff och kort ryck: fienden hinner fram igen innan nästa slag (0,46 s), så den slår tillbaka.
      // Förut (knuff 1,6 m + 0,35 s stopp) nådde den aldrig fram och kunde slås ihjäl utan risk.
      const boss = c.boss !== undefined, heavy = boss || c.type === 'troll' || c.type === 'stentroll';
      c.hp -= dmg; c.stun = heavy ? 0.04 : 0.12; c.lastHit = id;
      if (c.guard) c.angry = 1;
      if (c.type === 'rae') { c.st = RAE.FLEE; c.tt = 4; c.stun = 0.2; }   // ett slag driver bort det en stund
      const d = dist(c.x, c.z) || 1, kb = boss ? 0.05 : heavy ? 0.12 : c.type === 'rae' ? 0.4 : 0.35;
      c.x += (c.x - p.x) / d * kb; c.z += (c.z - p.z) / d * kb;
      this.emit({ e: 'chit', id: c.id });
    } else if (a.t === 'obj') {
      const o = this.w.objs[a.id];
      if (!o || this.gone[o.id] || dist(o.x, o.z) > 5.5) return;
      if (o.kind === 'tree') {
        if (p.wood >= p.cap) return this.say(id, 'Ryggsäcken är full. Lämna veden vid elden.', 'Your backpack is full. Leave the wood at the fire.');
        this.hp[o.id] -= p.tools.axe2 ? 2 : 1;
        this.emit({ e: 'hit', id: o.id });
        if (this.hp[o.id] <= 0) {
          const n = Math.min(o.wood, p.cap - p.wood);
          p.wood += n; this.remove(o, C.REGROW_TREE); this.gain(id, '+{n} ved', '+{n} wood', { n });
        }
      } else if (o.kind === 'bush') {
        if (p.food >= C.FOOD_CAP) return this.say(id, 'Du kan inte bära mer mat.', 'You cannot carry more food.');
        const n = this.runeOn('fehu') ? 3 : 2;
        p.food = Math.min(C.FOOD_CAP, p.food + n); this.remove(o, C.REGROW_BUSH); this.gain(id, '+{n} bär', '+{n} berries', { n });
      } else if (o.kind === 'mush') {
        if (p.food >= C.FOOD_CAP) return this.say(id, 'Du kan inte bära mer mat.', 'You cannot carry more food.');
        const n = this.runeOn('fehu') ? 2 : 1;
        p.food = Math.min(C.FOOD_CAP, p.food + n); this.remove(o, C.REGROW_MUSH); this.gain(id, '+{n} svamp', '+{n} mushroom', { n });
      } else if (o.kind === 'scrap') {
        this.hp[o.id]--; this.emit({ e: 'hit', id: o.id });
        if (this.hp[o.id] <= 0) { p.scrap += 2; this.remove(o, 0); this.gain(id, '+{n} skrot', '+{n} scrap', { n: 2 }); }
      } else if (o.kind === 'treasure') {
        const it = ITEMS[o.item];
        p.tools[o.item] = 1; p.scrap += 6; p.food = Math.min(C.FOOD_CAP, p.food + 3);
        this.remove(o, 0);
        this.emit({ e: 'treasure', pid: id, item: o.item });
        this.say(undefined, '{namn} hittade {sak}! {text}', '{namn} found {sak}! {text}', { namn: p.n, sak: it.name, text: it.desc });
        this.gain(id, '+{n} skrot, +{m} mat', '+{n} scrap, +{m} food', { n: 6, m: 3 });
        this.silver(id, EARN.treasure, 'treasure');
      } else if (o.kind === 'chest') {
        p.scrap += 3; p.food = Math.min(C.FOOD_CAP, p.food + 2); this.remove(o, 0); this.gain(id, '+{n} skrot, +{m} mat', '+{n} scrap, +{m} food', { n: 3, m: 2 });
      }
    }
  }
  remove(o, regrow) {
    this.gone[o.id] = 1;
    if (regrow) this.regrow.push({ id: o.id, at: this.t + regrow });
    this.emit({ e: 'gone', id: o.id });
  }
  feed(n, id, soul) {
    const f = this.fire;
    f.fuel = Math.min(C.FUEL_MAX, f.fuel + n * C.WOOD_FUEL);
    f.fed += n;
    this.fireOutSaid = false;
    if (!soul) this.ns.wood += n;
    this.emit({ e: 'feed', n, pid: id, soul: soul ? 1 : 0 });
    if (!soul) this.gain(id, '+{n} ved på elden', '+{n} wood on the fire', { n });
    const LVL = [null, null, tt('Elden växer! Nivå 2: en större eldstad. Ny sak vid arbetsbänken.', 'The fire grows! Level 2: a bigger fireplace. New item at the workbench.'),
      tt('Elden växer! Nivå 3: en härd av sten. Nya saker vid arbetsbänken.', 'The fire grows! Level 3: a stone hearth. New items at the workbench.'),
      tt('Elden växer! Nivå 4: resta stenar runt elden.', 'The fire grows! Level 4: standing stones around the fire.'),
      tt('Elden växer! Nivå 5: ett stort bål med glödande runor.', 'The fire grows! Level 5: a great bonfire with glowing runes.')];
    while (f.lvl < C.FIRE_LEVELS.length && f.fed >= C.FIRE_LEVELS[f.lvl]) {
      f.lvl++;
      this.emit({ e: 'lvl', lvl: f.lvl });
      this.say(undefined, LVL[f.lvl].sv, LVL[f.lvl].en);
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
    if (!this.full && this.day > C.FREE_NIGHTS) {        // gratis till och med natt 15: allt står still vid betalrutan
      if (!this.paywall) { this.paywall = true; this.emit({ e: 'paywall', on: true }); }
      return;
    }
    this.t += dt;
    const len = this.phase === 'day' ? C.DAY_LEN : C.NIGHT_LEN * (this.finale ? C.FINALE_LEN : 1);
    this.pt += dt / len;
    if (this.pt >= 1) {
      this.pt = 0;
      if (this.phase === 'day') {
        this.phase = 'night';
        // natt 99 är den sista natten (Carl 2026-12-09), vårdkasar eller inte
        if (this.day >= C.LAST_NIGHT && !this.finale) { this.finalePending = false; this.finale = true; this.emit({ e: 'finale' }); }
        this.planNight();
        this.emit({ e: 'phase', phase: 'night', day: this.day });
        if (this.finale) this.say(undefined, 'Den sista natten. Håll elden vid liv till gryningen!', 'The last night. Keep the fire alive until dawn!');
        else this.say(undefined, 'Natt {n}. Håll dig i ljuset.', 'Night {n}. Stay in the light.', { n: this.day });
      } else {
        if (this.finale) { this.over = 'won'; this.silverAll(EARN.win, 'win'); this.emit({ e: 'over', won: true }); return; }
        const sv = EARN.dawn + Math.min(EARN.dawnMax, this.day * EARN.dawnPerNight);
        this.silverAll(sv, 'dawn');
        // gryningens sammanfattning: natten man klarade, väsen som föll, ved på elden sedan förra gryningen
        this.emit({ e: 'dawn', night: this.day, kills: this.ns.kills, wood: this.ns.wood, silver: sv, n: Object.keys(this.pl).length });
        this.ns = { kills: 0, wood: 0 };
        this.phase = 'day'; this.day++;
        this.emit({ e: 'phase', phase: 'day', day: this.day });
        const fd = C.LAST_NIGHT;
        if (this.day >= fd) this.say(undefined, 'Gryning. Dag {n}. I natt kommer den sista natten.', 'Dawn. Day {n}. Tonight the last night comes.', { n: this.day });
        else if (!this.full && this.day > C.FREE_NIGHTS) this.say(undefined, 'Gryning. Ni har klarat {n} nätter!', 'Dawn. You have survived {n} nights!', { n: C.FREE_NIGHTS });
        else this.say(undefined, 'Gryning. Dag {n}.', 'Dawn. Day {n}.', { n: this.day });
      }
    }
    const night = this.phase === 'night';
    const f = this.fire;
    this.stepWeather(dt);
    const W = WEATHER[this.wx.k], wi = this.wx.k === 'clear' ? 0 : this.wx.i;
    // vädret: regn och storm får elden att brinna fortare (en härd av sten, nivå 3+, skyddar till hälften), Kenaz saktar ner den
    const burnK = (1 + (W.burn - 1) * wi * (f.lvl >= 3 ? 0.5 : 1)) * (this.runeOn('kenaz') ? 0.85 : 1);
    if (f.fuel > 0) {
      f.fuel = Math.max(0, f.fuel - dt * (night ? C.BURN_NIGHT : C.BURN_DAY) * burnK);
      if (f.fuel <= 0 && !this.fireOutSaid) { this.fireOutSaid = true; this.say(undefined, 'Elden har slocknat! Lägg på ved.', 'The fire has gone out! Add wood.'); }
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
          this.say(id, 'Elden väckte dig. Det kostade lite av glöden.', 'The fire woke you. It cost some of its glow.');
        }
        continue;
      }
      allDown = false;
      p.hu = Math.max(0, p.hu - dt * C.HUNGER_RATE * this.D.hunger * (1 + (W.hunger - 1) * wi));
      // läker bara mätt, och inte strax efter en träff (man kan inte stå och läka mitt i striden)
      const calm = p.hp < 100 && p.hu > 35 && this.t - (p.hurtT || -99) > C.HEAL_WAIT;
      if (p.hu <= 0) this.hurt(id, dt * 0.8, true);
      else if (calm && this.lightAt(L, p.x, p.z, 0)) p.hp = Math.min(100, p.hp + dt * C.HEAL_LIGHT * this.D.heal * (this.runeOn('sowilo') ? 1.5 : 1));
      else if (calm && p.tools.amulet) p.hp = Math.min(100, p.hp + dt * 0.6 * this.D.heal);
    }
    if (allDown && f.fuel <= 0) { this.over = 'lost'; this.emit({ e: 'over', won: false }); return; }
    while (this.regrow.length && this.regrow[0].at <= this.t) {
      const r = this.regrow.shift(), o = this.w.objs[r.id];
      // växer inte tillbaka mitt framför någon
      if (ids.some(id => Math.hypot(this.pl[id].x - o.x, this.pl[id].z - o.z) < 9)) { r.at = this.t + 20; this.regrow.push(r); this.regrow.sort((a, b) => a.at - b.at); continue; }
      this.gone[o.id] = 0; this.hp[o.id] = o.hp; this.emit({ e: 'back', id: o.id });
    }
    this.stepRite(dt);
    this.stepCreatures(dt, night, L);
    this.stepArrows(dt);
    if ((this.qT -= dt) <= 0) { this.qT = 0.5; this.checkQuest(); }
  }

  // ---------------------------------------------------------------- vädret
  // Ett väder i taget. Byte: det gamla tonar ut (i → 0), sedan tonar det nya in. Dag 1 är alltid klar.
  stepWeather(dt) {
    const w = this.wx;
    if (w.k !== w.tk) {
      w.i -= dt / 9;
      if (w.i <= 0) {
        w.i = 0; w.k = w.tk;
        const W = WEATHER[w.k];
        if (W.say) this.say(undefined, W.say.sv, W.say.en);
        else this.say(undefined, 'Vädret klarnar upp.', 'The weather clears up.');
        this.emit({ e: 'wx', k: w.k });
      }
    } else w.i = Math.min(1, w.i + dt / 9);
    if ((w.left -= dt) <= 0) {
      w.left = 70 + Math.random() * 140;
      if (this.day < 2) { w.tk = 'clear'; return; }
      const opts = WX_KINDS.filter(k => WEATHER[k].from <= this.day), sum = opts.reduce((s, k) => s + WEATHER[k].w, 0);
      let r = Math.random() * sum;
      for (const k of opts) { r -= WEATHER[k].w; if (r <= 0) { w.tk = k; break; } }
    }
    // stormen: blixten slår ner i ett träd nära någon (och den som står alldeles intill tar skada)
    if (w.k === 'storm' && w.i > 0.6 && (this.boltT -= dt) <= 0) {
      this.boltT = 5 + Math.random() * 9;
      const ids = Object.keys(this.pl).filter(id => !this.pl[id].down);
      const p = ids.length && this.pl[ids[Math.floor(Math.random() * ids.length)]];
      if (!p) return;
      let hit = null;
      this.w.near(p.x + (Math.random() - 0.5) * 16, p.z + (Math.random() - 0.5) * 16, o => {
        if (!hit && o.kind === 'tree' && !this.gone[o.id] && Math.hypot(o.x, o.z) > C.CAMP_R) hit = o;
      });
      const x = hit ? hit.x : p.x + (Math.random() - 0.5) * 24, z = hit ? hit.z : p.z + (Math.random() - 0.5) * 24;
      if (hit) this.remove(hit, C.REGROW_TREE);
      this.emit({ e: 'bolt', x, z });
      for (const id of ids) if (Math.hypot(this.pl[id].x - x, this.pl[id].z - z) < 2.4) this.hurt(id, 18);
    }
  }

  // ---------------------------------------------------------------- runstenarna: ritualen
  stepRite(dt) {
    const r = this.rite;
    if (!r) return;
    const p = this.pl[r.pid], st = this.w.runes[r.i];
    if (!p || p.down || Math.hypot(p.x - st.x, p.z - st.z) > RITE.R + 1.2 || this.phase !== 'night') {
      this.rite = null;
      this.emit({ e: 'rite', i: r.i, on: 0 });
      this.say(undefined, 'Ritualen bröts. Runstenen somnade igen.', 'The ritual was broken. The rune stone fell asleep again.');
      return;
    }
    r.t += dt;
    if (r.t < RITE.LEN) return;
    this.runes[r.i] = 1; this.rite = null;
    const R = RUNES[r.i];
    this.emit({ e: 'rune', i: r.i, pid: r.pid });
    this.say(undefined, 'Runstenen vaknar: {rune}! {text}', 'The rune stone wakes: {rune}! {text}', { rune: R.name, text: R.desc });
    this.silver(r.pid, 20, 'rune');
  }

  // ---------------------------------------------------------------- Del 5: Mörkrets herre
  spawnLord() {
    if (this.lordDead || this.cr.some(c => c.lord)) return;
    const a = Math.random() * 6.283, d = 46;
    const hp = Math.round(GUARD.morkret.hp * this.D.hp);
    this.cr.push({ id: this.cid++, type: 'morkret', x: Math.cos(a) * d, z: Math.sin(a) * d, rot: 0, hp: this.lordHp > 0 ? Math.min(hp, this.lordHp) : hp, mhp: hp,
      cd: 2, stun: 0, flee: 0, lord: 1, boss: 4, sk: 9, tp: 12 });
    this.emit({ e: 'lord' });
    this.say(undefined, 'Mörkrets herre kommer! Han är inte rädd för ljuset – försvara elden!', 'The Lord of Darkness is coming! He does not fear the light – defend the fire!');
  }
  stepLord(c, dt, night, pls) {
    const g = GUARD.morkret;
    c.cd -= dt; c.flee = 0;
    if (!night) {                                  // gryningen: han drar sig undan och kommer tillbaka nästa natt
      const r = Math.hypot(c.x, c.z) || 1;
      c.x += c.x / r * 6 * dt; c.z += c.z / r * 6 * dt; c.rot = Math.atan2(c.x, c.z); c.flee = 1;
      if (r > C.WORLD_R) { this.lordHp = c.hp; c.hp = 0; c.noLoot = 1; c.retreat = 1; }
      return;
    }
    if (c.stun > 0) { c.stun -= dt; return; }
    let best = null, bid = null, bd = 1e9;
    for (const [id, p] of pls) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < bd) { bd = d; best = p; bid = id; } }
    const chase = best && bd < 40, tx = chase ? best.x : 0, tz = chase ? best.z : 0;
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz) || 1;
    let sp = g.sp * (c.rage ? 1.3 : 1);
    if (!c.rage && c.hp < c.mhp * 0.5) {
      c.rage = 1; this.emit({ e: 'growl', id: c.id });
      this.say(undefined, '{namn} blir rasande!', '{namn} flies into a rage!', { namn: g.name });
    }
    c.rot = Math.atan2(dx, dz);
    if ((c.sk -= dt) <= 0) {                       // kallar på en flock skuggor
      c.sk = c.rage ? 10 : 14;
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * 6.283;
        this.cr.push({ id: this.cid++, type: 'skugga', x: c.x + Math.cos(a) * 3, z: c.z + Math.sin(a) * 3, rot: 0, hp: Math.round((3.5 + this.power() * 0.55) * this.D.hp),
          fa: (Math.random() - 0.5) * 2.6, cd: 1, stun: 0, dir: Math.random() < 0.5 ? 1 : -1, dash: 2, dashing: 0, flee: 0 });
      }
      this.emit({ e: 'growl', id: c.id });
    }
    if (chase && (c.tp -= dt) <= 0 && d > 6) {     // glider genom mörkret och dyker upp bakom
      c.tp = c.rage ? 8 : 11;
      this.emit({ e: 'cpuff', x: c.x, z: c.z });
      const a = Math.random() * 6.283; c.x = best.x + Math.cos(a) * 3.2; c.z = best.z + Math.sin(a) * 3.2;
      this.emit({ e: 'cpuff', x: c.x, z: c.z });
      return;
    }
    let vx = 0, vz = 0;
    if (chase) {
      if (d > g.reach * 0.8) { vx = dx / d; vz = dz / d; }
      if (d < g.reach && c.cd <= 0) {              // slår i marken: alla nära tar skada
        c.cd = g.cd * (c.rage ? 0.7 : 1);
        this.emit({ e: 'catk', id: c.id, slam: 1 });
        const dmg = g.dmg * this.D.dmg * (c.rage ? 1.15 : 1);
        for (const [id, p] of pls) if (Math.hypot(p.x - c.x, p.z - c.z) < 4) this.hurt(id, dmg);
      }
    } else if (d > C.FIRE_R[this.fire.lvl - 1] + 1.2) { vx = dx / d; vz = dz / d; }
    else if (this.fire.fuel > 0) {                  // ingen i närheten: han kväver elden
      this.fire.fuel = Math.max(0, this.fire.fuel - dt * 1.6);
      if (!this.douseSaid || this.t - this.douseSaid > 15) { this.douseSaid = this.t; this.say(undefined, 'Mörkrets herre kväver elden! Skynda tillbaka!', 'The Lord of Darkness is smothering the fire! Hurry back!'); }
    }
    c.x += vx * sp * dt; c.z += vz * sp * dt;
  }

  // alla fyra vårdkasar brinner: mörkret samlar sig. Den sista natten är natt 99 (C.LAST_NIGHT); vårdkasarna ger ljus,
  // silver och driver bort vakterna, men flyttar inte slutet (Carl 2026-12-09: «sista natten flyttas till natt 99»).
  startFinale() {
    if (this.finale) return;
    this.finalePending = true;
    this.say(undefined, 'Alla fyra vårdkasar brinner! Mörkret samlar sig. Den sista natten kommer natt {n} – håll ut till dess.',
      'All four beacons are burning! The darkness gathers. The last night comes on night {n} – hold out until then.', { n: C.LAST_NIGHT });
  }

  stepArrows(dt) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.x += a.vx * dt; a.z += a.vz * dt; a.t += dt;
      let hit = false;
      for (const id in this.pl) {
        const p = this.pl[id];
        if (!p.down && Math.hypot(p.x - a.x, p.z - a.z) < 0.65) { this.hurt(id, a.dmg || C.ARROW_DMG); hit = true; break; }
      }
      if (hit || a.t > 1.3) this.arrows.splice(i, 1);
    }
  }

  hurt(id, dmg, quiet) {
    const p = this.pl[id];
    if (!p || p.down) return;
    if (!quiet && p.tools.mail) dmg *= 0.6;
    if (!quiet && p.tools.leather) dmg *= 0.8;
    if (!quiet && this.runeOn('algiz')) dmg *= 0.9;
    if (!quiet && this.rite && this.rite.pid === id) this.rite.t = Math.max(0, this.rite.t - 0.6);   // en träff stör ritualen
    p.hp -= dmg;
    if (!quiet) { this.emit({ e: 'hurt', pid: id }); p.hurtT = this.t; }
    if (p.hp <= 0) {
      p.hp = 0; p.down = true; p.downT = C.RESPAWN_S;
      const lost = p.wood, ls = Math.ceil(p.scrap / 2);   // den som faller tappar veden och halva skrotet
      p.wood = 0; p.scrap -= ls;
      this.emit({ e: 'down', pid: id });
      this.say(undefined, '{namn} föll i mörkret.', '{namn} fell in the dark.', { namn: p.n });
      if (lost || ls) this.say(id, 'Du tappade {n} ved och {m} skrot när du föll.', 'You dropped {n} wood and {m} scrap when you fell.', { n: lost, m: ls });
    }
  }

  // ---------------------------------------------------------------- skogens väsen
  planNight() {
    const n = this.power(), K = this.D.count, players = Math.max(1, Object.keys(this.pl).length);
    const skuggor = Math.min(34, Math.round((3 + n * 2 + (players - 1) * 2) * K));
    const troll = this.day >= 3 ? Math.min(6, Math.round(Math.floor((n - 1) / 2) * K)) : 0;
    const R = C.RAIDER_DAY;
    this.spawns = []; this.raeSaid = false; this.packA = {};
    // skuggorna jagar i flockar om tre–fyra från samma håll och omringar den de jagar
    const packSize = n >= 4 ? 4 : 3, packs = Math.ceil(skuggor / packSize);
    for (let i = 0; i < skuggor; i++) { const k = Math.floor(i / packSize); this.spawns.push({ at: 0.04 + 0.6 * k / packs + (i % packSize) * 0.006, type: 'skugga', pack: k }); }
    for (let i = 0; i < troll; i++) this.spawns.push({ at: 0.25 + 0.4 * i / troll, type: 'troll' });
    // Rået: första natten bara tittar det, sedan jagar det – två stycken från natt 5
    if (n === 1) this.spawns.push({ at: 0.22, type: 'rae', shy: true });
    else { this.spawns.push({ at: 0.06, type: 'rae' }); if (n >= 5) this.spawns.push({ at: 0.45, type: 'rae' }); }
    // rövarna: från natt 4 (Carl 2026-12-09, förut 3), några först och sedan fler varje natt; från natt 6 har några pilbåge
    let raiders = this.day >= R ? Math.min(22, Math.round((2 + Math.max(0, n - R) * 2 + (players - 1)) * K)) : 0;
    let archers = this.day >= C.ARCHER_DAY ? Math.min(raiders - 1, Math.round(raiders * Math.min(0.5, 0.2 + (n - C.ARCHER_DAY) * 0.08))) : 0;
    if (this.finale) {
      for (let i = 0; i < 12; i++) this.spawns.push({ at: 0.05 + i * 0.06, type: 'skugga' });
      for (let i = 0; i < 3; i++) this.spawns.push({ at: 0.15 + i * 0.25, type: 'troll' });
      this.spawns.push({ at: 0.3, type: 'rae' }, { at: 0.6, type: 'rae' });
      raiders = Math.max(raiders, 8); archers = Math.max(archers, 3);
    }
    if (raiders) {
      // en eller två vågor, var och en från ett eget håll
      const waves = raiders > 7 || this.finale ? 2 : 1;
      for (let w = 0; w < waves; w++) {
        const dir = Math.random() * 6.283, at = 0.18 + w * 0.32 + Math.random() * 0.06;
        for (let i = w; i < raiders; i += waves) this.spawns.push({ at: at + i * 0.004, type: i < archers * waves && i % 2 === 0 ? 'bagskytt' : 'rovare', dir, wave: i === w });
      }
    }
    if (CHAPTERS[this.ch].id === 'morkret' && !this.lordDead) this.spawns.push({ at: 0.12, type: 'lord' });
    this.spawns.sort((a, b) => a.at - b.at);
  }
  spawn(type, L, shy, s = {}) {
    const ids = Object.keys(this.pl).filter(id => !this.pl[id].down);
    const pk = s.pack !== undefined ? this.packA[s.pack] : null;     // flocken håller ihop: samma mål, samma håll
    const tid = pk && this.pl[pk.tid] && !this.pl[pk.tid].down ? pk.tid : ids.length ? ids[Math.floor(Math.random() * ids.length)] : null;
    const t = tid ? this.pl[tid] : { x: 0, z: 0 };
    const rae = type === 'rae', n = this.power(), H = this.D.hp;
    for (let k = 0; k < 16; k++) {
      const a = (pk && k < 8 ? pk.a : Math.random() * 6.283) + (pk ? (Math.random() - 0.5) * 0.5 : 0), d = rae ? 52 + Math.random() * 12 : 30 + Math.random() * 14;
      const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
      if (Math.hypot(x, z) > C.WORLD_R + 6 || this.lightAt(L, x, z, 6)) continue;
      if (s.pack !== undefined && !pk) this.packA[s.pack] = { a, tid };
      const hp = type === 'troll' ? Math.round((16 + n * 1.5) * H) : rae ? 30 + Math.min(this.day, 40) * 3 : Math.round((3.5 + n * 0.55) * H);
      this.cr.push({ id: this.cid++, type, x, z, rot: 0, hp,
        fa: type === 'skugga' ? (Math.random() - 0.5) * 2.6 : 0,   // omringar: varje skugga går mot en egen sida av målet
        cd: 1, stun: 0, dir: Math.random() < 0.5 ? 1 : -1, dash: 2 + Math.random() * 3, dashing: 0, flee: 0,
        ...(rae ? { st: RAE.STALK, tt: 0, stareT: 0, tgt: tid, shy: !!shy } : {}) });
      if (rae && !this.raeSaid) { this.raeSaid = true; if (shy) this.say(undefined, 'Hör du? Något går i skogen …', 'Do you hear that? Something is moving in the forest …'); else this.say(undefined, 'Det knakar i skogen. Rået är på väg.', 'Branches crack in the forest. The Rå is coming.'); }
      return;
    }
  }

  spawnRaider(s) {
    const a = s.dir + (Math.random() - 0.5) * 0.35, d = 62 + Math.random() * 8;
    const archer = s.type === 'bagskytt';
    this.cr.push({ id: this.cid++, type: s.type, x: Math.cos(a) * d, z: Math.sin(a) * d, rot: 0, raider: 1,
      hp: Math.round(((archer ? 4 : 6) + this.power() * 0.6) * this.D.hp), cd: 1 + Math.random(), stun: 0, flee: 0,
      fa: archer ? 0 : (Math.random() - 0.5) * 2.2 });
    if (s.wave) {
      const k = Math.round((((a % 6.283) + 6.283) % 6.283) / (Math.PI / 4)) % 8;
      this.emit({ e: 'raid', a });
      this.say(undefined, 'Rövare! De kommer från {hall}. De är inte rädda för ljuset – försvara elden!', 'Raiders! They are coming from {hall}. They are not afraid of the light – defend the fire!', { hall: DIRS[k] });
    }
  }

  // vakt eller boss: står vid sin plats, anfaller den som kommer för nära, följer en bit och går sedan tillbaka
  stepGuard(c, dt, L, pls) {
    const g = GUARD[c.type], boss = c.boss !== undefined;
    c.cd -= dt; c.flee = 0;
    if (c.stun > 0) { c.stun -= dt; return; }
    let best = null, bid = null, bd = 1e9;
    for (const [id, p] of pls) {
      if (Math.hypot(p.x - c.hx, p.z - c.hz) > g.leash) continue;
      if (this.lightAt(L, p.x, p.z, 0) && !boss) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < (c.angry ? g.leash : g.aggro) && d < bd) { bd = d; best = p; bid = id; }
    }
    let vx = 0, vz = 0, sp = g.sp;
    if (best) {
      if (!c.angry && boss) this.emit({ e: 'boss', id: c.id, type: c.type });
      c.angry = 1;
      if (boss && !c.rage && c.hp < c.mhp * 0.5) {   // halvvägs: bossen blir rasande, snabbare och slår oftare
        c.rage = 1; this.emit({ e: 'growl', id: c.id });
        this.say(undefined, '{namn} blir rasande!', '{namn} flies into a rage!', { namn: g.name });
      }
      if (c.rage) sp *= 1.25;
      const dx = best.x - c.x, dz = best.z - c.z, d = bd || 1;
      c.rot = Math.atan2(dx, dz);
      c.sk -= dt;
      if (c.type === 'raemor' && c.sk <= 0 && d > 5) { c.dashing = 0.8; c.sk = 6; this.emit({ e: 'rae', k: 'run', id: c.id }); }
      if (c.type === 'skuggfurste' && c.sk <= 0 && d > 4) {   // glider genom mörkret och dyker upp bakom
        this.emit({ e: 'cpuff', x: c.x, z: c.z });
        const a = Math.random() * 6.283; c.x = best.x + Math.cos(a) * 2.6; c.z = best.z + Math.sin(a) * 2.6; c.sk = 7;
        this.emit({ e: 'cpuff', x: c.x, z: c.z });
      }
      if (c.type === 'vattekung' && c.sk <= 0) {              // kallar på sina vättar
        c.sk = 11;
        const minions = this.cr.filter(x => x.minion === c.id).length;
        for (let k = minions; k < Math.min(4, minions + 2); k++) {
          const a = Math.random() * 6.283;
          this.addGuard('vatte', c.x + Math.cos(a) * 2.5, c.z + Math.sin(a) * 2.5, { minion: c.id, angry: 1, hx: c.hx, hz: c.hz });
        }
        this.emit({ e: 'growl', id: c.id });
      }
      if (c.dashing > 0) { c.dashing -= dt; sp *= 3; }
      if (d > g.reach * 0.8) { vx = dx / d; vz = dz / d; }
      if (d < g.reach && c.cd <= 0) {
        c.cd = g.cd * (c.rage ? 0.7 : 1);
        this.emit({ e: 'catk', id: c.id });
        const dmg = g.dmg * this.D.dmg * (c.rage ? 1.15 : 1);
        if (c.type === 'stentroll') { for (const [id, p] of pls) if (Math.hypot(p.x - c.x, p.z - c.z) < 3.6) this.hurt(id, dmg); }   // slår i marken
        else this.hurt(bid, dmg);
      }
    } else {
      c.angry = 0; c.dashing = 0;
      const dx = c.hx - c.x, dz = c.hz - c.z, d = Math.hypot(dx, dz);
      if (d > 0.8) { vx = dx / d; vz = dz / d; sp = g.sp * 0.6; c.rot = Math.atan2(dx, dz); }
      if (c.hp < c.mhp) c.hp = Math.min(c.mhp, c.hp + dt * (boss ? 1.5 : 0.4));   // läker när ingen är där
    }
    c.x += vx * sp * dt; c.z += vz * sp * dt;
  }

  // rövare: människor, inte rädda för ljuset. Går på närmaste spelare, annars på elden och släcker den.
  // Bågskyttar stannar på avstånd och skjuter.
  stepRaider(c, dt, night, pls) {
    c.cd -= dt; c.flee = 0;
    if (c.stun > 0) { c.stun -= dt; return; }
    if (!night) {                                   // gryningen: de drar sig tillbaka
      const r = Math.hypot(c.x, c.z) || 1;
      c.x += c.x / r * 4.5 * dt; c.z += c.z / r * 4.5 * dt; c.rot = Math.atan2(c.x, c.z); c.flee = 1;
      if (r > C.WORLD_R + 4) { c.hp = 0; c.noLoot = 1; }
      return;
    }
    const archer = c.type === 'bagskytt';
    let best = null, bid = null, bd = 1e9;
    for (const [id, p] of pls) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < bd) { bd = d; best = p; bid = id; } }
    let tx = 0, tz = 0, vx = 0, vz = 0, sp = archer ? 3.6 : 4.4;
    const fireR = C.FIRE_R[this.fire.lvl - 1];
    if (best && bd < 30) { tx = best.x; tz = best.z; }
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz) || 1;
    c.rot = Math.atan2(dx, dz);
    if (best && bd < 30) {
      if (archer) {
        if (d > 12) { vx = dx / d; vz = dz / d; }
        else if (d < 5) { vx = -dx / d; vz = -dz / d; sp *= 0.8; }
        if (d < 14 && c.cd <= 0) {                // skjuter, och siktar lite framför den som springer
          c.cd = 2.1 + Math.random() * 0.6;
          const lead = d / C.ARROW_SPEED, ax = best.x + (best.mv ? Math.sin(best.r) * 5.6 * lead * 0.6 : 0) - c.x, az = best.z + (best.mv ? Math.cos(best.r) * 5.6 * lead * 0.6 : 0) - c.z, al = Math.hypot(ax, az) || 1;
          this.arrows.push({ id: this.aid++, x: c.x + ax / al * 0.8, z: c.z + az / al * 0.8, vx: ax / al * C.ARROW_SPEED, vz: az / al * C.ARROW_SPEED, t: 0,
            dmg: C.ARROW_DMG * (1 + this.power() * 0.04) * this.D.dmg });
          this.emit({ e: 'shoot', id: c.id });
        }
      } else {
        if (d > 3.5 && c.fa) {                    // går runt och kommer från sidan
          const a = Math.atan2(c.x - tx, c.z - tz) + c.fa, gx = tx + Math.sin(a) * 2.6 - c.x, gz = tz + Math.cos(a) * 2.6 - c.z, gd = Math.hypot(gx, gz) || 1;
          vx = gx / gd; vz = gz / gd;
        } else if (d > 1.2) { vx = dx / d; vz = dz / d; }
        if (d < 1.7 && c.cd <= 0) { c.cd = 1.2; this.emit({ e: 'catk', id: c.id }); this.hurt(bid, (9 + this.power() * 0.6) * this.D.dmg); }
      }
    } else if (d > fireR + 0.8) { vx = dx / d; vz = dz / d; }
    else if (this.fire.fuel > 0) {                  // vid elden: släcker den
      this.fire.fuel = Math.max(0, this.fire.fuel - dt * 0.6);
      if (!this.douseSaid || this.t - this.douseSaid > 20) { this.douseSaid = this.t; this.say(undefined, 'Rövarna släcker elden! Skynda tillbaka!', 'The raiders are putting out the fire! Hurry back!'); }
    }
    c.x += vx * sp * dt; c.z += vz * sp * dt;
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
      else if ((t.tools.lantern && d < 8) || (t.tools.torch && d < C.TORCH_R + 1.5 && c.roll < 0.7)) { c.st = RAE.FLEE; c.tt = 4; this.emit({ e: 'rae', k: 'shy', id: c.id }); }   // facklan skrämmer bort det oftast
      else if (d < 1.8) {
        this.emit({ e: 'catk', id: c.id });
        this.hurt(c.tgt, C.RAE_DMG * this.D.dmg);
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
    if (night) while (this.spawns.length && this.spawns[0].at <= this.pt) {
      const s = this.spawns.shift();
      if (s.type === 'rovare' || s.type === 'bagskytt') this.spawnRaider(s);
      else if (s.type === 'lord') this.spawnLord();
      else this.spawn(s.type, L, s.shy, s);
    }
    const pls = Object.entries(this.pl).filter(([, p]) => !p.down);
    const burnL = this.runeOn('algiz') ? 2 : 1;
    for (const c of this.cr) {
      if (c.lord) { this.stepLord(c, dt, night, pls); continue; }
      if (c.guard) { this.stepGuard(c, dt, L, pls); continue; }
      if (c.raider) { this.stepRaider(c, dt, night, pls); continue; }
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
        c.hp -= dt * (troll ? 1.5 : 3) * burnL; c.flee = 1;
      } else if (best) {
        const dx = best.x - c.x, dz = best.z - c.z, d = bd || 1;
        if (d > 3.5 && c.fa) {                   // omringar: siktar på en punkt vid sidan av målet
          const a = Math.atan2(c.x - best.x, c.z - best.z) + c.fa, gx = best.x + Math.sin(a) * 2.6 - c.x, gz = best.z + Math.cos(a) * 2.6 - c.z, gd = Math.hypot(gx, gz) || 1;
          vx = gx / gd * sp; vz = gz / gd * sp;
        } else if (d > 1.15) { vx = dx / d * sp; vz = dz / d * sp; }
        // facklan: skuggorna tvekar och gör bara utfall då och då
        let block = this.lightAt(L, c.x + vx * 0.4, c.z + vz * 0.4, 0.5);
        if (!block && !troll && (best.tools.torch || best.tools.lantern) && d < (best.tools.lantern ? 7 : C.TORCH_R)) {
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
          this.hurt(bid, ((troll ? 24 : 10) + this.power() * (troll ? 1 : 0.6)) * this.D.dmg);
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
      this.cr.splice(i, 1);
      if (c.retreat) { this.emit({ e: 'cpuff', x: c.x, z: c.z }); continue; }
      this.emit({ e: 'cdie', id: c.id, x: c.x, z: c.z, big: c.boss !== undefined, by: c.noLoot ? undefined : c.lastHit, type: c.type });
      if (c.lord) {                                 // Del 5: mörkret viker undan, skuggorna dör med honom
        this.lordDead = true; this.lordHp = 0;
        for (const m of this.cr) if (!m.guard && !m.raider && !m.lord) { m.hp = 0; m.noLoot = 1; }
        this.say(undefined, 'Mörkrets herre är besegrad! Skuggorna flyr.', 'The Lord of Darkness is defeated! The shadows flee.');
        this.emit({ e: 'lordDown', by: c.lastHit });
      }
      const p = !c.noLoot && c.lastHit && this.pl[c.lastHit];
      if (!p) continue;
      this.ns.kills++;
      if (c.lord) {
        p.souls = (p.souls || 0) + 2; p.scrap += 15;
        this.gain(c.lastHit, '+2 eldsjälar, +{n} skrot', '+2 fire spirits, +{n} scrap', { n: 15 });
        this.silver(c.lastHit, EARN.boss * 2, 'boss');
      } else if (c.boss !== undefined) {            // bossen ger sin eldsjäl
        p.souls = (p.souls || 0) + 1; p.scrap += 10; p.food = Math.min(C.FOOD_CAP, p.food + 3);
        this.say(undefined, '{namn} fällde {boss}! Bär eldsjälen till lägerelden.', '{namn} defeated {boss}! Carry the fire spirit to the campfire.', { namn: p.n, boss: GUARD[c.type].name });
        this.gain(c.lastHit, '+1 eldsjäl, +{n} skrot, +{m} mat', '+1 fire spirit, +{n} scrap, +{m} food', { n: 10, m: 3 });
        this.silver(c.lastHit, EARN.boss, 'boss');
        for (const m of this.cr) if (m.minion === c.id) { m.hp = 0; m.noLoot = 1; }
      } else if (c.type === 'vatte' && !c.minion && Math.random() < 0.6) { p.scrap += 1; this.gain(c.lastHit, '+{n} skrot', '+{n} scrap', { n: 1 }); }
      else if (c.raider) {
        if (Math.random() < 0.5) { p.scrap += 1; this.gain(c.lastHit, '+{n} skrot', '+{n} scrap', { n: 1 }); }
        else if (p.food < C.FOOD_CAP) { p.food++; this.gain(c.lastHit, '+{n} mat', '+{n} food', { n: 1 }); }
      }
    }
  }

  // ---------------------------------------------------------------- det som skickas till alla
  snapshot() {
    const r1 = v => Math.round(v * 100) / 100;
    const pl = {};
    for (const id in this.pl) {
      const p = this.pl[id];
      pl[id] = { n: p.n, c: p.c, x: r1(p.x), z: r1(p.z), r: r1(p.r), mv: p.mv, sw: p.sw, tool: p.tool, hp: Math.round(p.hp), hu: Math.round(p.hu),
        wood: p.wood, food: p.food, scrap: p.scrap, cap: p.cap, tools: p.tools, down: p.down, downT: Math.ceil(p.downT), souls: p.souls || 0, ...(p.v ? { v: p.v } : {}) };
    }
    return {
      t: r1(this.t), day: this.day, phase: this.phase, pt: Math.round(this.pt * 1000) / 1000,
      fire: { fuel: r1(this.fire.fuel), lvl: this.fire.lvl, fed: this.fire.fed, r: r1(this.fireRadius()),
        next: C.FIRE_LEVELS[this.fire.lvl] || 0 },
      beacons: this.beacons.map(b => ({ w: b.w, lit: b.lit })), need: this.beaconNeed(),
      // vakter som står stilla långt från alla spelare skickas inte (sparar nät)
      pl, cr: this.cr.filter(c => !c.guard || c.angry || Object.values(this.pl).some(p => Math.abs(p.x - c.x) < 70 && Math.abs(p.z - c.z) < 70))
        // [8] = hur mycket liv väsendet har kvar (0..1), för stapeln över huvudet. mhp sätts första gången det skickas.
        .map(c => [c.id, CR_TYPES.indexOf(c.type), r1(c.x), r1(c.z), r1(c.rot), c.flee, c.st || 0, c.boss !== undefined ? Math.round(c.hp / c.mhp * 100) / 100 : 0,
          Math.max(0, Math.min(1, Math.round(c.hp / (c.mhp || (c.mhp = Math.max(1, c.hp))) * 100) / 100))]),
      ar: this.arrows.map(a => [a.id, r1(a.x), r1(a.z), r1(Math.atan2(a.vx, a.vz))]),
      finale: this.finale, over: this.over, fd: this.finalePending ? C.LAST_NIGHT : 0, pay: this.paywall ? 1 : 0, full: this.full ? 1 : 0,
      // 0.7.0: väder [sort, styrka], delen, målen, runstenarna och ritualen [sten, 0..1]
      wx: [WX_KINDS.indexOf(this.wx.k), Math.round(this.wx.i * 100) / 100], ch: this.ch, q: this.questGoals(), runes: this.runes,
      rite: this.rite ? [this.rite.i, Math.round(this.rite.t / RITE.LEN * 100) / 100, this.rite.pid] : 0,
      bz: this.w.areas.map(a => (this.cr.some(c => c.guard && c.boss === a.i) ? 1 : 0)),      // vilka bossar som lever (pilarna)
    };
  }
  goneList() { const l = []; for (let i = 0; i < this.gone.length; i++) if (this.gone[i]) l.push(i); return l; }
}
