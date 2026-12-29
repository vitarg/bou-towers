"""Mountain courtyard. Run with Blender in background mode, see workshop.py."""
import os
import sys
from math import cos, sin, pi, tau
from random import Random

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save


rng = Random(859)
stone = [0xB49A7C, 0xD5B997, 0xDDC9A6, 0xC5AC8A, 0xB5987F, 0xCDB99D]
ash = 0x83705C
lime = 0xE2CBA5
bark = 0x4C3023
oak = 0x845031
cut = 0xBD8149
wheat = 0xFFD188
lake = 0x146569
ink = 0x173B43
brick = 0xA33725
iron = 0x343338
gold = 0xDD9E4A
pitch = 0x281C19


pieces = {}


def part(name):
    p = Part('aul-' + name)
    pieces[name] = p
    return p


def prism(p, colour, base, top, bottom=True):
    """Horizontal polygons in counterclockwise order, seen from above."""
    p.face(colour, *top)
    if bottom:
        p.face((colour, .67), *base[::-1])
    for i, point in enumerate(top):
        p.quad((colour, rng.uniform(.87, 1.03)), base[i-1], base[i], point, top[i-1])


def slab(p, colour, at, size, inset=.015, bottom=True):
    x, y, z = at
    a, h, b = [v / 2 for v in size]
    def row(y, d):
        return [(x+u*(a-d), y, z+v*(b-d)) for u, v in [(-1, 1), (1, 1), (1, -1), (-1, -1)]]
    prism(p, colour, row(y-h, 0), row(y+h, inset), bottom)


def diamond(p, colour, x, y, z, w, h):
    p.quad(colour, (x-w,y,z), (x,y-h,z), (x+w,y,z), (x,y+h,z))


def house():
    # One hollow shell. The broken roof exposes the timber loft, so there
    # must be no triangles across the top opening.
    p = part('masonry')
    p.box(0x44332A, (0,.58,0), (1.51,1.1,1.51))
    slab(p, ash, (0,.094,0), (1.66,.188,1.66), .029)
    for sign in (-1, 1):
        p.box(ash, (0,.993,sign*.746), (1.573,1.76,.083))
        p.box(ash, (sign*.746,.993,0), (.083,1.76,1.48))
        for side in (True, False):
            def at(u, y, d):
                return (sign*d,y,-sign*u) if side else (sign*u,y,sign*d)
            for i in range(9):
                y = .18+i*.188
                u = -.8
                while u < .8:
                    v = u + (.177 if u == -.8 and i%2 else rng.uniform(.285,.52))
                    v = .8 if v > .635 else v
                    a, b = u+.004, v-.004
                    c = rng.choice(stone)
                    d = rng.uniform(.793,.803)
                    h = rng.uniform(.145,.16)
                    bevel = rng.uniform(.013,.032)
                    l, r = at(a,y+.004,d), at(b,y+.008,d)
                    m, n = at(b,y+h,d), at(a+bevel,y+.164,d)
                    v1, v2 = at(a+.007,y+.18,.785), at(b-.004,y+.18,.785)
                    p.quad(c,l,r,m,n)
                    p.quad((c,1.23),n,m,v2,v1)
                    p.quad((c,.73),r,at(b,y,.783),v2,m)
                    p.tri((c,.85),l,n,v1)
                    u = v
        # Contrasting rustic quoins wrap around the corners.
        for t in (-1,1):
            for i in range(6):
                a, b = (.25,.16) if i%2 else (.16,.25)
                slab(p, rng.choice([lime,0xC4AD90,0xD7BE97]),
                     (sign*(.828-a/2),.309+i*.282,t*(.828-b/2)), (a,.265,b))

    p = part('portal')
    p.box(pitch,(0,.37,.017),(.412,.74,.042))
    for s in (-1,1):
        p.box(bark,(s*.208,.369,.052),(.065,.728,.106))
        p.box(cut,(s*.207,.39,.11),(.025,.565,.011))
        slab(p, stone[1],(s*.219,.079,.06),(.126,.157,.165))
        slab(p, lime,(s*.209,.704,.058),(.117,.067,.137),-.015)
    p.box(oak,(0,.74,.07),(.545,.089,.111))
    p.box(gold,(0,.746,.127),(.533,.019,.004))
    slab(p, stone[3],(0,.808,.038),(.64,.082,.177),.03)
    diamond(p,bark,0,.756,.132,.075,.061)
    diamond(p,wheat,0,.756,.134,.04,.031)

    p = part('door')
    for i in range(5):
        x = .033 + i*.066
        p.box(rng.choice([0x784027,oak,0x945437]),(x,.341,0),(.064,.682,.044))
        p.tri(cut, (x-.028,.02,.023),(x-.019,.11,.023),(x-.028,.54,.023))
    for y in (.122,.561):
        p.box(iron,(.115,y,.029),(.257,.041,.016))
        diamond(p,iron,.241,y,.038,.043,.044)
        p.link(iron,(0,y-.041,.022),(0,y+.041,.022),.021,n=6)
        for x in (.035,.143,.241):
            diamond(p,gold,x,y,.041,.012,.013)
    diamond(p,iron,.255,.34,.026,.057,.074)
    p.link(gold,(.255,.359,.022),(.255,.359,.062),.016,n=6)
    for s in (-1,1):
        p.link(gold,(.255,.363,.061),(.255+s*.026,.33,.06),.007,n=4)
        p.link(gold,(.255+s*.026,.33,.06),(.255,.301,.055),.007,n=4)

    p = part('window')
    p.box(0x241C1A,(0,0,.009),(.3,.319,.035))
    p.box(oak,(0,0,.046),(.025,.315,.029))
    p.box(oak,(0,.073,.047),(.304,.022,.035))
    slab(p,stone[4],(0,-.179,.036),(.384,.057,.172),-.013)
    slab(p,lime,(0,.178,.033),(.411,.061,.132))
    for s in (-1,1):
        p.box(bark,(s*.149,0,.031),(.027,.303,.054))
    for j in range(5):
        a = j*pi/5
        b = a+pi/5-.019
        def fan(t,r):
            return (cos(t)*r,.199+sin(t)*r*.45,.072)
        p.quad(lime if j==2 else stone[j],fan(a,.11),fan(a,.203),fan(b,.203),fan(b,.11))

    p = part('pane')
    p.quad(0xFFFFFF,(-.5,-.5,0),(.5,-.5,0),(.5,.5,0),(-.5,.5,0))

    # The origin sits on the hinge. Keep both sides decorated when closed.
    p = part('shutter')
    for i in range(3):
        p.box([lake,0x267677,0x235C61][i],((i+.5)/3,0,0),(.322,1,.022))
    for s in (-1,1):
        for y in (-.371,.371):
            p.box(ink,(.5,y,s*.015),(.977,.084,.013))
            if s > 0:
                for x in (.116,.882):
                    diamond(p,gold,x,y,s*.024,.061,.028)
        p.box(0x6B9E91,(.5,0,s*.012),(.38,.178,.006),(0,0,.51))


def gallery():
    p = part('gallery')
    p.box(bark,(0,.98,.171),(1.708,.091,.431))
    for i in range(-1,2):
        x=i*.719
        p.box(oak,(x,.535,.33),(.072,.963,.078),bevel=.009)
        slab(p,ash,(x,.091,.33),(.132,.178,.134))
        p.link(bark,(x,.715,.052),(x,.966,.337),.048,.065,n=6)
    for i in range(-5,6):
        x=i*.145
        p.box(cut,(x,1.016,.201),(.137,.041,.436))
        if i%5:
            p.profile(oak,(x,1.029,.365),[(0,.02,.022),(.09,.019,.018),
                (.149,.045,.028),(.206,.017,.018),(.268,.025,.023)],n=4)
    p.box(oak,(0,1.303,.363),(1.658,.069,.083))
    p.box(cut,(0,1.339,.364),(1.697,.019,.098))
    for i in range(-1,2):
        x=i*.723
        p.box(bark,(x,1.332,.332),(.064,.64,.071))
        for y in (1.049,1.356,1.581):
            slab(p,cut,(x,y,.336),(.105,.066,.097),.011)
        for s in (-1,1):
            if abs(i+s)<2:
                p.link(oak,(x,1.46,.332),(x+s*.2,1.65,.332),.034,.055,n=4)

    p = part('eaves')
    p.box(bark,(0,-.011,.133),(1.754,.095,.104))
    for i in range(-6,7):
        x=i*.133
        d=rng.uniform(.51,.539)
        p.box(rng.choice([oak,0x9B5E34,0xA56B42]),(x,.067,0),(.132,.056,d),(.205,0,0))
        # Pendants cut into the valance, with a bright edge and punched studs.
        p.tri(cut,(x-.065,-.028,.187),(x,-.121,.187),(x+.065,-.028,.187))
        diamond(p,bark,x,-.049,.191,.031,.034)
        diamond(p,gold,x,-.048,.193,.014,.017)
    p.box(cut,(0,.015,.248),(1.768,.04,.057))

    p = part('porch')
    for s in (-1,1):
        x=s*.32
        p.box(oak,(x,.41,.42),(.059,.82,.057),bevel=.008)
        slab(p,ash,(x,.071,.42),(.11,.142,.118))
        p.link(bark,(x,.57,.42),(x,.828,.137),.026,.041,n=5)
        p.box(cut,(x,.764,.423),(.095,.071,.102))
        p.box(bark,(x,.815,.223),(.072,.059,.461))


def roof():
    p = part('deck')
    # A half-roof, with the break line at x=0. One end remains open.
    p.box(bark,(.537,-.026,0),(1.074,.095,1.809))
    for i in range(5):
        x=.109+i*.205
        p.link(oak,(x,-.076,-.93),(x,-.076,.959),.061,.063,n=7)
        p.link(cut,(x,-.076,.957),(x,-.076,.968),.051,n=7)
    slab(p,0x98603D,(.535,.058,0),(1.07,.103,1.768),.018)
    slab(p,0xCFAC76,(.522,.117,0),(1.045,.044,1.743),.012)
    for s in (-1,1):
        for j in range(4):
            slab(p,rng.choice(stone),(.133+j*.268,.161,s*.842),(.265,.103,.119))
    for j in range(-2,3):
        slab(p,rng.choice(stone),(1.026,.166,j*.31),(.113,.11,.305))
    p = part('flue')
    slab(p,ash,(0,.198,0),(.348,.14,.351),.035)
    for i in range(4):
        slab(p,stone[i],(0,.304+.083*i,0),(.244,.081,.235),.008)
    p.box(bark,(0,.575,0),(.275,.037,.273))
    for i in (-1,1):
        p.box(lime,(i*.116,.61,0),(.061,.064,.276))
        p.box(lime,(0,.61,i*.108),(.17,.064,.065))
    p.box(0x1B1616,(0,.603,0),(.18,.02,.17))
    p = part('break')
    for i in range(8):
        z=(i-3.5)*.198
        x=rng.uniform(.113,.274)
        p.link(0x51321F,(-.112,.01,z),(x,-.064-x*.39,z+.041),.073,.022,n=5)
        p.link(cut,(-.026,.031,z-.012),(x-.062,-.095,z-.051),.029,.002,n=4)
        p.oval(rng.choice([ash,bark,stone[4]]),(.002,.106,z),(.124,.086,.092),
               (0,.43*i,.127*i),n=5,rings=3)


def textiles():
    for name, base, trim in [('madder',brick,ink), ('indigo',ink,brick)]:
        p = part(name)
        p.box(base,(0,0,0),(.548,.563,.018))
        def line(x,y,w,h,c):
            p.quad(c,(x-w,y-h,.011),(x+w,y-h,.011),(x+w,y+h,.011),(x-w,y+h,.011))
        for s in (-1,1):
            line(s*.241,0,.011,.281,wheat)
            line(s*.218,0,.009,.281,trim)
            for i,c in enumerate([wheat,trim,gold]):
                line(0,s*(.259-i*.024),.227,.01,c)
            for i in range(-2,3):
                diamond(p,wheat,s*.184,i*.083,.013,.021,.027)
        for i,c in enumerate([wheat,trim,gold,base,wheat]):
            diamond(p,c,0,0,.012+.001*i,.163-.031*i,.19-.037*i)
        for i in range(14):
            x=(i-6.5)*.038
            p.tri(wheat,(x-.014,-.28,0),(x,-rng.uniform(.307,.33),.009),(x+.014,-.28,0))

    # The lower runner clears the projecting roof beams, then turns back
    # over the parapet under a weighted wooden batten.
    p = part('rug-rail')
    p.box(brick,(0,0,-.093),(.461,.019,.202))
    p.link(bark,(-.252,.019,-.041),(.252,.019,-.041),.026,n=6)
    for s in (-1,1):
        p.link(gold,(s*.253,.019,-.041),(s*.276,.019,-.041),.031,n=6)
        p.box(wheat,(s*.202,.011,-.094),(.019,.005,.195))

    p = part('clothesline')
    for s in (-1,1):
        x=s*.777
        p.link(oak,(x,0,0),(x,1.134,0),.032,.024,n=6)
        p.link(cut,(x,1.043,0),(x,1.091,0),.035,n=6)
        slab(p,ash,(x,.051,0),(.135,.102,.127),.024)
    p.link(0xBE9363,(-.79,1.069,0),(.79,1.069,0),.01,n=5)
    for i in range(4):
        for s in (-1,1):
            p.box(cut,(-.54+.36*i+s*.115,1.069,.013),(.017,.051,.023),(.1,0,s*.14))

    # Creases are modelled on both sides. The engine bends the horizontal
    # rows about the top edge, with a different wind phase for each cloth.
    p = part('linen')
    cuts=[0,-.041,-.108,-.188,-.275,-.336,-.355,-.375,-.398]
    for side in (-1,1):
        def pleat(x, y):
            return ((x-3)*(.046-.003*y),y,side*.002+sin(x*2.6)*(.004-y*.028))
        for j,y in enumerate(cuts[1:]):
            for i in range(6):
                a,b,c,d=pleat(i,y),pleat(i+1,y),pleat(i+1,cuts[j]),pleat(i,cuts[j])
                p.quad(0x9E8C79 if j in (0,5,7) else 0xFFFFFF,*( (a,b,c,d) if side>0 else (d,c,b,a) ))


def stores():
    # The origin sits between the porter's hands. The two woven bands follow
    # the bulge of the grain so the sacks stay distinct even under the awning.
    for name, linen, stripe in [('teal',0xE5CC8D,lake), ('red',0xF3E7CB,brick)]:
        p = part('sack-'+name)
        p.profile(linen,(0,0,0),[
            (-.142,.073,.066),(-.108,.097,.088),(-.052,.099,.09),
            (.012,.079,.072),(.04,.075,.068),(.087,.046,.042,.002),
            (.096,.029,.026),(.135,.049,.043,.004,-.007),(.126,.015,.014),
        ],n=12)
        for y in (-.088,-.061):
            def band(i,h):
                a=i*tau/12
                r=.101-max(0,h+.052)*.32
                return (r*sin(a),h,r*.91*cos(a))
            for i in range(12):
                p.quad(stripe,band(i,y),band(i+1,y),band(i+1,y+.014),band(i,y+.014))
        p.taper(bark,(0,.098,0),.037,.035,.017,.93)
        p.link(oak,(0,.098,.032),(.027,.071,.053),.007,.005,n=5)

    p = part('woodpile')
    for row in range(3):
        for i in range(4-row):
            y=.067+.115*row
            z=(i+.5*row-1.5)*.134
            length=rng.uniform(.26,.325)
            p.link(rng.choice([bark,oak,0x68432D]),(-length,y,z),(length,y,z),.07,.066,n=6)
            for s in (-1,1):
                p.face(cut,*[(s*(length+.003), y+.055*cos(i*tau/6), z+s*.055*sin(i*tau/6))
                             for i in range(6)])
    for s in (-1,1):
        x=s*.152
        for t in (-1,1):
            p.link(0xC6A16E,(x,0,t*.284),(x,.366,t*.124),.012,n=4)
        p.link(0xC6A16E,(x,.366,-.124),(x,.366,.124),.012,n=4)

    p = part('basket')
    p.profile(oak,(0,0,0),[(0,.152,.152),(.101,.239,.239),(.106,.214,.214),(.055,.175,.175)],n=12)
    for i in (0,1,2):
        r=.181+i*.032
        p.link(cut,(0,.022+.035*i,0),(0,.035+.035*i,0),r,r+.009,n=12)
    for i in range(7):
        x,z=(.128*cos(i*pi/3),.128*sin(i*pi/3)) if i<6 else (0,0)
        p.oval(rng.choice([0xC75222,0xEE962B,0xE2B744]),(x,.121,z),(.064,.061,.065),n=6,rings=3)

    p = part('ewer')
    p.profile(0xB55431,(0,0,0),[(0,.061,.061),(.035,.07,.07),(.099,.109,.109),
        (.161,.118,.118),(.2,.099,.099),(.248,.058,.058),(.302,.046,.046),
        (.321,.069,.069),(.331,.048,.048),(.28,.041,.041)],n=10)
    p.face(0x4A2B23,*[(.046*sin(i*tau/10),.299,.046*cos(i*tau/10)) for i in range(10)])
    for y,r,t,c in [(.112,.113,.117,wheat),(.149,.118,.121,ink),(.17,.117,.11,wheat),(.29,.053,.054,cut)]:
        def band(i,h,r):
            return ((r+.004)*sin(i*tau/10),h,(r+.004)*cos(i*tau/10))
        for i in range(10):
            p.quad(c,band(i,y,r),band(i+1,y,r),band(i+1,y+.016,t),band(i,y+.016,t))
    for i in range(6):
        def grip(t):
            return (.072+.073*sin(t*pi/6),.198+.072*cos(t*pi/6),0)
        p.link(0xD87849,grip(i),grip(i+1),.018,n=5)

    p = part('ladder')
    for s in (-1,1):
        p.link(oak,(s*.133,.021,.285),(s*.113,2.02,-.3),.031,.021,n=6)
    for i in range(10):
        y=.212+.181*i
        z=.295-.293*y
        p.link(cut,(-.147,y,z),(.147,y,z),.022,n=6)
        if i%3==0:
            for s in (-1,1):
                p.link(0xCAA572,(s*.12,y-.031,z+.012),(s*.12,y+.031,z-.012),.033,n=6)


def well():
    p = part('well')
    # Stagger the joints. The shaped coping has an open centre wide enough
    # for the carrier's pitcher, with its wet lip just above the water.
    for row in range(3):
        for i in range(10):
            angle=(i+.5*row+.22)*tau/10
            h=.031+row*.142
            r=.41 if row==2 else rng.uniform(.366,.388)
            def ring(y,cut):
                def v(a,d):
                    return (d*sin(a),y,d*cos(a))
                lo, hi=angle+.006, angle+tau/10-.006
                return [v(lo,r-cut),v(hi,r-cut),v(hi,.275+cut),v(lo,.275+cut)]
            prism(p,rng.choice(stone),ring(h,0),ring(h+.139,.008))
    p.link(0x275557,(0,.249,0),(0,.443,0),.3,n=20)
    p.link(0x38857D,(0,.443,0),(0,.446,0),.281,n=20)
    for i in range(4):
        a=i*.039-.14
        p.tri(0x8AB6A0,(a,.447,.129),(a+.1,.447,.112),(a+.085,.447,.098))

    p = part('windlass')
    for s in (-1,1):
        x=s*.34
        p.box(bark,(x,.832,0),(.08,.855,.093),bevel=.012)
        for y in (.502,1.076):
            p.box(iron,(x,y,0),(.092,.077,.102))
            diamond(p,gold,x,y,.054,.021,.022)
        slab(p,oak,(x,1.233,0),(.119,.201,.175))
        slab(p,cut,(x,1.361,0),(.143,.063,.193))
        p.link(iron,(s*.395,1.256,0),(s*.432,1.256,0),.076,n=8)
    p.link(oak,(-.464,1.256,0),(.465,1.256,0),.059,n=8)
    p.link(iron,(.463,1.256,0),(.463,1.043,.056),.024,.018,n=6)
    p.link(cut,(.445,1.043,.056),(.611,1.043,.056),.031,.024,n=6)
    p.link(gold,(.596,1.043,.056),(.624,1.043,.056),.034,n=6)
    for i in range(7):
        x=-.253+i*.022
        p.link(0xC2955A,(x,1.256,0),(x+.021,1.256,0),.082,.073,n=7)
    p.link(0xD6A768,(-.192,1.254,.071),(-.192,.426,.075),.012,n=5)


def gate():
    p = part('pillar')
    slab(p,ash,(0,.104,0),(.387,.244,.391),.041)
    for i in range(5):
        slab(p,stone[i],(0,.302+i*.152,0),(.293,.149,.301),.01)
    for y,w,c,d in [(.976,.302,bark,-.023),(1.04,.367,ash,.006),(1.1,.361,lime,.072)]:
        slab(p,c,(0,y,0),(w,.066,w),d)
    p.box(ink,(0,.716,.152),(.195,.52,.021))
    p.tri(ink,(-.097,.457,.163),(0,.369,.163),(.097,.457,.163))
    for s in (-1,1):
        p.box(gold,(s*.079,.723,.164),(.014,.465,.005))
    for i,c in enumerate([gold,ink,wheat]):
        diamond(p,c,0,.708,.166+.002*i,.104-.041*i,.181-.071*i)
    p = part('lantern')
    p.profile(iron,(0,0,0),[(-.154,.115,.115),(-.128,.128,.128),(-.096,.092,.092)],n=6)
    p.profile(iron,(0,0,0),[(.09,.106,.106),(.108,.143,.143),(.175,.045,.045)],n=6)
    for y,r in [(.106,.144),(-.111,.11),(.173,.046)]:
        p.link(gold,(0,y,0),(0,y+.012,0),r,n=6)
    p.oval(cut,(0,.194,0),(.029,.033,.029),n=6,rings=3)
    p.link(0xE4A455,(0,-.11,0),(0,.11,0),.085,.102,n=6)
    for i in range(6):
        a=i*tau/6
        p.link(bark,(.085*sin(a),-.104,.085*cos(a)),(.103*sin(a),.109,.103*cos(a)),.013,n=4)
    p = part('glass')
    p.link(0xFFE2A3,(0,-.102,0),(0,.092,0),.09,.105,n=6)

    p = part('block')
    p.box(stone[1],(0,0,0),(1,1,1),bevel=.089)
    p = part('wall')
    p.box(ash,(0,.283,0),(.993,.553,.179))
    for i in range(4):
        edges=[-.5,-.168,.233,.5] if i%2 else [-.5,-.286,.051,.288,.5]
        for l,r in zip(edges,edges[1:]):
            z=rng.uniform(.221,.242) if i<3 else .268
            slab(p,rng.choice(stone),((l+r)/2,.072+i*.15,0),(r-l-.004,.149,z),.009,False)


def yard():
    p = part('court')
    p.box(0xC5A26F,(0,-.047,-.435),(5.84,.168,4.418))
    p.box(0xC7A271,(-.277,-.047,2.029),(5.286,.168,.512))
    p.box(ash,(0,.277,-1.375),(5.85,.635,2.42))
    p.box(0xA58967,(0,.567,-1.375),(5.847,.057,2.414))
    slab(p,0x948067,(-.108,.679,-1.377),(2.085,.192,2.09))
    slab(p,ash,(1.66,.109,.753),(2.32,.208,1.784))
    slab(p,stone[1],(1.16,.121,1.722),(.61,.184,.486))
    for i in range(6):
        y=.127+.093*i
        z=.89-i*.195
        p.box(ash,(-.275,(y-.027)/2,z),(.87,y-.027,.2))
        p.box(rng.choice(stone),(-.275,y-.025,z),(.898,.05,.22),bevel=.009)
    p.box(0xCBB486,(-2,-.019,2.345),(1.842,.071,.203),(.335,0,0))
    for i in range(5):
        slab(p,stone[i],(-2.758+i*.373,.022,2.359),(.368,.087,.215))
    for j in range(6):
        a=j*.239
        x,z=-.663-1.494*cos(a),2.235-1.209*sin(a)
        for t in (-1,1):
            d=.142*t
            dx,dz=x+d*cos(a),z+d*sin(a)
            def path(y,r):
                return [(dx+r*.14*sin(i*tau/7+a),y,dz+r*.161*cos(i*tau/7+a)) for i in range(7)]
            prism(p,rng.choice(stone),path(.021,1),path(.05,.937))
    p = part('landing')
    p.box(0xAA8C65,(-1.79,.277,-.06),(2.14,.635,.28))


def exhibit():
    """Linked instances for the editable scene. The watchtower has its own file."""
    for group,x,y,z,w,h,d,s in [
            ('Weaver',1.65,.21,.733,2.042,1.285,1.442,-1),
            ('Orchard',1.995,.597,-1.493,1.57,2.09,1.61,-1),
            ('Hearth',-2.02,.597,-1.66,1.54,1.83,1.61,1)]:
        def place(name, dx, dy, dz, scale=None, yaw=0, tilt=0):
            pieces[name].place((x+dx,y+dy,z+dz),group,(tilt,yaw,0),scale)
        front,door,cut=d/2,s*w*.21,-.15 if s==1 else .36
        place('masonry',0,0,0,(w/1.6,h/1.872,d/1.6))
        place('portal',door,0,front)
        place('door',door-.164,0,front+.047)
        place('window',-door,.53,front)
        place('pane',-door,.53,front+.029,(.27,.261,1))
        for i in (-1,1):
            place('shutter',-door+i*.15,.53,front+.088,(.15,.32,1),0 if i>0 else pi)
            place('window',i*w/2,.57,-.17,(.62,1,1),i*pi/2)
            place('deck',cut,h,0,(w/2-i*cut,1,d/1.6),0 if i>0 else pi)
        place('flue',-s*(w/2-.28),h,-front+.27)
        if h<1.6:
            place('porch',door,0,front)
            place('eaves',door,.85,front+.229,(.463,1,1))
            place('madder',-.27,h+.151,.05,(2.12,1.34,1),tilt=-pi/2)
            place('madder',.8,h-.124,front+.171,(.84,1.24,1))
            place('rug-rail',.8,h+.221,front+.171)
            place('lantern',door+.224,.653,front+.295)
            place('break',cut,h,0,(1,.29,1),pi)
        else:
            rise=(h-.153)/1.677
            for i in (-1,0,1):
                place('window',i*w*.28,1.38*rise,front,(.806,1.44,1))
            place('gallery',0,0,front,(w/1.55,rise,1))
            place('eaves',0,h-.153,front+.243,(w/1.55,1,1))
            place('indigo' if s>0 else 'madder',0,1.342*rise-.28,front+.426)
            if s>0:
                place('woodpile',.27,h+.14,.129)
            else:
                place('basket',-.41,h+.14,.084)
                place('basket',.069,h+.14,.32)

    for name in ('court','landing'):
        pieces[name].place((0,0,0),'Terraces')
    for name in ('well','windlass'):
        pieces[name].place((-.44,0,1.698),'Well')
    for x in (-2.982,-1.02):
        pieces['pillar'].place((x,0,2.337),'Gate')
        for name in ('lantern','glass'):
            pieces[name].place((x,1.284,2.337),'Gate')
    for i in range(10):
        for j in range(2):
            pieces['block'].place((-.835+i*.333,.284+j*.148,2.344),'Gate',scale=(.326,.141,.245))
    for i in range(3):
        pieces['wall'].place((-.445+1.11*i,-.084,2.344),'Gate',scale=(1.11,.491,1))
    pieces['wall'].place((2.66,-.084,2.027),'Gate',(0,.765,0),(.916,.982,1))
    for s in (-1,1):
        for i in range(4):
            length=1.16 if s<0 else 1.02
            pieces['wall'].place((s*2.99,-.11,-2.36+(i+.5)*length),'Gate',(0,pi/2,0),(length,1.43,1))
    for i in range(2):
        pieces['wall'].place((-2.332+i*1.075,0,.14),'Terraces',scale=(1.075,1,1))
        pieces['wall'].place((.8375+i*1.335,0,-.2),'Terraces',scale=(1.335,1,1))
    pieces['clothesline'].place((-2,.003,.388),'Courtyard')
    pieces['sack-teal'].place((-1.84,.212,1),'Courtyard')
    pieces['sack-red'].place((-1.49,.212,1),'Courtyard')
    for i in range(4):
        pieces['linen'].place((-2.545+i*.36,1.07,.388),'Courtyard')
    pieces['ladder'].place((1.962,0,1.78),'Courtyard')
    pieces['woodpile'].place((-2.402,.037,1.951),'Courtyard',(0,pi/2,0))
    for x,z in [(.078,1.8),(-.925,1.665),(2.529,2.011),(.328,.549)]:
        pieces['ewer'].place((x,.037,z),'Courtyard')


house()
gallery()
roof()
textiles()
stores()
well()
gate()
yard()
exhibit()
save(__file__)
