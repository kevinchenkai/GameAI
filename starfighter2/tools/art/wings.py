"""M1 fighters. Blender 4.5. -Y is forward, one unit equals one logical pixel."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from units import (ROOT, kit, build, export, plate, bar, gun, iron, void, steel,
                   porcelain, lilac, violet, plum, ion, glass)

SOURCE = ROOT / 'art/blender/wings-v1.blend'
MODEL = ROOT / 'src/assets/wings-v1.glb'
BUDGET = {'Manta':600, 'Pike':600, 'Bastion':600}
ice, orchid, sapphire = '909feb', 'ee8dda', '534399'


def manta():
    """Batwing stealth bomber. Three channels on a single throat."""
    kit.locator('MantaMuzzle',0,-12).parent=kit.root
    kit.shell('Reactor',[(-11,2,0,1.6),(-4,7,.6,3.5),(4,6,0,4),(11,1.4,0,1.2)],gun,sides=8)
    bar('Throat',0,-10,5,4,-1,2,iron)
    for i in (-1,0,1):
        bar('Bore',i*1.55,-10.4,1.1,3.2,1.1,.32,ion)
    for s in (-1,1):
        # Scalloped trailing edge, inboard ramjet, negative space behind the tip.
        plate('Crescent',[(1,-8),(8,-6),(16,-1),(23,10),(15,6),(11,7),(7,4),(2,7)],-1.9,3.1,sapphire,s,.12,.075)
        plate('Knife edge',[(3,-8),(11,-5),(18,1),(23,10),(16,4),(9,0),(4,-1)],1,1.6,porcelain,s,.13,.075)
        plate('Ray',[(9,-3),(15,0),(20,6),(15,3)],2.67,.2,violet,s,0,.075)
        plate('Tip',[(16,.5),(18,1.5),(23,10),(20,7)],2.68,.18,ice,s,0,.075)
        plate('Web',[(8,0),(16,4.6),(12,7),(8,5)],1.5,.8,steel,s,.2,.05)
        for j in range(3):
            x=9.2+1.62*j
            plate('Airbrake',[(x,1.4+j*.7),(x+.8,1.8+j*.7),(x+.5,5.2+j*.3),(x-.3,4.9+j*.3)],2.34,.27,gun,s,0,.05)
        kit.shell('Wing turbine',[(-4,1,1,.8),(1,3,1,3),(7,2,1,1.6)],iron,x=s*6,sides=6)
        kit.shell('Nozzle',[(6,2.3,1,1.6),(9,1.7,1,1.3)],void,x=s*6,sides=6)
        bar('Plasma strip',s*6,8.6,2.7,1,2.23,.18,ion)
        plate('Fairing',[(2,-5),(6,-3),(9,1),(7,6),(3,5)],2.2,2.3,ice,s,.22)
        plate('Induction',[(3,-3),(6,-1),(7,2),(4,1)],4.49,.24,plum,s)
        plate('Split',[(3.5,-2),(5,-1),(6,1),(4.5,.4)],4.75,.16,ion,s)
    plate('Spine',[(-3,-5),(0,-9),(3,-5),(2,4),(0,13),(-2,4)],2,2.6,lilac,cut=.24)
    plate('Mask',[(0,-8),(3,-3),(0,5),(-3,-3)],4.45,1.1,void,cut=.2)
    plate('Visor',[(0,-6.8),(2,-3),(0,1.6),(-2,-3)],5.55,.26,ion)


def pike():
    """Twin fork tips and a long fluted keel aligned with the committed dive."""
    kit.locator('PikeTip',0,-20).parent=kit.root
    kit.shell('Spindle',[(-20,.35,0,.25),(-9,2.5,0,2),(2,4.6,.1,4),(11,3,.2,2)],iron,sides=8)
    kit.shell('Collar',[(8,3.7,0,2.4),(12,2.8,0,2)],gun,sides=8)
    kit.shell('Impulse nozzle',[(11.5,2.4,0,1.6),(14,1.6,0,1.3)],ion,sides=6)
    for s in (-1,1):
        plate('Crossguard',[(1,-2),(5,-6),(12,-8),(10,1),(5,5),(1,4)],-1.8,3.6,plum,s,.2)
        plate('Hook',[(4,1),(7,-6),(12,-14),(11,-3),(8,3),(4,5)],.9,2.7,orchid,s,.18,.08)
        plate('Hook edge',[(6,-1),(8,-7),(12,-14),(10,-5),(8,-1)],3.59,.33,porcelain,s,0,.08)
        plate('Notch',[(6,1),(10,-4),(9,0),(7,2)],3.62,.24,glass,s,0,.08)
        plate('Fork tail',[(1,1),(6,2),(8,8),(6,20),(3,10)],-1,3.3,steel,s,.17,.15)
        plate('Rail',[(3,3),(6,4),(7,10),(6,18),(5,10)],2.28,1.1,porcelain,s,.25,.15)
        plate('Drive seam',[(4,5),(5.6,6),(6,14),(5,10)],3.43,.16,plum,s,0,.15)
        plate('Vein',[(4.5,5),(5.35,6),(5.9,12),(5.1,10)],3.61,.24,ion,s,0,.15)
        plate('Blade',[(0,-20),(3,-10),(4,1),(.9,-5)],.2,2.4,lilac,s,.18)
        for j in range(4):
            bar('Cooling slot',s*2.2,4+j*1.5,1.5,.72,3.88,.2,gun)
    plate('Keel',[(0,-16),(-2.8,-2),(-1.5,8),(1.5,8),(2.8,-2)],2,2.6,void,cut=.19)
    plate('Spur',[(0,-13),(-1.6,-2),(0,7),(1.6,-2)],4.62,.6,ion,cut=.26)
    for i in range(3):
        bar('Spine',0,8+i*1.25,3-i*.4,.64,3.08,.28,orchid)


def bastion():
    """Boxy twin artillery nacelles with a deep central channel."""
    plate('Truss',[(-22,-4),(-17,-9),(17,-9),(22,-4),(19,8),(-19,8)],-3,5,gun,cut=.12)
    kit.shell('Command pod',[(-9,4,1,1.5),(-3,8,2,4.4),(9,7,1,4),(13,4,1,2)],iron,sides=8)
    plate('Dorsal bunker',[(-7,-4),(-4,-8),(4,-8),(7,-4),(5,7),(-5,7)],3.9,3,steel,cut=.2)
    plate('Canopy',[(-5,-4),(0,-7),(5,-4),(4,1),(-4,1)],6.85,.96,void,cut=.19)
    bar('Sight line',0,-3,7,1.6,7.83,.2,ion)
    for j in range(3):
        bar('Reactor grille',0,2+j*1.5,7-j,.85,6.95,.19,gun)
    for s in (-1,1):
        kit.locator('BastionMuzzle'+('L' if s<0 else 'R'),14*s,-16).parent=kit.root
        plate('Siege engine',[(8,-12),(18,-12),(24,-5),(22,9),(18,15),(10,15),(7,9)],-4,8,iron,s,.18)
        bar('Barrel',s*14,-12,7,8,-2,4,void)
        bar('Lip',s*14,-14.7,7.6,1.8,2,.6,steel)
        bar('Slit',s*14,-14.8,4.7,1,2.65,.15,ion)
        plate('Mantlet',[(8,-11),(11,-13),(18,-13),(21,-7),(19,2),(8,2)],2.6,3.6,porcelain,s,.18)
        bar('Barrel recess',14*s,-6.1,5.4,9,6.2,.21,plum)
        bar('Loader',14*s,-6,2.2,8,6.44,.22,ion)
        plate('Outrigger',[(19,-8),(24,-5),(23,9),(19,12)],3.8,1.6,sapphire,s,.22)
        plate('Housing',[(9,1),(19,1),(19,12),(16,14),(9,13)],3,2.9,ice,s,.17)
        for j in range(4):
            bar('Louvre',s*14,4+j*1.94,6.8,1.1,5.93,.28,gun)
        for j in range(3):
            bar('Strake',s*21.5,-2+j*2.1,2.2,1,5.46,.19,lilac)
        kit.shell('Drive',[(12,4,1,2.6),(16,3.6,1,1.8)],void,x=s*14,sides=6)
        bar('Ions',s*14,15.3,5.8,1.3,3.23,.29,ion)


if '--export' not in sys.argv:
    build((manta,pike,bastion), BUDGET, SOURCE, spacing=54)
export(BUDGET,MODEL)
