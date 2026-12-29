"""Limestone paving, broken slate and the marks left on road, snow and wood."""
import sys
import os
from math import sin, cos, pi, tau
from random import Random

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save

rng = Random(863)
rand = rng.uniform


def seam(p, lower, upper, palette):
    for i in range(len(lower)):
        p.quad(palette[i % len(palette)], lower[i-1], lower[i], upper[i], upper[i-1])


def foundation():
    # Key blocks at the four compass points, smaller wedges fitted between them.
    rim = Part('site-stones').place((0,0,0),'Foundation')
    palette = [0xcbb390,0xb7a385,0xd1bb93,0xbfaa8d,0xc1aa82,0xd7c09a]
    for i in range(16):
        tint = palette[i % len(palette)]
        h = .187 if i%4 == 0 else rand(.146,.17)
        angle = i*pi/8
        step = pi/16-.005
        def at(u,v,y):
            r = .917+.286*v
            return (sin(angle+u*step)*r,y,cos(angle+u*step)*r)
        # Chamfered ends leave thin shadow seams between adjacent stones.
        cut = rand(.13,.25)
        plane = [(-1,cut),(-1,.85),(-.83,1),(.81,1),(1,.82),(1,.095),(.78,0),(-.91,0)]
        foot = [at(u,v,-.049) for u,v in plane]
        top = [at(u*.974,v,h-rand(.019,.046)) for u,v in plane]
        cap = [at(u*.87,v*.808+.1,h+rand(-.004,.003)) for u,v in plane]
        seam(rim,foot,top,[(tint,.74),(tint,.82),(tint,.95)])
        seam(rim,top,cap,[(tint,1.14),(tint,1.21)])
        rim.face(tint,*cap)
        if i%4==0:
            # One inlaid ochre lozenge on the four large stones.
            for x,z,y,c in [(.51,.28,.009,0x966437),(.31,.14,.012,0xf5c374)]:
                rim.quad(c,at(-x,.5,h+y),at(0,.5+z,h+y),at(x,.5,h+y),at(0,.5-z,h+y))
    floor = Part('site-earth').place((2.72,0,0),'Foundation')
    rim.place((2.72,.05,0),'Foundation')
    floor.profile(0x765034,(0,0,0),[(-.013,1.212,1.212),(.069,1.166,1.166),(.18,.95,.95)],24)
    floor.taper(0xae865a,(0,.184,0),.97,.882,.109,1,24)
    # Ring of fitted pavers around a survey stone in the Classic build site.
    # All inlays sit below the hero's feet and the base of a finished tower.
    for i in range(12):
        a = i*tau/12
        def point(r,offset,y):
            return (r*sin(a+offset),y,r*cos(a+offset))
        def tile(r,s,span,y):
            return [point(r,-span,y),point(s,-span,y),point(s,span,y),point(r,span,y)]
        lower = tile(.434,.856,.257,.238)
        upper = tile(.451,.842,.241,.248)
        seam(floor,lower,upper,[0x986842,0xe4c18b,0x966948,0xc79962])
        floor.face([0xc89d6a,0xd3ac77,0xc39c70,0xd2a374][i%4],*upper)
    # Reuse the diamond pattern of the four keystones, without another draw.
    for r,y,c in [(.414,.243,0x9b7049),(.347,.248,0xd5ad7f),(.227,.252,0x8c5c37),(.146,.255,0xeac88b)]:
        n = 12 if r>.3 else 4
        floor.face(c,*[(r*sin(tau*i/n),y,r*cos(tau*i/n)) for i in range(n)])
    base = Part('site-plinth').place((-2.72,0,0),'Foundation')
    base.profile(0x917456,(0,0,0),[(-.135,1.043,1.043),(.022,1,1),(.131,.973,.973)],24)


def cliff(name,kind,coords,variation):
    p = Part(name).place(((kind-2)*2.6,.29,-3.15),'Strata',scale=(1,1.98,1))
    # Negative local Y defines the skirt that can be sunk into the terrain.
    # Split the slab along a chipped seam, with tilted planes above the joint.
    face, joint, ledge, lip, crown = [],[],[],[],[]
    for i,(x,z) in enumerate(coords):
        slope = .98 + variation*x - .106*abs(z) + rand(-.06,.02)
        if name == 'chalk-shelf':
            slope = 1 - rand(0,.021)
        h = .39 + .119*x + .17*z + rand(-.061,.079)
        face.append((x,-1,z))
        joint.append((x*.97,h,z*.96))
        ledge.append((x*.81+.02,h+.043,z*.84))
        lip.append((x*.78+.068,slope-.056,z*.76))
        r = rand(.38,.57) if variation else .68
        crown.append((x*r+.071,slope,z*r))
    seam(p,face,joint,[0x868988,0xa0a6a6,0xb8b8b6,0x928a8d])
    seam(p,joint,ledge,[0xf4eadc,0xedece3,0xcdcbc8])
    seam(p,ledge,lip,[0xdbd6d5,0xbfc6cd,0xfffcf6,0xd6d4cc])
    seam(p,lip,crown,[0xfff8ea,0xe9e9df,0xfffcf6])
    for i in range(len(crown)):
        p.tri(0xfaf5e9,crown[i-1],crown[i],(.055,1,0))


def cobble(name,x,n,detailed=True):
    p = Part(name).place((x,.2,2),'Talus')
    base, shoulder = [], []
    for i in range(n):
        a = i*tau/n
        u,v = sin(a)*rand(.74,1.12),cos(a)*rand(.78,1.08)
        base.append((u,-.19,v))
        shoulder.append((u*.71+.064,rand(.39,.79),v*.64-.038))
    if detailed:
        seam(p,base,shoulder,[0xa0abaf,0xeaece8,0xc8cdcf,0xb1b5b4])
    for i in range(n):
        e = shoulder if detailed else base
        p.tri([0xfffaf3,0xe5e7db,0xd3cfc5][i%3],e[i-1],e[i],(.13,1,-.12))
    p.face(0x8e9397,*reversed(base))


def impact():
    soil = Part('impact-earth').place((-.9,0,4),'Aftermath')
    puddle = Part('impact-water').place((-.9,.015,4),'Aftermath')
    ring = [(sin(i*tau/21),cos(i*tau/21),rand(.83,1.19)) for i in range(21)]
    def bed(radius,y,rough=0):
        return [(u*k*radius,y+rand(-rough,rough),v*k*radius) for u,v,k in ring]
    inner, edge, lip, foot = bed(.165,.008),bed(.249,.052,.025),bed(.31,.039,.025),bed(.476,-.014)
    for i in range(len(inner)):
        # Reverse the annular strip so its visible surface faces up.
        soil.tri(0x382119,inner[i-1],inner[i],(0,.001,0))
        if i%3:
            u,_,v=foot[i]
            soil.oval(0x976138,(u,.008,v),(.064,.037,.039),(0,i,0),5,2)
    seam(soil,edge,inner,[0x523021,0x644029,0x815439])
    seam(soil,lip,edge,[0xb67447,0x815336])
    seam(soil,foot,lip,[0x865232,0xbb8850,0xb5834e])
    water = bed(.173,0)
    for i in range(len(water)):
        puddle.tri(0x658495,water[i-1],water[i],(0,0,0))
    seam(puddle,bed(.216,0),water,[0x8fb1be,0x465f76,0x698795,0x597c96])
    cut=Part('impact-split').place((.91,0,4),'Aftermath')
    for j in range(7):
        a=(j-3)*.035
        r=rand(.24,.42)-.01*(j-3)**2
        x=rand(-.1,.1)
        cut.tri(0x38241c,(x-r,.009,a),(x+r,.009,a),(x,.011,a-.022))
        cut.tri(0x613720,(x-r,.009,a),(x,.029,a+.016),(x+r,.009,a))
        cut.tri(0xc58b57,(x-r,.009,a),(x,.009,a+.026),(x,.029,a+.016))
    chalk=Part('impact-snow').place((0,.1,4),'Aftermath',(-pi/2,0,0))
    prev=None
    for r,h,c in [(.119,0,0),(.16,.71,0xbccee0),(.209,1,0xf9fcff),(.24,.67,0xd5e6f4),(.248,0,0xb8cdde)]:
        row=[]
        for i in range(26):
            a=i*tau/26
            drift=.5+.5*cos(a+2.06)
            radius=r-.038*drift*(.25-r)/.137+rand(-.005,.005)
            row.append((radius*cos(a),radius*sin(a),h*(.019+.061*drift+rand(-.005,.006))))
        if prev:
            seam(chalk,row,prev,[c])
        prev=row


foundation()
cliff('slate-blade',0,[(-.86,-.56),(-1,.47),(-.46,.86),(.26,1),(.7,.78),(.95,-.41),(.42,-.92),(-.45,-1)],.17)
cliff('slate-tooth',1,[(-.74,-.71),(-.96,.41),(-.57,.79),(.21,.98),(.89,.41),(.96,-.41),(.27,-1)],-.21)
cliff('chalk-shelf',2,[(-.98,-.6),(-1,.57),(-.68,.92),(.42,1),(.94,.65),(.99,-.66),(.3,-.93),(-.53,-1)],0)
cliff('slate-falls',3,[(-.88,-.73),(-1,.31),(-.72,.82),(-.19,.99),(.58,.88),(.86,.43),(.91,-.6),(.27,-.94)],.023)
cobble('shale-river',-3.5,7)
cobble('shale-bank',-1.13,6)
cobble('shale-grit',1.22,5,False)
cobble('impact-spall',3.58,5)
impact()
save(__file__)
