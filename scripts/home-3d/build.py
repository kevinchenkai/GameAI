"""Build one homepage diorama: model, preview, bake and export.

blender -b --factory-startup --python-exit-code 1 -P build.py -- WORLD [--preview out.png] [--bake 2048] [--out DIR] [--spp N]
"""
import argparse
import math
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import kit
from kit import State
import worlds

ap = argparse.ArgumentParser()
ap.add_argument("world")
ap.add_argument("--preview")
ap.add_argument("--bake", type=int, default=0)
ap.add_argument("--out", default=str(HERE / "out"))
ap.add_argument("--spp", type=int, default=64)
ap.add_argument("--save", action="store_true")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
SPIN = set(worlds.SPIN.get(args.world, ()))
ENCODE = .5  # Texture stores radiance * ENCODE; stage.js multiplies it back.
clock = time.time()


def log(*a):
    print(f"[{args.world} {time.time() - clock:5.1f}s]", *a, flush=True)


def light():
    """Low warm sun from the left, cool sky, faint cyan rim: shared by all worlds."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    sc.cycles.device = "GPU"
    sc.cycles.samples = args.spp
    sc.cycles.max_bounces, sc.cycles.diffuse_bounces, sc.cycles.glossy_bounces = 6, 4, 3
    sc.cycles.sample_clamp_indirect = 4
    w = bpy.data.worlds.new("Dusk")
    sc.world = w
    w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    bg = n["Background"]
    # Cool zenith, warm horizon toward the sunset on the left.
    geo = n.new("ShaderNodeNewGeometry")
    dot = n.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"
    dot.inputs[1].default_value = (.85, .35, 0)  # Incoming points back to the camera: +X here means a ray going -X.
    sep = n.new("ShaderNodeSeparateXYZ")
    l.new(geo.outputs["Incoming"], dot.inputs[0]); l.new(geo.outputs["Incoming"], sep.inputs[0])
    up = n.new("ShaderNodeMapRange"); up.inputs["From Min"].default_value, up.inputs["From Max"].default_value = -.9, .15
    l.new(sep.outputs["Z"], up.inputs["Value"])
    warm = n.new("ShaderNodeMapRange"); warm.inputs["From Min"].default_value, warm.inputs["From Max"].default_value = -.2, 1
    l.new(dot.outputs["Value"], warm.inputs["Value"])
    def mix(a, b):
        m = n.new("ShaderNodeMix"); m.data_type = "RGBA"
        for k, c in ((6, a), (7, b)):
            m.inputs[k].default_value = (*c, 1) if isinstance(c, tuple) else (0, 0, 0, 1)
            if not isinstance(c, tuple): l.new(c, m.inputs[k])
        return m
    hor = mix((.42, .56, .66), (1.25, .74, .46)); l.new(warm.outputs["Result"], hor.inputs[0])
    sky = mix((.30, .46, .60), hor.outputs[2]); l.new(up.outputs["Result"], sky.inputs[0])
    l.new(sky.outputs[2], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = .82
    def sun(pos, color, power, angle):
        d = bpy.data.lights.new("sun", "SUN"); d.color, d.energy, d.angle = color, power, math.radians(angle)
        o = bpy.data.objects.new("sun", d); bpy.context.collection.objects.link(o)
        o.rotation_euler = Vector(pos).to_track_quat("Z", "Y").to_euler()
    sun((-9, -6.5, 7.8), (1, .80, .58), 4.4, 3.5)
    sun((4, 10, 5), (.45, .92, .95), 1.5, 8)


def camera(dist=15.5, elev=24, target=(0, 0, .15), fov=19):
    c = bpy.data.cameras.new("cam"); c.angle = math.radians(fov)
    o = bpy.data.objects.new("cam", c); bpy.context.collection.objects.link(o)
    e = math.radians(elev)
    o.location = Vector(target) + Vector((0, -math.cos(e), math.sin(e))) * dist
    o.rotation_euler = (Vector(target) - o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = o


def preview(path):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 1100, 900
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.render.filepath = path
    sc.render.film_transparent = False
    bpy.ops.render.render(write_still=True)


def join():
    """One mesh; the part index of every face survives in an attribute."""
    parts = ["static"] + sorted({o["part"] for o in State.objects} - {"static"})
    for o in State.objects:
        a = o.data.attributes.new("part", "INT", "FACE")
        a.data.foreach_set("value", [parts.index(o["part"])] * len(o.data.polygons))
        if "Decal" not in o.data.uv_layers:
            o.data.uv_layers.new(name="Decal")
        o.select_set(True)
    bpy.context.view_layer.objects.active = State.objects[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = args.world
    return ob, parts


def visible(ob, parts):
    """Faces the homepage camera can ever see. Worlds always turn to face it."""
    me = ob.data
    part = np.empty(len(me.polygons), np.int32); me.attributes["part"].data.foreach_get("value", part)
    eyes = []
    for az in (-30, -13, 0, 13, 30):
        for el in (8, 22, 38):
            a, e = math.radians(az), math.radians(el)
            eyes.append(Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * 13 + Vector((0, 0, .8)))
    co = [v.co for v in me.vertices]
    trees, owner = {}, {}
    keep = np.zeros(len(me.polygons), bool)
    for p in me.polygons:
        k = part[p.index]
        if parts[k] in SPIN:
            keep[p.index] = True
            continue
        c, nrm = p.center, p.normal
        if k not in trees:
            owner[k] = [q.index for q in me.polygons if part[q.index] == k]
            trees[k] = BVHTree.FromPolygons(co, [tuple(me.polygons[i].vertices) for i in owner[k]])
        ring = [co[i] for i in p.vertices]
        span = max((v - c).length for v in ring)
        pts = [c] + [c.lerp(v, .82) for v in ring]
        if span > .08:
            # Large or long faces can be mostly covered: look at many more points.
            n = min(12, int(span / .035) + 2)
            for a, b in zip(ring, ring[1:] + ring[:1]):
                for u in range(n + 1):
                    e = a.lerp(b, u / n)
                    pts += [c.lerp(e, w) for w in (.35, .65, .97)]
        for eye in eyes:
            if nrm.dot((eye - c).normalized()) < .015:
                continue
            for q in pts:
                d = (eye - q).normalized()
                # Bent quads can graze themselves, so a hit on the face itself does not count.
                hit, _, i, _ = trees[k].ray_cast(q + nrm * .003 + d * .001, d, 6)
                if hit is not None and owner[k][i] == p.index:
                    hit, _, i, _ = trees[k].ray_cast(hit + d * .004, d, 6)
                if hit is None:
                    keep[p.index] = True
                    break
            if keep[p.index]:
                break
    return keep, part


def unwrap(ob, keep, size):
    me = ob.data
    uv = me.uv_layers.new(name="Bake"); me.uv_layers.active = uv
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    me.polygons.foreach_set("select", keep)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, area_weight=.3, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, rotate_method="AXIS_ALIGNED", margin_method="FRACTION", margin=2.2 / size, shape_method="AABB" if keep.sum() > 14000 else "CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    # Hidden faces stay in the scene to cast shadows, but leave the atlas.
    uv = me.uv_layers["Bake"]
    data = np.empty(len(me.loops) * 2, np.float32); uv.data.foreach_get("uv", data); data = data.reshape(-1, 2)
    starts = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("loop_start", starts)
    totals = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("loop_total", totals)
    data[~np.repeat(keep, totals)] = -9  # Loops are stored in polygon order.
    uv.data.foreach_set("uv", data.ravel())
    used = data[np.repeat(keep, totals)]
    log("uv range", used.min().round(3), used.max().round(3))


def fill(c, a):
    """Push-pull fill of the unused atlas area, so mipmaps never pull in black."""
    if c.shape[0] <= 2:
        return np.broadcast_to((c * a).sum((0, 1)) / max(1e-6, a.sum()), c.shape).copy()
    h = c.shape[0] // 2
    sa = a.reshape(h, 2, h, 2, 1).sum((1, 3))
    sc = (c * a).reshape(h, 2, h, 2, 3).sum((1, 3)) / np.maximum(sa, 1e-6)
    low = fill(sc, np.minimum(sa, 1)).repeat(2, 0).repeat(2, 1)
    return c * a + low * (1 - a)


def bake(ob, size, path):
    img = bpy.data.images.new("bake", size, size, float_buffer=True, alpha=True)
    img.colorspace_settings.name = "Non-Color"
    for m in ob.data.materials:
        n = m.node_tree.nodes
        t = n.new("ShaderNodeTexImage"); t.image = img
        for x in n: x.select = False
        t.select = True; n.active = t
    sc = bpy.context.scene
    sc.cycles.use_denoising = False
    b = sc.render.bake
    b.margin, b.margin_type = max(2, size // 512), "EXTEND"
    b.use_clear = True
    b.view_from = "ACTIVE_CAMERA"
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    passes = {"EMIT", "DIRECT", "INDIRECT", "COLOR", "DIFFUSE", "GLOSSY"}
    bpy.ops.object.bake(type="COMBINED", pass_filter=passes, uv_layer="Bake")
    px = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(px)
    px = px.reshape(size, size, 4)
    c = np.clip(px[..., :3] * ENCODE, 0, 1)
    log("bake", "coverage", (px[..., 3] > 0).mean().round(3), "p50/p99", np.percentile(px[px[..., 3] > 0][:, :3], [50, 99]).round(2))
    c = fill(c, (px[..., 3:] > 0).astype(np.float32))
    c = np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - .055)
    out = bpy.data.images.new("ldr", size, size); out.colorspace_settings.name = "Non-Color"
    full = np.ones((size, size, 4), np.float32); full[..., :3] = c
    out.pixels.foreach_set(full.ravel())
    out.filepath_raw, out.file_format = str(path), "PNG"
    out.save()


def export(ob, keep, part, parts, path):
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.flatnonzero(~keep)], context="FACES")
    bm.to_mesh(me); bm.free()
    me.uv_layers.remove(me.uv_layers["Decal"])
    for o in list(bpy.data.objects):
        if o != ob: bpy.data.objects.remove(o)
    left = np.empty(len(me.polygons), np.int32); me.attributes["part"].data.foreach_get("value", left)
    plain = bpy.data.materials.new("Baked")
    for i, name in enumerate(parts):
        if not (left == i).any(): continue
        m2 = me.copy()
        bm = bmesh.new(); bm.from_mesh(m2); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[j] for j in np.flatnonzero(left != i)], context="FACES")
        pivot = State.pivots.get(name, Vector())
        bmesh.ops.translate(bm, vec=-pivot, verts=bm.verts)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.to_mesh(m2); bm.free()
        for a in ("Var", "part"):
            if a in m2.attributes: m2.attributes.remove(m2.attributes[a])
        m2.materials.clear(); m2.materials.append(plain)
        o = bpy.data.objects.new(f"{args.world}_{name}", m2); o.location = pivot
        bpy.context.collection.objects.link(o)
        log("node", o.name, "tris", len(m2.polygons), "verts", len(m2.vertices))
    bpy.data.objects.remove(ob)
    for name, p in worlds.LOCATORS.get(args.world, {}).items():
        o = bpy.data.objects.new(f"{args.world}_{name}", None); o.location = p; bpy.context.collection.objects.link(o)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=True, export_normals=False,
                              export_materials="PLACEHOLDER", export_animations=False, export_apply=False)


kit.reset()
light()
camera(**worlds.CAMERA.get(args.world, {}))
worlds.BUILD[args.world]()
log("built", "objects", len(State.objects), "faces", sum(len(o.data.polygons) for o in State.objects))
out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
if args.save:
    bpy.ops.wm.save_as_mainfile(filepath=str(out / f"{args.world}.blend"), compress=True)
if args.preview:
    preview(args.preview)
    log("preview")
if args.bake:
    ob, parts = join()
    keep, part = visible(ob, parts)
    log("visible", int(keep.sum()), "of", len(keep), parts)
    unwrap(ob, keep, args.bake)
    log("unwrapped")
    bake(ob, args.bake, out / f"{args.world}.png")
    export(ob, keep, part, parts, out / f"{args.world}.glb")
    log("done")
