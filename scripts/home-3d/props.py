"""Props shared by the dioramas: plinths, foliage, roofs, rocks."""
import math
import bpy
from mathutils import Matrix, Vector, noise
from kit import *
from kit import State, rgb, rnd

HEI = "/System/Library/Fonts/STHeiti Medium.ttc"
SONG = "/System/Library/Fonts/Supplemental/Songti.ttc"
FLOOR = .3   # Height of a world's ground above the island's lawn.
R = 1.72     # Usable ground radius inside the coping stones.


def blend_mat(name, low, high, z0=None, z1=None, up=None, rough=.9, bump=.5, scale=6, emit=0):
    """Two-tone material: blended by height (z0..z1) or by how much a face looks up."""
    m = mat(name, high, rough=rough, bump=bump, bscale=scale * 4, scale=scale, rand=.1, bevel=.02)
    n, l = m.node_tree.nodes, m.node_tree.links
    ramp = next(x for x in n if x.type == "VALTORGB")
    old = [k.to_socket for k in ramp.outputs["Color"].links]
    low_ramp = n.new("ShaderNodeValToRGB")
    c = rgb(low)
    low_ramp.color_ramp.elements[0].color = (*[v * .72 for v in c], 1)
    low_ramp.color_ramp.elements[1].color = (*[min(1, v * 1.2) for v in c], 1)
    low_ramp.color_ramp.elements[0].position, low_ramp.color_ramp.elements[1].position = .3, .7
    tex = ramp.inputs["Fac"].links[0].from_socket
    l.new(tex, low_ramp.inputs["Fac"])
    geo = n.new("ShaderNodeNewGeometry")
    sep = n.new("ShaderNodeSeparateXYZ")
    l.new(geo.outputs["Normal" if up is not None else "Position"], sep.inputs[0])
    add = n.new("ShaderNodeMath"); add.operation = "MULTIPLY_ADD"
    l.new(tex, add.inputs[0]); add.inputs[1].default_value = .5 if up is not None else (z1 - z0) * .8
    l.new(sep.outputs["Z"], add.inputs[2])
    mr = n.new("ShaderNodeMapRange")
    a, b = (up + .18, up + .34) if up is not None else (z0 + (z1 - z0) * .4, z1 + (z1 - z0) * .4)
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = a, b
    l.new(add.outputs[0], mr.inputs["Value"])
    mix = n.new("ShaderNodeMix"); mix.data_type = "RGBA"
    l.new(mr.outputs["Result"], mix.inputs[0])
    l.new(low_ramp.outputs["Color"], mix.inputs[6]); l.new(ramp.outputs["Color"], mix.inputs[7])
    for s in old:
        l.new(mix.outputs[2], s)
    return m


def wedge(r0, r1, a0, a1, h, n=4, bevel=.012):
    arc = lambda r, k: (r * math.cos(a0 + (a1 - a0) * k / n), r * math.sin(a0 + (a1 - a0) * k / n))
    return prism([arc(r1, k) for k in range(n + 1)] + [arc(r0, k) for k in range(n, -1, -1)], h, bevel, 2)


def plinth(ground, stone="d8c7a6", dark="b09c7c"):
    st = mat("plinth stone", stone, rough=.88, var=.12, scale=9, bump=.35, bscale=45, rand=.12, bevel=.014)
    jt = mat("plinth joint", dark, rough=1, var=.15)
    put(lathe([(1.86, 0), (1.86, .06), (1.8, .06), (1.8, .22)], 72), jt)
    n = 34
    put_ring = [xf(polar(1.815, TAU * (i + .5) / n, .055), (0, 0, TAU * (i + .5) / n)) for i in range(n)]
    many(box(TAU * 1.86 / n * .965, .1, .15, .016), st, put_ring)
    n = 26
    many(wedge(1.72, 1.92, 0, TAU / n * .975, .075), st, [xf((0, 0, .215), (0, 0, TAU * i / n)) for i in range(n)])
    n = 40
    many(wedge(1.8, 1.96, 0, TAU / n * .97, .05, 3, .015), st, [xf((0, 0, 0), (0, 0, TAU * i / n)) for i in range(n)])
    if ground:
        put(lathe([(1.735, .2), (1.735, FLOOR - .012), (1.72, FLOOR), (0.0001, FLOOR)], 72), ground)


def planks(r, w, m, z=0, h=.03, gap=.012, cuts=2):
    """Floorboards clipped to a circle."""
    n = int(2 * r / w)
    y = -n * w / 2
    for i in range(n):
        a, b = y + i * w + gap / 2, y + (i + 1) * w - gap / 2
        ha, hb = math.sqrt(max(0, r * r - a * a)), math.sqrt(max(0, r * r - b * b))
        if min(ha, hb) < .08:
            continue
        xs = sorted(rnd.uniform(-min(ha, hb) * .8, min(ha, hb) * .8) for _ in range(rnd.randint(0, cuts)))
        edges = [(-ha, -hb)] + [(x, x) for x in xs] + [(ha, hb)]
        for (a0, b0), (a1, b1) in zip(edges, edges[1:]):
            if a1 - a0 < .1:
                continue
            put(prism([(a0 + gap / 2, a), (a1 - gap / 2, a), (b1 - gap / 2, b), (b0 + gap / 2, b)], h, .006, 1), m, (0, 0, z))


def rock(r, seed, m, loc, sc=(1, 1, .75), rot=0, sub=2, rough=.35, flat=.6):
    return put(ico(r, sub, rough, 1.3, seed, sc, flat), m, loc, (0, 0, rot), angle=28)


def bush(loc, r, leaf_m, core_m, n=170, seed=0, sc=(1, 1, .9), size=.085, blossoms=None, nb=14):
    """A noisy core under a coat of individual leaves."""
    put(ico(r * .93, 2, .22, 2.1, seed, sc), core_m, loc, angle=180)
    c, mats, spots = Vector(loc), [], []
    n = round(n * 1.15)
    for i in range(n):
        z = 1 - 1.55 * (i + .5) / n
        a = i * 2.39996 + rnd.random() * .5
        q = math.sqrt(max(0, 1 - z * z))
        d = Vector((q * math.cos(a), q * math.sin(a), z))
        off = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
        k = 1 + .22 * noise.fractal(d * 2.1 + off, .8, 2, 3)
        p = c + Vector((d.x * sc[0], d.y * sc[1], d.z * sc[2])) * r * k * .95
        t = (d + Vector((rnd.uniform(-.6, .6), rnd.uniform(-.6, .6), rnd.uniform(-.2, .7)))).normalized()
        mats.append(Matrix.LocRotScale(p, t.to_track_quat("Y", "Z"), Vector.Fill(3, rnd.uniform(.65, 1.05))))
        if d.y < .5 and d.z > -.1:
            spots.append((p + d * .015, d))
    many(leaf(size, size * .68, .3, .25, 1 if n > 0 else 2), leaf_m, mats, angle=180)
    if blossoms:
        for i in range(nb):
            p, d = spots[(i * 7919) % len(spots)]
            bloom(p, d, .035 * rnd.uniform(.85, 1.25), blossoms[i % len(blossoms)])


def bloom(p, d, r, m, petals=5, heart=None):
    """Open five-petal flower facing direction d."""
    q = Vector(d).to_track_quat("Z", "Y").to_matrix().to_4x4()
    if r < .05:
        many(leaf(r * 1.3, r * 1.15, -.25, .3, 1), m, [Matrix.Translation(p) @ q @ xf(rot=(.2, 0, TAU * k / petals)) for k in range(petals)], var=rnd.random())
    else:
        many(ball(r * .62, 6, 3, (.78, 1, .32)), m, [Matrix.Translation(p) @ q @ xf(rot=(.35, 0, TAU * k / petals)) @ xf((0, r * .62, 0)) for k in range(petals)], var=rnd.random())
    many(ball(r * .34, 6, 3), heart or mat("pollen", "ffcf4d", rough=.6), [Matrix.Translation(Vector(p) + Vector(d) * r * .16)])


def rose(p, d, r, m):
    """Ball-shaped rose from nested petals."""
    q = Vector(d).to_track_quat("Z", "Y").to_matrix().to_4x4()
    mats = []
    for ring, (n, tilt, k) in enumerate(((3, 1.2, .5), (5, .8, .78), (6, .35, 1))):
        for i in range(n):
            mats.append(Matrix.Translation(p) @ q @ xf(rot=(tilt, 0, TAU * i / n + ring)) @ xf((0, r * .55 * k, 0), s=k))
    many(ball(r * .52, 5, 3, (1, 1, .3)), m, mats)


def pine(loc, h, m, trunk, tiers=4, seed=0, lean=0):
    with at(loc, (lean, 0, seed)):
        put(tube([(0, 0, 0), (.01, .01, h * .5), (0, 0, h * .9)], h * .045, 6, 3, r2=h * .012), trunk)
        for t in range(tiers):
            k = t / max(1, tiers - 1)
            r, z = h * (.34 - .22 * k), h * (.25 + .5 * k)
            n = 15 - t * 2
            sprig = merge((leaf(r, r * .46, .32, .3, 2), xf(rot=(.25, 0, 0))))
            many(sprig, m, [xf((0, 0, z + rnd.uniform(-.01, .01)), (rnd.uniform(-.12, .12), 0, TAU * i / n + t), rnd.uniform(.85, 1.1)) for i in range(n)], angle=180)
            put(cone(r * .8, h * .3, 11), m, (0, 0, z - h * .035), angle=180)


def roof(ax, ay, rx, H, lift, tile_m, ridge_m, under_m, gold_m=None, ribs=15, z=0, power=.55, ry=0.0):
    """Hip roof with concave slopes, raised corners and individual tile ribs."""
    def surf(side, c, v):
        """c is a world coordinate along the eave."""
        half = (ax + (rx - ax) * v) if side % 2 == 0 else (ay + (ry - ay) * v)
        u = max(-1, min(1, c / max(1e-4, half)))
        zz = z + H * ((1 - power) * v + power * v * v) + lift * abs(u) ** 3.2 * (1 - v) ** 2.2
        out = (ay + (ry - ay) * v) if side % 2 == 0 else (ax + (rx - ax) * v)
        return {0: Vector((c, -out, zz)), 1: Vector((out, c, zz)), 2: Vector((-c, out, zz)), 3: Vector((-out, -c, zz))}[side]

    def half_at(side, v):
        return (ax + (rx - ax) * v) if side % 2 == 0 else (ay + (ry - ay) * v)

    for side in range(4):
        full = half_at(side, 0)
        g = grid(16, 7, lambda u, v: surf(side, (u * 2 - 1) * half_at(side, v), v))
        put(g, tile_m, angle=60)
        put(([c - Vector((0, 0, .045)) for c in g[0]], [tuple(reversed(q)) for q in g[1]]), under_m, angle=60)
        # Eave fascia closing the two skins.
        put(grid(16, 1, lambda u, v: surf(side, (u * 2 - 1) * full, 0) - Vector((0, 0, .045 * (1 - v)))), ridge_m, angle=60)
        if side == 2:
            continue
        n = ribs if side == 0 else max(3, round(ribs * ay / ax))
        for i in range(n):
            c = (2 * (i + .5) / n - 1) * full * .985
            top = 1.0
            end_half = half_at(side, 1)
            if abs(c) > end_half:
                top = (full - abs(c)) / (full - end_half)
            if top < .06:
                continue
            pts = [surf(side, c, top * k / 6 * .995) + Vector((0, 0, .008)) for k in range(7)]
            put(tube(pts, full / n * .36, 6, smooth=False), tile_m, angle=70)
            d = (pts[0] - pts[1]).normalized()
            put(cyl(full / n * .42, .02, 10), gold_m or ridge_m, pts[0], d.to_track_quat("Z", "Y").to_euler())
    for sx in (-1, 1):
        for side_y in (0, 2):
            side = side_y
            c = sx if side == 0 else -sx
            pts = [surf(side, c * half_at(side, v), v) + Vector((0, 0, .028)) for v in (0, .15, .35, .6, .82, 1)]
            d = (pts[0] - pts[1]).normalized()
            pts = [pts[0] + d * .1 + Vector((0, 0, .07)), pts[0] + d * .03 + Vector((0, 0, .015))] + pts
            put(tube(pts, .032, 7, 3, r2=.036), ridge_m, angle=70)
            put(ball(.03, 8, 6), gold_m or ridge_m, pts[0])
    top = z + H
    if rx > .05:
        pts = [(-rx - .1, 0, top + .13), (-rx, 0, top + .05), (-rx * .4, 0, top + .03), (rx * .4, 0, top + .03), (rx, 0, top + .05), (rx + .1, 0, top + .13)]
        put(tube(pts, .05, 8, 4), ridge_m, angle=70)


def cloud(loc, r, m, seed=0, n=9):
    items = []
    for i in range(n):
        a = i * 2.4 + seed
        k = 0 if i == 0 else math.sqrt(i / n)
        rr = r * (1 - .52 * k) * (1 if i else 1)
        items.append((ico(rr, 2), xf((math.cos(a) * k * r * 1.75, math.sin(a) * k * r * .7, (.5 - k) * r * .45))))
    put(merge(*items), m, loc, angle=180)


def adopt(ob, matrix):
    """Bring an existing evaluated object into the diorama with its own materials."""
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
    me.transform(State.base @ matrix @ ob.matrix_world)
    if "Var" not in me.attributes:
        me.attributes.new("Var", "FLOAT", "POINT").data.foreach_set("value", [.5] * len(me.vertices))
    o = bpy.data.objects.new("adopted", me)
    bpy.context.collection.objects.link(o)
    o["part"] = State.part
    State.objects.append(o)


def crystal(r, h, sides=6, tip=.35):
    return lathe([(r * .7, 0), (r, h * .12), (r * .86, h * (1 - tip)), (.0001, h)], sides)


def cluster(loc, m, s=1, n=5, seed=0, lean=.5):
    for i in range(n):
        a = seed + i * 2.4
        k = 0 if i == 0 else 1
        put(crystal(.05 * (1 - .3 * k), .34 * (1 - .13 * i)), m, Vector(loc) + Vector((math.cos(a), math.sin(a), 0)) * .055 * k * s,
            (lean * k * math.sin(a) * -1, lean * k * math.cos(a), a), s, angle=20)


def islet(ground, top, rock_low, rock_high, soil=None, lip=None, seed=0, depth=2.5, radius=2.2, stone="d8c7a6", joint="b09c7c", terrace=True, core=1.86, z=.15):
    """A floating islet: cut-stone terrace, wild verge, then strata tapering into the sky."""
    if terrace: plinth(ground, stone, joint)
    def edge(a):
        return radius + .075 * math.sin(3 * a + seed) + .05 * math.sin(5 * a + seed * 2.3) + .03 * math.sin(11 * a + seed)
    seg = 96
    rows = [(0, 0), (.25, .012), (.55, .01), (.82, -.02), (1, -.09)]
    def ring(i, j):
        a = TAU * i / seg
        k, dz = rows[j]
        r = core + (edge(a) - core) * k
        p = polar(r, a)
        return p + Vector((0, 0, z + dz + .05 * k * (1 - k) * 4 * noise.noise(p * 2.2 + Vector((seed, 0, 0)))))
    put(([ring(i, j) for j in range(len(rows)) for i in range(seg)],
         [((j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg, j * seg + (i + 1) % seg, j * seg + i) for j in range(len(rows) - 1) for i in range(seg)]), top, angle=180)

    def strata(m, lv, n, jag, angle, off):
        vv, ff = [], []
        for j, (k, zz) in enumerate(lv):
            for i in range(n):
                a = TAU * i / n
                p = polar(1, a)
                q = noise.fractal(Vector((p.x * 2.6, p.y * 2.6, zz * .7 + seed * 3 + off)), .9, 2.1, 3)
                fr = 0 if j == 0 else 1
                vv.append(polar(max(.004, edge(a) * k * (1 + jag * q * fr)), a, zz + fr * jag * .8 * noise.noise(Vector((p.x * 4, p.y * 4, seed + j)))))
        for j in range(len(lv) - 1):
            for i in range(n):
                ff.append(((j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n, j * n + i))
        put((vv, ff), m, angle=angle)
    if soil:
        strata(soil, [(1, z - .09), (.995, z - .2), (.965, z - .36), (.93, z - .52)], 90, .02, 60, 1)
    m = blend_mat("cliff", rock_low, rock_high, -depth * .85, -.25, rough=1, scale=3, bump=.8)
    t = z - (.36 if soil else .09)
    lv = [(.93 if soil else 1, t), (.965, t - .1), (.95, t - .24), (.86, t - .34), (.84, t - .55), (.74, t - .7), (.7, t - .95), (.56, t - 1.15), (.5, t - 1.45), (.34, t - 1.7), (.27, t - 2.0), (.12, t - 2.35), (.004, t - 2.7)]
    s = depth / 2.6
    strata(m, [(k, t + (zz - t) * s) for k, zz in lv], 54, .13, 22, 7)
    for i in range(17):
        a = TAU * (i + rnd.random() * .6) / 17
        u = rnd.random()
        rr = edge(a) * (.92 - .5 * u)
        r = rnd.uniform(.13, .27) * (1.15 - .4 * u)
        put(ico(r, 2, .42, 1.2, i + seed * 11, (1, .85, rnd.uniform(1.1, 2.1))), m, polar(rr, a, t - .25 - 1.35 * u * s), (0, 0, -a), angle=24)
    if lip:
        tuft = leaf(.15, .07, .75, .3, 2)
        mats = []
        for i in range(190):
            a = TAU * (i + rnd.random()) / 190
            mats.append(Matrix.Translation(polar(edge(a) - .035, a, z - .055)) @ xf(rot=(0, 0, math.pi + a)) @ xf(rot=(rnd.uniform(-1.1, -.3), 0, rnd.uniform(-.5, .5)), s=rnd.uniform(.7, 1.4)))
        many(tuft, lip, mats, angle=180)
        # Standing blades on the verge.
        blade = leaf(.13, .034, .35, .2, 1)
        mats = []
        for i in range(230):
            a = rnd.random() * TAU
            r = core + .05 + (edge(a) - core - .07) * rnd.random()
            for k in range(2):
                mats.append(Matrix.Translation(polar(r, a, z - .01)) @ xf(rot=(rnd.uniform(.9, 1.5), 0, rnd.random() * TAU), s=rnd.uniform(.6, 1.25)))
        many(blade, lip, mats, angle=180)
    return edge


def verge(edge, k=.55, core=1.86):
    """Point on the verge: angle -> position."""
    return lambda a, kk=None, z=.15: polar(core + (edge(a) - core) * (k if kk is None else kk), a, z)


def flowers(where, colors, n, z=.15, r=.03, stem=None, span=TAU, start=0):
    stem = stem or mat("stem green", "5f9a45", rough=.8, bevel=0)
    for i in range(n):
        a = start + span * (i + rnd.random() * .8) / n
        p = where(a, rnd.uniform(.15, .85), z)
        h = rnd.uniform(.06, .13)
        put(tube([p, p + Vector((.01, 0, h))], .0045, 4, smooth=False), stem)
        bloom(p + Vector((.01, 0, h)), (rnd.uniform(-.3, .3), -.55, 1), r * rnd.uniform(.85, 1.25), colors[i % len(colors)])
