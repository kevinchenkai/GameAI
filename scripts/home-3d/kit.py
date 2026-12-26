"""Modelling kit for the homepage dioramas (Blender 4.5, headless).

Everything is a template (verts, faces) placed by a matrix, tagged with a "part".
Part "static" is one mesh; any other part is exported as its own animated node.
Blender axes: X right, Z up, and -Y faces the homepage camera.
"""
import math
import random as _random
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise

TAU = math.tau
rnd = _random.Random(20261225)


def rgb(h):
    if not isinstance(h, str):
        return tuple(h)
    return tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)))


class State:
    part = "static"
    base = Matrix()
    pivots = {}
    objects = []
    materials = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    State.part, State.base, State.pivots, State.objects, State.materials = "static", Matrix(), {}, [], {}
    rnd.seed(20261225)


class part:
    """with part("flag", (x, y, z)): objects made inside belong to that animated node."""
    def __init__(self, name, pivot):
        self.name, self.pivot = name, pivot

    def __enter__(self):
        self.old = State.part
        State.part = self.name
        State.pivots[self.name] = State.base @ Vector(self.pivot)

    def __exit__(self, *_):
        State.part = self.old


class at:
    """Nested local frame."""
    def __init__(self, loc=(0, 0, 0), rot=(0, 0, 0), s=1):
        self.m = xf(loc, rot, s)

    def __enter__(self):
        self.old = State.base.copy()
        State.base = State.base @ self.m

    def __exit__(self, *_):
        State.base = self.old


def xf(loc=(0, 0, 0), rot=(0, 0, 0), s=1):
    s = (s, s, s) if isinstance(s, (int, float)) else s
    return Matrix.LocRotScale(Vector(loc), Euler(rot), Vector(s))


# ------------------------------------------------------------------ materials
def mat(name, color, rough=.7, metal=0, var=.1, scale=5, color2=None, bump=0, bscale=30, rand=.08,
        kind="noise", emit=0, spec=.5, bevel=.012, sheen=0, coat=0, image=None, alpha=1, stretch=(1, 1, 1)):
    """Principled material with world-space variation, per-piece tint and shader-level rounded edges."""
    if name in State.materials:
        return State.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    s = n["Principled BSDF"]
    s.inputs["Roughness"].default_value = rough
    s.inputs["Metallic"].default_value = metal
    s.inputs["Specular IOR Level"].default_value = spec
    s.inputs["Sheen Weight"].default_value = sheen
    s.inputs["Coat Weight"].default_value = coat
    c1 = rgb(color)
    lo = [max(0, c * (1 - var)) for c in c1] if color2 is None else rgb(color2)
    hi = [min(1, c * (1 + var)) for c in c1] if color2 is None else c1
    geo = n.new("ShaderNodeNewGeometry")
    mp = n.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = stretch
    l.new(geo.outputs["Position"], mp.inputs["Vector"])
    if kind == "wood":
        t = n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = scale
        t.inputs["Detail"].default_value = 6
        t.inputs["Distortion"].default_value = 1.2
        fac = t.outputs["Fac"]
    elif kind == "voronoi":
        t = n.new("ShaderNodeTexVoronoi")
        t.inputs["Scale"].default_value = scale
        fac = t.outputs["Distance"]
    else:
        t = n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = scale
        t.inputs["Detail"].default_value = 5
        t.inputs["Roughness"].default_value = .6
        fac = t.outputs["Fac"]
    l.new(mp.outputs["Vector"], t.inputs["Vector"])
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = .32, .68
    ramp.color_ramp.elements[0].color = (*lo, 1)
    ramp.color_ramp.elements[1].color = (*hi, 1)
    l.new(fac, ramp.inputs["Fac"])
    color_out = ramp.outputs["Color"]
    if image:
        tex = n.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(image, check_existing=True)
        uv = n.new("ShaderNodeUVMap")
        uv.uv_map = "Decal"
        l.new(uv.outputs["UV"], tex.inputs["Vector"])
        color_out = tex.outputs["Color"]
    # Per-piece value shift from the Var attribute (0..1).
    attr = n.new("ShaderNodeAttribute")
    attr.attribute_name = "Var"
    mr = n.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = 1 - rand
    mr.inputs["To Max"].default_value = 1 + rand
    l.new(attr.outputs["Fac"], mr.inputs["Value"])
    hsv = n.new("ShaderNodeHueSaturation")
    l.new(mr.outputs["Result"], hsv.inputs["Value"])
    l.new(color_out, hsv.inputs["Color"])
    l.new(hsv.outputs["Color"], s.inputs["Base Color"])
    if emit:
        l.new(hsv.outputs["Color"], s.inputs["Emission Color"])
        s.inputs["Emission Strength"].default_value = emit
    normal = None
    if bevel:
        bv = n.new("ShaderNodeBevel")
        bv.samples = 6
        bv.inputs["Radius"].default_value = bevel
        normal = bv.outputs["Normal"]
    if bump:
        bt = n.new("ShaderNodeTexNoise")
        bt.inputs["Scale"].default_value = bscale
        bt.inputs["Detail"].default_value = 4
        l.new(mp.outputs["Vector"], bt.inputs["Vector"])
        bp = n.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = bump
        bp.inputs["Distance"].default_value = .02
        l.new(bt.outputs["Fac"], bp.inputs["Height"])
        if normal:
            l.new(normal, bp.inputs["Normal"])
        normal = bp.outputs["Normal"]
    if normal:
        l.new(normal, s.inputs["Normal"])
    State.materials[name] = m
    return m


# ------------------------------------------------------------------ templates
class Thin(tuple):
    """Template of an open, two-sided surface."""


TO_CAMERA = Vector((-.15, -.9, .42)).normalized()


def _bm(bm):
    bm.verts.index_update()
    out = ([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])
    bm.free()
    return out


def box(x, y, z, bevel=0, segs=1, taper=1):
    """Centred in X/Y, sitting on Z=0. taper scales the top. Fine edges come from the shader bevel."""
    segs = min(segs, 1 if max(x, y, z) < .3 else 3)
    if bevel < .013: bevel = 0
    v = [Vector((sx * x / 2 * (taper if k else 1), sy * y / 2 * (taper if k else 1), k * z)) for k in (0, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = [(3, 2, 1, 0), (4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)]
    if not bevel:
        return v, f
    bm = bmesh.new()
    vs = [bm.verts.new(c) for c in v]
    for q in f:
        bm.faces.new([vs[i] for i in q])
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segs, profile=.6, affect="EDGES")
    return _bm(bm)


def lathe(points, sides=24, arc=TAU, phase=0):
    """points: (radius, z) from bottom to top."""
    v, f = [], []
    closed = abs(arc - TAU) < 1e-6
    cols = sides if closed else sides + 1
    for r, z in points:
        for i in range(cols):
            a = phase + arc * i / sides
            v.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    for j in range(len(points) - 1):
        for i in range(sides):
            k = (i + 1) % cols
            f.append((j * cols + i, j * cols + k, (j + 1) * cols + k, (j + 1) * cols + i))
    if closed:
        if points[0][0] > 1e-5:
            f.append(tuple(reversed(range(cols))))
        if points[-1][0] > 1e-5:
            f.append(tuple(range((len(points) - 1) * cols, len(points) * cols)))
    return v, f


def cyl(r, h, sides=20, r2=None, bevel=0):
    r2 = r if r2 is None else r2
    if bevel:
        return lathe([(r - bevel, 0), (r, bevel), (r2, h - bevel), (r2 - bevel, h)], sides)
    return lathe([(r, 0), (r2, h)], sides)


def cone(r, h, sides=12):
    return lathe([(r, 0), (1e-6, h)], sides)


def ball(r, seg=16, rings=10, sc=(1, 1, 1)):
    pts = [(r * math.sin(math.pi * j / rings) + (1e-6 if j in (0, rings) else 0), -r * math.cos(math.pi * j / rings)) for j in range(rings + 1)]
    v, f = lathe(pts, seg)
    return [Vector((c.x * sc[0], c.y * sc[1], c.z * sc[2])) for c in v], f


def ico(r, sub=2, rough=0, freq=1.6, seed=0, sc=(1, 1, 1), flat=0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    off = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
    for v in bm.verts:
        k = 1 + rough * noise.fractal(v.co * freq + off, .8, 2, 3)
        v.co = Vector((v.co.x * sc[0], v.co.y * sc[1], v.co.z * sc[2])) * r * k
        if flat:
            v.co.z = max(v.co.z, -r * flat)
    return _bm(bm)


def torus(R, r, seg=40, sides=10, arc=TAU, sq=1):
    v, f = [], []
    closed = abs(arc - TAU) < 1e-6
    n = seg if closed else seg + 1
    for i in range(n):
        a = arc * i / seg
        for j in range(sides):
            b = TAU * j / sides
            v.append(Vector(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * sq * math.sin(b))))
    for i in range(seg):
        for j in range(sides):
            p, q = i * sides, ((i + 1) % n) * sides
            f.append((p + j, q + j, q + (j + 1) % sides, p + (j + 1) % sides))
    if not closed:
        f += [tuple(reversed(range(sides))), tuple(range((n - 1) * sides, n * sides))]
    return v, f


def smooth_path(points, per=6):
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for k in range(per):
            t = k / per
            out.append(.5 * ((2 * p[i]) + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    return out + [p[-2]]


def tube(points, r, sides=6, per=6, smooth=True, r2=None, cap=True):
    """Tube along a path. r may be a function of 0..1."""
    pts = smooth_path(points, per) if smooth else [Vector(p) for p in points]
    v, f = [], []
    up = Vector((0, 0, 1))
    n = len(pts)
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        # Carry the frame along the path, so near-vertical trunks never twist.
        side = d.cross(up) if i == 0 else side - d * side.dot(d)
        if side.length < 1e-3:
            side = Vector((1, 0, 0))
        side.normalize()
        w = side.cross(d).normalized()
        t = i / max(1, n - 1)
        rr = r(t) if callable(r) else (r if r2 is None else r + (r2 - r) * t)
        for j in range(sides):
            a = TAU * j / sides
            v.append(p + (side * math.cos(a) + w * math.sin(a)) * rr)
    for i in range(n - 1):
        for j in range(sides):
            k = (j + 1) % sides
            f.append((i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j))
    if cap:
        f += [tuple(reversed(range(sides))), tuple(range((n - 1) * sides, n * sides))]
    return v, f


def prism(poly, h, bevel=0, segs=1):
    """Extrude a CCW XY polygon upward."""
    segs = min(segs, 2)
    if bevel < .01: bevel = 0
    n = len(poly)
    v = [Vector((x, y, z)) for z in (0, h) for x, y in poly]
    f = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if not bevel:
        return v, f
    bm = bmesh.new()
    vs = [bm.verts.new(c) for c in v]
    for q in f:
        bm.faces.new([vs[i] for i in q])
    bm.edges.ensure_lookup_table()
    top = [e for e in bm.edges if all(w.co.z > h - 1e-6 for w in e.verts)]
    bmesh.ops.bevel(bm, geom=top, offset=bevel, segments=segs, profile=.6, affect="EDGES")
    return _bm(bm)


def grid(nx, ny, fn):
    """Open surface from fn(u, v) with u, v in 0..1; its drawn side turns to the camera."""
    v = [Vector(fn(i / nx, j / ny)) for j in range(ny + 1) for i in range(nx + 1)]
    f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    return Thin((v, f))


def leaf(length, width, bend=.3, fold=.15, seg=3):
    """Pointed leaf along +Y with a soft fold and droop."""
    if seg == 1:
        return Thin(([Vector((0, 0, 0)), Vector((-width / 2, .45 * length, (fold * width - bend * length * .4) / 2)), Vector((width / 2, .45 * length, (fold * width - bend * length * .4) / 2)), Vector((0, length, -bend * length)), Vector((0, .45 * length, -bend * length * .2))],
                [(0, 4, 1), (4, 3, 1), (0, 2, 4), (4, 2, 3)]))
    v, f = [], []
    for i in range(seg + 1):
        t = i / seg
        w = width * math.sin(math.pi * min(1, t * .92 + .08)) ** .8 * .5
        z = -bend * length * t * t
        v += [Vector((-w, t * length, z + fold * w)), Vector((0, t * length, z)), Vector((w, t * length, z + fold * w))]
    for i in range(seg):
        a = i * 3
        f += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    return Thin((v, f))


def merge(*items):
    """items: (template, matrix). Returns one template."""
    v, f = [], []
    for (tv, tf), m in items:
        k = len(v)
        v += [m @ c for c in tv]
        flip = m.determinant() < 0
        f += [tuple(k + i for i in (reversed(q) if flip else q)) for q in tf]
    return v, f


def text(s, size, depth, font):
    cu = bpy.data.curves.new("text", "FONT")
    cu.body, cu.size, cu.extrude, cu.align_x, cu.align_y = s, size, depth, "CENTER", "CENTER"
    cu.font = bpy.data.fonts.load(font, check_existing=True)
    cu.resolution_u = 3
    ob = bpy.data.objects.new("text", cu)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    out = [v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(ob)
    return out


# ------------------------------------------------------------------ placement
def outward(tpl):
    """Closed templates must wind outward: backfaces are never drawn."""
    v, f = tpl
    if isinstance(tpl, Thin):
        return tpl
    edges = {}
    for q in f:
        for a, b in zip(q, (*q[1:], q[0])):
            k = (min(a, b), max(a, b)); edges[k] = edges.get(k, 0) + 1
    if any(n != 2 for n in edges.values()):
        return tpl
    volume = sum(v[q[0]].dot(v[q[i]].cross(v[q[i + 1]])) for q in f for i in range(1, len(q) - 1))
    return (v, [tuple(reversed(q)) for q in f]) if volume < 0 else tpl


def many(tpl, m, mats, var=None, angle=38, name="p", decal=None):
    """Place copies of a template as a single object, each with its own tint."""
    tpl = outward(tpl)
    tv, tf = tpl
    verts, faces, tint = [], [], []
    for i, mx in enumerate(mats):
        k = len(verts)
        full = State.base @ mx
        verts += [full @ c for c in tv]
        flip = full.determinant() < 0
        if isinstance(tpl, Thin):
            # Backfaces are never drawn, so turn each leaf's drawn side to the camera.
            up = Vector()
            for q in tf:
                a, b, c = (verts[k + j] for j in q[:3])
                up += (b - a).cross(c - a)
            flip = up.dot(TO_CAMERA) < 0
        faces += [tuple(k + j for j in (reversed(q) if flip else q)) for q in tf]
        tint += [rnd.random() if var is None else (var[i] if isinstance(var, (list, tuple)) else var)] * len(tv)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(m)
    me.attributes.new("Var", "FLOAT", "POINT").data.foreach_set("value", tint)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if decal:
        uv = me.uv_layers.new(name="Decal")
        uv.data.foreach_set("uv", [c for _ in mats for q in decal for p in q for c in p])
    me.update()
    me.set_sharp_from_angle(angle=math.radians(angle))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob["part"] = State.part
    State.objects.append(ob)
    return ob


def put(tpl, m, loc=(0, 0, 0), rot=(0, 0, 0), s=1, **kw):
    return many(tpl, m, [xf(loc, rot, s)], **kw)


def polar(r, a, z=0):
    """a = 0 points at the camera (-Y), positive toward +X."""
    return Vector((r * math.sin(a), -r * math.cos(a), z))
