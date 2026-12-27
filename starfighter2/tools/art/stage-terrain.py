"""H2.4 environment kit. Run Blender in background with -- ice or -- corona.
Blender XY faces the camera. X points right, Z encodes the depth of the ice shelf.
"""
import bpy
import random
import sys
from pathlib import Path
from math import sin, cos, pi

root = Path(__file__).resolve().parents[2]
rand = random.Random(207)
u = rand.uniform
args = sys.argv[sys.argv.index('--')+1:]
stage = args[0]
assert stage in ('ice', 'corona')
ice = stage == 'ice'
name = 'rift-v1' if ice else 'heliostat-v1'
node = 'Rift' if ice else 'Heliostat'
vertices, faces, shades = [], [], []


def panel(points, rgb):
    first = len(vertices)
    vertices.extend(points)
    faces.append(tuple(range(first, len(vertices))))
    shades.append(rgb)


def crystal(x, y, z, w, length, angle, scale, floating=False):
    # A split ridge with asymmetric cleavage planes and a fine inner lamination.
    lean, lift = u(-.40,.38), u(.06,.32)
    def p(a, b, h):
        dx, dy = w*a, length*b
        return (x + dx*cos(angle) - dy*sin(angle), y + dy*cos(angle) + dx*sin(angle), z + h*w*.21)
    a,b,c,d,e,f = (p(-.48,.25,.3), p(lean,.54,.7), p(.5,.34,.22),
                   p(.42,-.39,.12), p(u(-.3,.24),-.53,.28), p(-.51,-.29,.05))
    g,h = p(lean*.7,.41-lift,1), p(u(-.15,.14),-.30,.93)
    tone = u(.79,1.14) * scale
    def face(points, light, blue=1):
        v = tone * light
        panel(points, (.34*v, .68*v, v*blue))
    face([a,b,g], .84)
    face([b,c,g], .62)
    face([g,c,d], .39)
    face([g,d,h], .23)
    face([a,g,h], .42)
    face([a,h,f], .27,.91)
    face([f,h,e], .10)
    face([h,d,e], .15)
    # Needle-thin fracture running down one facet.
    def mix(v1,v2,k):
        return tuple(i + k*(j-i) for i,j in zip(v1,v2))
    if not floating:
        def up(point):
            return (*point[:2],point[2]+.35)
        face([up(mix(g,c,.06)),up(mix(g,c,.12)),up(mix(g,d,.87))],.56)
        face([up(mix(a,b,.04)),up(mix(a,g,.13)),up(mix(b,g,.23))],1)
    else:
        back = p(0,0,-.9)
        for i,j in zip([a,b,c,d,e,f],[b,c,d,e,f,a]):
            face([j,i,back],.16)


def cliffs():
    # One repeat, with two independent, overlapping depth strata. The centre
    # stays open even where a large slab projects further over the ravine.
    for side in [-1,1]:
        for i in range(20):
            y = i*77 + u(-24,24)
            inset = 36*sin(y/233 + side*2)
            crystal(side*(183+inset+u(-22,32)),y,-120,u(85,154),u(184,326),
                    side*u(.26,.44),u(.45,.71))
        for i in range(21):
            y = i*1540/21 + u(-12,12)
            offset = 30*sin(y/245 + side*1.65)
            crystal(side*(257+offset+u(-21,15)),y,0,u(134,176),u(225,395),side*u(.28,.43),u(.52,.88))
            crystal(side*(205+offset+u(-8,24)),y+u(-45,40),35,u(41,88),u(116,233),side*u(.24,.48),u(.63,1))
        for i in range(7):
            crystal(side*u(136,193),i*218+u(-40,40),76,u(23,44),u(45,88),u(-.8,.8),.82,True)


def heliostat():
    # Chamfered solar sail, recessed silvered face, ceramic rim, two radial supports.
    a = [(-28,-15),(-22,-20),(22,-17),(28,-10),(28,10),(22,17),(-22,20),(-28,15)]
    inner = [(x*.89,y*.84,2.2) for x,y in a]
    for i in range(8):
        j=(i+1)%8
        panel([(*a[i],0),(*a[j],0),inner[j],inner[i]],(.38,.31,.50) if i in (0,4,5) else (.19,.16,.33))
    panel(inner,(.59,.47,.79))
    panel([(-35,-4,-2),(35,-3,-2),(35,3,-2),(-35,4,-2)],(.28,.2,.38))


if '--export' not in args:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    cliffs() if ice else heliostat()
    mesh = bpy.data.meshes.new(node)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    attr = mesh.color_attributes.new(name="Glaze", type="FLOAT_COLOR", domain="CORNER")
    for poly, rgb in zip(mesh.polygons,shades):
        for i in poly.loop_indices:
            attr.data[i].color = (*rgb,1)
    ob = bpy.data.objects.new(node,mesh)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    mat=bpy.data.materials.new('Glaze')
    mat.use_nodes=True
    paint=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    paint.layer_name='Glaze'
    bsdf=mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value=.71
    mat.node_tree.links.new(paint.outputs['Color'],bsdf.inputs['Base Color'])
    mesh.materials.append(mat)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view=area.spaces.active
            view.shading.color_type='VERTEX'
            view.region_3d.view_rotation=(1,0,0,0)
            view.region_3d.view_perspective='ORTHO'
            view.region_3d.view_location=(0,770 if ice else 0,0)
            view.region_3d.view_distance=1800 if ice else 88
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/blender'/f'{name}.blend'),compress=True)

mesh=bpy.data.objects[node].data
mesh.calc_loop_triangles()
count=len(mesh.loop_triangles)
assert count <= (1499 if ice else 24),count
print(name,count,'triangles')
bpy.ops.export_scene.gltf(filepath=str(root/'src/assets'/f'{name}.glb'),export_format='GLB',
                          export_vertex_color='ACTIVE',export_yup=True,export_animations=False,
                          export_cameras=False,export_lights=False)
