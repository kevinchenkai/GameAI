"""Blender 4.5: blender -b --factory-startup --python-exit-code 1 -P tools/art/swift.py
Use -- --export with the edited .blend to export without regenerating the source.
All dimensions are in game model units. Forward +Y, dorsal +Z, origin at Core.
"""
from pathlib import Path
from math import cos, sin, pi
import sys
import bpy
import bmesh

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "art/blender/swift-v2.blend"
MODEL = ROOT / "src/assets/swift-v2.glb"
MODEL.parent.mkdir(parents=True, exist_ok=True)
SOURCE.parent.mkdir(parents=True, exist_ok=True)


def export():
    for name in ("Core", "JetL", "JetR", "Nose"):
        assert name in bpy.context.scene.objects, f"Missing locator {name}"
    # Keep the editable panels in the .blend. Bake modifiers and merge only the export copy.
    bpy.ops.object.select_all(action='DESELECT')
    parts = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.hide_render]
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    mesh = bpy.context.object
    mesh.name = "Swift"
    mesh.data.calc_loop_triangles()
    print("Swift triangles", len(mesh.data.loop_triangles))
    bpy.ops.export_scene.gltf(filepath=str(MODEL), export_format='GLB', export_yup=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_animations=False, export_cameras=False, export_lights=False)


def paint(name, metal, rough, glow=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    graph = m.node_tree
    shader = graph.nodes.get("Principled BSDF")
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    attr = graph.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Alloy'
    attr.location = (-430, 150)
    graph.links.new(attr.outputs['Color'], shader.inputs['Base Color'])
    if glow:
        shader.inputs['Emission Color'].default_value = (0, .55, .62, 1)
        shader.inputs['Emission Strength'].default_value = 1
    return m


def rgb(c):
    return tuple(((int(c[k:k+2], 16)/255 + .055)/1.055)**2.4 for k in (0, 2, 4)) + (1,)


def part(name, vertices, faces, color, edge=0, smooth=False, material=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    ob = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(ob)
    ob.parent = root
    data.materials.append(material or body)
    colors = data.color_attributes.new(name="Alloy", type='BYTE_COLOR', domain='CORNER')
    for d in colors.data:
        d.color = rgb(color)
    ob.color = rgb(color)
    for f in data.polygons:
        f.use_smooth = smooth
    if edge:
        b = ob.modifiers.new('Milled edge', 'BEVEL')
        b.width = edge
        b.segments = 2
        b.harden_normals = True
        b.limit_method = 'ANGLE'
        b.angle_limit = .42
        ob.modifiers.new('Panel normals', 'WEIGHTED_NORMAL')
    return ob


def shell(name, frames, color, x=0, sides=16, material=None):
    # Y, radius X, Z centre, radius Z. Elliptical sections with sealed ends.
    v, f = [], []
    for j,(y,w,z,h) in enumerate(frames):
        for i in range(sides):
            a = 2*pi*i/sides
            v.append((x+w*cos(a), y, z+h*sin(a)))
            if j:
                p, q = j*sides+i, j*sides+(i+1)%sides
                f.append((p-sides,p,q,q-sides))
    f += [tuple(range(sides)),tuple(reversed(range(len(v)-sides,len(v))))]
    return part(name,v,f,color,smooth=True,material=material)


def plate(name, side, points, z, thickness, color, edge=.09, rake=0, material=None):
    # Swept planform with a variable dihedral.
    n = len(points)
    v = [(side*x,y,z+t+(x-15)*rake) for t in (0,thickness) for x,y in points]
    f = [tuple(range(n)), tuple(reversed(range(n,2*n)))]
    f += [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    return part(name,v,f,color,edge,material=material)


def locator(name, x=0, y=0, z=0):
    ob = bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(ob)
    ob.location = (x,y,z)
    ob.empty_display_size = .7
    return ob


def build():
    global root, body
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    root = locator('SwiftRoot')
    locator('Core').parent = root
    locator('Nose',0,42,0).parent = root
    body = paint('Ceramic titanium',.31,.37)
    glass = paint('Polarised canopy',.47,.16)
    lamp = paint('Reactor',.05,.52,True)
    ice, alloy, steel, carbon, ink, aqua = 'cfdfed','89a4c2','47617f','1c3049','0c192b','0ec2bd'
    shell('Keel',[(-24,2.4,0,2),(-18,5,0,3.5),(-8,7.7,0,4.4),
           (5,8,0,4.5),(18,5.6,0,3.6),(32,2.4,0,2),(42,.16,0,.22)],carbon)
    shell('Needle fairing',[(-18,2.4,1,1.8),(-11,5.4,1,2.7),(-2,8.4,1,4.2),
           (9,7.4,1,4.1),(19,5.8,.8,3.6),(29,3,.45,2.3),(41,.4,.1,.41),(42,.13,0,.14)],ice, sides=24)
    shell('Cockpit frame',[(-11,1,4,.9),(-6,4.8,4,2.2),(1,5.6,4,3),
           (12,4.9,3.9,3.6),(19,3.2,3.6,2.3),(25,.12,3, .1)],carbon)
    shell('Smoked sapphire',[(-4.5,1.8,5,1),(-1,3.7,5,2.2),(4,4.4,5.4,3.6),
           (10,4.2,5.4,3.9),(15,3.4,5,3.1),(20,1.6,4.3,1.4),(22,.12,4,.14)],'174e72',sides=24,material=glass)
    # Narrow, dark spinal bridge under the screen-space hit marker.
    plate('Dorsal bridge',1,[(-4.7,1),(4.7,1),(3.1,-15),(1,-22),(-1,-22),(-3.1,-15)],4.5,2.3,carbon,.34)
    plate('Recess',1,[(-2.3,-1),(2.3,-1),(1.1,-15),(-1.1,-15)],6.8,.27,ink)
    for i in range(5):
        y=-6-i*1.55
        plate('Spine vane',1,[(-1.25,y),(1.25,y),(1,y-.8),(-1,y-.8)],7.09,.2,steel,.05)
    for s in (-1,1):
        locator('JetL' if s<0 else 'JetR',s*11,-24,0).parent = root
        locator('GunL' if s<0 else 'GunR',s*7,18,1).parent=root
        def panel(name, xy, z, h, c, edge=.1, rake=0, mat=None):
            plate(name,s,xy,z,h,c,edge,rake,mat)
        # Separate spar, guard, aileron and ceramic skin. Gaps expose the dark spar.
        panel('Wing spar',[(2,20),(13,9),(34,-13),(33,-23),(21,-17),(14,-16),(5,-20)],-2.3,2.45,carbon,.38,.06)
        panel('Wing shield',[(10,12),(33.5,-12.5),(32,-17),(22,-12),(14,-11)],.12,1.05,ice,.22,.06)
        panel('Leading blade',[(10,12.5),(34,-12.1),(33.5,-13.6),(13,5.6)],1.17,.36,alloy,.11,.06)
        panel('Aileron',[(16,-12),(22,-13),(31.4,-17.4),(31.4,-20.8),(23,-17),(15,-16)],.18,.85,alloy,.16,.06)
        panel('Wing carbon',[(24,-3.3),(30,-9.5),(29,-15.1),(23,-12)],1.23,.24,carbon,.05,.06)
        panel('Wing band',[(26,-5.5),(29,-8.7),(28,-14.6),(25,-13)],1.47,.14,aqua,.05,.06)
        panel('Wingtip',[(32,-10.6),(34,-12.4),(33.5,-22),(32,-18)],.8,1.3,steel,.12,.06)
        panel('Tip marker',[(32.6,-12.7),(33.6,-13.2),(33.2,-18),(32.5,-17)],2.13,.22,aqua,.04,.06,lamp)
        for i in range(3):
            y=-4-i*1.65
            panel('Wing grille',[(17,y),(21,y-2),(21,y-2.8),(17,y-.7)],1.23,.23,steel,.04,.06)
        panel('Inset lip',[(11,10),(29,-8.5),(29,-9.3),(11,9.2)],1.59,.09,steel,.035,.06)
        panel('Aileron rib',[(17,-12.9),(21,-13.7),(30,-17.7),(30,-18.25),(21,-14.3),(17,-13.6)],1.1,.13,steel,.035,.06)
        for i in range(3):
            x=18.2+i*1.25
            panel('Service stencil', [(x,-14.4),(x+.57,-14.55),(x+.57,-15.6),(x,-15.45)],1.09,.08,carbon,.015,.06)
        # Faceted engine nacelles with inset cooling channels.
        shell('Intake',[(-21,4.2,0,4),(-15,5.4,.5,4.7),(-5,5.4,.6,4.6),
               (6,4,0,3.8),(13,1.2,-.1,1.2)],steel,11*s)
        shell('Duct',[(-21,3.65,0,3.5),(-13,4.6,1,4.2),(-5,4.6,1.5,4.2),
               (3,4.1,1.8,4),(10,2.7,1,2.5),(16,.28,.3,.35)],ice,11*s)
        panel('Vent trough',[(8.1,3),(13.3,2),(13.5,-10.5),(8.5,-10.5)],4.65,1.32,ink,.17)
        for i in range(6):
            y=1-i*1.8
            panel('Louvre',[(8.6,y),(13,y-.8),(13,y-1.75),(8.6,y-1)],6,.43,alloy if i else aqua,.09)
        panel('Pod cap',[(7,-10),(14,-10),(15,-17),(13,-20),(9,-20)],3.4,1.8,ice,.3)
        panel('Pod stripe',[(8,-11),(13.8,-11),(14.2,-13.5),(8.6,-13.5)],5.2,.14,aqua,.07)
        panel('Pod saddle', [(8.6,-14.1),(13.8,-14.1),(12.8,-19.5),(9.3,-19.5)],5.19,.25,alloy,.08)
        panel('Fairing inset', [(9.6,-14.4),(12.9,-14.4),(12.6,-17.7),(9.9,-17.7)],5.44,.19,steel,.06)
        for j in range(3):
            x=10.2+j*.84
            panel('Pump rail', [(x,-14.7),(x+.45,-14.7),(x+.45,-17.4),(x,-17.4)],5.64,.13,carbon,.04)
        panel('Duct spine',[(9.2,4),(9.7,10),(10.4,12),(12.7,5),(12.7,3.5)],4.21,.75,alloy,.15)
        panel('Forward vent',[(9.7,4),(10.5,9),(11.6,4)],5,.55,steel,.08)
        panel('Duct lip',[(8,3.2),(13.5,2.1),(13.1,1.2),(8.1,2.3)],5.9,.35,alloy,.08)
        panel('Spine fillet',[(3.7,-2),(4.4,-1),(3.2,-13),(2.7,-15)],5.85,.57,alloy,.1)
        panel('Ident stripe',[(3.75,-4),(4,-3),(3.65,-9),(3.29,-10)],6.43,.12,aqua,.03)
        # Fins are raked outward. The tips catch the rotating key light.
        fin = [(14,-2,3),(14,-17,3),(19,-22,10.2),(18,-15,9)]
        verts = [(s*(x+t),y,z) for t in (0,1.1) for x,y,z in fin]
        faces=[(0,1,2,3),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]
        part('Canted rudder',verts,faces,alloy,.19)
        # Cap the outboard face of each rudder with a contrasting slash.
        verts = [(s*(x+t),y,z) for t in (1.09,1.23) for x,y,z in
                 [(17.1,-12,7.65),(17.9,-20.7,8.65),(18.6,-21.4,9.5),(17.8,-14.65,8.75)]]
        part('Rudder stripe',verts,faces,carbon,.025)
        panel('Canard',[(4,22),(7,17),(9,4),(6,6)],1.8,1.48,ice,.2)
        panel('Chine',[(3.3,23),(5,20),(6.2,8),(5.6,8)],3.2,.43,steel,.06)
        panel('Cockpit rail',[(4,14),(5.4,9),(5.8,-2),(4.8,1)],4.9,.52,alloy,.09)
        panel('Nose seam',[(.5,38),(1,35),(2,26),(1.4,25)],1.3,.19,steel,.04)
        shell('Coil gun',[(8,1,1,1),(16,1,1,1),(18,.7,1,.7)],carbon,s*7,10)
        shell('Muzzle',[(17.6,.73,1,.73),(18.4,.73,1,.73)],aqua,s*7,10,lamp)
        for y,r,depth,col,mat in [(-19.6,4.1,2.5,carbon,body),(-21.2,3.8,1,alloy,body),
           (-22.4,3.55,1.4,ink,body),(-23.6,3.35,.8,steel,body),(-24,2.75,.55,aqua,lamp)]:
            shell('Exhaust ring',[(y-depth*.5,r,0,r),(y+depth*.5,r,0,r)],col,11*s,16,mat)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.region_3d.view_distance=116
                space.shading.color_type='VERTEX'
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)


if __name__ == '__main__':
    if '--export' not in sys.argv:
        build()
    export()
