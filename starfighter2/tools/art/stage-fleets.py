"""H2.6 editable fleet libraries. Use --classic for H2.3 geometry. Front is -Y. Each unit is one logical pixel.
Run with -- ice or -- corona, append --export to bake an edited Blender source.
"""
from math import sin, cos, pi
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from units import ROOT, kit, build, export, plate, bar, radial, fin, void, gun, plum, ion, violet
from ice import skim, crook, shutter, mooring, mark, rime, steel, slate, indigo, quartz

pearl, mauve, wine, mirror, night = 'e1caec', 'a781c6', '673c7d', 'a1a6ef', '201930'
sides = (-1, 1)
refine = '--classic' not in sys.argv


def attach(name, body):
    kit.root = kit.locator(name+'Root')
    kit.root.parent = body


def socket():
    mark('CoreAxis')
    radial('Black ceramic', 4, [(14,-3),(17,0),(14,3)], gun)
    radial('Light well', 4, [(12,3),(10,5)], ion)
    radial('Lens', 4, [(8,5),(3,8)], quartz)
    for i in range(4):
        fin('Restraint',[(-8,8),(-3,13),(3,13),(8,8),(0,18)],i*pi/2,2,3,steel,.12)


def breaker():
    """Split prow, recessed central magazine, five triple-launch cassettes."""
    mark('BreakerAxis')
    mark('KeelSocket',0,-52)
    plate('Keel',[(-48,21),(-26,45),(26,45),(48,21),(32,-12),(0,-27),(-32,-12)],-9,17,gun,cut=.18)
    for d in sides:
        plate('Truss',[(23,18),(129,19),(193,6),(195,-15),(42,-22)],-6,8,indigo,d,.09)
        plate('Beam',[(51,17),(123,17),(191,5),(172,0),(46,5)],2,3,steel,d,.08)
        plate('Rail',[(63,10),(115,11),(180,4),(149,5),(64,8)],5,.13,rime,d)
        for i in range(7):
            x = 67+i*17
            plate('Lattice',[(x,-13),(x+9,3),(x+14,3),(x+6,-13)],2,2,slate,d)
        bar('Line',d*114,-6,112,2,4.5,.2,ion)
        plate('Pauldron',[(14,32),(45,51),(79,27),(70,6),(47,-4),(24,4)],3,10,slate,d,.12)
        plate('Ice plough',[(7,31),(31,37),(57,12),(47,-30),(26,-64),(19,-46),(24,-16)],6,10,rime,d,.12)
        plate('Vane',[(21,27),(31,30),(46,12),(36,-27),(26,-50),(29,-12)],16,1.8,slate,d,.08)
        plate('Fault',[(27,23),(40,12),(31,-29),(34,9)],17.9,.2,ion,d)
        plate('Skid',[(44,-20),(59,5),(56,-23),(34,-55)],4,6,indigo,d,.1)
        for i in range(4):
            bar('Heat sink',d*(46+i*4),28-i*2.2,2.3,9,13.1,.23,gun)
        for i in range(3):
            x = 11+i*7
            bar('Engine',d*x,40,5.6,17,4,6,slate)
            bar('Throat',d*x,47,4,2.2,10,.2,quartz)
            bar('Stripe',d*x,39,2,10,10,.2,void)
        if refine:
            # Laminated glacier armour over the five intact launch banks.
            for index in range(4):
                x=58+index*30
                y=16-max(0,x-97)*.10
                plate('Lamella',[(x,y-1),(x+27,y-3),(x+20,-3),(x-5,0)],6,3.8,
                      steel if index%2 else slate,d,.13)
                plate('Frost',[(x,y-1),(x+25,y-3),(x+16,y-6),(x+5,y-4)],9.82,.12,'9cc3e5',d)
                for j in range(3):
                    bar('Louvre',d*(x+4+j*4),y-9,2,5,9.8,.1,gun)
            plate('Breakwater',[(5,33),(21,45),(24,27),(17,0),(12,-13),(5,6)],17,4,gun,d,.15)
            plate('Step',[(9,27),(17,32),(14,6),(10,3)],21,.15,steel,d)
            for i in range(5):
                y=15-i*9
                x=43-i*2
                plate('Ice seam',[(x,y),(x+5,y+2),(x+2,y-5),(x-6,y-8)],18,.12,'81a3d4',d)
            plate('Knife edge',[(20,39),(45,28),(56,14),(37,20)],16.1,.14,'9acedf',d)
    for i,x in enumerate([-168,-84,0,84,168]):
        # Clear the socket at y=+52. The ports end exactly at +30.
        bar('Magazine',x,-16,57,15,2,5,gun)
        for j,dx in enumerate([-24,0,24]):
            p=x+dx
            mark('Bore%d%d'%(i,j),p,-30)
            z = 17 if abs(p)==24 else 8
            bar('Breech',p,-17,10,19,z-4,5,slate)
            bar('Tube',p,-23,7,14,z+1,2,steel)
            bar('Vent',p,-21,3,10,z+3,.16,gun)
            bar('Bore',p,-29,6,2,z+3,.16,quartz)
        for d in sides:
            bar('Latch',x+d*12,-16,11,9,7,2,indigo)
            for q in range(2):
                bar('Rib',x+d*12,-14-4*q,8,1,9,.17,steel)
    kit.shell('Cabin',[(-15,2,9,2),(6,13,10,10),(32,9,10,7),(40,4,8,3)],indigo,sides=8)
    plate('Bridge',[(0,-8),(-9,14),(0,28),(9,14)],18,5,gun,cut=.25)
    plate('Crystal',[(0,-4),(-5,14),(0,10),(5,14)],23.1,.16,quartz)


def glider():
    mark('GliderAxis')
    kit.shell('Spine',[(-17,.4,0,.5),(-4,5,0,4),(9,3,0,2),(17,.3,0,.3)],plum,sides=6)
    for d in sides:
        plate('Sail',[(0,-15),(20,3),(10,8),(0,16)],-2,4,mauve,d,.12)
        plate('Mirror',[(1,-12),(18,3),(8,5),(1,12)],2,.25,mirror,d)
        plate('Reflection',[(1,-12),(18,3),(7,1)],2.3,.15,pearl,d)
        plate('Kite',[(2,-6),(14,3),(7,2),(2,5)],2.5,.14,plum,d)
        plate('Bevel',[(1,-9),(12,1),(5,-2)],2.7,.14,ion,d)
        plate('Trailing edge',[(3,12),(17,4),(10,10)],-1,2,wine,d)
    radial('Bearing',4,[(4,3),(2,5)],quartz)


def scribe():
    mark('ScribeAxis')
    mark('ScribeBore',0,-16)
    kit.shell('Needle',[(-16,1,0,1),(-7,4,0,3),(4,5,0,4),(11,2,0,2)],mauve,sides=8)
    for d in sides:
        plate('Tuning fork',[(1,-10),(8,-3),(14,18),(7,13),(2,4)],-2,5,pearl,d,.13)
        plate('Fork inlay',[(4,-5),(8,0),(12,14),(8,8)],3,.18,wine,d)
        plate('Trace',[(6,-1),(8,2),(11,12)],3.2,.18,ion,d)
        plate('Spur',[(7,-4),(14,4),(15,10),(9,5)],-1.5,2.5,mirror,d,.15)
    plate('Spindle',[(0,-14),(4,0),(0,9),(-4,0)],3.7,2,night,cut=.12)
    bar('Waveguide',0,-6,1.6,19,5.8,.15,ion)
    bar('Tip',0,-15,3,2,6,.17,quartz)


def chord():
    mark('ChordAxis')
    plate('Bridge',[(-33,13),(-14,17),(14,17),(33,13),(20,3),(0,-3),(-20,3)],-4,6,wine,cut=.14)
    for d in sides:
        mark('ChordBore'+('L' if d<0 else 'R'),d*36,-16)
        plate('Lyre',[(4,6),(21,9),(36,18),(40,1),(36,-16),(30,2),(12,1)],1,4,pearl,d,.09)
        plate('Recess',[(10,6),(23,7),(35,14),(31,7),(21,4)],5,.16,plum,d)
        plate('Edge',[(26,7),(34,12),(35,9)],5.2,.2,ion,d)
        bar('Tube',d*36,-5,5,22,5,2,gun)
        bar('Wire',d*36,-5,2,20,7,.15,ion)
        bar('Tip',d*36,-15,4,2,7.2,.15,quartz)
        plate('Shield',[(3,-9),(17,1),(20,15),(5,12)],2,4,mirror,d,.12)
        for i in range(3):
            bar('Vent',d*(10+2.7*i),4+i,1.5,6,6.1,.18,wine)
    radial('Gyro',8,[(11,-1),(10,6),(7,8)],gun)
    radial('Cell',4,[(7,8),(3,10)],violet)
    bar('String',0,0,2,10,10,.2,quartz)


def seal():
    plate('Sliding armour',[(.25,-10),(6,-6),(8,6),(3,10),(.25,8)],10,3,pearl,cut=.15)
    plate('Facet',[(1,-7),(5,-4),(6,5),(1,7)],13,.2,mauve)
    for y in [-3,0,3]:
        bar('Slot',3,y,3,1.3,13.21,.15,night)


def relay():
    mark('RelayAxis')
    mark('FlakVent')
    radial('Triangular cradle',3,[(20,-6),(23,-2),(20,1)],slate,pi/2)
    radial('Bearing',9,[(12,1),(11,3),(10,4)],plum)
    radial('Bore',6,[(8,4),(7,5)],void)
    radial('Triplet',3,[(6,5),(3,6)],quartz,pi/2)


def petal():
    plate('Mirror block',[(-6,5),(6,5),(7,16),(-7,16)],3,4,mauve,cut=.13)
    bar('Mirror',0,10,9,8,7,.18,gun)
    plate('Glass',[(-4,7),(4,7),(4,13),(-4,9)],7.2,.16,mirror)
    bar('Status',0,14.5,8,1,7.2,.19,ion)


def eclipse():
    """Dark occulting disk, segmented crescent and two isolated power buses."""
    mark('EclipseAxis')
    radial('Limb',32,[(45,-9),(47,-5),(45,3),(42,5)],wine)
    radial('Rim',32,[(40,4),(39,7)],mirror)
    radial('Event horizon',32,[(37,7),(35,9),(29,12)],night)
    radial('Disc',32,[(28,12),(21,14)],void)
    for i in range(24):
        fin('Index',[(-1,37),(1,37),(1,43),(-1,43)],i*pi/12,7,.2,pearl if i%3==0 else slate)
    if refine:
        # A dark central occulting disc surrounded by separated turbine blades.
        radial('Umbra',32,[(24,14),(21,16),(18,16.6)],'322044')
        radial('Occluder',32,[(18,16.65),(15,18)],'100d21')
        for i in range(16):
            a=2*pi*i/16
            fin('Iris blade',[(-5,21),(-2,33),(8,32),(1,21)],a,14,1.5,
                mauve if i%4==0 else '69528f',.11)
            fin('Inner reflector',[(-4,21),(-1,25),(2,21)],a,15.7,.13,mirror)
    body = kit.root
    for d in sides:
        side = 'L' if d < 0 else 'R'
        mark('EclipseBore'+side,d*92,-30)
        mark('Conduit'+side,d*92,-42)
        attach('Wing'+side,body)
        plate('Sweep',[(18,37),(60,33),(98,19),(127,-8),(145,-49),(149,-79),
                       (129,-44),(99,-11),(61,0),(20,0)],-5,10,plum,d,.09)
        # Three overlapping ceramic vanes curve forward outboard of the two cores.
        for i,points in enumerate([
            [(22,35),(48,44),(89,33),(62,22),(27,16)],
            [(52,25),(86,32),(125,1),(138,-28),(101,1),(64,8)],
            [(91,13),(122,2),(146,-36),(153,-83),(138,-55),(116,-19),(87,-5)]
        ]):
            plate('Scute',points,4+i*2,5,mirror if i==1 else mauve,d,.12)
        plate('Rim',[(18,35),(48,44),(87,33),(51,38)],10,.18,pearl,d)
        plate('Rim',[(87,31),(125,1),(136,-23),(119,2)],11.3,.18,pearl,d)
        plate('Rim',[(122,2),(146,-36),(153,-83),(141,-36)],13,.2,pearl,d)
        plate('Fillet',[(100,8),(118,1),(141,-38),(115,-10)],13.1,.2,wine,d)
        plate('Inset',[(105,6),(117,-1),(133,-27),(113,-5)],13.4,.2,night,d)
        plate('Arm',[(27,0),(63,-2),(94,-11),(104,-23),(94,-29),(59,-15),(33,-12)],-2,7,slate,d,.1)
        for i in range(6):
            x=48+i*4
            bar('Radiator',d*x,29-i*1.12,2,10,11.4,.2,wine)
        if refine:
            plate('Mirror channel',[(67,24),(88,26),(119,4),(101,7),(75,14)],13,1.4,night,d,.12)
            for i in range(4):
                x=74+i*7
                y=22-i*2.5
                plate('Optic',[(x,y),(x+6,y-1),(x+9,y-6),(x+2,y-4)],14.5,.2,
                      mirror if i%2 else plum,d)
            plate('Outer bevel',[(111,2),(131,-12),(145,-51),(138,-43)],14,.16,plum,d)
            for j in range(4):
                bar('Conductors',d*(55+j*6),-6-j*1.3,3,10,7,.2,mirror)
        bar('Emitter',92*d,-20,13,20,6,5,gun)
        for dx in [-5,5]:
            bar('Jaw',92*d+dx,-20,3,15,11,2,mirror)
        kit.root=body
        attach('Power'+side,body)
        plate('Light rail',[(33,5),(63,1),(95,-12),(94,-16),(61,-3),(33,1)],14,.2,ion,d)
        plate('Filament',[(42,3),(62,0),(87,-10),(62,-2)],14.2,.15,quartz,d)
        bar('Driver',d*92,-20,4,18,14,.2,ion)
        bar('Mouth',d*92,-29,8,2,14.3,.15,quartz)
        kit.root=body


if __name__ == '__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    if args[0]=='ice':
        name='ice-v3' if refine else 'ice-v2'
        models=(skim,crook,shutter,mooring,socket,breaker)
        budgets=dict(Skim=600,Crook=600,Shutter=480,Mooring=800,SocketBody=360,Breaker=5400)
        extra=dict(Guard=60)
    elif args[0]=='corona':
        name='corona-v2' if refine else 'corona-v1'
        models=(glider,scribe,chord,seal,relay,petal,socket,eclipse)
        budgets=dict(Glider=600,Scribe=480,Chord=480,Seal=60,Relay=500,Petal=100,SocketBody=360,Eclipse=2100)
        extra=dict(WingL=1400,WingR=1400,PowerL=150,PowerR=150)
    else:
        raise ValueError('Expected -- ice or -- corona')
    source=ROOT/('art/blender/'+name+'.blend')
    if '--export' not in args:
        build(models,budgets,source,spacing=235)
    export({**budgets,**extra},ROOT/('src/assets/'+name+'.glb'))
