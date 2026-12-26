"""Garden Match and StackPop dioramas."""
from pathlib import Path
from props import *
from worlds_a import LOC

ATLAS = str(Path(__file__).resolve().parents[2] / "images/promo/home-3d/stack-tiles-v1-512.webp")


def puppy(coat, ears, cream, ink, tongue, collar, gold):
    """Sitting caramel puppy facing -Y; head and tail are separate parts."""
    put(ball(.15, 22, 14, (.95, 1.0, 1.2)), coat, (0, .06, .17), (.18, 0, 0), angle=180)
    put(ball(.105, 18, 12, (.95, .75, 1.25)), cream, (0, -.045, .19), (.1, 0, 0), angle=180)
    for sx in (-1, 1):
        put(ball(.095, 16, 10, (.72, 1.2, .95)), coat, (sx * .12, .05, .085), angle=180)
        put(ball(.045, 12, 8, (.95, 1.5, .7)), cream, (sx * .125, -.075, .03), angle=180)
        put(tube([(sx * .062, -.055, .2), (sx * .066, -.085, .1), (sx * .066, -.09, .03)], .034, 10, 4), coat, angle=180)
        put(ball(.042, 12, 8, (.95, 1.35, .7)), cream, (sx * .066, -.11, .028), angle=180)
    put(torus(.094, .017, 24, 8), collar, (0, -.012, .315), (.22, 0, 0)); put(ball(.024, 10, 8), gold, (0, -.115, .285))


def puppy_head(coat, ears, cream, ink, tongue):
    put(ball(.145, 24, 16, (1.05, .95, .95)), coat, angle=180)
    put(ball(.075, 18, 12, (1.05, .95, .78)), cream, (0, -.115, -.04), angle=180)
    put(prism([(.02 * math.cos(TAU * k / 14), .035 * math.sin(TAU * k / 14)) for k in range(14)], .012, .004), tongue, (0, -.165, -.09), (1.2, 0, 0))
    put(tube([(-.045, -.17, -.05), (-.02, -.187, -.066), (0, -.19, -.052), (.02, -.187, -.066), (.045, -.17, -.05)], .0055, 5, 4), ink)
    put(ball(.026, 12, 8, (1.25, .8, .85)), ink, (0, -.186, -.012), angle=180)
    for sx in (-1, 1):
        put(ball(.021, 12, 9, (1, .7, 1.15)), ink, (sx * .056, -.128, .03), angle=180); put(ball(.007, 6, 5), cream, (sx * .056 - .006, -.143, .04))
        put(ball(.02, 8, 6, (1.4, .5, .6)), ears, (sx * .058, -.118, .077), (0, sx * .2, 0), angle=180)
        put(ball(.075, 16, 12, (.5, .85, 1.4)), ears, (sx * .148, -.005, -.02), (0, sx * -.22, 0), angle=180)
    put(ball(.05, 10, 8, (.7, .5, 1.2)), cream, (0, -.115, .075), (-.4, 0, 0), angle=180)


def garden():
    lawn = mat("lawn", "93c95f", color2="6fae4b", rough=1, scale=3, bump=.5, bscale=60, bevel=0, rand=0)
    stripe = mat("mown", "a5d66f", color2="83bd57", rough=1, scale=3, bump=.5, bscale=60, bevel=0, rand=0)
    blades = mat("blades", "9ad35f", color2="5fa443", rough=.8, rand=.2, bevel=0)
    white = mat("picket", "fdf8ee", rough=.6, var=.03, rand=.05)
    terra = mat("terracotta", "d57b4e", color2="b85f38", rough=.75, scale=5, bump=.15, rand=.1)
    earth = mat("compost", "5a3b28", rough=1, bump=.9, bevel=0)
    green, green2 = mat("leaf", "74bd52", color2="3f8f43", rough=.6, rand=.2, bevel=0), mat("hedge leaf", "5da14f", color2="2f7444", rough=.7, rand=.2, bevel=0)
    core = mat("hedge core", "356f38", rough=1, bevel=0)
    stem = mat("stem green", "5f9a45", rough=.8, bevel=0)
    petals = [mat(f"petal{i}", c, rough=.6, bevel=0) for i, c in enumerate(("ff8fb1", "ffd34f", "fff4ea", "b99af0", "ff7a5c"))]
    stone = mat("path", "e6d8bd", rough=.9, bump=.4, rand=.14)
    wood = mat("bed timber", "b98558", color2="956540", rough=.75, scale=3, stretch=(7, 7, 2), rand=.12, kind="wood")
    sky = mat("enamel", "66b8e8", rough=.25, coat=.6, var=.04)
    glass = mat("glasshouse", "c9f1e6", color2="9adfd2", rough=.1, emit=.28, bevel=0)
    red = mat("roof red", "e2705a", color2="c9533f", rough=.6, rand=.16, bevel=.006)
    cream = mat("dog cream", "fff0d8", rough=.95); coat = mat("caramel", "e3a765", color2="cf8d48", rough=.95, scale=9, sheen=.4); ears = mat("dog ears", "a8693a", rough=.95, sheen=.4)
    ink, tongue, gold = mat("ink", "2c1e1a", rough=.25, coat=.5), mat("tongue", "f28a94", rough=.5), mat("bell", "f2bd48", rough=.25, metal=.7)

    e = islet(lawn, lawn, "6a5a4e", "b99a78", blend_mat("soil", "7a4c2f", "a8703f", -.4, .1, rough=1, scale=5), blades, 6, 2.5)
    w = verge(e)
    with at((0, 0, FLOOR)):
        for i in range(-3, 4, 2):
            x0, x1 = i * .245 - .1225, i * .245 + .1225
            put(prism([(x0, -math.sqrt(R * R - x0 * x0) * .985), (x1, -math.sqrt(R * R - x1 * x1) * .985), (x1, math.sqrt(R * R - x1 * x1) * .985), (x0, math.sqrt(R * R - x0 * x0) * .985)], .004), stripe)
        # Picket fence round the back, open at the arch.
        rf = 1.56
        for i in range(43):
            a = math.pi + (i / 42 - .5) * 3.5
            if abs(a - math.pi) < .3: continue
            put(merge((prism([(-.038, 0), (.038, 0), (.038, .33), (0, .39), (-.038, .33)], .028, .006, 1), xf(rot=(math.pi / 2, 0, 0)))), white, polar(rf, a), (0, 0, a))
        for z in (.1, .26):
            for s in (-1, 1): put(tube([polar(rf + .03, math.pi + s * (.3 + 1.45 * k / 14), z) for k in range(15)], .017, 6, smooth=False), white)
        for s in (-1, 1):
            for aa in (.31, 1.75):
                p = polar(rf, math.pi + s * aa); put(box(.09, .09, .44, .012), white, p, (0, 0, aa * s)); put(ball(.055, 12, 9), white, p + Vector((0, 0, .48)))
        # Rose arch with the little garden gate ajar.
        with at((0, 1.5, 0)):
            for y in (-.09, .09):
                put(tube([(-.46, y, 0), (-.46, y, .8), (-.33, y, 1.13), (0, y, 1.28), (.33, y, 1.13), (.46, y, .8), (.46, y, 0)], .026, 8, 5), white)
            for k in range(13):
                a = math.pi * k / 12
                put(tube([(-.44 * math.cos(a), -.1, .8 + .47 * math.sin(a)), (-.44 * math.cos(a), .1, .8 + .47 * math.sin(a))], .014, 5, smooth=False), white)
            mats, sp = [], []
            for i in range(420):
                t = rnd.random()
                if t < .3: x, z = -.46, t / .3 * .8
                elif t > .7: x, z = .46, (t - .7) / .3 * .8
                else: a = math.pi * (t - .3) / .4; x, z = -.45 * math.cos(a), .8 + .48 * math.sin(a)
                p = Vector((x + rnd.gauss(0, .05), rnd.gauss(-.02, .07), max(.02, z + rnd.gauss(0, .05))))
                mats.append(Matrix.Translation(p) @ xf(rot=(rnd.uniform(-1.2, 1.2), rnd.uniform(-1, 1), rnd.random() * 6), s=rnd.uniform(.7, 1.2)))
                if i % 11 == 0: sp.append(Vector((x + rnd.uniform(-.06, .06), -.12, max(.1, z + rnd.uniform(-.04, .04)))))
            many(leaf(.09, .055, .25, .25, 2), green, mats, angle=180)
            for i, p in enumerate(sp): rose(p, (rnd.uniform(-.4, .4), -1, .4), rnd.uniform(.045, .065), petals[(0, 2, 0, 4)[i % 4]])
            for s, sw in ((-1, .7), (1, .95)):
                with at((s * .4, -.02, 0), (0, 0, s * sw)):
                    for k in range(4): put(prism([(-.03, 0), (.03, 0), (.03, .34 + .04 * k), (0, .4 + .04 * k), (-.03, .34 + .04 * k)], .024, .005, 1), sky, (-s * (.05 + k * .085), 0, .03), (math.pi / 2, 0, 0))
                    for z in (.1, .29): put(box(.34, .02, .035, .004), sky, (-s * .18, .012, z))
        # Path winding from the arch to the front.
        for i in range(13):
            t = i / 12
            x, y = .2 * math.sin(t * 4.2), 1.3 - 2.85 * t
            slab = [(rnd.uniform(.85, 1.1) * .165 * math.cos(TAU * k / 8), rnd.uniform(.85, 1.1) * .1 * math.sin(TAU * k / 8)) for k in range(8)]
            put(prism(slab, .024, .01), stone, (x, y, 0), (0, 0, rnd.uniform(-.3, .3)))
        # Glasshouse.
        with at((-.98, .52, 0), (0, 0, .42)):
            W, D, H = .82, .58, .52
            put(box(W + .06, D + .06, .13, .012), terra)
            put(box(W - .02, D - .02, H), glass, (0, 0, .1))
            put(prism([(-D / 2, 0), (D / 2, 0), (0, .3)], W - .02), glass, (-(W - .02) / 2, 0, H + .1), (math.pi / 2, 0, math.pi / 2))
            for x in [-W / 2 + W * i / 5 for i in range(6)]:
                for sy in (-1, 1):
                    put(box(.022, .022, H, .003), white, (x, sy * D / 2, .1)); put(tube([(x, sy * (D / 2 + .02), H + .09), (x, 0, H + .42)], .013, 5, smooth=False), white)
            for sx in (-1, 1):
                for y in (-D / 6, D / 6): put(box(.022, .022, H + .18, .003), white, (sx * W / 2, y, .1))
            for z in (.36, H + .1):
                put(box(W + .03, D + .03, .022, .004), white, (0, 0, z))
            put(box(W + .06, .035, .04, .008), white, (0, 0, H + .405))
            for i in range(9): put(leaf(.24, .12, .3, .2, 3), green, (-W / 2 + .1 + i * .08, -D / 2 - .006, .15), (1.35, rnd.uniform(-.5, .5), 0), angle=180)
        # Raised beds, three blooms of a kind in every row.
        for (x, y, rz), cols in (((.92, .52, -.42), (0, 1, 3)), ((.98, -.18, -.12), (4, 2, 0))):
            with at((x, y, 0), (0, 0, rz)):
                for sy in (-1, 1): put(box(.82, .04, .13, .01), wood, (0, sy * .24, 0))
                for sx in (-1, 1): put(box(.04, .5, .13, .01), wood, (sx * .4, 0, 0)); 
                for sx in (-1, 1):
                    for sy in (-1, 1): put(box(.055, .055, .17, .01), wood, (sx * .4, sy * .24, 0))
                put(box(.78, .46, .1), earth)
                for r, c in enumerate(cols):
                    for k in range(4):
                        p = Vector((-.28 + k * .185 + rnd.uniform(-.015, .015), .15 - r * .15, .1)); h = rnd.uniform(.13, .19) + .05 * (2 - r) * .6
                        put(tube([p, p + Vector((.006, 0, h))], .007, 5, smooth=False), stem)
                        many(leaf(.11, .035, .4, .3, 3), green, [Matrix.Translation(p) @ xf(rot=(1.0, 0, a)) for a in (.6, 2.4, 4.3)], angle=180)
                        if r == 1: rose(p + Vector((.006, 0, h)), (0, -.5, 1), .058, petals[c])
                        else: bloom(p + Vector((.006, 0, h)), (rnd.uniform(-.2, .2), -.75, 1), .058, petals[c], 6)
        # Pots with sprouts that bob at runtime.
        for i, (x, y, s, c) in enumerate(((-.62, -.42, 1.05, 0), (-1.0, -.3, .85, 1), (-.88, -.72, .75, 3))):
            put(lathe([(.09, 0), (.125, .17), (.145, .175), (.148, .225), (.13, .225), (.125, .195), (.0001, .195)], 24), terra, (x, y, 0), s=s); put(cyl(.12, .01, 16), earth, (x, y, .19 * s), s=(s, s, 1))
            with part(f"sprout{i}", (x, y, .19 * s)):
                z = .19 * s
                put(tube([(x, y, z), (x + .015, y, z + .13 * s), (x, y, z + .27 * s)], .012 * s, 6, 4), stem)
                many(leaf(.17, .1, .4, .25, 4), green, [Matrix.Translation((x, y, z + dz * s)) @ xf(rot=(.55, 0, a), s=s) for a, dz in ((.8, .05), (2.6, .08), (4.2, .06), (5.6, .12))], angle=180)
                bloom((x, y - .01, z + .29 * s), (0, -.8, .7), .1 * s, petals[c], 7)
        # Watering can and barrow.
        with at((.42, -.98, 0), (0, 0, -.5), 1.1):
            put(lathe([(.1, 0), (.105, .01), (.09, .17), (.095, .18), (.082, .18), (.078, .15), (.0001, .15)], 24), sky)
            put(tube([(.08, 0, .05), (.17, 0, .1), (.21, 0, .2)], .02, 8, 4, r2=.014), sky); put(cyl(.045, .02, 14, .038), sky, (.205, 0, .19), (0, .6, 0))
            put(tube([(-.09, 0, .04), (-.17, 0, .09), (-.15, 0, .18), (-.08, 0, .17)], .011, 7, 4), sky); put(tube([(-.06, 0, .175), (0, 0, .25), (.06, 0, .175)], .011, 7, 4), sky)
        # Wangcai.
        with at((.42, -.42, 0), (0, 0, -.22), 1.35):
            puppy(coat, ears, cream, ink, tongue, red, gold)
            with part("doghead", (0, 0, .33)):
                with at((0, -.03, .435), (-.02, .1, 0)): puppy_head(coat, ears, cream, ink, tongue)
            with part("dogtail", (.0, .19, .1)):
                put(tube([(0, .18, .1), (.05, .27, .15), (.1, .28, .26), (.1, .23, .31)], lambda t: .03 - .012 * t, 8, 5), coat, angle=180); put(ball(.021, 8, 6), cream, (.1, .228, .315))
        with at((.05, -.78, 0)):
            put(ball(.075, 18, 12), red, (0, 0, .075), angle=180); put(torus(.0755, .008, 24, 6), white, (0, 0, .075), (1.1, .3, 0))
    for i, (a, r) in enumerate(((.7, .14), (-.65, .15), (1.1, .21), (-1.15, .22), (1.6, .26), (-1.65, .25), (2.15, .3), (-2.15, .3), (2.65, .28), (-2.65, .28))):
        bush(w(a, .5, .2), r, green2, core, 120, i, blossoms=[petals[i % 5], petals[2]] if i % 2 == 0 else None, nb=16)
    flowers(w, petals, 60)
    bld = blend_mat("boulder", "8d8172", "7d9a55", up=.62, scale=5)
    for i in range(9): rock(rnd.uniform(.05, .11), i, bld, w(i * .7 + .3, .75, .13), rot=i)
    LOC["garden"] = {"fall": polar(e(.42), .42, .1)}


def stack():
    sand = mat("play mat", "f6e3c8", rough=.9, var=.05, scale=4, bump=.25, bscale=90, bevel=0, rand=0)
    mint, lilac, peach, butter, sky = (mat(n, c, rough=.55, var=.05, coat=.25, rand=.06, bevel=.016) for n, c in (("mint", "9fdcc0"), ("lilac", "c5b0ec"), ("peach", "ffb59a"), ("butter", "ffd97a"), ("sky", "9ccdf4")))
    face = mat("tile face", "fbf4e8", rough=.35, coat=.5, var=.02, rand=.03)
    foot = mat("tile foot", "eaaa6c", color2="d98f50", rough=.45, coat=.3, rand=.05)
    icons = mat("tile icons", "ffffff", rough=.35, coat=.5, image=ATLAS, rand=0, bevel=0)
    plum, slot = mat("tray", "8a6db3", rough=.4, coat=.5, var=.05, bevel=.02), mat("tray slot", "553f77", rough=.7)
    gold = mat("star gold", "ffc94a", rough=.3, metal=.3, coat=.5)
    grass = mat("lawn", "a6dcae", color2="7cc496", rough=1, scale=3, bump=.4, bscale=60, bevel=0, rand=0)
    blades = mat("blades", "a9e0a4", color2="6fbf8c", rough=.8, rand=.2, bevel=0)
    plush, plush2, blush = mat("plush cream", "fff1df", rough=1, sheen=.6, bump=.3, bscale=70), mat("plush grey", "b9bfd2", color2="a3aac2", rough=1, sheen=.6, bump=.3, bscale=70), mat("blush", "ff9fb0", rough=.9)
    pinkp = mat("plush pink", "ffb8c9", rough=1, sheen=.6, bump=.3, bscale=70)
    ink = mat("ink", "35262e", rough=.25, coat=.5)

    e = islet(sand, grass, "8f7fb5", "e3bfcf", blend_mat("soil", "c98f7f", "eab79c", -.4, .1, rough=1, scale=5), blades, 7, 2.4, stone="fff0dc", joint="c9a98f")
    w = verge(e)

    def tile(icon, s=1, face_m=None):
        put(box(.42, .42, .075, .03, 3), foot, s=s); put(box(.44, .44, .125, .045, 4), face_m or face, (0, 0, .06 * s), s=s)
        k = .038
        u, v = (icon % 2) * .5 + k, (.5 if icon < 2 else 0) + k
        d = .5 - 2 * k
        put(([Vector((x * .175, y * .175, .1862)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)]), icons, s=s, decal=[[(u, v), (u + d, v), (u + d, v + d), (u, v + d)]])

    with at((0, 0, FLOOR)):
        # Paw-print play mat.
        put(lathe([(1.5, 0), (1.5, .012), (1.44, .02), (.0001, .02)], 72), mat("mat ring", "ffd0b8", rough=1, bump=.4, bscale=90, bevel=0)); put(lathe([(1.36, .02), (1.35, .028), (.0001, .028)], 72), mat("mat centre", "fff3e2", rough=1, bump=.4, bscale=90, bevel=0))
        many(box(.09, .02, .006), face, [xf(polar(1.43, TAU * i / 40, .018), (0, 0, TAU * i / 40)) for i in range(40)])
        # The pile. Lower layers are baked in the shade of the ones above.
        with at((0, .08, .03), s=1.12):
            i = 0
            for x in (-.47, 0, .47):
                for y in (-.34, .13, .6):
                    with at((x + rnd.uniform(-.01, .01), y, 0), (0, 0, rnd.uniform(-.06, .06))): tile((i * 3 + i // 3) % 4)
                    i += 1
            for k, (x, y, ic) in enumerate(((-.235, -.1, 1), (.235, -.1, 2), (-.235, .37, 3), (.235, .37, 0))):
                with part(f"mid{k}", (x, y, .19)), at((x, y, .19), (0, 0, (-.05, .04, .06, -.03)[k])): tile(ic)
            # Baked while lifted, so the tiles below it are lit when it leaves; stage.js rests it .56 lower.
            with part("top", (0, .13, 1.01)), at((0, .13, .94), (0, 0, .08)): tile(0)
            LOC["stack"] = {"burst": State.base @ Vector((0, .13, .8))}
        # Tray with seven slots.
        with at((0, -1.02, .02), (.12, 0, 0)):
            put(box(1.98, .4, .11, .05, 4), plum); put(box(1.86, .3, .02, .008), slot, (0, 0, .1))
            for i in range(8): put(box(.018, .3, .035, .006), plum, (-.91 + i * .26, 0, .1))
            for i, ic in enumerate((3, 3, 0, 0)):
                with at((-.78 + i * .26, 0, .115)): tile(ic, .52)
            for sx in (-1, 1): put(ball(.075, 16, 10, (1, .8, 1)), gold, (sx * 1.0, 0, .07))
        # Toy arch of building blocks behind the pile.
        with at((0, 1.2, 0)):
            for sx, m, m2 in ((-1, lilac, butter), (1, sky, peach)):
                put(box(.34, .3, .36, .035, 3), m, (sx * .62, 0, 0)); put(box(.3, .28, .3, .035, 3), m2, (sx * .62, 0, .37), (0, 0, sx * .12))
            r0, r1 = .47, .78
            for r0, r1, m in ((.6, .78, mint), (.45, .59, peach), (.32, .44, butter)):
                put(wedge(r0, r1, 0, math.pi, .26, 26, .03), m, (0, .13, .69), (math.pi / 2, 0, 0))
            star5 = [(.15 * (1 if k % 2 == 0 else .5) * math.sin(-TAU * k / 10), .15 * (1 if k % 2 == 0 else .5) * math.cos(TAU * k / 10)) for k in range(10)]
            put(prism(star5, .09, .025, 3), gold, (0, .0, 1.6), (math.pi / 2, 0, 0))
        # Plush friends: a cream bunny and a grey kitten.
        def plushie(body, ear, kind):
            put(ball(.18, 22, 14, (1, .92, 1.05)), body, (0, 0, .17), angle=180); put(ball(.12, 18, 10, (1, .5, 1)), plush, (0, -.1, .17), angle=180)
            for sx in (-1, 1):
                put(ball(.07, 14, 9, (.9, 1.35, .85)), body, (sx * .12, -.13, .06), angle=180); put(ball(.032, 10, 6, (1, .4, 1)), blush, (sx * .12, -.22, .062), angle=180)
                put(ball(.058, 12, 8, (.8, 1, 1.35)), body, (sx * .165, -.05, .22), (0, sx * -.5, 0), angle=180)
            with at((0, -.02, .43)):
                put(ball(.19, 24, 16, (1.12, .95, .95)), body, angle=180); put(ball(.07, 14, 10, (1.2, .6, .8)), plush, (0, -.155, -.05), angle=180)
                for sx in (-1, 1):
                    put(ball(.022, 12, 9, (1, .6, 1.25)), ink, (sx * .08, -.172, .015), angle=180); put(ball(.007, 6, 5), plush, (sx * .08 - .006, -.186, .027))
                    put(ball(.03, 10, 6, (1.2, .4, .7)), blush, (sx * .125, -.148, -.04), angle=180)
                    if kind == "bunny":
                        put(ball(.07, 14, 12, (.75, .45, 2.5)), body, (sx * .085, .01, .29), (0, sx * .2, 0), angle=180); put(ball(.045, 12, 10, (.7, .3, 2.7)), blush, (sx * .085, -.02, .29), (0, sx * .2, 0), angle=180)
                    else:
                        put(prism([(-.08, 0), (.08, 0), (.02, .14), (-.02, .14)], .06, .02, 3), body, (sx * .12, .03, .11), (math.pi / 2, sx * .3, 0)); put(prism([(-.045, 0), (.045, 0), (.008, .085), (-.008, .085)], .012), blush, (sx * .122, -.027, .123), (math.pi / 2, sx * .3, 0))
                put(ball(.016, 10, 6, (1.3, .7, .9)), blush if kind != "bunny" else pinkp, (0, -.2, -.03))
                put(tube([(-.034, -.194, -.052), (-.016, -.2, -.066), (0, -.201, -.055), (.016, -.2, -.066), (.034, -.194, -.052)], .005, 5, 4), ink)
        with part("bunny", (-1.08, -.2, .02)), at((-1.08, -.2, .02), (0, 0, .42), 1.12): plushie(pinkp, blush, "bunny")
        with part("kitten", (1.1, -.18, .02)), at((1.1, -.18, .02), (0, 0, -.42), 1.12): plushie(plush2, blush, "cat")
        for x, y, r, m in ((-1.15, .55, .17, sky), (1.18, .62, .15, butter), (1.38, .38, .1, peach), (-1.32, -.72, .1, butter), (1.3, -.78, .11, mint)):
            put(ball(r, 24, 16), m, (x, y, r), angle=180); put(torus(r * 1.0, r * .09, 30, 8), face, (x, y, r), (1.1, .4, 0))
        for i, (x, y, m, r) in enumerate(((-1.05, .95, peach, .3), (1.02, 1.0, lilac, -.2))): put(box(.26, .26, .26, .03, 3), m, (x, y, 0), (0, 0, r)); put(prism([(.07 * math.cos(TAU * k / 3 + .5), .07 * math.sin(TAU * k / 3 + .5)) for k in range(3)] if i else [(.07 * math.cos(TAU * k / 20), .07 * math.sin(TAU * k / 20)) for k in range(20)], .012), face, (x + math.sin(r) * .13, y - math.cos(r) * .13 , .13), (math.pi / 2, 0, r))
    lf, cr = mat("candy leaf", "a8e3a0", color2="67bd86", rough=.7, rand=.2, bevel=0), mat("candy core", "63b083", rough=1, bevel=0)
    pet = [mat("petal pink", "ffa3bf", rough=.6), mat("petal white", "fff6ee", rough=.6), mat("petal lilac", "cdb2ff", rough=.6), mat("petal butter", "ffe07f", rough=.6)]
    stick = mat("lolly stick", "fff3e2", rough=.6)
    for i, (a, h, r) in enumerate(((1.95, 1.15, .27), (2.35, .8, .2), (-1.95, 1.0, .25), (-2.35, 1.35, .28))):
        p = w(a, .5); put(cyl(.025, h, 8), stick, p)
        with at(p + Vector((0, 0, h + r * .8)), (math.pi / 2, 0, 0)):
            put(lathe([(r * .85, -.05), (r, 0), (r * .85, .05), (.0001, .05)], 36), (pinkp, sky, butter, lilac)[i])
            put(tube([(r * .93 * (k / 40) * math.cos(k * .42), r * .93 * (k / 40) * math.sin(k * .42), .05) for k in range(2, 41)], .02, 6, smooth=False), face)
    for i, (a, r) in enumerate(((.7, .13), (-.68, .13), (1.2, .19), (-1.25, .19), (1.65, .22), (-1.65, .22), (2.75, .25), (-2.75, .25))): bush(w(a, .5, .2), r, lf, cr, 110, i, blossoms=pet, nb=18)
    flowers(w, pet, 50)


BUILD = {"garden": garden, "stack": stack}
