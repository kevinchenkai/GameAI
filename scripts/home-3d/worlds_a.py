"""Island, Star Fighter 2 and Soulmate dioramas."""
from pathlib import Path
from props import *

SWIFT = Path(__file__).resolve().parents[2] / "starfighter2/art/blender/swift-v2.blend"
LOC = {}


# ------------------------------------------------------------------ core
def core():
    """The studio core: a crystal spring that every world orbits."""
    grass = mat("lawn", "86b45c", color2="568a42", rough=1, scale=3, bump=.5, bscale=60, bevel=0, rand=0)
    blades = mat("blades", "8cc25a", color2="5a9742", rough=.8, rand=.22, bevel=0)
    soil = blend_mat("soil", "7a4c2f", "a06a40", -.4, .1, rough=1, scale=5, bump=.7)
    stone = mat("paving", "e0d2b4", rough=.9, var=.14, scale=7, bump=.4, bscale=40, rand=.16, bevel=.02)
    joint = mat("paving joint", "8f8468", rough=1, var=.2, scale=14)
    bark = mat("bark", "7a5538", color2="553723", rough=.95, scale=4, stretch=(6, 6, 1), bump=.6)
    pink, deep = mat("blossom", "ffc4d4", color2="f08fb0", rough=.75, scale=3, rand=.16, bevel=0), mat("blossom core", "e58aa6", rough=1, bevel=0)
    aqua = mat("spring crystal", "6ff0e6", color2="17a3b8", emit=.75, rough=.15, scale=2, rand=.2, bevel=0)
    e = islet(None, grass, "5c5a66", "a5937c", soil, blades, 4, 2.7, 1.75, terrace=False, core=1.18)
    w = verge(e, core=1.18)
    put(lathe([(1.22, 0), (1.22, .15), (1.2, .17), (.0001, .17)], 72), joint)
    for r0, r1, n, off in ((.94, 1.22, 20, 0), (.64, .925, 14, .1)):
        many(wedge(r0, r1, 0, TAU / n * .985, .06, 3, .014), stone, [xf((0, 0, .16), (0, 0, off + TAU * i / n)) for i in range(n)])
    # Raised pool rim, water and the spire growing out of it.
    put(lathe([(.66, .16), (.66, .3), (.63, .34), (.55, .34), (.52, .31), (.52, .25)], 48), stone, angle=30)
    put(lathe([(.53, .27), (.0001, .27)], 40), mat("pool", "3fc9cf", color2="1f95b0", emit=.5, rough=.1, scale=5, bevel=0))
    for i in range(6):
        a = TAU * i / 6
        put(box(.13, .13, .5, .02, taper=.8), stone, polar(1.05, a, .2), (0, 0, a))
        put(crystal(.035, .16), aqua, polar(1.05, a, .7), angle=20)
    rnds = [(0, 0, .15, 1.35, 0, 0), (.2, .06, .095, .85, .1, .28), (-.2, .08, .1, .95, .06, -.26), (.09, -.2, .08, .6, .36, .12), (-.12, -.19, .07, .5, .34, -.2), (.3, -.1, .05, .36, .25, .5), (-.32, -.08, .05, .33, .2, -.5)]
    for i, (x, y, r, h, rx, ry) in enumerate(rnds):
        put(crystal(r, h, 6, .3), aqua, (x, y, .22), (rx, ry, i), angle=20)
    LOC["core"] = {"tip": (0, 0, 1.5), "fall": polar(e(-.5), -.5, .1)}
    for i, (a, k) in enumerate(((2.2, 1.0), (4.05, .85), (.75, .55))):
        p = w(a, .5)
        with at(p, (0, 0, i), k):
            put(tube([(0, 0, -.03), (.05, 0, .25), (-.03, .02, .55), (.02, 0, .75)], .06, 7, 4, r2=.03), bark)
            put(tube([(0, 0, .4), (.16, 0, .62)], .028, 6, 3), bark)
            for j, (dx, dy, dz, r) in enumerate(((0, 0, .9, .3), (.23, .04, .72, .2), (-.22, -.04, .75, .21), (.04, .08, 1.14, .2))):
                bush((dx, dy, dz), r, pink, deep, 150 if r > .25 else 80, i * 5 + j, size=.09)
    flowers(w, [mat("white", "fff6ee"), mat("rosy", "f79bb8"), mat("sun", "ffd35c")], 26)
    bld = blend_mat("boulder", "8d8172", "7d9a55", up=.62, scale=5)
    for i in range(7): rock(rnd.uniform(.05, .1), i, bld, w(i * .93 + .2, .7, .14), rot=i)
    # Drifting fragments, instanced around the archipelago at runtime.
    cliff = State.materials["cliff"]
    for i, (x, r) in enumerate(((-6, .42), (6, .34), (9, .26))):
        with part(f"chunk{i}", (x, 0, 0)), at((x, 0, 0)):
            put(ico(r, 3, .45, 1.2, i + 31, (1, .9, 1.25), .9), cliff, (0, 0, -r * .5), angle=26)
            put(ico(r * .98, 3, .16, 2, i + 5, (1, .9, .28)), grass, (0, 0, r * .28), angle=180)
            many(leaf(.13, .05, .4, .25, 1), blades, [Matrix.Translation((r * .85 * math.cos(k * 2.4) * math.sqrt(k / 40), r * .75 * math.sin(k * 2.4) * math.sqrt(k / 40), r * .5)) @ xf(rot=(rnd.uniform(.5, 1.4), 0, k * 2.4 - math.pi / 2)) for k in range(40)], angle=180)
            if i == 0: pine((.05, 0, r * .48), .55, blades, bark, 3, 1)
            if i == 1: cluster((0, 0, r * .42), aqua, .9, 4, 2)


# ------------------------------------------------------------------ star
def star():
    hull = mat("deck", "3a4a66", color2="2b3850", rough=.5, metal=.45, scale=3, bump=.12, bscale=70, rand=.2, bevel=.01)
    dark = mat("deck joint", "141c2b", rough=.7, metal=.2)
    pale = mat("ceramic", "d8e2ec", rough=.38, metal=.15, var=.06, rand=.07, bevel=.014)
    steel = mat("steel", "8494aa", rough=.38, metal=.6, var=.1, rand=.1)
    teal = mat("teal panel", "14a7a4", rough=.4, metal=.2)
    cyan = mat("cyan light", "6fe9ff", emit=2.6, rough=.4, var=0, rand=0, bevel=0)
    amber = mat("amber light", "ffb04a", emit=2.4, rough=.4, var=0, rand=0, bevel=0)
    hazard = mat("hazard", "f2b733", rough=.6)
    rocks = mat("asteroid", "8a7a70", color2="544a48", rough=1, scale=4, bump=.9, bscale=12)

    basalt = mat("basalt", "55617a", color2="38425a", rough=.95, scale=4, bump=.7, bscale=30)
    gem = mat("star crystal", "6fd8ff", color2="1f7fe0", emit=.9, rough=.15, scale=3, rand=.2, bevel=0)
    edge = islet(dark, basalt, "2b3350", "6c7691", None, None, 1, 2.6, stone="b4bfcd", joint="5d6880")
    w = verge(edge)
    for i in range(24): rock(rnd.uniform(.05, .13), i, basalt, w(TAU * i / 24 + rnd.random() * .2, rnd.uniform(.3, .9), .13), rot=i)
    for i, (a, k) in enumerate(((.55, 1), (-.75, .85), (1.25, .8), (-1.5, 1.15), (2.2, 1.3), (-2.3, 1.2), (-.2, .5))): cluster(w(a, .55, .12), gem, k * .8, 5, i)
    for i, (a, z, k) in enumerate(((.35, -.75, 1.1), (-.6, -.55, 1.2), (-.1, -1.15, .9), (1.0, -.7, 1))):
        cluster(polar(1.95 + z * .42, a, z), gem, k, 4, i, .7)
    with at((0, 0, FLOOR)):
        # Hexagonal deck plates clipped to the disc.
        s = .205
        hexa = prism([(s * .95 * math.cos(TAU * k / 6), s * .95 * math.sin(TAU * k / 6)) for k in range(6)], .025, .01, 1)
        spots = []
        for i in range(-7, 8):
            for j in range(-7, 8):
                x, y = s * 1.5 * i, s * math.sqrt(3) * (j + (i % 2) / 2)
                if math.hypot(x, y) < R - s * .98: spots.append(xf((x, y, 0)))
                elif math.hypot(x, y) < R - s * .3: spots.append(xf(Vector((x, y, 0)) * (1 - s * .3 / math.hypot(x, y)) , s=.62))
        many(hexa, hull, spots)
        # Landing pad.
        pad = (.12, -.32)
        with at((*pad, 0)):
            put(lathe([(1.02, 0), (1.02, .05), (.97, .085), (.9, .085), (.9, .07), (.86, .07), (.86, .085), (.0001, .085)], 64), hull, angle=30)
            put(torus(.88, .013, 72, 6), cyan, (0, 0, .083))
            many(wedge(.92, .965, 0, .13, .006, 2, 0), hazard, [xf((0, 0, .084), (0, 0, TAU * i / 18)) for i in range(18)])
            many(wedge(.52, .56, 0, TAU / 4 * .72, .004, 10, 0), pale, [xf((0, 0, .085), (0, 0, TAU * i / 4 + .2)) for i in range(4)])
            many(box(.035, .16, .004), pale, [xf(polar(.7, TAU * i / 8 + .39, .085), (0, 0, TAU * i / 8 + .39)) for i in range(8)])
            many(lathe([(.035, 0), (.03, .03), (.0001, .035)], 10), cyan, [xf(polar(.995, TAU * i / 12, .05)) for i in range(12)])
        # Jump gate: armoured segments round a bright inner ring.
        gx, gy, gz, gr = -.12, .82, 1.02, .82
        with at((gx, gy, gz), (math.pi / 2, 0, 0)):
            put(torus(gr, .06, 72, 10), steel)
            put(torus(gr - .062, .018, 72, 8), cyan, (0, 0, .03))
            n = 14
            many(wedge(gr - .045, gr + .11, 0, TAU / n * .78, .2, 5, .025), pale, [xf((0, 0, -.1), (0, 0, TAU * (i + .1) / n)) for i in range(n)])
            many(wedge(gr + .02, gr + .115, 0, TAU / n * .3, .215, 3, .01), teal, [xf((0, 0, -.1075), (0, 0, TAU * (i + .32) / n)) for i in range(0, n, 2)])
            many(box(.02, .05, .012), cyan, [xf((math.cos(TAU * (i + .5) / n) * (gr + .035), math.sin(TAU * (i + .5) / n) * (gr + .035), .1), (0, 0, TAU * (i + .5) / n)) for i in range(1, n, 2)])
        LOC["star"] = {"gate": State.base @ Vector((gx, gy, gz))}
        for sx in (-1, 1):
            with at((gx + sx * .74, gy + .02, 0)):
                put(box(.34, .4, .12, .03, taper=.86), steel)
                put(box(.2, .24, .62, .025, taper=.75), pale, (0, 0, .1), (0, -sx * .12, 0))
                put(box(.06, .02, .34, .004), cyan, (-sx * .03, -.118, .2), (0, -sx * .12, 0))
                put(tube([(sx * .1, -.1, .1), (sx * .2, -.12, .3), (sx * .14, -.04, .62)], .018, 6), dark)
        # Control tower with radar.
        with at((1.2, .42, 0)):
            put(box(.42, .4, .34, .03), pale)
            put(box(.36, .34, .06, .015), steel, (0, 0, .34))
            put(lathe([(.17, .4), (.2, .52), (.21, .6), (.17, .66), (.05, .68), (.0001, .68)], 10), pale, angle=30)
            put(lathe([(.196, .5), (.214, .52), (.214, .585), (.2, .6)], 10), cyan, angle=30)
            put(cyl(.012, .34, 6), steel, (.08, .05, .66))
            many(ball(.02, 8, 6), amber, [xf((.08, .05, 1.0))])
            for k in range(3):
                put(box(.09, .012, .05, .004), cyan if k != 1 else amber, (-.11 + k * .11, -.202, .2))
            put(box(.12, .02, .03, .004), teal, (-.09, -.203, .09))
        with at((1.12, .4, .98)), part("dish", (0, 0, 0)):
            put(lathe([(.02, 0), (.1, .025), (.15, .07), (.16, .1), (.15, .1), (.095, .04), (.0001, .02)], 24), pale, rot=(1.05, 0, 0))
            put(tube([(0, 0, 0), (0, -.13, .075)], .006, 5, smooth=False), steel)
            put(ball(.016, 8, 6), amber, (0, -.13, .075))
            put(cyl(.018, .06, 8), steel, (0, .01, -.06))
        # Fuel tanks, crates, cables.
        for k, (x, y, h) in enumerate(((-1.3, .2, .52), (-1.08, .34, .44))):
            put(lathe([(.1, 0), (.125, .02), (.13, .05), (.13, h - .08), (.09, h - .015), (.03, h), (.0001, h)], 20), pale, (x, y, 0))
            for z in (.12, h - .16): put(lathe([(.134, 0), (.138, .01), (.138, .035), (.134, .045)], 20), teal if k == 0 else hazard, (x, y, z))
            put(tube([(x + .03, y, h - .01), (x + .1, y - .05, h + .04), (x + .16, y - .1, h * .4), (x + .2, y - .2, .03)], .014, 6), dark)
        for x, y, z, s2, r in ((-1.28, -.38, 0, .24, .3), (-1.32, -.1, 0, .2, -.2), (-1.27, -.37, .24, .16, .7), (1.3, -.35, 0, .22, .4), (1.38, -.08, 0, .17, .1)):
            with at((x, y, z), (0, 0, r)):
                put(box(s2, s2, s2, .018), pale if z else steel)
                put(box(s2 * .62, s2 * 1.012, s2 * .5, .008), hull, (0, 0, s2 * .25))
                put(box(s2 * .16, s2 * 1.03, s2 * .1, .003), amber if z else cyan, (0, 0, s2 * .46))
        for pts in (((.9, .5, .04), (.6, .55, .03), (.4, .72, .03), (.62, .84, .08)), ((.95, .3, .04), (.98, .0, .035), (.92, -.15, .06))):
            put(tube(pts, .02, 6), dark)
        # The Swift itself, lifting off.
        ship = (.12, -.34, .82)
        with at(ship), part("ship", (0, 0, 0)):
            with at(rot=(.42, .06, 0)), at(rot=(0, 0, math.pi - .72), s=.0186):
                with bpy.data.libraries.load(str(SWIFT)) as (src, dst):
                    dst.objects = src.objects
                objs = [o for o in dst.objects if o]
                for o in objs: bpy.context.collection.objects.link(o)
                bpy.context.view_layer.update()
                for m in bpy.data.materials:
                    if m.name.startswith("Reactor"): m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 5
                    if m.name.startswith("Ceramic"):
                        m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = .12
                LOC["star"].update({f"jet{i}": State.base @ o.matrix_world.translation for i, o in enumerate(x for x in objs if x.name.startswith("Jet"))})
                for o in objs:
                    if o.type == "MESH" and not o.hide_render: adopt(o, Matrix())
                for o in objs: bpy.data.objects.remove(o)
        for i, (x, y, z, r) in enumerate(((-1.12, -.05, 1.25, .17), (.98, .75, 1.62, .13), (-.75, .5, 1.95, .1), (1.42, .2, 1.3, .08))):
            with part(f"rock{i}", (x, y, z)):
                put(ico(r, 3, .5, 1.1, i + 2, (1, .85, .8)), rocks, (x, y, z), angle=32)


# ------------------------------------------------------------------ soul
def dusk_mat(name, z0, z1):
    m = mat(name, "ffffff", emit=1.25, rough=1, rand=0, bevel=0)
    n, l = m.node_tree.nodes, m.node_tree.links
    ramp = next(x for x in n if x.type == "VALTORGB")
    geo, sep, mr = n.new("ShaderNodeNewGeometry"), n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeMapRange")
    l.new(geo.outputs["Position"], sep.inputs[0]); l.new(sep.outputs["Z"], mr.inputs["Value"])
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = z0, z1
    l.new(mr.outputs["Result"], ramp.inputs["Fac"])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0, (*rgb("ffcf8a"), 1)
    e[1].position, e[1].color = 1, (*rgb("4a5ea6"), 1)
    for p, c in ((.3, "ff9f7d"), (.62, "b979ae")):
        x = e.new(p); x.color = (*rgb(c), 1)
    return m


def heart_poly(s, n=26):
    pts = []
    for i in range(n):
        t = TAU * i / n
        pts.append((s * 16 * math.sin(t) ** 3 / 16, s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16))
    return list(reversed(pts))


def cat(fur, stripe, cream, ink, pink, sleeping=True):
    """Loafing cat, facing -Y, about .3 wide. Head and tail are animated."""
    put(ball(.16, 24, 14, (1.0, 1.45, .82)), fur, (0, .03, .125), angle=180)
    put(ball(.11, 18, 10, (1.05, .8, .8)), cream, (0, -.13, .09), angle=180)
    for sx in (-1, 1):
        put(ball(.045, 12, 8, (1, 1.5, .7)), cream, (sx * .065, -.21, .03), angle=180)
        put(ball(.085, 14, 9, (.7, 1.2, .9)), fur, (sx * .12, .14, .07), angle=180)
    for k in range(4):
        y = -.02 + k * .075
        put(torus(.147, .013, 18, 6, math.pi * .62), stripe, (0, y, .11), (math.pi / 2, -math.pi * .19, 0), s=(1.06, .87, 1), angle=180)


def cat_head(fur, stripe, cream, ink, pink):
    put(ball(.125, 24, 16, (1.12, .95, .94)), fur, (0, 0, 0), angle=180)
    for sx in (-1, 1):
        put(ball(.05, 14, 10, (1.05, .75, .8)), cream, (sx * .038, -.098, -.035), angle=180)
        put(prism([(-.052, 0), (.052, 0), (.012, .1), (-.012, .1)], .035, .012, 2), fur, (sx * .078, .02, .075), (math.pi / 2, sx * .28, 0))
        put(prism([(-.03, 0), (.03, 0), (.004, .062), (-.004, .062)], .01), pink, (sx * .078, -.016, .083), (math.pi / 2, sx * .28, 0))
        # Closed smiling eyes.
        put(tube([(sx * .026, -.117, .018), (sx * .05, -.115, .034), (sx * .074, -.1, .018)], .0065, 5, 4), ink)
        for k in range(2):
            put(tube([(sx * .07, -.115, -.03 - k * .016), (sx * .17, -.12, -.02 - k * .03)], .0022, 4, smooth=False), cream)
        put(ball(.02, 8, 6, (1.2, .5, .7)), pink, (sx * .085, -.095, -.012), angle=180)
    put(ball(.014, 8, 6, (1.3, .7, .9)), pink, (0, -.137, -.014))
    for k in (-1, 0, 1):
        put(ball(.02, 8, 6, (.42, .5, 1.7)), stripe, (k * .035, -.098 + abs(k) * .006, .082), (-.6, 0, 0))


def soul():
    wood = mat("floor board", "c78f63", color2="a8714a", rough=.62, scale=3, stretch=(1.2, 9, 1), bump=.15, bscale=20, rand=.16, bevel=.006, kind="wood")
    walnut = mat("walnut", "8d5b3f", color2="6d4430", rough=.55, scale=3, stretch=(3, 3, 1.2), rand=.1, kind="wood")
    wall = mat("wallpaper", "f3ddd0", rough=.95, var=.04, scale=3, rand=.02)
    trim = mat("trim", "fbf3ea", rough=.7, var=.03, rand=.04)
    sofa = mat("velvet", "dd8ba4", color2="c8708e", rough=.9, scale=2.5, sheen=.7, bump=.1, bscale=90, rand=.05, bevel=.03)
    cream = mat("cream cloth", "f8ecdc", rough=.95, var=.06, sheen=.3, bump=.15, bscale=80, bevel=.02)
    rug1, rug2 = mat("rug rose", "eaa9bb", rough=1, bump=.7, bscale=110), mat("rug cream", "f9ebe0", rough=1, bump=.7, bscale=110)
    ink, pink = mat("ink", "3a2624", rough=.4), mat("soft pink", "f2a0ae", rough=.7)
    fur, stripe, belly = mat("ginger", "f0a659", color2="e38f3f", rough=.95, scale=8, sheen=.4), mat("ginger stripe", "c9712c", rough=.95), mat("cat cream", "fff1dd", rough=.95)
    warm = mat("warm bulb", "ffd08a", emit=3, var=0, rand=0, bevel=0)
    gold = mat("brass", "e0b25a", rough=.3, metal=.8)
    green = mat("houseplant", "6fae62", color2="44824a", rough=.6, rand=.2, bevel=0)
    pot = mat("ceramic pot", "f4efe8", rough=.35, coat=.4)

    meadow = mat("meadow", "a3bd74", color2="7a9f5c", rough=1, scale=4, bump=.5, bscale=60, bevel=0, rand=0)
    blades = mat("blades", "b2cc78", color2="7fa859", rough=.8, rand=.2, bevel=0)
    edge = islet(mat("under floor", "6b4632", rough=1), meadow, "7d5f6c", "cfa797", blend_mat("soil", "8a5544", "b97c60", -.4, .1, rough=1, scale=5), blades, 2, 2.4, stone="ecdccd", joint="a88f80")
    w = verge(edge)
    lf, cr = mat("rose leaf", "7fae62", color2="4f8450", rough=.7, rand=.2, bevel=0), mat("bush core", "3f6a3a", rough=1, bevel=0)
    petals = [mat("petal pink", "f79bb8", rough=.6), mat("petal white", "fff3ee", rough=.6), mat("petal rose", "e8658c", rough=.6)]
    for i, (a, r) in enumerate(((.62, .15), (-.5, .13), (.95, .19), (-1.0, .2), (1.5, .24), (-1.55, .22), (2.2, .26), (-2.2, .26))):
        bush(w(a, .5, .2), r, lf, cr, 110, i, blossoms=petals, nb=16)
    flowers(w, petals, 34)
    with at((0, 0, FLOOR - .02)):
        planks(R - .01, .165, wood, h=.03)
    with at((0, 0, FLOOR + .01)):
        # Three-sided room shell.
        H, wy = 1.5, 1.12
        def panel(cx, cy, w, rz, window=False):
            with at((cx, cy, 0), (0, 0, rz)):
                if window:
                    ww, z0, z1 = .92, .52, 1.32
                    for sx in (-1, 1): put(box((w - ww) / 2, .1, H), wall, (sx * (w + ww) / 4, .05, 0))
                    put(box(ww, .1, z0), wall, (0, .05, 0)); put(box(ww, .1, H - z1), wall, (0, .05, z1))
                else:
                    put(box(w, .1, H), wall, (0, .05, 0))
                put(box(w + .03, .15, .05, .012), trim, (0, .045, H))
                put(box(w, .03, .035, .008), trim, (0, -.012, H - .07))
                put(box(w, .035, .09, .01), trim, (0, -.012, 0)); put(box(w, .03, .025, .007), trim, (0, -.012, .42))
                n = max(2, round(w / .24))
                for i in range(n):
                    x = (i + .5) / n * w - w / 2
                    for dx in (-1, 1): put(box(.018, .016, .27, .005), trim, (x + dx * w / n * .36, -.006, .12))
                    for z in (.12, .375): put(box(w / n * .76, .016, .018, .005), trim, (x, -.006, z))
        panel(0, wy, 1.62, 0, True)
        sl = .92
        for sx in (-1, 1):
            a = sx * -.98
            panel(sx * (.81 + math.cos(.98) * sl / 2), wy - math.sin(.98) * sl / 2, sl, a)
        # Dusk window with a city skyline.
        with at((0, wy, 0)):
            put(box(.92, .01, .8), dusk_mat("dusk", FLOOR + .53, FLOOR + 1.33), (0, .075, .52))
            city = mat("skyline", "7a5284", emit=.35, rough=1, rand=.25, bevel=0)
            x = -.44
            while x < .44:
                w, h = rnd.uniform(.05, .11), rnd.uniform(.08, .3)
                put(box(w, .01, h), city, (x + w / 2, .06, .52)); 
                for k in range(3):
                    if rnd.random() < .75: put(box(.012, .004, .014), warm, (x + w * rnd.uniform(.25, .75), .053, .54 + h * (k + .4) / 3.4))
                x += w + .004
            put(ball(.045, 16, 10, (1, .2, 1)), mat("moon", "fff3d2", emit=2, var=0, rand=0), (.24, .06, 1.17))
            for sx in (-1, 0, 1): put(box(.05 if sx else .025, .07, .86, .01), walnut, (sx * .46, .01, .49))
            for z, h in ((.49, .05), (.96, .025), (1.3, .05)): put(box(.97, .07, h, .01), walnut, (0, .01, z))
            put(box(1.1, .2, .04, .012), walnut, (0, -.05, .47))
            put(tube([(-.68, -.08, 1.4), (.68, -.08, 1.4)], .014, 8, smooth=False), gold)
            for sx in (-1, 1):
                put(ball(.028, 10, 8), gold, (sx * .69, -.08, 1.4))
                def drape(u, v):
                    pinch = 1 - .45 * math.exp(-((v - .32) / .16) ** 2)
                    x = (.68 - u * .27 * pinch) * sx
                    return (x, -.08 + .028 * math.sin(u * 26) * (1 - .3 * v), .3 + v * 1.09)
                put(grid(26, 14, drape), cream, angle=180)
                put(torus(.062, .014, 16, 6), gold, (sx * .605, -.08, .65), s=(1, .6, 1))
            for k, (x2, h) in enumerate(((-.3, .15), (.33, .11))):
                put(lathe([(.035, 0), (.05, .06), (.052, .07), (.044, .07), (.0001, .06)], 14), pot, (x2, -.07, .51))
                many(leaf(h, .05, .5, .2, 3), green, [xf((x2, -.07, .575), (rnd.uniform(.5, 1.2), 0, TAU * i / 9 + k)) for i in range(9)], angle=180)
        # Fairy lights swagged across the walls.
        pts = []
        for i in range(25):
            t = i / 24 * 4
            f = t % 1
            path = [Vector((-1.3, .38, 1.36)), Vector((-.79, 1.06, 1.36)), Vector((0, 1.06, 1.42)), Vector((.79, 1.06, 1.36)), Vector((1.3, .38, 1.36))]
            k = min(3, int(t))
            p = path[k].lerp(path[k + 1], t - k)
            p.z -= .13 * 4 * (t - k) * (1 - (t - k)); p.y -= .03
            pts.append(p)
        put(tube(pts, .005, 4, 1, smooth=False), ink)
        many(ball(.02, 8, 6, (1, 1, 1.3)), warm, [xf(p - Vector((0, 0, .025))) for p in pts[1:-1]])

        # Bookshelf on the left wall, pictures on the right.
        with at((-1.03, .62, 0), (0, 0, .98)):
            for z in (.62, .92):
                put(box(.62, .15, .028, .006), walnut, (0, -.07, z))
                x = -.27
                while x < .22:
                    w, h = rnd.uniform(.025, .045), rnd.uniform(.13, .2)
                    if rnd.random() < .85:
                        put(box(w, .11, h, .004), mat(f"book{rnd.randint(0, 5)}", ("d76b6b", "e6b35c", "6f9fb8", "7fae8a", "b58ac0", "f0e2cf")[rnd.randint(0, 5)], rough=.7), (x, -.07, z + .028), (0, rnd.uniform(-.03, .03), 0))
                    x += w + .006
            put(ball(.045, 14, 10), gold, (.24, -.07, .99))
        with at((1.03, .62, 0), (0, 0, -.98)):
            for x, z, w, h, c in ((-.14, .84, .24, .3, "f6c6cf"), (.16, .92, .18, .18, "bcd6d8"), (.16, .7, .18, .15, "f6dfae")):
                put(box(w, .03, h, .008), gold, (x, -.015, z)); put(box(w - .04, .032, h - .04), cream, (x, -.017, z + .02))
                put(box(w - .09, .034, h - .09), mat("print " + c, c, rough=.8), (x, -.018, z + .045))
                put(prism(heart_poly(.028), .008), sofa, (x, -.036, z + h / 2), (math.pi / 2, 0, 0))

        # Rug, sofa and throw.
        with at((.05, -.5, .012)):
            for r0, r1, m in ((0, .3, rug2), (.3, .42, rug1), (.42, .66, rug2), (.66, .84, rug1)):
                put(lathe([(r1, 0), (r1 + .006, .012), (r1 - .01, .022), (max(r0, .0001), .02)], 56), m, angle=60)
            many(prism(heart_poly(.055), .006), rug1, [xf(polar(.54, TAU * i / 10, .02), (0, 0, TAU * i / 10)) for i in range(10)])
            many(box(.012, .06, .008), rug2, [xf(polar(.875, TAU * i / 72, .003), (0, 0, TAU * i / 72)) for i in range(72)])
        with at((-.33, .42, 0), (0, 0, .1)):
            put(box(1.12, .52, .16, .05, 3), sofa, (0, 0, .1))
            for sx in (-1, 1):
                put(box(.53, .46, .13, .055, 4), sofa, (sx * .27, -.03, .24))
                with at((sx * .27, .2, .32), (-.16, 0, 0)):
                    put(box(.54, .17, .42, .07, 4), sofa)
                    many(ball(.014, 8, 6, (1, .5, 1)), gold, [xf((x, -.088, z)) for x in (-.13, .13) for z in (.15, .28)])
                put(box(.17, .56, .36, .07, 4), sofa, (sx * .62, 0, .1))
                put(tube([(sx * .62, -.285, .37), (sx * .62, -.287, .2)], .05, 12, 2), sofa)
                for y in (-.2, .2): put(cyl(.028, .1, 10, .035), walnut, (sx * .56, y, 0))
            with at((-.42, -.06, .37), (-.35, .12, .35)):
                put(box(.27, .09, .26, .043, 4), cream); put(prism(heart_poly(.065), .012, .004), sofa, (0, -.046, .13), (math.pi / 2, 0, 0))
            def throw(u, v):
                y = [(-.33, .05), (-.31, .3), (-.24, .385), (.05, .385), (.12, .5), (.16, .75), (.24, .77), (.3, .6)]
                k = min(len(y) - 2, int(v * (len(y) - 1))); t = v * (len(y) - 1) - k
                return (.17 + u * .27, y[k][0] + (y[k + 1][0] - y[k][0]) * t - .012, y[k][1] + (y[k + 1][1] - y[k][1]) * t + .012 + .008 * math.sin(u * 20))
            put(grid(12, 21, throw), mat("knit", "9fc3c9", color2="7fa9b4", rough=1, scale=30, bump=.8, bscale=60, bevel=0), angle=180)
            # Cat asleep on the right cushion.
            with at((.2, -.04, .385), (0, 0, .35), 1.12):
                cat(fur, stripe, belly, ink, pink)
                with part("cathead", (0, -.18, .2)):
                    with at((0, -.2, .235), (.12, 0, .1)): cat_head(fur, stripe, belly, ink, pink)
                with part("cattail", (.08, .2, .06)):
                    put(tube([(.08, .2, .06), (.22, .16, .05), (.25, -.02, .05), (.2, -.14, .055)], lambda t: .036 - .008 * t, 8, 5), fur, angle=180)
                    put(ball(.03, 10, 8), belly, (.2, -.145, .055))
        # Coffee table with two mugs, macarons and a phone mid-conversation.
        with at((.62, -.42, .02)):
            put(lathe([(.29, .3), (.3, .31), (.3, .33), (.29, .34), (.0001, .34)], 40), walnut)
            for i in range(3):
                p = polar(.21, TAU * i / 3 + .5)
                put(tube([(p.x * .6, p.y * .6, .3), (p.x * 1.15, p.y * 1.15, 0)], .02, 8, smooth=False, r2=.013), walnut)
            for x, y, m, a in ((-.13, -.1, cream, 2.6), (.13, .02, sofa, .3)):
                put(lathe([(.03, 0), (.042, .008), (.047, .085), (.041, .085), (.038, .07), (.0001, .068)], 20), m, (x, y, .34))
                put(torus(.025, .008, 14, 6), m, (x + .055 * math.cos(a), y + .055 * math.sin(a), .383), (math.pi / 2, 0, a))
            LOC["soul"] = {"mug0": State.base @ Vector((-.13, -.1, .44)), "mug1": State.base @ Vector((.13, .02, .44))}
            put(lathe([(.05, 0), (.085, .012), (.0001, .012)], 24), pot, (.03, -.17, .34))
            for i, c in enumerate(("f3a7b6", "bfe0c4", "f5d99a")):
                p = polar(.035, TAU * i / 3); put(lathe([(.022, 0), (.026, .008), (.024, .012), (.024, .017), (.026, .021), (.018, .03), (.0001, .031)], 14), mat("macaron " + c, c, rough=.7), (.03 + p.x, -.17 + p.y, .352))
            with at((-.02, .1, .345), (-.3, 0, -.12)):
                put(box(.13, .014, .24, .006), ink); put(box(.116, .004, .222), mat("screen", "fff0f2", emit=.95, var=0, rand=0, bevel=0), (0, -.0075, .009))
                for x, z, w, m in ((-.018, .18, .06, sofa), (.02, .14, .055, green), (-.012, .1, .072, sofa), (.024, .06, .046, green)):
                    put(box(w, .004, .024, .001), m, (x, -.0105, z))
        # Floor lamp, plant and a stack of books.
        with at((1.13, .12, 0)):
            put(cyl(.13, .025, 24, bevel=.008), gold); put(cyl(.013, .95, 8), gold)
            put(lathe([(.2, .82), (.13, 1.12), (.125, 1.12), (.195, .82)], 28), mat("lamp shade", "ffd9ae", emit=.85, var=.03, bevel=0))
            put(ball(.05, 10, 8), warm, (0, 0, .92))
            LOC["soul"]["lamp"] = State.base @ Vector((0, 0, .95))
        with at((-1.2, -.12, 0)):
            put(lathe([(.09, 0), (.13, .06), (.14, .2), (.125, .22), (.115, .19), (.0001, .19)], 24), pot)
            for i in range(11):
                a, l = i * 2.4, rnd.uniform(.35, .62)
                d = polar(1, a)
                tip = Vector((d.x * l * .45, d.y * l * .45, .2 + l))
                put(tube([(0, 0, .18), (d.x * .05, d.y * .05, .2 + l * .5), tip], .007, 5, 3), green)
                many(leaf(.21, .15, .45, .2, 4), green, [Matrix.Translation(tip) @ xf(rot=(0, 0, a + math.pi)) @ xf(rot=(-.2, 0, 0))], angle=180)
        with at((-.98, -.62, 0), (0, 0, .3)):
            for i, c in enumerate(("6f9fb8", "e6b35c", "d76b6b")): put(box(.24 - i * .02, .17, .04, .006), mat("stack " + c, c, rough=.7), (0, 0, i * .042), (0, 0, i * .25))
            put(torus(.03, .006, 14, 5), ink, (-.04, -.02, .135)); put(torus(.03, .006, 14, 5), ink, (.035, -.02, .135))
        with part("heart", (.72, .05, 1.28)):
            put(prism(heart_poly(.13, 36), .06, .02, 3), mat("love", "ff6f93", rough=.25, coat=.6, emit=.35, var=0, rand=0), (.72, .08, 1.27), (math.pi / 2, 0, 0))
        for k, (x, y, z, m) in enumerate(((-.62, -.1, 1.28, trim), (-.2, -.2, 1.5, sofa))):
            with part(f"bubble{k}", (x, y, z)):
                with at((x, y + .03, z), (math.pi / 2, 0, 0)):
                    w, h, r = .15, .085, .05
                    poly = [(cx * (w - r) + r * math.cos(a0 + math.pi / 2 * j / 5), cy * (h - r) + r * math.sin(a0 + math.pi / 2 * j / 5)) for cx, cy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, math.pi * 1.5)) for j in range(6)]
                    put(prism(poly, .05, .012), m); sx = -1 if k == 0 else 1
                    put(prism([(sx * .1 - .03, -.075), (sx * .13, -.135), (sx * .1 + .02, -.075)] , .045, .008), m)
                    if k == 0: many(ball(.017, 10, 6, (1, 1, .5)), sofa, [xf((dx, 0, .052)) for dx in (-.06, 0, .06)])
                    else: put(prism(heart_poly(.045), .012, .004), trim, (0, .003, .05))
