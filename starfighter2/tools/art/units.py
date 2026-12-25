"""Blender 4.5. Five editable hulls in one workshop. Local nose -Y, dorsal +Z.
Run with -- --export on an edited .blend to only bake the runtime library.
"""
from math import cos, sin, pi
from pathlib import Path
import sys
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import swift as kit

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'art/blender/units-v1.blend'
MODEL = ROOT / 'src/assets/units-v1.glb'
BUDGET = {'Drone':600, 'Dart':600, 'Turret':800-128, 'Mine':200, 'Core':400}
void, gun, iron, steel = '100f24', '25263f', '49486b', '7e82ad'
porcelain, lilac, violet, plum = 'bebae1', 'ad87e6', '704aa8', '4a306e'
ion, glass = 'c643ff', '36245c'


def tiers(name, rings, color):
    """Bridge successive cut profiles. The top bevel is a geometric face."""
    n = len(rings[0])
    verts = [p for ring in rings for p in ring]
    faces = [tuple(range(n))]
    for j in range(len(rings)-1):
        for i in range(n):
            a, b = j*n+i, j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    faces.append(tuple(range(len(verts)-n,len(verts))))
    return kit.part(name, verts, faces, color)


def plate(name, xy, z, h, color, side=1, cut=0, slope=0):
    x0 = sum(x for x,y in xy)/len(xy)
    y0 = sum(y for x,y in xy)/len(xy)
    def ring(t,k):
        return [(side*(x+(x0-x)*k), y+(y0-y)*k, z+t+slope*(x+(x0-x)*k)) for x,y in xy]
    # Painted vents and lights only need their dorsal surface.
    if h <= .4:
        cap=ring(h,0)
        if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(cap,cap[1:]+cap[:1]))<0:
            cap.reverse()
        obj=kit.part(name,cap,[tuple(range(len(cap)))],color)
        # A disconnected decal has no volume to infer the outside from.
        if obj.data.polygons[0].normal.z < 0:
            obj.data.flip_normals()
        return obj
    rings = [ring(0,0)]
    if cut:
        rings.append(ring(h*.56,0))
    rings.append(ring(h,cut))
    return tiers(name,rings,color)


def radial(name, n, levels, color, angle=0):
    return tiers(name,[[(r*cos(angle+i*2*pi/n), r*sin(angle+i*2*pi/n), z)
                        for i in range(n)] for r,z in levels],color)


def fin(name,xy,angle,z,h,color,cut=0):
    a,b = cos(angle),sin(angle)
    return plate(name,[(x*a-y*b,x*b+y*a) for x,y in xy],z,h,color,cut=cut)


def bar(name,x,y,w,d,z,h,color):
    return plate(name,[(x-w/2,y-d/2),(x+w/2,y-d/2),(x+w/2,y+d/2),(x-w/2,y+d/2)],z,h,color)


def drone():
    kit.locator('DroneMuzzle',0,-10).parent=kit.root
    kit.shell('Armored fuselage',[(-9,1.5,0,1.3),(-4,5.5,.3,3.7),(4,5,0,3.3),(9,2.5,0,1.6)],iron,sides=8)
    bar('Cannon throat',0,-8,3.3,4,0,1.4,void)
    bar('Muzzle lip',0,-9.4,3.6,1,1.4,.5,steel)
    plate('Dorsal shield',[(-4,-3),(0,-7),(4,-3),(3.5,4),(0,7),(-3.5,4)],2,2,plum,cut=.27)
    plate('Sensor mask',[(-3.5,-3.2),(0,-5.6),(3.5,-3.2),(2.2,.3),(-2.2,.3)],3.3,1.25,void,cut=.18)
    for s in (-1,1):
        kit.locator('DroneJet'+('L' if s<0 else 'R'),s*7,10).parent=kit.root
        plate('Swept spar',[(2,-3),(7,-4),(14,1),(17,7),(11,6),(6,4),(2,5)],-1.8,3.1,gun,s)
        plate('Forward talon',[(7,5),(15,6.5),(16,-1),(13,-8),(8,-12),(9,-5),(6,-2)],-.8,3.5,steel,s,.22,.07)
        plate('Blade inlay',[(12,4),(15,4),(14,-2),(12,-6),(9,-9),(11,-3)],2.78,.45,porcelain,s,0,.07)
        plate('Shield seam',[(8,4.3),(11,4.5),(10,-3),(7,-1)],2.79,.51,violet,s,0,.07)
        plate('Inlaid wing stripe',[(12.4,3),(13.3,3),(12,-4),(11.5,-4)],3.26,.12,iron,s,0,.07)
        for j in range(2):
            bar('Wing hash',s*13.5,.65+j*1.1,2.1,.43,4.46,.13,plum)
        plate('Sensor slit',[(.3,-4.7),(3,-3.1),(2.6,-2),(.3,-3.25)],4.54,.2,ion,s)
        kit.shell('Engine pod',[(-3,1.3,.8,1),(2,3.5,1.4,3),(8,2.4,1,2.2)],iron,x=s*7,sides=6)
        kit.shell('Nozzle',[(7,2.45,1,2.2),(10,2.15,1,1.8)],void,x=s*7,sides=6)
        kit.shell('Exhaust',[(9.7,1.62,1,1.5),(11,1.3,1,1)],ion,x=s*7,sides=6)
        plate('Thruster cowl',[(4,-2),(8,-1),(10,4),(9,8),(5,8)],2.6,2.4,lilac,s,.27)
        for i in range(3):
            bar('Intake',s*7,2+i*1.55,2.7,.8,4.94,.19,gun)
        bar('Hot band',s*7,8.5,3.4,.94,3.15,.39,ion)
    for i in range(2):
        bar('Spine',0,1.5+1.6*i,4-i,.82,4,.23,steel)


def dart():
    kit.locator('DartTip',0,-15).parent=kit.root
    kit.shell('Lance',[(-15,.18,0,.18),(-7,2.15,0,1.6),(2,3.5,0,3.25),(8,2.5,0,1.55)],gun,sides=7)
    kit.shell('Afterburner',[(6,2.9,.15,2.1),(10,1.97,.15,1.6)],iron,sides=8)
    kit.shell('Throat',[(9.8,1.65,.15,1.35),(11.4,1.31,.15,1)],ion,sides=8)
    kit.locator('DartJet',0,11.4,.15).parent=kit.root
    plate('Obsidian eye',[(0,-9.4),(-2.7,-.2),(0,6),(2.7,-.2)],1.4,2.1,glass,cut=.37)
    plate('Dagger optic',[(0,-6.1),(-1.25,0),(0,2.7),(1.25,0)],3.51,.7,ion,cut=.42)
    for s in (-1,1):
        plate('Backswept wing',[(.6,-10),(6,-1),(11,14),(4,8),(1,5)],-1.25,2.5,violet,s,.13,.13)
        plate('Forged leading edge',[(.6,-11.4),(5.7,-3),(10.9,12.8),(6,6),(3,-2)],1.12,1.17,porcelain,s,.18,.13)
        plate('Vent',[(3.5,-.3),(7.4,7.1),(5,5.6),(3,3)],1.26,.7,void,s,0,.13)
        plate('Keel rail',[(0,-15),(3,-6),(4,1),(1.9,-2)],.05,1.96,lilac,s,.26)
        plate('Split tail',[(3,2),(5,5),(6,14.8),(3.3,10)],.3,3.4,plum,s,.25,.22)
        plate('Stabilizer edge',[(3.4,4),(4.7,6),(5.7,13.8),(3.8,9)],3.65,.42,steel,s,0,.22)
        for i in range(3):
            x=3.7+i*.57
            plate('Heat vane',[(x,1+i*1.8),(x+1.4,2+i*1.8),(x+1.6,3+i*1.8),(x+.25,2+i*1.8)],2.3,.29,lilac,s,0,.13)
        bar('Emitter',s*2,7.4,1,2.5,1.74,.6,ion)
        plate('Outboard spine',[(4.6,-2.1),(5.8,.3),(9.5,10.1),(7.1,6)],2.32,.19,steel,s,0,.13)
        plate('Knife inlay',[(4.8,-1.6),(5.4,-.5),(8.6,8.4),(7.3,6)],2.52,.14,plum,s,0,.13)
        plate('Rudder flash',[(3.7,5),(4.4,6.3),(5.2,12),(4,8.6)],4.09,.15,ion,s,0,.22)
        kit.shell('Vector vane',[(1,.6,.5,1),(4,1.3,.7,1.75),(9,.68,.45,1)],iron,x=s*2.5,sides=6)
        bar('Drive duct',s*2.5,5.4,1.25,3.6,2.47,.29,gun)
        for i in range(3):
            bar('Duct louver',s*2.5,4.3+i*1.03,1.25,.46,2.77,.16,steel)
    bar('Charge sink',0,5,2,4,2.55,.6,void)
    for j in range(3):
        bar('Rear spine',0,3.9+j*1.2,2.1-j*.25,.6,3.17,.25,lilac)


def turret():
    kit.locator('TurretMuzzle').parent=kit.root
    radial('Octagonal skirt',8,[(15,-4.5),(18,-2),(18,.4),(15,2)],gun,pi/8)
    radial('Breech seat',8,[(12,1.7),(12,3),(11,4)],iron,pi/8)
    radial('Recessed bore',8,[(10,3.9),(10,4.3)],void,pi/8)
    radial('Lift chamber',8,[(6,4.3),(5,4.75)],plum,pi/8)
    radial('Dark emitter',8,[(4.6,4.75),(3.9,5)],void,pi/8)
    for i in range(4):
        a=i*pi/2
        fin('Blast shutter',[(-5,11),(5,11),(6.5,14),(5,17),(-5,17),(-6.5,14)],
            a,1,4,steel if i%2 else iron,.18)
        for j in [-1,0,1]:
            x=j*2.5
            fin('Radiator slot',[(x-.6,12.3),(x+.6,12.3),(x+.6,15.6),(x-.6,15.6)],a,5,.18,gun)
        fin('Launch rail',[(-2,6.8),(2,6.8),(2.5,10.5),(-2.5,10.5)],a,4.2,1.04,steel)
        fin('Status lamp',[(-1.3,7),(1.3,7),(1.3,8),(-1.3,8)],a,5.25,.21,ion)
        for side in (-1,1):
            x=side*4.3
            fin('Safety plate',[(x-.8,7),(x+.8,7),(x+1,9.2),(x-1,9.2)],a,4.35,.3,iron)
            fin('Plate seam',[(x-.55,7.8),(x+.55,7.8),(x+.6,8.4),(x-.6,8.4)],a,4.66,.2,gun)
        fin('Bore guide',[(-.65,3),(.65,3),(.9,5.2),(-.9,5.2)],a,5.05,.18,violet)
        a+=pi/4
        fin('Locking lug',[(-3.8,10),(3.8,10),(3.8,16),(0,18),(-3.8,16)],a,.8,5.6,violet,.2)
        fin('Lug insert',[(-.84,12),(.84,12),(.84,14),(-.84,14)],a,7.12,.16,iron)
        fin('Lug cap',[(-1.6,11),(1.6,11),(1.6,15),(0,16.5),(-1.6,15)],a,6.4,.7,lilac,.16)


def mine():
    radial('Armored seed',6,[(3,-5),(7.4,-1),(6.8,2.4),(4,4)],iron,pi/6)
    radial('Inert shell',6,[(4.9,3.5),(3.2,5.7)],gun,pi/6)
    radial('Amethyst',3,[(3.8,5.71),(.8,7.3)],lilac,-pi/2)
    for i in range(3):
        a=2*pi*i/3
        fin('Tooth',[(-3,3),(2,3),(3.6,6),(.6,11),(-3.6,7)],a,-2.1,5.4,violet,.25)
        fin('Tooth face',[(-2.6,5),(2.2,5),(.45,9.7)],a,3.31,.62,porcelain)
        fin('Recess',[(-1.4,-5.8),(1.4,-5.8),(0,-9)],a,-1,2.6,plum)


def core():
    kit.locator('CrystalCenter').parent=kit.root
    radial('Power manifold',8,[(9,-4),(13,-1),(13,1),(11,2.5)],gun,pi/8)
    radial('Flux collar',8,[(11,2.5),(10,3.1)],violet,pi/8)
    radial('Shadow seat',8,[(9,3.1),(8,3.6)],void,pi/8)
    radial('Diamond',4,[(10,3.5),(6.6,7),(1.5,9.5)],'8544cb')
    radial('Crystal table',4,[(5.5,7.6),(1.4,9.7)],ion)
    for i in range(4):
        a=pi/4+i*pi/2
        for side in (-1,1):
            x=side*3.1
            fin('Housing slit',[(x-.42,9.1),(x+.42,9.1),(x+.28,12.6),(x-.28,12.6)],a,5.51,.16,gun)
        fin('Outer jaw',[(-5,7),(5,7),(4,13.9),(0,15.6),(-4,13.9)],a,0,5.5,steel,.18)
        fin('Conductor',[(-2,8),(2,8),(1.5,13),(-1.5,13)],a,5.51,.35,void)
        fin('Arc',[(-1.3,8.3),(1.3,8.3),(.7,12),(-.7,12)],a,5.87,.28,ion)
        fin('Contact',[(-2.2,10.5),(2.2,10.5),(1.5,15),(-1.5,15)],i*pi/2,1.1,2.4,lilac,.3)


def build(models=(drone,dart,turret,mine,core), budgets=BUDGET, source=SOURCE, spacing=43):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    kit.body=kit.paint('Ablative alloy',.38,.37)
    for i,(name,make) in enumerate(zip(budgets,models,strict=True)):
        kit.root=kit.locator(name+'Root',(i-(len(models)-1)/2)*spacing,0)
        make()
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.region_3d.view_distance=173
                space.region_3d.view_rotation=(.966,.259,0,0)
                space.shading.color_type='VERTEX'
    bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)


def export(budgets=BUDGET, model=MODEL):
    for name,budget in budgets.items():
        parent=bpy.data.objects[name+'Root']
        parent.location=(0,0,0)
        bpy.ops.object.select_all(action='DESELECT')
        meshes=[o for o in parent.children if o.type=='MESH' and not o.hide_render]
        for o in meshes:
            o.hide_set(False)
            o.select_set(True)
        bpy.context.view_layer.objects.active=meshes[0]
        bpy.ops.object.convert(target='MESH')
        bpy.ops.object.join()
        obj=bpy.context.object
        obj.name=name
        obj.data.calc_loop_triangles()
        count=len(obj.data.loop_triangles)
        print(name, count,'tris, budget',budget)
        assert count<=budget, name
    bpy.ops.export_scene.gltf(filepath=str(model),export_format='GLB',export_yup=True,
                              export_vertex_color='ACTIVE',export_animations=False,
                              export_cameras=False,export_lights=False)
    print('GLB bytes',model.stat().st_size)
    assert model.stat().st_size<=600000


if __name__ == '__main__':
    if '--export' not in sys.argv:
        build()
    export()
