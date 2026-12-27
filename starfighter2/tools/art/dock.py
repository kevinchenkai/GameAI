"""H2.6. Blender local +Y points up the screen. No luminous orange or white decals."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from units import ROOT, build, export, plate, bar, radial, gun, plum

ink,alloy,rib,rim,lit = '0e1729','34496a','526986','849cc2','86bcdd'
sides = (-1,1)

def hinge(x,y,z,r):
    for radius,base,color in [(r,z,ink),(.84*r,z+3,rib),(.63*r,z+5,alloy),(.27*r,z+7,lit)]:
        o=radial('Axle',10,[(radius,base),(.89*radius,base+3)],color)
        o.location.x=x
        o.location.y=y

def cradle():
    # Service gantry extends towards +X from the left wall.
    plate('Spine',[(-62,-148),(30,-135),(57,-60),(57,65),(16,147),(-61,150)],-39,52,alloy,cut=.07)
    bar('Trunk',-12,0,72,260,13,8,ink)
    for d in sides:
        bar('Deck',-9,d*86,60,66,21,8,rib)
        for i in range(6):
            bar('Baffle',-11,d*(61+i*9),49,4,29,2,alloy)
        bar('Power',26,d*91,3,54,25,2,lit)
        for i in range(3):
            bar('Deck edge',-46,d*(30+37*i),11,27,20,9,rim)
        plate('Arm',[(3,d*26),(20,d*55),(123,d*112),(137,d*87),(45,d*24)],1,18,rib,cut=.09)
        plate('Piston',[(40,d*42),(43,d*53),(118,d*99),(117,d*90)],19,.2,ink)
        plate('Finger',[(116,d*99),(139,d*103),(178,d*43),(161,d*34)],20,9,alloy,cut=.1)
        bar('Pad',164,d*43,25,11,29,3,rim)
        hinge(126,d*93,29,16)
        hinge(20,d*38,30,22)
    # Stencilled bay number 07.
    for x in (-26,-10):
        bar('Zero',x,0,4,30,27,.2,lit)
    for y in (-14,14):
        bar('Zero',-18,y,16,4,27,.2,lit)
    bar('Seven',8,14,16,4,27,.2,lit)
    plate('Seven',[(12,14),(17,14),(7,-15),(2,-15)],27,.2,lit)

def wreck():
    plate('Pressure hull',[(-96,-180),(9,-159),(29,-69),(66,-173),(98,-142),(92,181),(-78,178)],-28,54,alloy,cut=.07)
    for d in sides:
        for i in range(4):
            bar('Frame',d*57,134-i*74,71,69,27,6,ink)
            bar('Service',d*56,136-i*74,63,57,33,4,rib if (i+d)%3 else alloy)
            for j in range(i+1):
                bar('Grill',d*51,148-74*i-j*7,33,4,37,.2,ink)
        bar('Track',d*14,45,4,250,34,2,rim)
        for i in range(4):
            bar('Running light',d*83,118-i*70,2.5,22,37,.25,lit)
        bar('Spar',d*62,-240,9,175+d*55,6,10,rib)
        bar('Broken edge',d*55,-197,4,113-d*44,17,6,ink)
        for i in range(2 if d<0 else 1):
            y=-174-i*60
            plate('Web',[(54,y),(59,y-7),(-55,y-60),(-59,y-54)],8,7,alloy,d)
    hinge(0,52,38,46)
    for i in range(6):
        x=-140-(i%2)*103
        y=117-i*49
        if i==5: continue
        bar('Boom',x,y,119,5,-3,4,rib)
        bar('Cell',x,y,96,43,3,3,'233769')
        for j in range(4):
            bar('Grid',x+j*23-34,y,1,42,6,.2,rib)

def command():
    # Crown sits above the citadel. Leave the external power strut and muzzle clear.
    for d in sides:
        plate('Sensor fin',[(12,12),(31,19),(50,39),(46,16),(29,1),(12,-5)],13,5,'736697',d,.1)
        plate('Foil',[(24,12),(46,33),(41,17),(29,6)],18.2,.2,gun,d)
        plate('Rank',[(29,11),(45,30),(44,24),(32,9)],18.5,.2,'b5b4df',d)
        for i in range(3):
            bar('Vent',d*(18+4*i),6+i*2,2,7,19,.2,violet)
    plate('Command bridge',[(-16,12),(0,28),(16,12),(10,-2),(0,-10),(-10,-2)],16,7,plum,cut=.21)
    for i in range(3):
        y=14-i*6
        plate('Chevrons',[(-9,y),(0,y-4),(9,y),(9,y-3),(0,y-7),(-9,y-3)],23.1,.14,'caace9')

budgets=dict(Cradle=1850,Derelict=2000,Command=420)
if '--export' not in sys.argv:
    build((cradle,wreck,command),budgets,ROOT/'art/blender/dock-v1.blend',spacing=450)
export(budgets,ROOT/'src/assets/dock-v1.glb')
