"""ELDVAKT — bygger alla low poly-modeller i Blender och exporterar en GLB per modell.

    python tools/run_blender.py art/build_models.py

Varje modell byggs av enkla former med färg per yta (färgattributet "Col"), utan texturer.
Figurer (spelare, skugga, troll) exporteras som flera delar med ledpunkter, så spelet kan
animera armar och ben. Allt sparas också i art/eldvakt_models.blend så att modellerna går att
öppna och ändra för hand.

Riktning: figurer tittar mot -Y i Blender (= +Z i spelet). Magenta (#ff00ff) är en markörfärg
som spelet byter mot spelarens egen färg.
"""
import bpy
import bmesh
import math
import os
import random
from mathutils import Matrix, Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "models")
os.makedirs(OUT, exist_ok=True)

MARK = "#ff00ff"


def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(hexs):
    hexs = hexs.lstrip("#")
    return tuple(int(hexs[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def mix(a, b, t):
    a, b = rgb(a), rgb(b)
    return "#%02x%02x%02x" % tuple(int(round((a[i] + (b[i] - a[i]) * t) * 255)) for i in range(3))


class B:
    """Bygger ett nät av enkla former med färg per yta."""

    def __init__(self, seed=1):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Col")
        self.rnd = random.Random(seed)

    def _paint(self, faces, color, vary, top=None):
        zs = [f.calc_center_median().z for f in faces]
        z0, z1 = (min(zs), max(zs)) if zs else (0, 1)
        for f in faces:
            c = color
            if top is not None and z1 > z0:
                c = mix(color, top, (f.calc_center_median().z - z0) / (z1 - z0))
            r, g, b = rgb(c)
            if c.lower() != MARK:
                k = 1.0 + self.rnd.uniform(-vary, vary)
                r, g, b = min(1, r * k), min(1, g * k), min(1, b * k)
            for l in f.loops:
                l[self.col] = (lin(r), lin(g), lin(b), 1.0)

    def add(self, kind, color, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), jitter=0.0, vary=0.07,
            seg=6, r1=1.0, r2=0.0, depth=1.0, sub=1, taper=1.0, top=None, center=False):
        bm = self.bm
        if kind in ("cone", "cyl"):
            if kind == "cyl" and r2 == 0.0:
                r2 = r1
            res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg,
                                        radius1=r1, radius2=r2, depth=depth)
            verts = res["verts"]
            if not center:
                for v in verts:
                    v.co.z += depth / 2
        elif kind == "ico":
            verts = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)["verts"]
        elif kind == "box":
            verts = bmesh.ops.create_cube(bm, size=1.0)["verts"]
            for v in verts:
                if v.co.z > 0:
                    v.co.x *= taper
                    v.co.y *= taper
        else:
            raise ValueError(kind)
        faces = list({f for v in verts for f in v.link_faces})
        self._paint(faces, color, vary, top)
        if isinstance(scale, (int, float)):
            scale = (scale, scale, scale)
        m = Matrix.Translation(Vector(loc)) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1.0))
        for v in verts:
            v.co = m @ v.co
            if jitter:
                v.co += Vector((self.rnd.uniform(-1, 1), self.rnd.uniform(-1, 1), self.rnd.uniform(-1, 1))) * jitter
        return verts

    def poly(self, pts, faces, color, vary=0.05):
        vs = [self.bm.verts.new(p) for p in pts]
        fs = [self.bm.faces.new([vs[i] for i in f]) for f in faces]
        self._paint(fs, color, vary)
        return vs

    def obj(self, name, loc=(0, 0, 0)):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        attr = me.color_attributes.get("Col")
        if attr:
            me.color_attributes.active_color = attr
            me.color_attributes.render_color_index = list(me.color_attributes).index(attr)
        ob = bpy.data.objects.new(name, me)
        ob.location = loc
        bpy.context.scene.collection.objects.link(ob)
        return ob


MODELS = []


def model(name, parts):
    """parts: ett objekt eller en lista. Flera delar får en gemensam rot (tom)."""
    if not isinstance(parts, (list, tuple)):
        parts = [parts]
    if len(parts) == 1:
        root = parts[0]
        root.name = name
    else:
        root = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(root)
        for p in parts:
            if p.parent is None:
                p.parent = root
    MODELS.append(root)
    return root


def empty(name, loc, parent):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    e.parent = parent
    bpy.context.scene.collection.objects.link(e)
    return e


TAU = math.tau

# ---------------------------------------------------------------- träd och växter

def pine(name, h, tiers, seed, dark="#1d4f33", light="#4b9150"):
    b = B(seed)
    r = b.rnd
    b.add("cone", "#5a3a24", seg=6, r1=0.11 + h * 0.028, r2=0.06 + h * 0.01, depth=h * 0.5, top="#6b4a30")
    for a in range(3):  # rötter
        ang = a * TAU / 3 + r.uniform(0, 1)
        b.add("cone", "#4e3220", seg=4, r1=0.16, r2=0.02, depth=0.5,
              loc=(math.cos(ang) * 0.22, math.sin(ang) * 0.22, 0.05), rot=(math.sin(ang) * 1.2, -math.cos(ang) * 1.2, 0))
    for i in range(tiers):
        t = i / (tiers - 1)
        z = h * 0.3 + t * h * 0.43
        rad = (1 - t * 0.6) * h * 0.2
        d = h * (0.33 - 0.05 * t)
        if i == tiers - 1:
            d = h - z
        col = mix(dark, light, 0.15 + t * 0.7)
        b.add("cone", mix(col, "#0f2a1c", 0.35), seg=7, r1=rad, r2=rad * 0.12 if i < tiers - 1 else 0.0, depth=d, top=col,
              loc=(r.uniform(-.06, .06), r.uniform(-.06, .06), z), rot=(r.uniform(-.05, .05), r.uniform(-.05, .05), r.uniform(0, TAU)),
              jitter=rad * 0.07, vary=0.09)
    return model(name, b.obj(name))


def birch(name, seed):
    b = B(seed)
    r = b.rnd
    h = 4.6
    b.add("cone", "#ebe7da", seg=6, r1=0.17, r2=0.09, depth=h, vary=0.04)
    for i in range(6):
        ang = r.uniform(0, TAU)
        z = 0.4 + i * 0.6 + r.uniform(-.1, .1)
        rr = 0.16 - z * 0.014
        b.add("box", "#2c2a28", scale=(0.11, 0.05, 0.07), loc=(math.cos(ang) * rr, math.sin(ang) * rr, z), rot=(0, 0, ang + math.pi / 2), vary=0.02)
    for (x, y, z, s, c) in [(0, 0, 4.9, 1.25, "#8fb944"), (0.8, 0.3, 4.2, 0.95, "#7aa63a"), (-0.7, -0.4, 4.4, 1.0, "#9cc650"),
                            (0.1, -0.8, 3.8, 0.8, "#6f9a35"), (-0.2, 0.75, 3.9, 0.85, "#86b040")]:
        b.add("ico", c, loc=(x, y, z), scale=(s, s, s * 0.82), jitter=0.13, vary=0.1, rot=(r.uniform(0, 1), r.uniform(0, 1), r.uniform(0, 3)))
    return model(name, b.obj(name))


def stump():
    b = B(3)
    b.add("cone", "#55361f", seg=7, r1=0.36, r2=0.3, depth=0.42, jitter=0.02)
    b.add("cyl", "#cfa970", seg=7, r1=0.26, depth=0.03, loc=(0, 0, 0.42), vary=0.03)
    b.add("cyl", "#b58d58", seg=7, r1=0.13, depth=0.035, loc=(0.02, 0.01, 0.42), vary=0.03)
    for a in range(4):
        ang = a * TAU / 4 + 0.4
        b.add("cone", "#4a2f1b", seg=4, r1=0.17, r2=0.02, depth=0.5,
              loc=(math.cos(ang) * 0.27, math.sin(ang) * 0.27, 0.04), rot=(math.sin(ang) * 1.25, -math.cos(ang) * 1.25, 0))
    return model("stump", b.obj("stump"))


def rock(name, seed, s):
    b = B(seed)
    r = b.rnd
    b.add("ico", "#7c8088", scale=(1.15 * s, 0.9 * s, 0.72 * s), loc=(0, 0, 0.42 * s), jitter=0.15 * s, vary=0.12, top="#9a9ea6")
    b.add("ico", "#6d7178", scale=(0.6 * s, 0.55 * s, 0.42 * s), loc=(0.95 * s, 0.35 * s, 0.22 * s), jitter=0.09 * s, vary=0.12)
    b.add("ico", "#868a92", scale=(0.4 * s, 0.38 * s, 0.3 * s), loc=(-0.8 * s, -0.55 * s, 0.14 * s), jitter=0.06 * s, vary=0.12)
    b.add("ico", "#5c8a40", scale=(0.62 * s, 0.5 * s, 0.14 * s), loc=(-0.15 * s, 0.1 * s, 1.02 * s), jitter=0.05 * s, vary=0.1)
    return model(name, b.obj(name))


def bush(name, berries):
    b = B(11)
    r = b.rnd
    blobs = [(0, 0, 0.55, 0.75), (0.55, 0.2, 0.42, 0.55), (-0.5, 0.25, 0.4, 0.52), (0.1, -0.55, 0.38, 0.5), (-0.25, -0.3, 0.75, 0.42)]
    for (x, y, z, s) in blobs:
        b.add("ico", "#2c6a3a", loc=(x, y, z), scale=(s, s, s * 0.85), jitter=0.07, vary=0.12, top="#4d9148")
    if berries:
        for i in range(14):
            (x, y, z, s) = blobs[i % len(blobs)]
            ang = r.uniform(0, TAU)
            el = r.uniform(0.1, 1.2)
            p = (x + math.cos(ang) * math.cos(el) * s, y + math.sin(ang) * math.cos(el) * s, z + math.sin(el) * s * 0.85)
            b.add("ico", "#d2203c", loc=p, scale=0.085, sub=1, vary=0.1)
    return model(name, b.obj(name))


def mushroom():
    b = B(5)
    for (x, y, s) in [(0, 0, 1.0), (0.22, 0.1, 0.65), (-0.12, 0.2, 0.5)]:
        b.add("cone", "#efe6d0", seg=6, r1=0.06 * s, r2=0.045 * s, depth=0.22 * s, loc=(x, y, 0))
        b.add("cone", "#b8402c", seg=7, r1=0.2 * s, r2=0.04 * s, depth=0.13 * s, loc=(x, y, 0.2 * s), top="#d95a3a")
        for k in range(4):
            ang = k * TAU / 4 + x * 9
            b.add("ico", "#fff6e6", scale=0.025 * s, loc=(x + math.cos(ang) * 0.11 * s, y + math.sin(ang) * 0.11 * s, 0.27 * s), vary=0)
    return model("mushroom", b.obj("mushroom"))


def grass():
    b = B(8)
    r = b.rnd
    for i in range(7):
        ang = r.uniform(0, TAU)
        d = r.uniform(0, 0.16)
        b.add("cone", "#3f7d3a", seg=3, r1=0.045, r2=0.0, depth=r.uniform(0.3, 0.55), top="#7fbf55",
              loc=(math.cos(ang) * d, math.sin(ang) * d, 0), rot=(r.uniform(-.35, .35), r.uniform(-.35, .35), ang))
    return model("grass", b.obj("grass"))


def flower(name, col):
    b = B(13)
    r = b.rnd
    for (x, y, h) in [(0, 0, 0.42), (0.16, 0.08, 0.3), (-0.1, 0.14, 0.35)]:
        b.add("cyl", "#4c8a3c", seg=3, r1=0.014, depth=h, loc=(x, y, 0))
        b.add("ico", "#f2c53a", scale=0.035, loc=(x, y, h + 0.01), vary=0)
        for k in range(5):
            ang = k * TAU / 5
            b.add("ico", col, scale=(0.05, 0.05, 0.02), loc=(x + math.cos(ang) * 0.06, y + math.sin(ang) * 0.06, h), vary=0.05)
        b.add("cone", "#4c8a3c", seg=3, r1=0.04, r2=0, depth=0.16, loc=(x, y, 0.05), rot=(0.9, 0, r.uniform(0, TAU)))
    return model(name, b.obj(name))


def fern():
    b = B(21)
    for k in range(7):
        ang = k * TAU / 7
        b.add("cone", "#2f7040", seg=3, r1=0.11, r2=0.0, depth=0.75, top="#5fa552",
              loc=(math.cos(ang) * 0.04, math.sin(ang) * 0.04, 0.02), rot=(math.sin(ang) * 0.95, -math.cos(ang) * 0.95, 0), scale=(1, 0.35, 1))
    return model("fern", b.obj("fern"))


# ---------------------------------------------------------------- lägret

def log_on(b, p0, p1, rad=0.09, col="#6a4428"):
    """En stock mellan två punkter, med ljusa ändar."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_euler()
    b.add("cyl", col, seg=6, r1=rad, depth=d.length, loc=p0, rot=q, vary=0.08)
    b.add("cyl", "#cfa970", seg=6, r1=rad * 0.82, depth=0.012, loc=p1, rot=q, vary=0.03)
    b.add("cyl", "#cfa970", seg=6, r1=rad * 0.82, depth=0.012, loc=p0 - d.normalized() * 0.012, rot=q, vary=0.03)


def campfire():
    b = B(31)
    r = b.rnd
    for i in range(10):
        ang = i * TAU / 10 + r.uniform(-.08, .08)
        s = r.uniform(0.2, 0.3)
        b.add("ico", "#84888f", scale=(s, s * 0.85, s * 0.7), loc=(math.cos(ang) * 0.98, math.sin(ang) * 0.98, s * 0.4), jitter=0.04, vary=0.14,
              rot=(0, 0, ang))
    b.add("cyl", "#2b211d", seg=10, r1=0.82, depth=0.05, vary=0.1)
    for i in range(6):
        ang = i * TAU / 6 + 0.3
        log_on(b, (math.cos(ang) * 0.72, math.sin(ang) * 0.72, 0.05), (math.cos(ang) * -0.08, math.sin(ang) * -0.08, 0.72), 0.085,
               mix("#5c3b24", "#2c1f18", r.uniform(0, 0.6)))
    for i in range(7):
        ang = r.uniform(0, TAU)
        d = r.uniform(0.05, 0.5)
        b.add("ico", "#ff7a1a", scale=0.07, loc=(math.cos(ang) * d, math.sin(ang) * d, 0.08), vary=0.2)
    return model("campfire", b.obj("campfire"))


def logpile():
    b = B(41)
    for (y, z, n) in [(0, 0.11, 4), (0, 0.3, 3), (0, 0.49, 2)]:
        for i in range(n):
            x = (i - (n - 1) / 2) * 0.24
            log_on(b, (x, -0.6, z), (x, 0.6, z), 0.11, mix("#6a4428", "#553621", (i * 37 % 10) / 10))
    for x in (-0.55, 0.55):
        b.add("cyl", "#4a2f1b", seg=5, r1=0.045, depth=0.75, loc=(x, 0.3, 0))
        b.add("cyl", "#4a2f1b", seg=5, r1=0.045, depth=0.75, loc=(x, -0.3, 0))
    return model("logpile", b.obj("logpile"))


def scrap():
    b = B(51)
    b.add("cyl", "#8a4b2a", seg=8, r1=0.3, depth=0.8, loc=(-0.25, -0.4, 0.3), rot=(math.pi / 2, 0, 0.5), vary=0.12, center=False)
    for z in (0.12, 0.42, 0.7):
        pass
    b.add("box", "#6c7378", scale=(0.9, 0.6, 0.04), loc=(0.35, 0.1, 0.24), rot=(0.5, 0.2, 0.3), vary=0.1)
    b.add("cyl", "#9a9fa6", seg=8, r1=0.24, depth=0.07, loc=(-0.45, 0.4, 0.04), vary=0.1)
    b.add("cyl", "#4a4e54", seg=8, r1=0.09, depth=0.09, loc=(-0.45, 0.4, 0.05), vary=0.05)
    b.add("cyl", "#70553f", seg=6, r1=0.05, depth=1.1, loc=(0.6, -0.5, 0.06), rot=(1.35, 0, 1.1), vary=0.1)
    b.add("box", "#a35a2e", scale=(0.34, 0.3, 0.26), loc=(0.2, 0.55, 0.13), rot=(0, 0, 0.6), vary=0.12)
    b.add("box", "#c9ced6", scale=(0.5, 0.05, 0.3), loc=(0.05, -0.05, 0.18), rot=(0.9, 0, -0.7), vary=0.08)
    return model("scrap", b.obj("scrap"))


def chest():
    b = B(61)
    b.add("box", "#7a4f2a", scale=(0.95, 0.6, 0.42), loc=(0, 0, 0.21), vary=0.08)
    b.add("cyl", "#8b5c32", seg=8, r1=0.3, depth=0.95, loc=(-0.475, 0, 0.42), rot=(0, math.pi / 2, 0), scale=(0.62, 1, 1), vary=0.08)
    for x in (-0.36, 0.36):
        b.add("box", "#3a3d43", scale=(0.07, 0.63, 0.44), loc=(x, 0, 0.215), vary=0.04)
        b.add("cyl", "#3a3d43", seg=8, r1=0.315, depth=0.07, loc=(x - 0.035, 0, 0.42), rot=(0, math.pi / 2, 0), scale=(0.62, 1, 1), vary=0.04)
    b.add("box", "#d9b13b", scale=(0.12, 0.05, 0.16), loc=(0, -0.31, 0.4), vary=0.03)
    return model("chest", b.obj("chest"))


def beacon():
    b = B(71)
    r = b.rnd
    b.add("cone", "#777b83", seg=8, r1=1.45, r2=1.1, depth=0.5, jitter=0.06, vary=0.13)
    for i in range(8):
        ang = i * TAU / 8
        s = r.uniform(0.22, 0.32)
        b.add("ico", "#8a8e96", scale=s, loc=(math.cos(ang) * 1.45, math.sin(ang) * 1.45, s * 0.5), jitter=0.04, vary=0.14)
    for i in range(3):
        ang = i * TAU / 3 + 0.5
        log_on(b, (math.cos(ang) * 0.95, math.sin(ang) * 0.95, 0.45), (math.cos(ang) * 0.3, math.sin(ang) * 0.3, 3.55), 0.085, "#5c3b24")
    b.add("cone", "#2f3237", seg=8, r1=0.3, r2=0.78, depth=0.7, loc=(0, 0, 3.3), vary=0.08)
    b.add("cyl", "#3d4147", seg=8, r1=0.82, depth=0.07, loc=(0, 0, 3.98), vary=0.05)
    for i in range(5):
        ang = i * TAU / 5
        log_on(b, (math.cos(ang) * 0.5, math.sin(ang) * 0.5, 3.85), (math.cos(ang) * -0.1, math.sin(ang) * -0.1, 4.45), 0.07, "#6a4428")
    for i in range(3):  # stegpinnar
        log_on(b, (0.62 - i * 0.1, -0.5 + i * 0.12, 1.0 + i * 0.75), (-0.55 + i * 0.1, -0.62 + i * 0.12, 1.0 + i * 0.75), 0.04, "#7a5230")
    return model("beacon", b.obj("beacon"))


def runestone():
    b = B(81)
    b.add("box", "#868a90", scale=(1.15, 0.32, 2.3), loc=(0, 0, 1.1), taper=0.7, jitter=0.06, vary=0.1, rot=(0.06, 0.04, 0))
    red = "#a8322a"
    y = -0.2
    for (x, z, sx, sz) in [(-0.38, 1.0, 0.07, 1.5), (0.38, 1.0, 0.07, 1.5), (0, 0.3, 0.76, 0.07), (0, 1.75, 0.6, 0.07)]:
        b.add("box", red, scale=(sx, 0.04, sz), loc=(x, y + (z - 1.1) * -0.06, z), vary=0.04)
    for i, z in enumerate((0.6, 0.85, 1.1, 1.35)):
        b.add("box", red, scale=(0.05, 0.04, 0.18), loc=(-0.15 + (i % 2) * 0.3, y + (z - 1.1) * -0.06, z), rot=(0, 0.5 if i % 2 else -0.5, 0), vary=0.04)
    b.add("ico", "#5c8a40", scale=(0.5, 0.3, 0.1), loc=(-0.3, 0.05, 0.08), jitter=0.04)
    return model("runestone", b.obj("runestone"))


def tent():
    b = B(91)
    w, l, h = 1.25, 1.5, 1.7
    pts = [(-w, -l, 0), (w, -l, 0), (0, -l, h), (-w, l, 0), (w, l, 0), (0, l, h)]
    b.poly(pts, [(0, 2, 5, 3), (1, 4, 5, 2), (3, 5, 4)], "#c9b38a", vary=0.06)
    b.poly([(-w, -l, 0), (-0.45, -l, 0), (0, -l, h)], [(0, 1, 2)], "#b8a078")
    b.poly([(0.45, -l, 0), (w, -l, 0), (0, -l, h)], [(0, 1, 2)], "#b8a078")
    b.poly([(-0.45, -l + 0.02, 0), (0.45, -l + 0.02, 0), (0, -l + 0.02, h * 0.64)], [(0, 1, 2)], "#2a211b", vary=0.02)
    b.add("cyl", "#5c3b24", seg=5, r1=0.045, depth=h + 0.25, loc=(0, -l - 0.02, 0))
    b.add("cyl", "#5c3b24", seg=5, r1=0.045, depth=h + 0.25, loc=(0, l + 0.02, 0))
    b.add("box", "#a8322a", scale=(0.5, 0.02, 0.3), loc=(0, -l - 0.05, h + 0.12), vary=0.03)
    b.add("cyl", "#8fa35a", seg=6, r1=0.16, depth=0.8, loc=(1.7, -0.4, 0.16), rot=(math.pi / 2, 0, 0.3))
    return model("tent", b.obj("tent"))


def workbench():
    b = B(101)
    b.add("box", "#9a6b3c", scale=(1.7, 0.75, 0.1), loc=(0, 0, 0.85), vary=0.07)
    for x in (-0.72, 0.72):
        for y in (-0.28, 0.28):
            b.add("box", "#6f4a28", scale=(0.11, 0.11, 0.8), loc=(x, y, 0.4))
    b.add("box", "#7a5230", scale=(1.5, 0.08, 0.1), loc=(0, 0.28, 0.3))
    b.add("box", "#4a4e54", scale=(0.26, 0.2, 0.16), loc=(0.55, 0.1, 0.98), vary=0.05)
    b.add("cyl", "#8a5a2b", seg=5, r1=0.025, depth=0.42, loc=(-0.5, -0.1, 0.92), rot=(math.pi / 2, 0, 0.6))
    b.add("box", "#9a9fa6", scale=(0.16, 0.07, 0.07), loc=(-0.62, 0.07, 0.94), rot=(0, 0, 0.6), vary=0.04)
    b.add("box", "#c9ced6", scale=(0.5, 0.012, 0.12), loc=(0, -0.15, 0.91), rot=(math.pi / 2, 0, -0.2), vary=0.04)
    b.add("box", "#8a5a2b", scale=(0.14, 0.03, 0.1), loc=(0.27, -0.2, 0.91), rot=(math.pi / 2, 0, -0.2))
    return model("workbench", b.obj("workbench"))


# ---------------------------------------------------------------- verktyg (greppet i origo, skaftet längs +Z)

def axe(name, blade, handle):
    b = B(111)
    b.add("cyl", handle, seg=5, r1=0.028, depth=0.78, loc=(0, 0, -0.15))
    pts = [(-0.035, 0.03, 0.5), (0.035, 0.03, 0.5), (0.035, 0.03, 0.62), (-0.035, 0.03, 0.62),
           (0, -0.27, 0.42), (0, -0.27, 0.68)]
    b.poly(pts, [(0, 1, 2, 3), (0, 4, 1), (2, 5, 3), (0, 3, 5, 4), (1, 4, 5, 2)], blade, vary=0.06)
    b.add("box", mix(blade, "#000000", 0.4), scale=(0.08, 0.09, 0.14), loc=(0, 0.02, 0.56), vary=0.03)
    return model(name, b.obj(name))


def torch():
    b = B(121)
    b.add("cyl", "#7a5230", seg=5, r1=0.03, depth=0.75, loc=(0, 0, -0.15))
    b.add("cone", "#2b211d", seg=6, r1=0.055, r2=0.085, depth=0.2, loc=(0, 0, 0.56), vary=0.1)
    b.add("cyl", "#d9c79a", seg=6, r1=0.06, depth=0.04, loc=(0, 0, 0.54))
    return model("torch", b.obj("torch"))


def spear():
    b = B(131)
    b.add("cyl", "#7a5230", seg=5, r1=0.026, depth=1.75, loc=(0, 0, -0.6))
    b.add("cone", "#c9ced6", seg=4, r1=0.06, r2=0.0, depth=0.3, loc=(0, 0, 1.15), scale=(1, 0.45, 1))
    b.add("cyl", "#a8322a", seg=5, r1=0.04, depth=0.09, loc=(0, 0, 1.06))
    return model("spear", b.obj("spear"))


# ---------------------------------------------------------------- figurer

def player():
    skin, pants, boot, pack = "#e8bb93", "#3a4858", "#2a211b", "#6b4a2e"
    parts = []
    # bål (led i höften)
    b = B(201)
    b.add("box", MARK, scale=(0.54, 0.32, 0.6), loc=(0, 0, 0.32), taper=0.86)
    b.add("box", boot, scale=(0.56, 0.34, 0.07), loc=(0, 0, 0.05), vary=0.03)
    b.add("box", "#d9b13b", scale=(0.09, 0.03, 0.08), loc=(0, -0.17, 0.05), vary=0.02)
    b.add("box", "#f1ead8", scale=(0.36, 0.3, 0.09), loc=(0, -0.005, 0.63), taper=0.8, vary=0.03)  # krage
    b.add("box", pack, scale=(0.42, 0.24, 0.46), loc=(0, 0.26, 0.34), taper=0.9, vary=0.08)
    b.add("box", "#8a6238", scale=(0.3, 0.05, 0.2), loc=(0, 0.39, 0.26), vary=0.05)
    b.add("cyl", "#8fa35a", seg=6, r1=0.1, depth=0.5, loc=(-0.25, 0.26, 0.66), rot=(0, math.pi / 2, 0), vary=0.08)
    parts.append(b.obj("torso", (0, 0, 0.82)))
    # huvud (led i halsen)
    b = B(202)
    b.add("box", skin, scale=(0.36, 0.34, 0.34), loc=(0, 0, 0.2), taper=0.94, vary=0.03)
    b.add("box", MARK, scale=(0.4, 0.38, 0.17), loc=(0, 0.005, 0.37), taper=0.8)  # mössa
    b.add("box", "#f1ead8", scale=(0.42, 0.4, 0.06), loc=(0, 0.005, 0.3), vary=0.03)  # mösskant
    b.add("ico", "#f1ead8", scale=0.075, loc=(0, 0.02, 0.5), vary=0.03)  # tofs
    b.add("box", "#5a3a24", scale=(0.3, 0.04, 0.07), loc=(0, -0.165, 0.265), vary=0.05)  # lugg
    for x in (-0.085, 0.085):
        b.add("box", "#1c1a1a", scale=(0.05, 0.02, 0.07), loc=(x, -0.175, 0.19), vary=0)
    b.add("box", "#d79f7c", scale=(0.05, 0.04, 0.05), loc=(0, -0.185, 0.13), vary=0.02)
    parts.append(b.obj("head", (0, 0, 1.47)))
    # armar (led i axeln)
    for side, x in (("L", 0.335), ("R", -0.335)):
        b = B(203)
        b.add("box", MARK, scale=(0.15, 0.17, 0.44), loc=(0, 0, -0.2), taper=1.0)
        b.add("box", "#f1ead8", scale=(0.16, 0.18, 0.05), loc=(0, 0, -0.43), vary=0.03)
        b.add("box", skin, scale=(0.12, 0.13, 0.12), loc=(0, 0, -0.51), vary=0.03)
        arm = b.obj("arm" + side, (x, 0, 1.4))
        parts.append(arm)
        empty("hand" + side, (0, -0.02, -0.52), arm)
    # ben (led i höften)
    for side, x in (("L", 0.14), ("R", -0.14)):
        b = B(204)
        b.add("box", pants, scale=(0.21, 0.23, 0.6), loc=(0, 0, -0.33), taper=1.0, vary=0.05)
        b.add("box", boot, scale=(0.23, 0.34, 0.2), loc=(0, -0.05, -0.72), vary=0.04)
        parts.append(b.obj("leg" + side, (x, 0, 0.84)))
    return model("player", parts)


def skugga():
    dark, dark2, moss = "#221c33", "#3d3558", "#2f5236"
    parts = []
    b = B(301)
    b.add("cone", dark, seg=7, r1=0.1, r2=0.5, depth=0.9, loc=(0, 0.05, 0.12), jitter=0.04, vary=0.12, top=dark2)  # släp
    b.add("ico", dark2, scale=(0.52, 0.44, 0.6), loc=(0, 0, 1.2), jitter=0.06, vary=0.14)
    b.add("ico", dark, scale=(0.36, 0.34, 0.26), loc=(0, 0.12, 1.62), jitter=0.05, vary=0.12)  # puckel
    b.add("ico", moss, scale=(0.3, 0.26, 0.1), loc=(0.1, 0.16, 1.84), jitter=0.04, vary=0.15)
    for i in range(5):  # trasiga flikar
        ang = i * TAU / 5
        b.add("cone", dark, seg=3, r1=0.12, r2=0.0, depth=0.5, loc=(math.cos(ang) * 0.3, math.sin(ang) * 0.3 + 0.05, 0.75), rot=(math.pi, 0, ang), vary=0.1)
    parts.append(b.obj("body", (0, 0, 0)))
    b = B(302)
    b.add("ico", dark2, scale=(0.3, 0.3, 0.3), loc=(0, 0, 0.12), jitter=0.035, vary=0.12)
    b.add("cone", dark, seg=4, r1=0.09, r2=0.0, depth=0.42, loc=(0.19, 0.02, 0.28), rot=(0.1, 0.55, 0), vary=0.1)
    b.add("cone", dark, seg=4, r1=0.09, r2=0.0, depth=0.34, loc=(-0.19, 0.02, 0.28), rot=(0.1, -0.55, 0), vary=0.1)
    b.add("box", "#0b0a10", scale=(0.22, 0.05, 0.05), loc=(0, -0.27, 0.0), vary=0)  # mun
    head = b.obj("head", (0, -0.2, 1.72))
    parts.append(head)
    b = B(303)
    for x in (-0.11, 0.11):
        b.add("ico", "#fff3a0", scale=(0.065, 0.04, 0.05), loc=(x, -0.27, 0.16), vary=0)
    eyes = b.obj("eyes", (0, 0, 0))
    eyes.parent = head
    for side, x in (("L", 0.48), ("R", -0.48)):
        b = B(304)
        b.add("cone", dark2, seg=5, r1=0.13, r2=0.06, depth=1.05, loc=(0, 0, 0), rot=(math.pi, 0, 0), vary=0.12)
        for k in (-1, 0, 1):
            b.add("cone", "#3b3550", seg=3, r1=0.035, r2=0.0, depth=0.3, loc=(k * 0.06, -0.02, -1.0), rot=(math.pi - 0.3, k * 0.25, 0), vary=0.05)
        parts.append(b.obj("arm" + side, (x, -0.02, 1.5)))
    return model("skugga", parts)


def troll():
    stone, stone2, moss, nose = "#666c66", "#7b817a", "#4f7a3a", "#8a8f86"
    parts = []
    b = B(401)
    b.add("ico", stone, scale=(1.15, 0.95, 1.05), loc=(0, 0.05, 1.75), jitter=0.12, vary=0.13, top=stone2)
    b.add("ico", stone2, scale=(0.95, 0.8, 0.6), loc=(0, 0.2, 2.5), jitter=0.1, vary=0.13)
    b.add("ico", moss, scale=(0.9, 0.7, 0.2), loc=(0.05, 0.3, 3.02), jitter=0.07, vary=0.14)
    b.add("ico", moss, scale=(0.45, 0.3, 0.3), loc=(-0.85, 0.3, 2.2), jitter=0.06, vary=0.14)
    # liten gran och svampar på ryggen
    b.add("cone", "#5a3a24", seg=5, r1=0.06, r2=0.03, depth=0.5, loc=(0.35, 0.45, 3.1))
    b.add("cone", "#1d4f33", seg=6, r1=0.3, r2=0.03, depth=0.5, loc=(0.35, 0.45, 3.35), top="#4b9150")
    b.add("cone", "#24603b", seg=6, r1=0.2, r2=0.0, depth=0.42, loc=(0.35, 0.45, 3.7), top="#5aa05a")
    b.add("cone", "#b8402c", seg=6, r1=0.13, r2=0.03, depth=0.09, loc=(-0.3, 0.5, 3.2))
    b.add("cyl", "#efe6d0", seg=5, r1=0.035, depth=0.1, loc=(-0.3, 0.5, 3.1))
    b.add("box", "#3d3329", scale=(1.5, 1.2, 0.35), loc=(0, 0.05, 0.98), taper=1.12, vary=0.1)  # höftskynke
    parts.append(b.obj("body", (0, 0, 0)))
    b = B(402)
    b.add("ico", stone2, scale=(0.56, 0.52, 0.5), loc=(0, 0, 0.25), jitter=0.06, vary=0.12)
    b.add("cone", nose, seg=5, r1=0.2, r2=0.1, depth=0.5, loc=(0, -0.4, 0.2), rot=(math.pi / 2 + 0.5, 0, 0), vary=0.08)
    for x in (-1, 1):
        b.add("cone", stone, seg=4, r1=0.16, r2=0.0, depth=0.5, loc=(x * 0.5, 0.05, 0.3), rot=(0, x * 1.25, 0), vary=0.1)
        b.add("box", "#3a3d3a", scale=(0.26, 0.08, 0.07), loc=(x * 0.2, -0.46, 0.47), rot=(0, x * -0.3, 0), vary=0.02)  # ögonbryn
        b.add("cone", "#e9e2c8", seg=4, r1=0.05, r2=0.0, depth=0.16, loc=(x * 0.16, -0.44, -0.02), vary=0.03)  # betar
    b.add("box", "#2b2622", scale=(0.44, 0.06, 0.07), loc=(0, -0.46, -0.03), vary=0)
    head = b.obj("head", (0, -0.5, 2.55))
    parts.append(head)
    b = B(403)
    for x in (-0.2, 0.2):
        b.add("ico", "#ffb347", scale=(0.075, 0.05, 0.06), loc=(x, -0.47, 0.37), vary=0)
    eyes = b.obj("eyes", (0, 0, 0))
    eyes.parent = head
    for side, x in (("L", 1.1), ("R", -1.1)):
        b = B(404)
        b.add("cone", stone, seg=6, r1=0.3, r2=0.24, depth=1.5, loc=(0, 0, 0), rot=(math.pi, 0, 0), jitter=0.04, vary=0.12)
        b.add("ico", stone2, scale=(0.36, 0.38, 0.34), loc=(0, -0.03, -1.6), jitter=0.05, vary=0.12)
        b.add("ico", moss, scale=(0.3, 0.3, 0.12), loc=(0, 0, 0.12), jitter=0.04, vary=0.12)
        parts.append(b.obj("arm" + side, (x, 0, 2.25)))
    for side, x in (("L", 0.5), ("R", -0.5)):
        b = B(405)
        b.add("cone", stone, seg=6, r1=0.3, r2=0.36, depth=0.85, loc=(0, 0, 0), rot=(math.pi, 0, 0), jitter=0.03, vary=0.12)
        b.add("box", stone2, scale=(0.62, 0.8, 0.28), loc=(0, -0.1, -0.86), jitter=0.03, vary=0.1)
        parts.append(b.obj("leg" + side, (x, 0, 1.0)))
    return model("troll", parts)


def rae():
    """Rået: lång, smal, kutryggig skepnad av bark och mossa med ett blekt näveransikte och röda ögon.
    Mörk med flit – i natten ska man först bara se ögonen mellan träden."""
    bark, bark2, moss, lav, face = "#2a221c", "#3a2f25", "#263a26", "#6f7a62", "#bfb7a2"
    parts = []
    b = B(501)
    b.add("ico", bark, scale=(0.3, 0.24, 0.26), loc=(0, 0, 1.32), jitter=0.04, vary=0.12)  # höft
    b.add("cone", bark2, seg=6, r1=0.17, r2=0.27, depth=0.85, loc=(0, -0.02, 1.38), rot=(-0.32, 0, 0), jitter=0.03, vary=0.12)  # midja → bröst
    b.add("ico", bark, scale=(0.46, 0.32, 0.36), loc=(0, -0.24, 2.2), rot=(-0.4, 0, 0), jitter=0.05, vary=0.12, top=bark2)  # bröstkorg
    b.add("ico", bark2, scale=(0.36, 0.26, 0.2), loc=(0, 0.02, 2.42), jitter=0.04, vary=0.12)  # puckel
    for k in range(4):  # revben av rötter
        b.add("cyl", "#4a3a2c", seg=4, r1=0.025, depth=0.62, loc=(-0.31, -0.42 + k * 0.02, 1.92 + k * 0.11), rot=(0, math.pi / 2, 0.08 * k), vary=0.06)
    b.add("ico", moss, scale=(0.5, 0.34, 0.14), loc=(0, -0.06, 2.55), jitter=0.05, vary=0.15)  # mossa på axlarna
    for i in range(9):  # skägglav som hänger från axlar och bröst
        x = -0.4 + i * 0.1
        y = -0.35 + abs(x) * 0.4
        b.add("cone", lav, seg=3, r1=0.05, r2=0.0, depth=0.35 + (i % 3) * 0.12, loc=(x, y, 2.48 - abs(x) * 0.3), rot=(math.pi + 0.08, 0, 0), vary=0.1)
    parts.append(b.obj("body", (0, 0, 0)))

    b = B(502)
    b.add("ico", face, scale=(0.2, 0.2, 0.3), loc=(0, -0.05, 0.12), jitter=0.025, vary=0.06)  # långt näveransikte
    b.add("cone", face, seg=5, r1=0.13, r2=0.05, depth=0.26, loc=(0, -0.08, -0.06), rot=(math.pi - 0.15, 0, 0), vary=0.06)  # käke
    for x in (-0.075, 0.075):
        b.add("box", "#0c0908", scale=(0.085, 0.05, 0.1), loc=(x, -0.235, 0.17), vary=0)  # ögonhålor
    b.add("box", "#0c0908", scale=(0.12, 0.04, 0.025), loc=(0, -0.2, -0.12), vary=0)  # mun
    b.add("ico", moss, scale=(0.3, 0.3, 0.32), loc=(0, 0.1, 0.24), jitter=0.05, vary=0.14)  # huva av mossa
    b.add("ico", bark, scale=(0.26, 0.24, 0.12), loc=(0, 0.04, 0.46), jitter=0.04, vary=0.12)
    for x in (-1, 1):  # två korta, knotiga kvistar ur huvan
        b.add("cone", "#4a3a2c", seg=4, r1=0.035, r2=0.0, depth=0.3, loc=(x * 0.12, 0.08, 0.46), rot=(-0.4, x * 0.5, 0), vary=0.06)
    head = b.obj("head", (0, -0.42, 2.58))
    parts.append(head)
    b = B(503)
    for x in (-0.075, 0.075):
        b.add("ico", "#ff2a16", scale=(0.045, 0.03, 0.04), loc=(x, -0.255, 0.17), vary=0)
    eyes = b.obj("eyes", (0, 0, 0))
    eyes.parent = head

    for side, x in (("L", 0.44), ("R", -0.44)):  # armar som når nästan till marken
        b = B(504)
        b.add("cone", bark2, seg=5, r1=0.09, r2=0.06, depth=0.85, loc=(0, 0, 0), rot=(math.pi, 0, 0), jitter=0.02, vary=0.1)
        b.add("ico", bark, scale=0.08, loc=(0, 0, -0.85), vary=0.08)
        b.add("cone", bark, seg=5, r1=0.07, r2=0.045, depth=0.8, loc=(0, 0, -0.85), rot=(math.pi, 0, 0), jitter=0.015, vary=0.1)
        for k in (-1, 0, 1):  # långa kvistfingrar
            b.add("cone", "#4a3a2c", seg=3, r1=0.028, r2=0.0, depth=0.42, loc=(k * 0.045, -0.02, -1.62), rot=(math.pi - 0.25, k * 0.3, 0), vary=0.05)
        b.add("cone", lav, seg=3, r1=0.04, r2=0.0, depth=0.3, loc=(0, 0.04, -0.2), rot=(math.pi, 0, 0), vary=0.1)
        parts.append(b.obj("arm" + side, (x, -0.28, 2.42)))
    for side, x in (("L", 0.17), ("R", -0.17)):  # smala ben med bakåtböjd led
        b = B(505)
        b.add("cone", bark2, seg=5, r1=0.1, r2=0.07, depth=0.65, loc=(0, 0, 0), rot=(math.pi - 0.18, 0, 0), jitter=0.015, vary=0.1)
        b.add("cone", bark, seg=5, r1=0.07, r2=0.05, depth=0.66, loc=(0, 0.12, -0.64), rot=(math.pi + 0.18, 0, 0), vary=0.1)
        b.add("box", bark, scale=(0.13, 0.32, 0.06), loc=(0, -0.06, -1.28), vary=0.08)  # rotfot
        for k in (-1, 1):
            b.add("cone", "#4a3a2c", seg=3, r1=0.03, r2=0.0, depth=0.22, loc=(k * 0.05, -0.2, -1.29), rot=(math.pi / 2 + 0.1, 0, 0), vary=0.05)
        parts.append(b.obj("leg" + side, (x, 0, 1.3)))
    return model("rae", parts)


# ---------------------------------------------------------------- kör

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    pine("pine_a", 6.2, 4, 1)
    pine("pine_b", 8.0, 5, 2, dark="#1a4a35", light="#3f8a55")
    pine("pine_c", 4.6, 3, 3, dark="#245a34", light="#5a9a4a")
    birch("birch", 4)
    stump()
    rock("rock_a", 5, 1.0)
    rock("rock_b", 6, 0.6)
    bush("bush", False)
    bush("bush_berries", True)
    mushroom()
    grass()
    fern()
    flower("flower_w", "#f4f1e8")
    flower("flower_b", "#6f8fe0")
    flower("flower_y", "#f0c94a")
    campfire()
    logpile()
    scrap()
    chest()
    beacon()
    runestone()
    tent()
    workbench()
    axe("axe", "#aeb4bc", "#8a5a2b")
    axe("axe2", "#e3c35a", "#5a3a24")
    torch()
    spear()
    player()
    skugga()
    troll()
    rae()

    def tree(o):
        return [o] + [c for ch in o.children for c in tree(ch)]

    total = 0
    for root in MODELS:
        objs = tree(root)
        tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == "MESH")
        total += tris
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = root
        path = os.path.join(OUT, root.name + ".glb")
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                                  export_apply=False, export_materials="NONE", export_vertex_color="ACTIVE",
                                  export_active_vertex_color_when_no_material=True, export_normals=True,
                                  export_animations=False, export_cameras=False, export_lights=False)
        print(f"EXPORT {root.name}.glb TRIS {tris} delar {len([o for o in objs if o.type == 'MESH'])}")
    # lägg ut modellerna på rad i .blend-filen, en samling per modell
    for i, root in enumerate(MODELS):
        col = bpy.data.collections.new(root.name)
        bpy.context.scene.collection.children.link(col)
        for o in tree(root):
            for c in list(o.users_collection):
                c.objects.unlink(o)
            col.objects.link(o)
        root.location.x += (i % 8) * 5.0
        root.location.y += (i // 8) * 6.0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "eldvakt_models.blend"))
    print(f"EXPORT klart: {len(MODELS)} modeller, {total} trianglar totalt")


main()
