"""Blender 4.5. Forward -Y. Run in background, or -- --export on an edited source."""
from pathlib import Path
from math import pi, cos, sin
import sys
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import swift as kit

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'art/blender/gunship-v2.blend'
MODEL = ROOT / 'src/assets/gunship-v2.glb'
groups = ('Citadel', 'Fork', 'Ram', 'ShieldL', 'ShieldR', 'Conduit', 'Engine')
ink, coal, steel, iris, edge, pale, light = '0d1021','23253b','505276','695295','978abb','b2b4d3','ad6de6'


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    root = kit.locator('Gunship')
    for name,x,y in [('CoreSocket',0,-44),('Muzzle',0,-40),('StrutRoot',-34,-9),
                      ('EngineL',-23,41),('EngineR',23,41)]:
        kit.locator(name,x,y).parent = root
    sections = {}
    for name in groups:
        ob = kit.locator(name+'Root')
        ob.parent = root
        sections[name] = ob
    kit.body = kit.paint('Anodized armor',.32,.39)
    def use(name):
        kit.root = sections[name]
    def panel(name,xy,z,h,c,b=.3,side=1,rake=0):
        ob = kit.plate(name,side,xy,z,h,c,b,rake)
        return ob
    def slab(name,x,y,w,d,z,h,c,b=.2):
        return panel(name,[(x-w/2,y-d/2),(x+w/2,y-d/2),(x+w/2,y+d/2),(x-w/2,y+d/2)],z,h,c,b)
    def disc(name,x,y,r,z,h,c,n=12):
        panel(name,[(x+cos(i*2*pi/n)*r,y+sin(i*2*pi/n)*r) for i in range(n)],z,h,c,min(.28,h*.25))
    use('Citadel')
    panel('Ventral keel',[(-37,16),(-23,32),(23,32),(37,16),(39,-10),(22,-17),
          (11,-14),(-11,-14),(-22,-17),(-39,-10)],-6,11,coal,1.6)
    panel('Crown',[(-14,21),(-10,36),(10,36),(14,21),(10,-9),(0,-16),(-10,-9)],4,6,steel,1.3)
    panel('Bridge well',[(-10,19),(-7,27),(7,27),(10,19),(8,-6),(0,-12),(-8,-6)],9.8,2,ink,.52)
    panel('Command blister',[(-8,9),(-5,14),(5,14),(8,9),(7,0),(0,-6),(-7,0)],11.6,4,iris,1.1)
    for i in range(4):
        slab('Recessed grille',0,16+i*2.45,13-i*.8,1.2,11.81,.7,steel)
    for i in range(3):
        slab('Bridge spine',0,2+i*3,8,1.3,15.6,.34,edge,.09)
    for s in [-1,1]:
        def wing(name,xy,z,h,c,b=.28,rake=0):
            return panel(name,xy,z,h,c,b,s,rake)
        use('Citadel')
        # Separated flight surfaces, swept towards the engines.
        wing('Outrigger',[(32,18),(55,25),(70,35),(69,18),(57,5),(51,-8),(35,-12)],-4,5,coal,.75,.07)
        wing('Wing leading edge',[(41,-10),(51,-9),(60,6),(71,18),(71,22),(57,11)],.9,2.5,edge,.47,.07)
        wing('Wing inlay',[(45,14),(47,-3),(59,11),(67,20),(67,27)],1.2,2.8,steel,.5,.07)
        wing('Wing blade',[(56,17),(71,32),(70,40),(63,33),(54,22)],.8,3.5,pale,.3,.07)
        wing('Wing stripe',[(58,14),(61,17),(61,23),(58,21)],4.1,.45,iris,.06,.07)
        for i in range(4):
            x=48+2*i
            wing('Radiator',[(x,3+i*2),(x+1,4+i*2),(x+1,15+i),(x,14+i)],4,.65,ink,.09,.07)
        # Twin thrust bells and oblique armor skirt.
        kit.shell('Turbine',[(6,9,0,6),(26,12,.5,8),(38,8,1,6)],coal,s*23,16)
        for y,r,c in [(34,10,steel),(36,9,ink),(38,8,edge),(40,7,coal)]:
            kit.shell('Engine cuff',[(y-1,r,1,5.7),(y+1,r-.4,1,5)],c,s*23,16)
        wing('Nacelle',[(12,22),(15,33),(28,35),(36,24),(38,4),(13,3)],3,6,iris,.9)
        wing('Nacelle heat sink',[(16,23),(18,31),(27,32),(33,23),(32,10),(19,9)],9,1.1,coal)
        for j in range(5):
            y=15+j*3
            wing('Cooling louvre',[(19,y),(31-.75*j,y+2),(30-.75*j,y+3.4),(19,y+1.55)],10.1,1.24,edge,.25)
        wing('Mandible',[(23,-9),(33,18),(45,17),(49,-8),(39,-31),(27,-30)],-4,8,steel,1.05)
        wing('Skirt',[(35,19),(43,18),(47,-7),(41,-16),(36,-12)],4,4,edge,.7)
        wing('Skirt seam',[(38,13),(41,13),(44,-7),(42,-10)],8,.5,coal,.1)
        wing('Chin shield',[(28,-16),(40,-14),(42,-20),(36,-31),(29,-29)],4,3,iris,.52)
        # Layered exposed ribs appear as the two detachable plates are lost.
        wing('Fracture bed',[(10,-10),(13,17),(34,13),(37,-10),(26,-22)],4,4.6,ink,.64)
        for j in range(6):
            y=-10+j*4
            wing('Rib',[(15,y),(32,y-3),(32,y-1.3),(15,y+1.7)],8.6,1.2,steel)
        for x in (18,26):
            slab('Channel',s*x,-1,3,24,9.9,.8,coal)
        disc('Pivot',s*39,17,6.8,7.5,2.2,ink)
        disc('Hub',s*39,17,5.5,9.7,1.4,steel)
        disc('Cap',s*39,17,3.7,11.1,.8,edge,8)
        disc('Socket',s*39,17,2,11.9,.5,coal,6)
        wing('Window well',[(0,-6),(7,-2),(7,1),(0,-2)],15.5,.5,ink,.08)
        use('Conduit')
        wing('Bridge slit',[(.6,-4.9),(6.4,-1.6),(6.4,-.2),(.6,-3.3)],16.03,.25,light,.04)
        for x in (18,26):
            slab('Leak',s*x,-1,1.35,21,10.7,.6,light)
        use('Engine')
        kit.shell('Ion throat',[(40,6,1,4),(41,5.4,1,3.4)],light,s*23,16)
        slab('Engine slit',s*23,36,10,1.6,6.6,.45,light)
        use('ShieldL' if s<0 else 'ShieldR')
        wing('Pauldron',[(9,4),(12,19),(30,16),(36,7),(35,-12),(24,-23),(13,-15)],10.9,3.6,iris,.86)
        wing('Ceramic cap',[(12,5),(14,17),(28,14),(33,7),(32,-3),(22,-10),(13,-5)],14.5,1.5,edge,.5)
        wing('Recess',[(15,10),(27,8),(30,4),(29,-2),(22,-6),(15,-3)],16,.5,coal,.1)
        for j in range(3):
            y=-1+j*3
            wing('Intake',[(16,y),(27,y-1.5),(28,y),(16,y+1.7)],16.55,.68,steel,.13)
        wing('Chine',[(13,-7),(23,-12),(34,-5),(33,-11),(24,-20),(15,-14)],14.5,1,steel)
        for j in range(3):
            x=17+2.7*j
            wing('Fleet stripe',[(x,-10-j),(x+1.4,-10.7-j),(x+1.4,-14.6-j),(x,-14-j)],15.5,.3,pale,.06)
        use('Fork')
        wing('Emitter arm',[(13,-11),(29,-9),(37,-25),(33,-46),(27,-53),(25,-42),(25,-28),(21,-21)],-4,8,coal,.8)
        wing('Focus rail',[(22,-19),(29,-15),(35,-25),(32,-43),(28,-49),(27,-34)],4,3,steel,.5)
        wing('Rail trim',[(29,-26),(31,-24),(31,-37),(29,-42)],7,.55,edge,.1)
        wing('Collar',[(0,-14),(14,-11),(24,-23),(26,-35),(24,-31),(13,-20),(0,-18)],-2,4,iris,.35)
    use('Ram')
    panel('Siege prow',[(-32,-14),(-19,-34),(-10,-41),(10,-41),(19,-34),(32,-14),(15,-8),(-15,-8)],-5,10,coal,1)
    for s in (-1,1):
        wing('Cheek',[(6,-12),(21,-13),(27,-20),(14,-36),(7,-36)],5,3.4,steel,.55)
        wing('Rail',[(8,-14),(12,-16),(12,-32),(8,-35)],8.4,1.2,iris)
    for y,c in [(-16,steel),(-20,iris),(-24,steel),(-28,coal),(-33,steel),(-38,ink)]:
        slab('Accelerator',0,y,12,3.4,5,4,c,.45)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.region_3d.view_distance=195
                space.shading.color_type='VERTEX'
    for piece in sections['Ram'].children:
        piece.hide_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)


def export():
    for name in groups:
        parent=bpy.data.objects[name+'Root']
        parent.hide_set(False)
        bpy.ops.object.select_all(action='DESELECT')
        parts = [o for o in parent.children if o.type=='MESH' and not o.hide_render]
        for ob in parts:
            ob.hide_set(False)
            ob.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        bpy.ops.object.convert(target='MESH')
        bpy.ops.object.join()
        mesh=bpy.context.object
        mesh.name=name
        mesh.data.calc_loop_triangles()
        print(name, len(mesh.data.loop_triangles))
    bpy.ops.export_scene.gltf(filepath=str(MODEL), export_format='GLB',export_yup=True,
                              export_vertex_color='ACTIVE',export_animations=False,
                              export_cameras=False,export_lights=False)
    print('GLB bytes',MODEL.stat().st_size)


if '--export' not in sys.argv:
    build()
export()
