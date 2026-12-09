// ELDVAKT — allt som syns: skogen, lägret, figurerna, ljuset.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { C, CR_TYPES, RAE, GUARD } from './config.js';
import { t } from './sprak.js';

const MODELS = ['pine_a', 'pine_b', 'pine_c', 'birch', 'stump', 'rock_a', 'rock_b', 'bush', 'bush_berries', 'mushroom', 'grass', 'fern',
  'flower_w', 'flower_b', 'flower_y', 'campfire', 'logpile', 'scrap', 'chest', 'beacon', 'runestone', 'tent', 'workbench',
  'axe', 'axe2', 'torch', 'spear', 'player', 'skugga', 'troll', 'rae',
  'campfire2', 'campfire3', 'campfire4', 'campfire5', 'treasure', 'barrow', 'lair', 'vatte', 'rovare', 'club', 'bow'];
// bossarna är större utgåvor av vanliga väsen; rövarna delar modell men har olika vapen
const BASE = { stentroll: 'troll', vattekung: 'vatte', raemor: 'rae', skuggfurste: 'skugga', bagskytt: 'rovare' };
const FLAME_Y = [0, 0.15, 0.2, 0.42, 0.46, 0.85];
const NO_SHADOW = new Set(['grass', 'fern', 'flower_w', 'flower_b', 'flower_y', 'mushroom']);
const BEACON_FLAME_Y = 4.25;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = v => Math.max(0, Math.min(1, v));
const angLerp = (a, b, t) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

export class Gfx {
  constructor(canvas) {
    this.mobile = matchMedia('(pointer:coarse)').matches;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9fd3e6');
    this.scene.fog = new THREE.Fog('#9fd3e6', 45, 130);
    this.cam = new THREE.PerspectiveCamera(46, 1, 0.5, 260);
    this.camT = new THREE.Vector3();
    this.hemi = new THREE.HemisphereLight('#d6ecff', '#55704a', 1.1);
    this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#fff1d6', 2.4);
    sun.castShadow = true;
    const sm = this.mobile ? 1024 : 2048;
    sun.shadow.mapSize.set(sm, sm);
    Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    this.scene.add(sun, sun.target);
    this.fireLight = new THREE.PointLight('#ff9a3c', 0, 40, 1.6);
    this.fireLight.position.set(0, 1.6, 0);
    this.scene.add(this.fireLight);
    this.torchLight = new THREE.PointLight('#ffb060', 0, 14, 1.6);
    this.scene.add(this.torchLight);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 });
    this.matEye = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    this.models = {};
    this.inst = {};
    this.players = {};
    this.creatures = {};
    this.shakes = [];
    this.puffs = [];
    this.time = 0;
    this.d = new THREE.Object3D();
    this.colDay = new THREE.Color('#9fd3e6'); this.colNight = new THREE.Color('#060a14'); this.colDusk = new THREE.Color('#e8935a');
    this.sunDay = new THREE.Color('#fff1d6'); this.sunNight = new THREE.Color('#6f8fd0');
    this.tmpC = new THREE.Color();
    this.v = new THREE.Vector3();
  }

  async load(progress) {
    const loader = new GLTFLoader();
    let n = 0;
    await Promise.all(MODELS.map(async name => {
      const g = await loader.loadAsync(`models/${name}.glb`);
      this.models[name] = g.scene;
      progress(++n / MODELS.length);
    }));
  }

  geo(name) {
    let g = null;
    this.models[name].traverse(o => { if (o.isMesh && !g) g = o.geometry; });
    return g;
  }

  // ---------------------------------------------------------------- bygg världen
  build(world) {
    this.w = world;
    const S = this.scene;
    // marken: stora platta ytor i olika gröna toner, jord runt lägret
    const size = (C.WORLD_R + 45) * 2, seg = 84;
    let g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const h = (x, z) => (Math.sin(x * 0.31 + 1.3) * Math.cos(z * 0.27) + Math.sin((x + z) * 0.13)) * 0.5;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z);
      pos.setY(i, h(x, z) * 0.14 * clamp01((d - 12) / 8));
    }
    g = g.toNonIndexed();
    const p2 = g.attributes.position, col = new Float32Array(p2.count * 3);
    const a = new THREE.Color('#5c9a4c'), b = new THREE.Color('#3f7a42'), dirt = new THREE.Color('#8f7a58'), deep = new THREE.Color('#2f5f3a'), c = new THREE.Color();
    for (let i = 0; i < p2.count; i += 3) {
      const x = (p2.getX(i) + p2.getX(i + 1) + p2.getX(i + 2)) / 3, z = (p2.getZ(i) + p2.getZ(i + 1) + p2.getZ(i + 2)) / 3, d = Math.hypot(x, z);
      const n = (Math.sin(x * 0.9 + z * 1.7) * 43758.5453) % 1;
      c.copy(a).lerp(b, clamp01(0.5 + h(x * 1.7, z * 1.7) * 0.6 + n * 0.25));
      c.lerp(deep, clamp01((d - 40) / 70) * 0.7);
      c.lerp(dirt, clamp01(1 - (d - 4.5) / 6.5) * 0.9);
      for (const bc of world.beacons) c.lerp(dirt, clamp01(1 - (Math.hypot(x - bc.x, z - bc.z) - 2) / 3) * 0.8);
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, this.mat);
    ground.receiveShadow = true;
    S.add(ground);

    // allt som finns i många exemplar ritas som instanser
    const count = {};
    const bump = (t, n = 1) => count[t] = (count[t] || 0) + n;
    for (const o of world.objs) { bump(o.type); if (o.kind === 'tree') bump('stump'); if (o.kind === 'bush') bump('bush'); }
    for (const o of world.decor) bump(o.type);
    for (const o of world.wall) bump(o.type);
    for (const type in count) {
      const m = new THREE.InstancedMesh(this.geo(type), this.mat, count[type]);
      m.castShadow = !NO_SHADOW.has(type); m.receiveShadow = true; m.frustumCulled = false;
      m.count = 0;
      this.inst[type] = m;
      S.add(m);
    }
    for (const o of world.objs) {
      o.ii = this.put(o.type, o.x, 0, o.z, o.rot, o.s);
      if (o.kind === 'tree') o.alt = this.put('stump', o.x, 0, o.z, o.rot, 0, 'stump');
      if (o.kind === 'bush') o.alt = this.put('bush', o.x, 0, o.z, o.rot, 0, 'bush');
    }
    for (const o of world.decor) this.put(o.type, o.x, 0, o.z, o.rot, o.s);
    for (const o of world.wall) this.put(o.type, o.x, 0, o.z, o.rot, o.s);
    for (const t in this.inst) this.inst[t].instanceMatrix.needsUpdate = true;

    // lägret och vårdkasarna
    this.beaconFx = [];
    for (const f of world.fixtures) {
      if (f.type === 'campfire') {
        this.fireModels = [null];
        for (let lvl = 1; lvl <= 5; lvl++) {
          const m = this.models[lvl === 1 ? 'campfire' : 'campfire' + lvl].clone(true);
          m.traverse(o => { if (o.isMesh) { o.material = this.mat; o.castShadow = true; o.receiveShadow = true; } });
          m.visible = lvl === 1; S.add(m); this.fireModels.push(m);
        }
        continue;
      }
      const m = this.models[f.type].clone(true);
      m.traverse(o => { if (o.isMesh) { o.material = this.mat; o.castShadow = true; o.receiveShadow = true; } });
      m.position.set(f.x, 0, f.z); m.rotation.y = f.rot;
      S.add(m);
      if (f.type === 'beacon') {
        const flame = this.makeFlame(1.5); flame.position.set(f.x, BEACON_FLAME_Y, f.z); flame.visible = false; S.add(flame);
        const light = new THREE.PointLight('#ffa040', 0, 30, 1.6); light.position.set(f.x, 3.2, f.z); S.add(light);
        const ring = this.makeRing(); ring.position.set(f.x, 0.26, f.z); ring.scale.setScalar(C.BEACON_R); ring.visible = false; S.add(ring);
        this.beaconFx[f.beacon] = { flame, light, ring, lit: false };
      }
    }
    this.flame = this.makeFlame(1.25); this.flame.position.y = 0.15; S.add(this.flame);
    this.ring = this.makeRing(); this.ring.position.y = 0.26; S.add(this.ring);
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 28), new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.visible = false; S.add(this.marker);
  }

  put(type, x, y, z, rot, s, _alt) {
    const m = this.inst[type], i = m.count++;
    this.setI(type, i, x, y, z, rot, s);
    return i;
  }
  setI(type, i, x, y, z, rot, s, tilt = 0) {
    const d = this.d;
    d.position.set(x, y, z); d.rotation.set(tilt, rot, tilt * 0.6); d.scale.setScalar(s); d.updateMatrix();
    const m = this.inst[type];
    m.setMatrixAt(i, d.matrix); m.instanceMatrix.needsUpdate = true;
  }
  setGone(id, gone) {
    const o = this.w.objs[id];
    o.gone = gone;
    this.setI(o.type, o.ii, o.x, 0, o.z, o.rot, gone ? 0 : o.s);
    if (o.alt !== undefined) this.setI(o.kind === 'tree' ? 'stump' : 'bush', o.alt, o.x, 0, o.z, o.rot, gone ? o.s : 0);
  }
  shake(id) { this.shakes.push({ o: this.w.objs[id], t: 0 }); }
  setBeacon(i, lit) { const b = this.beaconFx[i]; b.lit = lit; b.flame.visible = lit; b.ring.visible = lit; }

  glowMat() {
    if (!this._glow) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,170,140,1)'); g.addColorStop(0.22, 'rgba(255,40,20,1)'); g.addColorStop(0.5, 'rgba(255,20,10,.35)'); g.addColorStop(1, 'rgba(255,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      this._glow = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false });   // lyser igenom löven
    }
    return this._glow;
  }
  makeRing() {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 80), new THREE.MeshBasicMaterial({ color: '#ffb866', transparent: true, opacity: 0.3, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  makeFlame(size) {
    const g = new THREE.Group();
    [0xff4d16, 0xff9326, 0xffe27a].forEach((color, i) => {
      const hgt = 1.5 - i * 0.38;
      const geo = new THREE.ConeGeometry(0.46 - i * 0.12, hgt, 6); geo.translate(0, hgt / 2, 0);
      g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, fog: false })));
    });
    g.userData.size = size; g.userData.ph = Math.random() * 10;
    return g;
  }
  animFlame(g, k) {
    const t = this.time + g.userData.ph, s = g.userData.size;
    g.children.forEach((m, i) => {
      const w = s * k * (0.9 + 0.12 * Math.sin(t * (13 + i * 3) + i));
      m.scale.set(w, s * k * (0.85 + 0.28 * Math.sin(t * (9 + i * 2.3) + i * 2)), w);
      m.rotation.y = t * (1.2 + i * 0.8);
    });
  }

  // ---------------------------------------------------------------- figurer
  makeChar(kind, tint) {
    const root = this.models[kind].clone(true);
    const parts = {};
    const tc = tint ? new THREE.Color(tint) : null;   // tolkas som sRGB → linjär, samma som nätets färger
    root.traverse(o => {
      for (const n of ['torso', 'body', 'head', 'armL', 'armR', 'legL', 'legR', 'handL', 'handR', 'eyes']) if (o.name.startsWith(n) && !parts[n]) parts[n] = o;
      if (!o.isMesh) return;
      o.castShadow = true;
      o.material = o.name.startsWith('eyes') ? this.matEye : this.mat;
      if (tc) {
        o.geometry = o.geometry.clone();
        const ca = o.geometry.attributes.color;
        for (let i = 0; i < ca.count; i++) {
          if (ca.getX(i) > 0.9 && ca.getY(i) < 0.1 && ca.getZ(i) > 0.9) ca.setXYZ(i, tc.r, tc.g, tc.b);
        }
        ca.needsUpdate = true;
      }
    });
    const g = new THREE.Group();
    g.add(root);
    return { g, root, parts, kind, ph: Math.random() * 6, mv: 0, swingT: -1, atkT: -1, hitT: 0 };
  }
  addPlayer(id, info, isMe) {
    const ch = this.makeChar('player', info.c);
    ch.tools = {};
    for (const t of ['axe', 'axe2', 'spear']) {
      const m = this.models[t].clone(true);
      m.traverse(o => { if (o.isMesh) { o.material = this.mat; o.castShadow = true; } });
      m.rotation.x = Math.PI / 2; m.visible = false;
      ch.parts.handR.add(m); ch.tools[t] = m;
    }
    const torch = this.models.torch.clone(true);
    torch.traverse(o => { if (o.isMesh) o.material = this.mat; });
    torch.rotation.x = Math.PI / 2 - 0.5; torch.visible = false;
    const tf = this.makeFlame(0.34); tf.position.y = 0.74; torch.add(tf);
    ch.parts.handL.add(torch); ch.tools.torch = torch; ch.torchFlame = tf;
    if (!isMe) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
      const x = cv.getContext('2d');
      x.font = 'bold 34px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(info.n, 128, 34); x.fillStyle = '#fff'; x.fillText(info.n, 128, 34);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, fog: false }));
      sp.scale.set(2.6, 0.65, 1); sp.position.y = 2.45; ch.g.add(sp);
    }
    ch.x = info.x; ch.z = info.z; ch.rot = info.r || 0; ch.sw = info.sw || 0;
    ch.g.position.set(ch.x, 0, ch.z);
    this.scene.add(ch.g);
    this.players[id] = ch;
    return ch;
  }
  removePlayer(id) { const ch = this.players[id]; if (ch) { this.scene.remove(ch.g); delete this.players[id]; } }
  swing(id) { const ch = this.players[id]; if (ch) ch.swingT = 0; }
  creatureAttack(id) { const c = this.creatures[id]; if (c) c.atkT = 0; }
  creatureHit(id) { const c = this.creatures[id]; if (c) c.hitT = 0.18; }
  fireBurst() { for (let i = 0; i < 6; i++) { const a = i * 1.05; this.puff(Math.cos(a) * 1.6, Math.sin(a) * 1.6, true, '#ff9a3c'); } }
  puff(x, z, big, color = '#2a2536') {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(big ? 1.4 : 0.8, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }));
    m.position.set(x, big ? 1.6 : 1.1, z); this.scene.add(m); this.puffs.push({ m, t: 0 });
  }

  animPlayer(ch, dt, p, night) {
    const P = ch.parts;
    ch.mv = lerp(ch.mv, p.mv ? 1 : 0, Math.min(1, dt * 12));
    if (p.mv) ch.ph += dt * 11;
    const s = Math.sin(ch.ph) * ch.mv;
    P.legL.rotation.x = s * 0.8; P.legR.rotation.x = -s * 0.8;
    P.armL.rotation.x = -s * 0.55; P.armR.rotation.x = s * 0.55;
    ch.root.position.y = Math.abs(Math.cos(ch.ph)) * 0.06 * ch.mv;
    P.torso.rotation.z = s * 0.04; P.head.rotation.y = s * 0.06;
    const tools = p.tools || {};
    const tool = p.tool === 'spear' && (tools.spear || tools.sword) ? 'spear' : tools.axe2 ? 'axe2' : 'axe';
    for (const t of ['axe', 'axe2', 'spear']) ch.tools[t].visible = t === tool;
    const torchOn = !!(tools.torch || tools.lantern) && night;
    ch.tools.torch.visible = torchOn;
    if (torchOn) { P.armL.rotation.x = -1.25 + s * 0.08; this.animFlame(ch.torchFlame, 1); }
    if (ch.swingT >= 0) {
      ch.swingT += dt / 0.42;
      const t = ch.swingT;
      P.armR.rotation.x = t < 0.4 ? lerp(-0.3, -2.7, t / 0.4) : t < 0.6 ? lerp(-2.7, -0.55, (t - 0.4) / 0.2) : lerp(-0.55, 0, clamp01((t - 0.6) / 0.4));
      P.torso.rotation.x = t < 0.4 ? lerp(0, -0.12, t / 0.4) : lerp(0.22, 0, clamp01((t - 0.4) / 0.6));
      if (t >= 1) { ch.swingT = -1; P.torso.rotation.x = 0; }
    }
    if (p.down) { ch.root.rotation.x = -Math.PI / 2; ch.root.position.y = 0.3; }
    else ch.root.rotation.x = 0;
  }
  animCreature(c, dt) {
    const P = c.parts, t = this.time * (c.kind === 'troll' ? 1 : 1.4) + c.ph;
    if (c.atkT >= 0) c.atkT += dt / (c.kind === 'troll' ? 0.7 : 0.45);
    const a = c.atkT >= 0 ? (c.atkT < 0.5 ? lerp(0, 1, c.atkT / 0.5) : lerp(1, 0, clamp01((c.atkT - 0.5) / 0.5))) : 0;
    if (c.atkT >= 1) c.atkT = -1;
    if (c.kind === 'skugga') {
      c.root.position.y = 0.08 + Math.sin(t * 2.4) * 0.09;
      P.armL.rotation.x = -0.55 + Math.sin(t * 2.1) * 0.25 - a * 1.4;
      P.armR.rotation.x = -0.55 + Math.sin(t * 2.1 + 1.7) * 0.25 - a * 1.4;
      P.armL.rotation.z = 0.12; P.armR.rotation.z = -0.12;
      P.head.rotation.z = Math.sin(t * 1.3) * 0.12; P.head.rotation.x = -a * 0.3;
    } else if (c.kind === 'rae') {
      // smyger med långa, långsamma kliv · står still och stirrar · rusar framåtlutat
      const st = c.st, run = st === RAE.RUN || st === RAE.FLEE, still = st === RAE.STARE || st === RAE.AWAY;
      c.wk = lerp(c.wk || 0, still ? 0 : 1, Math.min(1, dt * 6));
      c.stride = (c.stride || 0) + dt * (run ? 11 : 3.4) * c.wk;
      const s = Math.sin(c.stride) * c.wk;
      P.legL.rotation.x = s * (run ? 0.85 : 0.5); P.legR.rotation.x = -s * (run ? 0.85 : 0.5);
      const lean = lerp(c.root.rotation.x, run ? 0.24 : still ? -0.03 : 0.06, Math.min(1, dt * 5));
      c.root.rotation.x = lean;
      P.armL.rotation.x = (run ? 0.9 : -s * 0.35) + lean * 0.5 - a * 2.2;
      P.armR.rotation.x = (run ? 0.9 : s * 0.35) + lean * 0.5 - a * 2.2;
      P.armL.rotation.z = 0.08; P.armR.rotation.z = -0.08;
      // stirrar: huvudet vrids långsamt på sned
      const tilt = still ? Math.sin(this.time * 0.7 + c.ph) * 0.32 : Math.sin(c.stride * 0.5) * 0.05;
      P.head.rotation.z = lerp(P.head.rotation.z, tilt, Math.min(1, dt * 3));
      P.head.rotation.x = lerp(P.head.rotation.x, run ? -0.35 : 0, Math.min(1, dt * 5));
      c.root.position.y = Math.abs(Math.cos(c.stride)) * 0.08 * c.wk;
      // ögonen glöder i mörkret, och starkast när det stirrar
      const glow = clamp01(this.dark * 1.15) * (still ? 1 + 0.25 * Math.sin(this.time * 3.1) : run ? 1.2 : 0.75);
      for (const e of c.glow) {
        if (e.userData.halo) { e.material.opacity = Math.min(1, glow) * 0.32; e.scale.setScalar(1.6 + glow * 1.4); }
        else { e.material.opacity = Math.min(1, glow); e.scale.setScalar(0.32 + glow * 0.22); }
      }
      c.ring.visible = st === RAE.STARE || st === RAE.RUN || c.type !== 'rae';
    } else {
      const fast = c.kind === 'troll' ? 4.2 : 7.5;
      const s = Math.sin(t * fast) * (c.wkT === undefined ? 1 : 0.15 + 0.85 * c.wkT);
      P.legL.rotation.x = s * 0.5; P.legR.rotation.x = -s * 0.5;
      if (c.type === 'bagskytt') { P.armL.rotation.x = -1.45 + a * 0.15; P.armR.rotation.x = -1.3 + a * 0.6; }   // håller bågen framför sig
      else { P.armL.rotation.x = -s * 0.3 - a * 2.3; P.armR.rotation.x = s * 0.3 - a * 2.3; }
      c.root.position.y = Math.abs(s) * 0.07; c.root.rotation.z = s * 0.03;
      P.head.rotation.y = Math.sin(t * 0.9) * 0.2;
    }
    const k = c.hitT > 0 ? 1.18 : 1;
    if (c.hitT > 0) c.hitT -= dt;
    c.g.scale.setScalar(lerp(c.g.scale.x, k * c.grow, Math.min(1, dt * 14)));
  }

  // ---------------------------------------------------------------- varje bild
  frame(dt, S, myId, target) {
    this.time += dt;
    const me = S.pl[myId], night = S.phase === 'night';
    // mörker 0..1 och skymningsfärg
    let k, dusk = 0;
    if (!night) { k = S.pt < 0.08 ? lerp(0.45, 0, S.pt / 0.08) : S.pt > 0.84 ? lerp(0, 0.6, (S.pt - 0.84) / 0.16) : 0; dusk = S.pt < 0.08 ? 1 - S.pt / 0.08 : S.pt > 0.8 ? (S.pt - 0.8) / 0.2 : 0; }
    else { k = S.pt < 0.1 ? lerp(0.6, 1, S.pt / 0.1) : S.pt > 0.9 ? lerp(1, 0.45, (S.pt - 0.9) / 0.1) : 1; dusk = S.pt < 0.1 ? 1 - S.pt / 0.1 : S.pt > 0.92 ? (S.pt - 0.92) / 0.08 : 0; }
    this.dark = k;
    const sky = this.tmpC.copy(this.colDay).lerp(this.colNight, k).lerp(this.colDusk, dusk * 0.5 * (1 - k * 0.6));
    this.scene.background.copy(sky); this.scene.fog.color.copy(sky);
    this.scene.fog.near = lerp(48, 15, k); this.scene.fog.far = lerp(135, 58, k);
    this.hemi.intensity = lerp(1.15, 0.2, k);
    this.sun.intensity = lerp(2.5, 0.35, k);
    this.sun.color.copy(this.sunDay).lerp(this.sunNight, k).lerp(this.colDusk, dusk * 0.4 * (1 - k));

    // elden
    const fr = S.fire.r, fk = S.fire.fuel > 0 ? 0.55 + 0.45 * Math.min(1, S.fire.fuel / 60) : 0;
    const flick = 0.9 + 0.1 * Math.sin(this.time * 17) + 0.06 * Math.sin(this.time * 31.7);
    this.flame.visible = fk > 0;
    this.flame.userData.size = 0.75 + S.fire.lvl * 0.33;
    this.flame.position.y = FLAME_Y[S.fire.lvl];
    if (this.fireModels) this.fireModels.forEach((m, i) => { if (m) m.visible = i === S.fire.lvl; });
    this.animFlame(this.flame, fk);
    this.fireLight.intensity = fk * flick * lerp(10, 62, k) * (0.7 + S.fire.lvl * 0.12);
    this.fireLight.distance = fr * 2.1 + 8;
    this.ring.visible = fr > 0; this.ring.scale.setScalar(Math.max(0.01, fr)); this.ring.material.opacity = lerp(0.14, 0.5, k);
    for (const b of this.beaconFx) if (b.lit) { this.animFlame(b.flame, 1); b.light.intensity = flick * lerp(10, 70, k); b.ring.material.opacity = lerp(0.14, 0.5, k); }

    // spelare
    for (const id in S.pl) {
      const p = S.pl[id];
      let ch = this.players[id];
      if (!ch) ch = this.addPlayer(id, p, id === myId);
      if (id === myId) { ch.x = p.x; ch.z = p.z; ch.rot = angLerp(ch.rot, p.r, Math.min(1, dt * 16)); }
      else {
        const f = Math.min(1, dt * 12);
        ch.x = lerp(ch.x, p.x, f); ch.z = lerp(ch.z, p.z, f); ch.rot = angLerp(ch.rot, p.r, f);
        if (p.sw !== ch.sw) { ch.sw = p.sw; ch.swingT = 0; }
      }
      ch.g.position.set(ch.x, 0, ch.z); ch.g.rotation.y = ch.rot;
      this.animPlayer(ch, dt, p, k > 0.5);
    }
    for (const id in this.players) if (!S.pl[id]) this.removePlayer(id);

    // väsen
    const seen = new Set();
    for (const [id, type, x, z, rot, , st] of S.cr) {
      seen.add(id);
      let c = this.creatures[id];
      const kind = CR_TYPES[type] || 'skugga';
      if (!c) {
        c = this.creatures[id] = this.makeChar(BASE[kind] || kind);
        c.type = kind;
        c.x = x; c.z = z; c.rot = rot; c.grow = GUARD[kind] && GUARD[kind].size || (kind === 'troll' ? 1.15 : 1); c.g.scale.setScalar(kind === 'rae' ? 1 : 0.01);
        if (!this.dangerMat) {
          this.dangerMat = new THREE.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: 0.4, depthWrite: false, fog: false });
          this.dangerGeo = new THREE.RingGeometry(0.7, 1, 24).rotateX(-Math.PI / 2);
        }
        const ring = new THREE.Mesh(this.dangerGeo, this.dangerMat);
        const base = BASE[kind] || kind;
        ring.position.y = 0.3; ring.scale.setScalar((base === 'troll' ? 1.7 : base === 'rae' ? 1.25 : 1.0) * (GUARD[kind] && GUARD[kind].size || 1)); c.g.add(ring); c.ring = ring;
        if (base === 'rovare') {          // klubba eller pilbåge
          const w = this.models[kind === 'bagskytt' ? 'bow' : 'club'].clone(true);
          w.traverse(o => { if (o.isMesh) { o.material = this.mat; o.castShadow = true; } });
          w.rotation.x = Math.PI / 2;
          (kind === 'bagskytt' ? c.parts.handL : c.parts.handR).add(w);
        }
        if (GUARD[kind] && GUARD[kind].size) {   // bossens namn
          const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64;
          const x = cv.getContext('2d');
          x.font = 'bold 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.lineWidth = 7; x.strokeStyle = 'rgba(0,0,0,.8)'; const bn = t(GUARD[kind].name); x.strokeText(bn, 256, 34); x.fillStyle = '#ffcf6a'; x.fillText(bn, 256, 34);
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, fog: false }));
          const sz = GUARD[kind].size; sp.scale.set(4.4 / sz, 0.55 / sz, 1); sp.position.y = { troll: 3.7, rae: 3.3, vatte: 1.6, skugga: 2.4 }[base] + 0.6 / sz; c.g.add(sp);
        }
        if (c.kind === 'rae') {           // två röda glöd som syns genom dimman
          c.glow = [-0.075, 0.075, 0].map(ex => {
            const sp = new THREE.Sprite(this.glowMat().clone());
            sp.position.set(ex, 0.17, 0.27); sp.renderOrder = 5; c.parts.head.add(sp);
            return sp;
          });
          c.glow[2].userData.halo = true;
        }
        this.scene.add(c.g);
      }
      c.st = st;
      const f = Math.min(1, dt * 10);
      c.wkT = lerp(c.wkT || 0, Math.hypot(x - c.x, z - c.z) > 0.08 ? 1 : 0, Math.min(1, dt * 6));   // går den eller står den?
      c.x = lerp(c.x, x, f); c.z = lerp(c.z, z, f); c.rot = angLerp(c.rot, rot, f);
      c.g.position.set(c.x, 0, c.z); c.g.rotation.y = c.rot;
      this.animCreature(c, dt);
    }
    for (const id in this.creatures) if (!seen.has(+id)) { this.scene.remove(this.creatures[id].g); delete this.creatures[id]; }

    // pilar
    if (!this.arrows) { this.arrows = {}; this.arrowGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.0, 4).rotateX(Math.PI / 2); this.arrowMat = new THREE.MeshBasicMaterial({ color: '#e8dcc0' }); }
    const aseen = new Set();
    for (const [id, x, z, r] of S.ar || []) {
      aseen.add(id);
      let m = this.arrows[id];
      if (!m) { m = this.arrows[id] = new THREE.Mesh(this.arrowGeo, this.arrowMat); m.position.set(x, 1.25, z); this.scene.add(m); }
      m.position.x = lerp(m.position.x, x, Math.min(1, dt * 20)); m.position.z = lerp(m.position.z, z, Math.min(1, dt * 20)); m.rotation.y = r;
    }
    for (const id in this.arrows) if (!aseen.has(+id)) { this.scene.remove(this.arrows[id]); delete this.arrows[id]; }

    // skakande träd, rökpuffar
    for (let i = this.shakes.length - 1; i >= 0; i--) {
      const s = this.shakes[i]; s.t += dt;
      const o = s.o, done = s.t > 0.3 || o.gone;
      if (!o.gone) this.setI(o.type, o.ii, o.x, 0, o.z, o.rot, o.s * (o.duck || 1), done ? 0 : Math.sin(s.t * 42) * 0.07 * (1 - s.t / 0.3));
      if (done) this.shakes.splice(i, 1);
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]; p.t += dt;
      p.m.scale.setScalar(1 + p.t * 3); p.m.material.opacity = 0.8 * (1 - p.t / 0.45); p.m.position.y += dt * 1.5;
      if (p.t > 0.45) { this.scene.remove(p.m); this.puffs.splice(i, 1); }
    }

    // träd som skymmer spelaren sjunker ihop så man ser sin figur
    if (me) {
      const want = this.want || (this.want = new Set()), ducked = this.ducked || (this.ducked = new Set());
      want.clear();
      this.w.near(me.x, me.z + 4, o => {
        if (o.kind !== 'tree' || o.gone) return;
        const dz = o.z - me.z, dx = Math.abs(o.x - me.x);
        if (dz > 0.3 && dz < 9.5 && dx < 1.7 + dz * 0.24) { want.add(o); ducked.add(o); }
      });
      for (const o of ducked) {
        if (o.gone) { o.duck = 1; ducked.delete(o); continue; }
        const tgt = want.has(o) ? 0.3 : 1;
        o.duck = lerp(o.duck || 1, tgt, Math.min(1, dt * 9));
        if (tgt === 1 && o.duck > 0.985) { o.duck = 1; ducked.delete(o); }
        this.setI(o.type, o.ii, o.x, 0, o.z, o.rot, o.s * o.duck);
      }
    }

    // markering av det man kan använda
    if (target && target.x !== undefined) {
      this.marker.visible = true;
      this.marker.position.set(target.x, 0.3, target.z);
      this.marker.scale.setScalar((target.mr || 0.9) * (1 + 0.06 * Math.sin(this.time * 6)));
    } else this.marker.visible = false;

    // kamera och sol följer spelaren
    if (me) {
      const asp = this.cam.aspect, far = asp < 1 ? 1.45 : asp < 1.5 ? 1.15 : 1;
      this.camT.lerp(this.v.set(me.x, 0, me.z), this.camInit ? Math.min(1, dt * 7) : 1);
      this.camInit = true;
      this.cam.position.set(this.camT.x, 13.5 * far, this.camT.z + 10.5 * far);
      this.cam.lookAt(this.camT.x, 1, this.camT.z - 0.5);
      if (this.camOverride) { this.cam.position.fromArray(this.camOverride.pos); this.cam.lookAt(...this.camOverride.look); }   // för ikon och butiksbilder
      this.sun.position.set(this.camT.x + 22, 42, this.camT.z + 16);
      this.sun.target.position.set(this.camT.x, 0, this.camT.z);
      const ch = this.players[myId];
      const torch = me.tools && (me.tools.torch || me.tools.lantern) && k > 0.5 && !me.down;
      this.torchLight.intensity = torch ? (me.tools.lantern ? 48 : 26) * flick : 0;
      this.torchLight.distance = me.tools && me.tools.lantern ? 22 : 14;
      if (ch) this.torchLight.position.set(ch.x + Math.sin(ch.rot) * 0.5, 2.0, ch.z + Math.cos(ch.rot) * 0.5);
    }
    this.r.render(this.scene, this.cam);
  }

  project(x, y, z) {
    this.v.set(x, y, z).project(this.cam);
    return { x: (this.v.x * 0.5 + 0.5) * innerWidth, y: (-this.v.y * 0.5 + 0.5) * innerHeight, behind: this.v.z > 1 };
  }
  resize() {
    this.r.setSize(innerWidth, innerHeight, false);
    this.cam.aspect = innerWidth / innerHeight;
    this.cam.updateProjectionMatrix();
  }
}
