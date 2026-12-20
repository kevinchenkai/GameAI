"""Blender 4.5. Rebuild from gunship-v2.blend with -b -P tools/art/debris.py
or open gunship-debris.blend and append -- --export to keep hand edits.
Part origins are the centres of rotation. Axes and units match the ship deck.
"""
from pathlib import Path
import sys
import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'art/blender/gunship-debris.blend'
ASSET = ROOT / 'src/assets/gunship-debris.glb'
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import swift as kit


def pieces():
    # Read the editable plates, before bevel and normal modifiers. Keep the painted
    # panels, seams and vents. Don't ship the original high density bevels twice.
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE.with_name('gunship-v2.blend')))
    original = list(bpy.context.scene.objects)
    paint = bpy.data.materials['Anodized armor']
    def pick(side, *names):
        def matches(o):
            return o.type == 'MESH' and o.name.split('.')[0] in names and (
                not side or side * sum(v.co.x for v in o.data.vertices) > 0)
        parts = [o for o in original if matches(o)]
        assert set(names) == {o.name.split('.')[0] for o in parts}, names
        return parts

    def chunk(name, parts, cuts=()):
        bm = bmesh.new()
        for o in parts:
            bm.from_mesh(o.data)
        colors = bm.loops.layers.color['Alloy']
        # Slice each stacked plate, seal exposed cross sections, and paint the
        # torn metal separately from the old enamel on the outer faces.
        for origin, normal in cuts:
            cut = bmesh.ops.bisect_plane(bm, geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
                    dist=.0001, plane_co=origin, plane_no=normal, clear_outer=True)
            boundary = [e for e in cut['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_boundary]
            if boundary:
                caps = bmesh.ops.holes_fill(bm, edges=boundary)['faces']
                for f in caps:
                    for loop in f.loops:
                        loop[colors] = kit.rgb('8876b3')
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        assert bm.faces and all(e.is_manifold for e in bm.edges), name
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(paint)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        centre = sum((Vector(v) for v in obj.bound_box), Vector()) / 8
        for v in mesh.vertices:
            v.co -= centre
        obj.location = centre
        mesh.update()
        return obj

    for side, end in [(-1, 'L'), (1, 'R')]:
        def pair(label,*names):
            return chunk(label+end,pick(side,*names))
        pair('Wing','Outrigger','Wing blade','Wing inlay','Wing stripe','Wing leading edge')
        pair('Reactor','Nacelle','Nacelle heat sink','Cooling louvre')
        pair('Fork','Emitter arm','Focus rail','Rail trim','Collar')
        pair('Ram','Cheek','Rail')
        pair('Fin','Skirt','Skirt seam','Chin shield')
        pair('Pivot','Pivot','Hub','Cap','Socket')
        pair('Thruster','Turbine','Engine cuff')
        pair('Ribs','Rib','Channel')
        # The two original breakaway plates each yield three interlocking pieces.
        armor=pick(side,'Pauldron','Ceramic cap','Recess','Intake','Chine','Fleet stripe')
        a,b=(21*side,6.1,14),(21*side,-6.3,14)
        n,m=Vector((side*.38,1,.22)),Vector((-side*.32,1,-.17))
        chunk('Plate1'+end,armor,[(a,-n)])
        chunk('Plate2'+end,armor,[(a,n),(b,-m)])
        chunk('Plate3'+end,armor,[(b,m)])
    chunk('Bridge',pick(0,'Command blister','Bridge spine','Window well'))
    chunk('Grille',pick(0,'Recessed grille','Bridge well'))
    chunk('Spine',pick(0,'Crown'))
    chunk('Keel',pick(0,'Ventral keel'),[((0,2,0),(.67,1,.4))])
    # B's outrigger is an in-game attachment, absent on the source hull.
    kit.root=None
    kit.body=paint
    beam=kit.plate('Beam',1,[(-34,-12),(-52,-24),(-56,-23),(-55,-20),(-35,-7)],-1,2,'786193',0)
    rib=kit.plate('Inset',1,[(-36,-10),(-51,-21),(-54,-21),(-52,-19),(-36,-8)],1,.6,'b5a1d5',0)
    chunk('Strut',[beam,rib])
    for obj in original + [beam,rib]:
        bpy.data.objects.remove(obj, do_unlink=True)
    for obj in bpy.context.scene.objects:
        if obj.name in ('Strut','RamL','RamR'):
            obj.hide_set(True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE),compress=True)


if '--export' not in sys.argv:
    pieces()
for obj in bpy.context.scene.objects:
    obj.hide_set(False)
    obj.data.calc_loop_triangles()
    print(obj.name,len(obj.data.loop_triangles),tuple(round(x,1) for x in obj.location))
bpy.ops.export_scene.gltf(filepath=str(ASSET), export_format='GLB', export_yup=True,
                          export_vertex_color='ACTIVE', export_animations=False,
                          export_lights=False,export_cameras=False)
print('Debris GLB',ASSET.stat().st_size)
