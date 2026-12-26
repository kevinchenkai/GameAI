"""Wulin Tavern and Journey Ludo dioramas."""
import bpy
from props import *
from worlds_a import LOC


def bamboo(loc, h, stalk, leafm, seed=0, lean=.05):
    with at(loc, (lean * math.sin(seed), lean * math.cos(seed), seed)):
        z, k = 0, 0
        while z < h:
            s = .16 + .02 * (k % 3)
            put(lathe([(.026, 0), (.022, .012), (.021, s - .01), (.026, s)], 9), stalk, (0, 0, z))
            if k > 1:
                a = seed + k * 2.2
                d = polar(1, a)
                tip = Vector((d.x * .2, d.y * .2, z + s + .1))
                put(tube([(0, 0, z + s), tip], .005, 4, smooth=False), stalk)
                many(leaf(.2, .035, .55, .2, 3), leafm, [Matrix.Translation(tip) @ xf(rot=(rnd.uniform(-.5, .3), 0, a + math.pi + q * .5)) for q in (-2, -1, 0, 1, 2)], angle=180)
            z += s; k += 1


def jar(loc, s, clay, cloth, paper=None, rope=None):
    put(lathe([(.075, 0), (.12, .06), (.14, .15), (.12, .235), (.075, .275), (.08, .3), (.0001, .3)], 22), clay, loc, s=s)
    put(lathe([(.105, .255), (.098, .285), (.088, .325), (.05, .35), (.0001, .355)], 16), cloth, loc, s=s, angle=60)
    put(torus(.088, .009, 18, 6), rope or cloth, Vector(loc) + Vector((0, 0, .29 * s)), s=s)
    if paper:
        put(box(.1, .008, .1, .002), paper, Vector(loc) + Vector((0, -.137 * s, .085 * s)), (0, math.pi / 4, 0), s=s)


def tavern():
    red = mat("lacquer", "b23a2c", color2="8f2a22", rough=.38, coat=.35, scale=3, rand=.08)
    wood = mat("timber", "8a5836", color2="673d24", rough=.65, scale=3, stretch=(2, 2, 7), rand=.14, kind="wood")
    board = mat("floor timber", "a9754a", color2="855631", rough=.6, scale=3, stretch=(1.4, 9, 1), rand=.16, bevel=.006, kind="wood")
    plaster = mat("plaster", "f0e0c2", rough=.95, var=.06, bump=.2)
    tile = mat("roof tile", "4f6a78", color2="36505f", rough=.5, scale=5, rand=.2, bevel=0)
    ridge = mat("ridge", "2f4350", rough=.5, bevel=0)
    under = mat("soffit", "7a3527", rough=.8, bevel=0)
    gold = mat("gilt", "eab84e", rough=.3, metal=.75, var=.06)
    paper = mat("lattice paper", "ffcf86", emit=1.7, var=.06, scale=3, rand=.06, bevel=0)
    glow = mat("lantern silk", "ff4a22", emit=.95, var=.05, rand=0, bevel=0)
    stone = mat("steps", "cbbd9f", rough=.9, bump=.4, rand=.14)
    clay, clay2 = mat("wine clay", "7a4426", color2="54301c", rough=.35, coat=.3), mat("black glaze", "3d332f", rough=.25, coat=.5)
    cloth, slip = mat("red cloth", "d23c2e", rough=.9), mat("slip", "f5e3bd", rough=.9)
    ink = mat("ink", "2b1d18", rough=.7)
    grass = mat("meadow", "a9a45a", color2="7d8a48", rough=1, scale=4, bump=.5, bscale=60, bevel=0, rand=0)
    blades = mat("blades", "c2b45e", color2="8a9a4c", rough=.8, rand=.2, bevel=0)
    maple, mcore = mat("maple", "f08a3c", color2="cf4a2a", rough=.7, scale=3, rand=.2, bevel=0), mat("maple core", "c04a26", rough=1, bevel=0)
    stalk, bleaf = mat("bamboo", "8fb25a", color2="6b9447", rough=.5, rand=.12), mat("bamboo leaf", "7fb054", color2="4f8a42", rough=.6, rand=.2, bevel=0)
    bark = mat("bark", "6d4a33", rough=1, bump=.6)

    e = islet(mat("yard", "c9a878", color2="ad8a5e", rough=1, scale=5, bump=.5), grass, "6e4a3a", "c99a66", blend_mat("soil", "84502f", "b0733f", -.4, .1, rough=1, scale=5), blades, 3, 2.5, stone="d9c4a0", joint="9f8661")
    w = verge(e)
    with at((0, .3, FLOOR)):
        put(box(2.5, 1.72, .15, .02), stone)
        for x in range(9): put(box(.262, .06, .135, .012), stone, (-1.09 + x * .2725, -.865, .004))
        for i in range(2): put(box(.86 + .16 * i, .17, .1 - .05 * i, .014), stone, (0, -.93 - .13 * i, 0))
        F = .15
        put(box(2.38, 1.6, .012), mat("floor gap", "3a2316", rough=1), (0, 0, F))
        n = 11
        for i in range(n): put(box(2.38 / n - .008, 1.6, .03, .005), board, (-1.19 + 2.38 * (i + .5) / n, 0, F), (0, 0, 0))
        # Columns, beams and brackets.
        cols = [(sx * x, y) for sx in (-1, 1) for x, y in ((1.02, -.66), (1.02, .66))] + [(-.44, .66), (.44, .66)]
        for x, y in cols:
            put(lathe([(.1, 0), (.1, .03), (.075, .055)], 16), stone, (x, y, F + .02))
            put(cyl(.056, 1.07, 16), red, (x, y, F + .05))
            put(torus(.058, .01, 16, 6), gold, (x, y, F + 1.04))
        top = F + 1.12
        for y in (-.66, .66): put(box(2.3, .1, .11, .012), red, (0, y, top - .08))
        for sx in (-1, 1): put(box(.1, 1.5, .11, .012), red, (sx * 1.02, 0, top - .08))
        put(box(2.0, .035, .08, .006), wood, (0, -.66, top - .2))
        many(box(.022, .03, .075, .004), gold, [xf((-.9 + i * .15, -.662, top - .195)) for i in range(13)])
        for x, y in cols[:1] + cols[2:3]:
            s = 1 if x < 0 else -1
            put(prism([(0, 0), (.24, 0), (.2, .05), (.1, .08), (.06, .17), (0, .22)] if s > 0 else [(0, 0), (0, .22), (-.06, .17), (-.1, .08), (-.2, .05), (-.24, 0)], .035, .006), gold, (x + s * .05, -.645, top - .19), (-math.pi / 2, 0, 0))
        # Lit lattice screens across the back and on the sides.
        def lattice(cx, cy, w2, h, rz):
            with at((cx, cy, F + .05), (0, 0, rz)):
                put(box(w2, .03, h * .3), plaster, (0, .01, 0)); put(box(w2, .02, h * .7), paper, (0, .012, h * .3))
                for z in (.0, h * .3, h - .03): put(box(w2, .05, .035, .005), wood, (0, 0, z))
                nx = max(3, round(w2 / .09))
                for i in range(nx + 1): put(box(.012 if 0 < i < nx else .03, .035, h * (.68 if 0 < i < nx else 1), .002), wood, (-w2 / 2 + w2 * i / nx, -.004, h * .31 if 0 < i < nx else 0))
                for k in range(1, 6): put(box(w2, .03, .011, .002), wood, (0, -.004, h * (.31 + .115 * k)))
        for x, w2 in ((-.73, .5), (0, .8), (.73, .5)): lattice(x, .66, w2, 1.02, 0)
        for sx in (-1, 1): lattice(sx * 1.02, .33, .56, 1.02, -sx * math.pi / 2)
        # Bar shelf stacked with wine.
        with at((0, .52, F + .03)):
            put(box(1.3, .2, .36, .015), wood); put(box(1.4, .26, .035, .01), board, (0, 0, .36))
            for i in range(5): put(box(.2, .012, .22, .006), red, (-.5 + i * .25, -.104, .07))
            for i, x in enumerate((-.52, -.3, -.08, .16, .4, .58)): jar((x, .0, .395), .62 + .1 * (i % 2), (clay, clay2)[i % 2], cloth, slip)
        # Roof.
        roof(1.5, 1.12, .62, .66, .2, tile, ridge, under, gold, 21, top + .03)
        for i in range(19): put(box(.035, .24, .035, .004), wood, (-1.28 + i * 2.56 / 18, -.98, top + .012), (-.12, 0, 0))
        for sx in (-1, 1):
            put(tube([(sx * .72, 0, top + .82), (sx * .84, 0, top + .92), (sx * .8, 0, top + 1.02), (sx * .7, 0, top + 1.0)], .03, 8, 4, r2=.014), gold)
        put(lathe([(.07, 0), (.045, .05), (.085, .12), (.06, .2), (.025, .24), (.03, .27), (.0001, .33)], 18), gold, (0, 0, top + .7))
        # Signboard.
        with at((0, -1.17, top + .02), (.16, 0, 0)):
            put(box(.94, .05, .27, .012), gold); put(box(.88, .06, .21, .006), ink, (0, 0, .03))
            put(text("武林小馆", .205, .005, HEI), gold, (0, -.034, .13), (math.pi / 2, 0, 0))
        LOC["tavern"] = {}
        for i, x in enumerate((-.86, .86)):
            with part(f"lantern{i}", (x, -.98, top - .02)):
                put(cyl(.005, .14, 5), ink, (x, -.98, top - .15))
                with at((x, -.98, top - .3)):
                    put(lathe([(.05, -.115), (.105, -.075), (.13, 0), (.105, .075), (.05, .115)], 24), glow, angle=60)
                    many(tube([(.052, 0, -.115), (.108, 0, -.075), (.133, 0, 0), (.108, 0, .075), (.052, 0, .115)], .0035, 4, 3), gold, [xf(rot=(0, 0, TAU * k / 12)) for k in range(12)])
                    for z in (-.14, .112): put(cyl(.055, .028, 16, bevel=.006), gold, (0, 0, z))
                    many(tube([(.0, 0, -.14), (0, 0, -.3)], .008, 5, smooth=False, r2=.014), cloth, [xf((.018 * math.cos(TAU * k / 5), .018 * math.sin(TAU * k / 5), 0)) for k in range(5)])
            LOC["tavern"][f"lamp{i}"] = State.base @ Vector((x, -.98, top - .3))
        for x in (-.4, 0, .4):
            put(lathe([(.03, -.07), (.07, -.045), (.082, 0), (.07, .045), (.03, .07)], 16), glow, (x, -.45, top - .24), angle=60); put(cyl(.004, .16, 4), ink, (x, -.45, top - .17))
        # Table for two, with a sword left on the bench.
        with at((.05, -.22, F + .03)):
            put(box(.6, .42, .035, .008), board, (0, 0, .3)); put(box(.5, .32, .04, .005), wood, (0, 0, .255))
            for sx in (-1, 1):
                for sy in (-1, 1): put(box(.04, .04, .28, .005), wood, (sx * .23, sy * .14, 0))
                put(box(.13, .4, .03, .008), board, (sx * .47, 0, .17))
                for sy in (-1, 1): put(box(.09, .035, .17, .005), wood, (sx * .47, sy * .13, 0))
            put(lathe([(.035, 0), (.05, .02), (.055, .06), (.028, .1), (.022, .13), (.03, .145), (.0001, .145)], 16), slip, (-.05, .05, .335))
            put(lathe([(.05, 0), (.085, .035), (.078, .035), (.0001, .015)], 18), slip, (.14, .06, .335)); put(ball(.055, 10, 6, (1, 1, .5)), mat("dish", "c5672e", rough=.4), (.14, .06, .362))
            for x, y in ((-.18, -.08), (.12, -.1)): put(lathe([(.016, 0), (.026, .03), (.021, .03), (.0001, .01)], 12), slip, (x, y, .335))
            LOC["tavern"]["pot"] = State.base @ Vector((-.05, .05, .5))
            with at((.47, 0, .215), (0, 0, .12)):
                put(box(.034, .4, .02, .008), ink); put(box(.03, .13, .022, .008), red, (0, -.27, 0)); put(box(.085, .022, .026, .006), gold, (0, -.2, -.002)); put(ball(.02, 8, 6), gold, (0, -.34, .01))
        for x in (-.55, .55):
            d = bpy.data.lights.new("inside", "POINT"); d.color, d.energy, d.shadow_soft_size = (1, .62, .3), 13, .12
            o = bpy.data.objects.new("inside", d); bpy.context.collection.objects.link(o); o.location = State.base @ Vector((x, -.2, F + .85))
    # Yard: jars, banner pole, bamboo, maple and a stone lantern.
    with at((0, 0, FLOOR)):
        for x, y, s, c in ((1.2, -.92, 1.2, clay), (.93, -1.12, 1.0, clay2), (1.33, -.62, .95, clay2), (1.2, -.78, .8, clay)):
            if y == -.78: continue
            jar((x, y, 0), s, c, cloth, slip)
        px, py = -1.36, -.98
        put(cyl(.022, 1.62, 10), wood, (px, py, 0)); put(cyl(.06, .06, 12, .045), stone, (px, py, 0)); put(ball(.035, 10, 8), gold, (px, py, 1.64))
        put(tube([(px - .06, py, 1.5), (px + .42, py, 1.5)], .012, 7, smooth=False), wood)
        with part("banner", (px + .22, py, 1.5)):
            def flag(u, v): return (px + .05 + u * .34, py + .018 * math.sin(v * 7 + u * 2) * (1 - v), .86 + v * .63)
            put(grid(8, 12, flag), cloth, angle=180)
            put(prism([(.13 * math.cos(TAU * k / 28), .13 * math.sin(TAU * k / 28)) for k in range(28)], .004), slip, (px + .22, py - .016, 1.2), (math.pi / 2, 0, 0))
            put(text("酒", .2, .003, HEI), ink, (px + .22, py - .023, 1.2), (math.pi / 2, 0, 0))
            many(tube([(0, 0, 0), (0, 0, -.08)], .006, 4, smooth=False, r2=.01), gold, [xf((px + .07 + k * .05, py, .87)) for k in range(7)])
        with at((-.72, -1.3, 0), (0, 0, .3)):
            put(box(.24, .24, .06, .012), stone); put(cyl(.05, .24, 10, .04), stone, (0, 0, .06)); put(box(.22, .22, .04, .01), stone, (0, 0, .3)); put(box(.13, .13, .12, .004), paper, (0, 0, .34))
            for sx in (-1, 1):
                for sy in (-1, 1): put(box(.03, .03, .12), stone, (sx * .065, sy * .065, .34))
            put(box(.36, .36, .035, .012), stone, (0, 0, .46)); put(box(.33, .33, .1, .01, taper=.25), stone, (0, 0, .49)); put(ball(.032, 10, 8), stone, (0, 0, .605))
        for i in range(5):
            slab = [(rnd.uniform(.85, 1.1) * .17 * math.cos(TAU * k / 7), rnd.uniform(.85, 1.1) * .12 * math.sin(TAU * k / 7)) for k in range(7)]
            put(prism(slab, .03, .012), stone, ((.08 if i % 2 else -.08), -1.02 - i * .165, 0), (0, 0, i))
        LOC["tavern"]["lamp2"] = State.base @ Vector((-.72, -1.34, .4))
    for i, (a, k, h) in enumerate(((2.05, .5, 1.75), (2.18, .3, 2.0), (2.3, .7, 1.6), (1.92, .75, 1.35), (2.42, .4, 1.8))): bamboo(w(a, k), h, stalk, bleaf, i * 1.3 + .5)
    p = w(-2.0, .5)
    put(tube([p, p + Vector((.05, 0, .5)), p + Vector((-.02, 0, 1.0)), p + Vector((.06, 0, 1.4))], .075, 7, 4, r2=.035), bark)
    for j, (dx, dy, dz, r) in enumerate(((0, 0, 1.6, .38), (.28, -.1, 1.36, .26), (-.3, 0, 1.4, .28), (.1, 0, 1.95, .25))): bush(p + Vector((dx, dy, dz)), r, maple, mcore, 190 if r > .3 else 120, j, size=.1)
    for i, (a, r) in enumerate(((.75, .13), (-.62, .12), (1.35, .19), (-1.35, .18))): bush(w(a, .5, .19), r, maple if i % 2 else bleaf, mcore if i % 2 else mat("g core", "3f6a2e", rough=1, bevel=0), 90, i + 9)
    many(leaf(.06, .05, .2, .2, 2), maple, [Matrix.Translation(w(rnd.uniform(-2.4, .4), rnd.random(), .175)) @ xf(rot=(rnd.uniform(-.3, .3), 0, rnd.random() * 6)) for _ in range(70)], angle=180)
    bld = blend_mat("boulder", "8d7a66", "9a9450", up=.62, scale=5)
    for i in range(12): rock(rnd.uniform(.05, .13), i, bld, w(i * .53 + .2, .75, .13), rot=i)


def crag(loc, r, h, m, seed, sc=(1, 1), lean=(0, 0)):
    """Karst pillar with stepped ledges."""
    vv, ff, n, rows = [], [], 22, 17
    for j in range(rows + 1):
        t = j / rows
        step = .1 * math.sin(t * 17 + seed) * (1 - t)
        prof = (1 - t ** 2.4) ** .62 * (1 - .3 * t) + step * .5
        for i in range(n):
            a = TAU * i / n
            q = noise.fractal(Vector((math.cos(a) * 1.4, math.sin(a) * 1.4, t * h * 1.6 / r * .45 + seed * 5)), .8, 2.1, 4)
            rr = r * max(.02 if j < rows else .001, prof * (1 + .38 * q))
            vv.append(Vector((loc[0] + rr * sc[0] * math.cos(a) + lean[0] * t * t, loc[1] + rr * sc[1] * math.sin(a) + lean[1] * t * t, loc[2] + h * t + (.05 * q if 0 < j < rows else 0))))
    for j in range(rows):
        for i in range(n): ff.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    put((vv, ff), m, angle=26)


def journey():
    rockm = blend_mat("karst", "a3b0a2", "74b862", up=.45, rough=.95, scale=4, bump=.6)
    red = mat("lacquer", "c2452f", color2="9c3022", rough=.4, coat=.3, scale=3)
    jade = mat("jade tile", "3f9a84", color2="2a7465", rough=.4, coat=.3, scale=5, rand=.18, bevel=0)
    ridge = mat("jade ridge", "f0c25a", rough=.4, metal=.4, bevel=0)
    under = mat("soffit", "7a3527", rough=.8, bevel=0)
    gold = mat("gilt", "f0be4a", rough=.25, metal=.8, var=.05)
    stone = mat("marble", "ece3d0", rough=.7, bump=.3, rand=.12)
    ink = mat("sign", "1f4a5e", rough=.6)
    lawn = mat("lawn", "8fc06c", color2="5f9a55", rough=1, scale=3, bump=.5, bscale=60, bevel=0, rand=0)
    blades = mat("blades", "9ccc70", color2="5f9f55", rough=.8, rand=.2, bevel=0)
    pinem, bark = mat("pine", "3f8a5c", color2="265f45", rough=.8, rand=.2, bevel=0), mat("bark", "6d4a33", rough=1, bump=.6)
    peach, pcore = mat("peach blossom", "ffb8c8", color2="f2809f", rough=.7, scale=3, rand=.16, bevel=0), mat("peach core", "e07f9c", rough=1, bevel=0)
    mist = mat("cloud", "ffffff", rough=1, var=.02, emit=.18, bevel=0, rand=.02)
    water = mat("pond", "63cfd6", color2="2f9fb8", rough=.08, scale=4, emit=.12, bevel=0)
    hues = [mat(f"cell{i}", c, rough=.45, coat=.3, bevel=.012) for i, c in enumerate(("ef5a4c", "f7c045", "4aa3e8", "5cc27a"))]
    white = mat("pip", "fffaf0", rough=.4, coat=.3)

    e = islet(lawn, lawn, "4f7a78", "9db0a0", blend_mat("soil", "6b5a44", "93805a", -.4, .1, rough=1, scale=5), blades, 5, 2.7, stone="dfe3d6", joint="8c9a90")
    w = verge(e)
    with at((0, 0, FLOOR)):
        crag((-.86, .92, -.05), .56, 2.15, rockm, 1, (1, .8), (.06, 0)); crag((-1.36, .5, -.05), .32, 1.2, rockm, 2); crag((-.36, 1.22, -.05), .42, 1.5, rockm, 3, (1, .8))
        crag((.98, 1.0, -.05), .5, 1.75, rockm, 4, (1, .8), (-.05, 0)); crag((1.42, .5, -.05), .28, .95, rockm, 5); crag((.42, 1.28, -.05), .36, 1.05, rockm, 6)
        for x, y, z, h, s in ((-.8, .84, 2.02, .36, 1), (-1.05, .72, 1.52, .3, 2), (-1.32, .46, 1.08, .34, 3), (.92, .98, 1.63, .36, 4), (1.2, .82, 1.12, .3, 5), (1.42, .46, .84, .32, 6), (-.36, 1.16, 1.4, .3, 7), (.42, 1.2, .95, .3, 8)): pine((x, y, z), h, pinem, bark, 3, s)
        # A small pavilion on the right-hand peak ledge.
        with at((.62, .72, .52), (0, 0, -.2), .5):
            crag((0, .0, -1.1), .52, 1.25, rockm, 8)
            put(cyl(.38, .06, 8, bevel=.01), stone, (0, 0, .06))
            for i in range(4): put(cyl(.025, .42, 8), red, polar(.27, TAU * (i + .5) / 4, .12))
            roof(.46, .46, .01, .3, .1, jade, ridge, under, gold, 9, .54); put(ball(.05, 10, 8), gold, (0, 0, .88))
        # Pond with stepping cells: the board-game path runs out of the gate.
        pond = [(math.cos(TAU * k / 30) * (.5 + .05 * math.sin(3 * TAU * k / 30)), math.sin(TAU * k / 30) * (.27 + .03 * math.sin(2 * TAU * k / 30))) for k in range(30)]
        put(prism(pond, .012), water, (-.98, -.42, 0), (0, 0, .5))
        for i in range(17):
            a = TAU * i / 17
            x, y = math.cos(a) * .53, math.sin(a) * .3
            rock(rnd.uniform(.045, .08), i, rockm, (-.98 + x * math.cos(.5) - y * math.sin(.5), -.42 + x * math.sin(.5) + y * math.cos(.5), .005), rot=i, sub=1)
        pad = mat("lily", "6fb85a", rough=.6)
        for x, y, r in ((-1.1, -.42, .06), (-.86, -.4, .05), (-.98, -.54, .045), (-1.2, -.56, .04)): put(lathe([(r, .014), (r, .02), (.0001, .02)], 16, TAU * .9, x * 9), pad, (x, y, 0))
        for x, y in ((-1.1, -.42), (-.98, -.54)):
            for ring, (n, tl, l) in enumerate(((6, .35, .055), (5, .9, .045))): many(leaf(l, .028, -.3, .4, 2), peach, [xf((x, y, .028), (tl, 0, TAU * k / n + ring)) for k in range(n)], angle=180)
        path = smooth_path([(0, .34, 0), (.02, .02, 0), (.3, -.3, 0), (.95, -.42, 0), (1.12, -.82, 0), (.62, -1.08, 0), (0, -.86, 0), (-.5, -1.12, 0)], 12)
        # Resample to even spacing.
        L, pts = [0], path
        for a, b in zip(pts, pts[1:]): L.append(L[-1] + (b - a).length)
        n = 14
        cells = []
        for i in range(n):
            d = L[-1] * i / (n - 1); k = next(j for j in range(1, len(L)) if L[j] >= d - 1e-6); t = (d - L[k - 1]) / (L[k] - L[k - 1])
            cells.append((pts[k - 1].lerp(pts[k], t), math.atan2(*(pts[k] - pts[k - 1]).yx)))
        for i, (p, a) in enumerate(cells):
            put(box(.235, .235, .05, .014), stone, p, (0, 0, a)); put(box(.19, .19, .02, .012), hues[i % 4], p + Vector((0, 0, .045)), (0, 0, a))
            if i % 4 == 2: many(prism([(.055 * (1 if k % 2 == 0 else .45) * math.cos(TAU * k / 10), .055 * (1 if k % 2 == 0 else .45) * math.sin(TAU * k / 10)) for k in range(10)], .006), white, [xf(p + Vector((0, 0, .064)), (0, 0, a))])
        # Pawns resting on the path.
        pawn = lathe([(.066, 0), (.07, .015), (.06, .035), (.03, .07), (.024, .11), (.036, .122), (.02, .13), (.034, .145), (.043, .172), (.034, .2), (.0001, .212)], 20)
        for i, c in ((3, 0), (6, 2), (10, 1)): put(pawn, hues[c], cells[i][0] + Vector((0, 0, .064)), angle=50, s=1.15)
        # Heavenly gate.
        with at((0, .36, 0)):
            for x, h in ((-.42, 1.02), (.42, 1.02), (-.76, .74), (.76, .74)):
                put(box(.17, .2, .13, .02), stone, (x, 0, 0)); put(cyl(.05, h, 14), red, (x, 0, .1)); put(torus(.052, .009, 14, 6), gold, (x, 0, .2))
            put(box(.96, .08, .1, .01), red, (0, 0, .84)); put(box(.96, .07, .07, .01), red, (0, 0, 1.04)); put(box(.84, .035, .1, .004), jade, (0, 0, .94))
            for sx in (-1, 1): put(box(.42, .07, .08, .01), red, (sx * .6, 0, .64)); put(box(.34, .03, .07, .004), jade, (sx * .6, 0, .72))
            put(box(.4, .05, .24, .01), gold, (0, -.07, .83)); put(box(.35, .06, .19, .006), ink, (0, -.071, .855)); put(text("西游", .15, .003, HEI), gold, (0, -.105, .95), (math.pi / 2, 0, 0))
            with at((0, 0, 1.12)): put(box(.9, .16, .05, .01), red); roof(.72, .3, .46, .2, .1, jade, ridge, under, gold, 17, .05)
            for sx in (-1, 1):
                with at((sx * .66, 0, .82)): roof(.36, .24, .2, .15, .075, jade, ridge, under, gold, 9, 0)
        # Peach tree by the pond.
        put(tube([(-1.22, .02, 0), (-1.14, .0, .25), (-1.24, .02, .5), (-1.16, .0, .68)], .06, 7, 4, r2=.03), bark)
        for j, (dx, dy, dz, r) in enumerate(((-1.18, 0, .82, .25), (-.98, -.05, .7, .17), (-1.4, .0, .7, .18))): bush((dx, dy, dz), r, peach, pcore, 130 if r > .2 else 80, j, size=.08)
        with part("dice", (.6, -.72, .28)):
            with at((.6, -.72, .28), (.3, .25, .6)):
                put([(lambda b: ([c - Vector((0, 0, .12)) for c in b[0]], b[1]))(box(.24, .24, .24, .045, 4))][0], white)
                pips = {(0, 0, 0): [(0, 0)], (math.pi / 2, 0, 0): [(-1, -1), (1, 1), (0, 0)], (-math.pi / 2, 0, 0): [(-1, -1), (1, 1), (-1, 1), (1, -1)], (0, math.pi / 2, 0): [(-1, 0), (1, 0)], (0, -math.pi / 2, 0): [(-1, -1), (1, 1), (-1, 1), (1, -1), (0, 0)], (math.pi, 0, 0): [(-1, -1), (1, 1), (-1, 1), (1, -1), (-1, 0), (1, 0)]}
                for r, ps in pips.items():
                    one = len(ps) == 1
                    many(ball(.034 if one else .022, 10, 6, (1, 1, .3)), hues[0] if len(ps) in (1, 4) else ink, [xf(rot=r) @ xf((x * .055, y * .055, .119)) for x, y in ps])
        with part("staff", (1.12, -.28, 1.3)):
            with at((1.12, -.28, 1.3), (0, .42, 0)):
                put(lathe([(.03, -.58), (.03, .58)], 14), red); many(torus(.032, .006, 14, 5), gold, [xf((0, 0, z)) for z in (-.3, -.1, .1, .3)])
                for s in (-1, 1): put(lathe([(.036, 0), (.046, .02), (.046, .17), (.036, .2), (.042, .22), (.03, .25), (.0001, .255)], 16), gold, (0, 0, s * .52), (0 if s > 0 else math.pi, 0, 0))
        for i, (x, y, z, r) in enumerate(((-1.25, .1, 1.5, .17), (1.2, .5, 1.62, .15), (-.1, .75, 1.95, .13))):
            with part(f"cloud{i}", (x, y, z)): cloud((x, y, z), r, mist, i)
    for i, a in enumerate((.95, -1.0, 1.7, -1.75, 2.5, -2.6)): cloud(polar(2.42, a, -.22), .25, mist, i, 11)
    flowers(w, [mat("white", "fff6ee"), mat("rosy", "f79bb8")], 26)
    for i in range(12): rock(rnd.uniform(.05, .13), i, rockm, w(i * .53 + .4, .75, .13), rot=i)
    pine(w(.72, .5), .5, pinem, bark, 4, 1); pine(w(.86, .5), .34, pinem, bark, 3, 2); pine(w(-.7, .5), .42, pinem, bark, 4, 3)
    LOC["journey"] = {"fall": polar(e(-.35), -.35, .1)}


BUILD = {"tavern": tavern, "journey": journey}
