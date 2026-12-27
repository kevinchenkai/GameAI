"""Icefall Rift / H2.2. Blunt glacier steel, faceted lilac glass and inset plasma.
Blender coordinates: nose -Y, dorsal +Z. One unit per field pixel.
"""
from math import pi
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from units import ROOT, kit, build, export, plate, bar, radial, fin, void, gun, plum, ion, violet

SOURCE = ROOT / 'art/blender/ice-v1.blend'
MODEL = ROOT / 'src/assets/ice-v1.glb'
BUDGET = dict(Skim=600, Crook=600, Shutter=480, Mooring=800)
rime, steel, slate, indigo, quartz = 'c0cbed', '8995ca', '4e598c', '404893', 'd5a6fe'


def mark(name, x=0, y=0):
    kit.locator(name, x, y).parent = kit.root


def skim():
    """Long scimitar port wing, short split starboard counterweight."""
    mark('SkimOrigin')
    kit.shell('Dart', [(-17,.4,0,.5),(-7,4,0,3),(3,5,0,3.5),(9,2,0,1.6)], gun, sides=8)
    plate('Chine',[(-3,-9),(-17,8),(-18,15),(-10,9),(-4,8),(2,2)],-2,3,indigo,cut=.11,slope=-.11)
    plate('Saber',[(-1,-13),(-9,-4),(-18,15),(-11,8),(-5,3),(1,4)],.8,2.6,rime,cut=.12,slope=-.11)
    plate('Flux channel',[(-5,-5),(-15,10),(-9,5),(-4,1)],3.45,.14,slate,slope=-.11)
    plate('Violet arc',[(-5,-3),(-14,10),(-6,3)],3.62,.15,ion,slope=-.11)
    plate('Split fin',[(1,-6),(9,1),(14,11),(7,8),(2,1)],-1.2,3,steel,cut=.17,slope=.12)
    plate('Split edge',[(3,-5),(12,4),(14,11),(7,5)],1.8,.2,rime,slope=.12)
    plate('Tail barb',[(3,0),(8,4),(8,13),(4,8)],1.4,1.9,indigo,cut=.15)
    bar('Strobe',6,7,1.1,4,3.33,.15,quartz)
    for x in [-5,2]:
        kit.shell('Afterburner',[(-3,1,1,.8),(4,2.4,2,2),(10,1.6,2,1.4)],slate,x=x,sides=6)
        bar('Exhaust',x,9,2.4,2.3,3.7,.2,ion)
        for i in range(3):
            bar('Vent',x,4+i*1.4,3.3,.7,4.12,.14,gun)
    plate('Beak',[(0,-17),(-4,-4),(-2,7),(4,0)],2.2,2.6,rime,cut=.19)
    plate('Obsidian canopy',[(0,-11),(-3,-2),(0,7),(3,-3)],4.81,1.6,void,cut=.23)
    plate('Eye',[(0,-8),(-1.8,-1),(0,3),(1.8,-1)],6.45,.17,ion)
    plate('Reflection',[(0,-7),(-1.5,-1),(0,1)],6.65,.13,quartz)


def crook():
    """Offset elbow with two luminous grooves and a hooked chisel."""
    mark('CrookOrigin')
    mark('Nose', 0, -18)
    plate('Bent spar',[(-10,17),(-10,-6),(0,-18),(5,-6),(4,3),(19,4),(10,14)],-3,5.6,indigo,cut=.11)
    plate('Chisel',[(-8,12),(-9,-7),(0,-18),(4,-5),(0,6)],2.55,2.5,rime,cut=.15)
    plate('Hard edge',[(-9,-4),(0,-18),(-4,1),(-8,6)],5,.21,steel)
    plate('Tail vane',[(-9,15),(-3,4),(17,4),(19,6),(9,14)],2.3,2.6,steel,cut=.09)
    plate('Back edge',[(-6,14),(5,9),(18,6),(10,13)],4.9,.21,rime)
    plate('Inlay',[(-6,10),(-4,-6),(0,-17),(5,-4),(4,3),(17,4),(5,9)],4.85,.85,void)
    plate('Bent light',[(-3,7),(-2,-7),(0,-18),(2,-4),(1,4),(17,5),(6,7)],5.71,.19,ion)
    plate('Glass ridge',[(-1,5),(0,-17),(1,4),(14,5)],5.95,.12,quartz)
    for j in range(3):
        plate('Teeth',[(-12,3),(-8,0),(-8,3),(-12,5)],-.4,1.8,slate).location.y = -9+j*4
        bar('Louvre',-6,3+j*2.1,2.6,1,5.12,.17,gun)
    for x in [-6,1]:
        kit.shell('Thruster',[(8,3,0,2.8),(14,2.5,0,2.2),(16,2,0,1.7)],gun,x=x,sides=8)
        bar('Tail slit',x,14.7,3.5,1.5,2.28,.2,ion)
    kit.shell('Pivot',[(-3,1,4,1),(2,3,4,3),(5,2,4,1.5)],plum,x=-4,sides=6)
    bar('Pivot notch',-4,2,1,3,7,.1,quartz)


def shutter():
    """Slotted tripod. The two door instances slide away from the central strip."""
    mark('ShutterOrigin')
    for x, side in [(-24,'L'),(0,'C'),(24,'R')]:
        mark('Muzzle'+side,x,-16)
    mark('Crest',0,24)
    plate('Citadel',[(-15,8),(-9,15),(9,15),(15,8),(12,-6),(6,-14),(-6,-14),(-12,-6)],-4,6,gun,cut=.16)
    bar('Centre bore',0,-10,6,12,-1,3.3,slate)
    bar('Emitter',0,-14,3,4,2.4,.13,quartz)
    plate('Channel',[(-5,9),(0,16),(5,9),(4,-5),(0,-14),(-4,-5)],2,2.4,void)
    plate('Vein',[(0,13),(3,7),(2,-8),(0,-13),(-2,-8),(-3,7)],4.42,.16,ion)
    bar('Coil',0,1,1.6,17,4.62,.17,quartz)
    for d in [-1,1]:
        plate('Outrigger',[(10,9),(25,8),(26,5),(10,4)],-1,2,steel,d)
        plate('Brace',[(11,-5),(25,3),(25,0),(11,-8)],-1,2,slate,d)
        bar('Rail',d*24,-4,3.4,24,-2.2,4,gun)
        bar('Guide',d*24,-4,1.4,19,2,.15,rime)
        bar('Fang',d*24,-13,4,6,1.9,.3,quartz)
        plate('Pauldron',[(5,11),(11,16),(17,7),(13,-8),(7,-12)],1.8,3,steel,d,.16)
        plate('Crown',[(6,10),(11,15),(17,7),(14,2),(8,5)],4.82,.22,rime,d)
        plate('Recess',[(8,3),(14,1),(11,-7),(8,-9)],4.82,.2,slate,d)
        for j in range(3):
            bar('Fin',d*10,1-j*2.1,4,.92,5.13,.15,gun)
        bar('Trim',d*12,9,2,4,5.12,.14,ion)
    body=kit.root
    kit.root=kit.locator('GuardRoot')
    kit.root.parent=body
    plate('Sliding lock',[(.2,-13),(6,-8),(7,7),(.2,13)],5,2.6,rime,cut=.12)
    plate('Keyway',[(1,-9),(5,-6),(5,6),(1,9)],7.61,.2,slate)
    for i in [-1,0,1]:
        bar('Grip',3,i*3,3.6,1.2,7.86,.2,gun)
    kit.root=body


def mooring():
    """Hexagonal cable drum with recessed dark spindle, six interlocking pawls."""
    mark('MooringOrigin')
    mark('Socket')
    mark('ConduitTop',0,21)
    radial('Hex bed',6,[(15,-6),(18,-3),(18,1),(16,2)],slate)
    radial('Inner liner',6,[(13,1.9),(13,3),(11,4)],plum)
    radial('Well',6,[(9,3),(9,4.1)],void)
    radial('Bearing',6,[(7,4),(6,6)],violet,pi/6)
    radial('Spindle',6,[(4.8,6),(4.2,7)],void,pi/6)
    bar('Latch',0,0,2,6,7.1,.17,quartz)
    for i in range(6):
        a=i*pi/3
        fin('Clamp',[(-7,12),(-5,9),(4,9),(7,12),(6,15),(-6,15)],a,2,3,steel if i%2 else rime,.11)
        fin('Band',[(-5,11),(-3,10),(4,10),(5,13),(-4,13)],a,5,.12,gun)
        fin('Pulse',[(-3,11),(3,11),(3,12.3),(-3,12.3)],a,5.22,.15,ion)
        fin('Reel',[(-1.8,6),(1.8,6),(2.5,9),(-2.5,9)],a,4,1.8,slate,.16)
        fin('Link',[(-.55,6),(.55,6),(.55,9),(-.55,9)],a,5.85,.17,quartz)


if __name__ == '__main__':
    if '--export' not in sys.argv:
        build((skim,crook,shutter,mooring),BUDGET,SOURCE,spacing=65)
    export({**BUDGET, 'Guard':60}, MODEL)
