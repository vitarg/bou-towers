"""Masonry, oak and hemp for the crossings of the three valleys."""
import os
import sys
from math import atan, cos, hypot, sin, pi, tau
from random import Random

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save


iron, steel, brass, straw = 0x373439, 0x818188, 0xCF863E, 0xFFE0A4
umber, oak, cedar, flax = 0x572F21, 0x97552E, 0xCA8545, 0xDAAB67
ash, slate, sand, lime = 0x56493D, 0x77655A, 0xC6A583, 0xE9D1A5
rng = Random(737)


def join(p, base, top, dye):
    for i in range(len(base)):
        p.quad(dye[i] if isinstance(dye, list) else dye,
               base[i-1], base[i], top[i], top[i-1])


def square(x, y, z, w, d):
    return [(x+u*w/2, y, z+v*d/2) for u, v in [(-1,-1), (-1,1), (1,1), (1,-1)]]


def ashlar(p, color, x, z, low, high, width, depth, cut=.014):
    """Split-faced stone with a bright chamfer. The bed touches mortar below."""
    bottom = square(x, low, z, width, depth)
    brow = square(x, high-cut, z, width, depth)
    upper = square(x, high, z, width-2*cut, depth-2*cut)
    join(p, bottom, brow, (color, .84))
    join(p, brow, upper, (color, 1.21))
    p.face(color, *upper)


def lozenge(p, at, w, h, depth, light, dark):
    # Local +Z points out of the relief.
    points = [at(0,-h,0), at(w,0,0), at(0,h,0), at(-w,0,0)]
    for i in range(4):
        p.tri(light if i in (2,3) else dark, points[i-1], points[i], at(0,0,depth))


def arch():
    p = Part('bridge-vault')
    p.place((0,0,0), '01  Limestone crossing')
    # A shallow barrel vault with fully dressed intrados. The voussoirs fan
    # out above the springers, framing the exposed course of dark stone.
    def inner(t):
        return (1.63*t, -.134-1.13*t*t)

    def outer(t):
        return (1.905*t, .074-.89*t*t)

    for i in range(13):
        a, b = 2*i/13-1, 2*(i+1)/13-1
        za, ya = inner(a)
        zb, yb = inner(b)
        p.quad(ash if i%2 else 0x675645, (-1.016,ya,za), (1.016,ya,za),
               (1.016,yb,zb), (-1.016,yb,zb))
        for side in (-1, 1):
            def at(z, y, d=1.016):
                return (side*d, y, z)

            def slab(color, *pts):
                p.face(color, *(pts if side < 0 else pts[::-1]))

            slab(ash, at(za,ya), at(zb,yb), at(zb,.13), at(za,.13))
            crown = i == 6
            hue = 0xEDBC79 if crown else rng.choice([0xC69E74, 0xDFC59B, 0xBFA78B, 0xCEAF86])
            depth = 1.172 if crown else 1.111+rng.uniform(-.009,.009)
            def ring(gap, d, edge):
                def point(f, t, offset):
                    z, y = f(t)
                    return at(z, y+offset, d)
                return [point(inner,a+gap,edge), point(inner,b-gap,edge),
                        point(outer,b-gap,-edge), point(outer,a+gap,-edge)]

            base, rim, face = ring(.003,1.005,0), ring(.004,depth,0), ring(.014,depth+.023,.016)
            if side > 0:
                for row in (base,rim,face):
                    row.reverse()
            join(p, base, rim, (hue,.59))
            join(p, rim, face, (hue,1.24))
            p.face(hue, *face)
            if crown:
                relief = lambda u,v,w: at(-side*u, -.035+v, depth+.026+w)
                lozenge(p, relief, .105,.084,.012, slate, ash)
                lozenge(p, lambda u,v,w: relief(u,v,w+.013), .074,.06,.02, straw, brass)
    for end in (-1,1):
        p.box(ash, (0,-.583,end*1.77), (2.03,1.412,.28))
        for side in (-1,1):
            # Stagger the short rows in the haunches, so the courses die
            # against the projection of the wedges, never across the opening.
            for i, start in enumerate([.58,.99,1.27,1.51,1.71]):
                n = (4,3,2,2,1)[i]
                for j in range(n):
                    d = (1.91-start)/n
                    z = start+(j+.5)*d
                    high = .074-.153*i
                    hue = rng.choice([0xAA8C73, 0xBAA78B, 0x9E8A76, 0xB3906A])
                    ashlar(p, hue, side*1.023, end*z, high-.149, high, .068, d-.006, .009)
    # The road bed is continuous beneath the chipped flagstones. Their
    # offsets alternate to avoid long uninterrupted seams across the lane.
    for i in range(12):
        z = (i-5.5)*3.82/12
        bed = square(0,.134,z,2.1,3.82/12)
        p.face(ash,*bed)
        cuts = [-.91,-.6,-.054,.504,.91] if i%2 else [-.91,-.33,.293,.91]
        for a,b in zip(cuts,cuts[1:]):
            x = (a+b)/2
            hue = rng.choice([0xD4BA93, 0xCFB79C, 0xE0C89D, 0xBFA588, 0xCCB291])
            points = square(x,.149,z,b-a-.005,.313)
            chip = rng.uniform(.009,.058)
            points[0] = (points[0][0],.149,points[0][2]+chip)
            points.append((points[0][0]+chip*.81,.149,z-.1565))
            join(p, [(u,.134,v) for u,y,v in points], points, (hue,.69))
            p.face(hue,*points)
            if (i+int(x*7))%3 == 0:
                p.tri((hue,1.22),(x-.11,.15,z+.082),(x+.032,.15,z+.108),(x+.089,.15,z+.071))
        for side in (-1,1):
            x = side*1.003
            ashlar(p, slate, x,z,.046,.128,.241,.316)
            if i in (0,11):
                ashlar(p, sand, x,z,.123,.397,.252,.316)
                ashlar(p, slate, x,z,.39,.45,.287,.342)
                ashlar(p, sand, x,z,.44,.535,.26,.324)
                ashlar(p, lime, x,z,.522,.6,.349,.385,.026)
                continue
            y = .323+.084*(z/1.75)**2
            ashlar(p, rng.choice([0xB79875,0xC9AB88,0xB6A088]), x,z,.12,y-.053,.184,.314)
            ashlar(p, lime, x,z,y-.058,y,.223,.317)
            if i in (2,5,6,9):
                lozenge(p, lambda u,v,w:(side*(1.096+w),.194+v,z-side*u),
                        .071,.052,.014, ash, slate)


def gatehouse():
    p = Part('bridge-gatehouse')
    for z in (-2.78, 2.47):
        p.place((-1.59,0,z), '01  Limestone crossing')
    ashlar(p, slate, 0,0,-.48,.055,.741,.741,.024)
    ashlar(p, lime, 0,0,.043,.125,.729,.729)
    for k in range(4):
        c, s = cos(k*pi/2), sin(k*pi/2)
        def wall(u,y,d=0):
            v = .349-.066*y+d
            return (u*c+v*s,y,v*c-u*s)
        p.quad(ash,wall(-.345,.1,-.005),wall(.345,.1,-.005),wall(.26,1.37,-.005),wall(-.26,1.37,-.005))
        for j in range(8):
            y = .124+j*.148
            radius = .349-.066*y
            window = j in (4,5)
            cuts = [-1,-.125,.125,1] if window else ([-1,.05,1] if j%2 else [-1,-.385,.37,1])
            for i,(a,b) in enumerate(zip(cuts,cuts[1:])):
                if window and i == 1:
                    p.quad(0x261B19, wall(-.041,y),wall(.041,y),wall(.041,y+.149),wall(-.041,y+.149))
                    continue
                hue = lime if j in (3,6) and i == 1 else rng.choice([0xC29B75,0xBB9977,0xDBBF91,0xC4AB8A])
                depth = rng.uniform(.002,.012)
                def row(inset,d):
                    return [wall(a*radius+inset,y+inset,d),wall(b*radius-inset,y+inset,d),
                            wall(b*(radius-.01)-inset,y+.148-inset,d),
                            wall(a*(radius-.01)+inset,y+.148-inset,d)]
                face = row(.011,depth)
                join(p, row(0,-.004), face, [(hue,.78),(hue,.65),(hue,.86),(hue,1.32)])
                p.face(hue,*face)
        p.box(lime,wall(0,.704,.015),(.192,.042,.063),(0,k*pi/2,0))
        lozenge(p, lambda u,v,w:wall(u,1.086+v,.014+w), .066,.063,.017, slate, ash)
        for x in (-.193,.193):
            p.box(slate, wall(x,1.284,.037), (.1,.134,.15), (0,k*pi/2,0))
            p.box(sand, wall(x,1.346,.065), (.11,.099,.156), (0,k*pi/2,0))
    ashlar(p, slate,0,0,1.353,1.444,.738,.738)
    ashlar(p, lime,0,0,1.438,1.516,.78,.78,.018)
    ashlar(p, slate,0,0,1.507,1.534,.555,.555,.009)
    for x in (-.266,.266):
        for z in (-.266,.266):
            ashlar(p, sand,x,z,1.513,1.708,.201,.201)
            ashlar(p, lime,x,z,1.702,1.778,.232,.232,.023)
    p.link(umber,(0,1.53,0),(0,2.175,0),.034,.024,n=7)
    p.profile(brass,(0,2.168,0),[(0,.041,.041),(.029,.05,.05),(.093,.008,.008)],n=6)


def plank(i):
    p = Part('bridge-board-'+str(i))
    color = [0xD19659, 0xBE7944, 0xDCA064][i]
    left = -rng.uniform(1.07,1.116)
    right = rng.uniform(1.07,1.116)
    # The long sides are jointed to their neighbouring boards in the game.
    # Only the projecting ends have an oblique, roughly chopped profile.
    def ring(y, cut):
        a,b = left+cut,right-cut
        edge = .129-cut
        return [(a,y,-edge+.019),(a+.014,y,edge-.029),(a+.061,y,edge),
                (b-.041,y,edge),(b,y,edge-.021),(b-.009,y,-edge+.03),
                (b-.044,y,-edge),(a+.03,y,-edge)]
    base, rim, top = ring(-.004,0), ring(.135,0), ring(.15,.012)
    p.face(umber,*base[::-1])
    join(p, base, rim, [(color,g) for g in [.73,.8,.67,.67,.85,.82,.77,.62]])
    join(p, rim, top, [(color,g) for g in [1.32,1.08,1.42,1.36,1.24,1.15,1.2,1.19]])
    p.face(color,*top)
    for sign in (-1,1):
        x,z = sign*rng.uniform(.775,.806),rng.uniform(-.031,.031)
        p.link(iron,(x,.149,z),(x,.16,z),.033,.02,n=5)
        p.tri(steel,(x-.013,.161,z),(x+.002,.161,z+.012),(x+.012,.161,z-.006))
        x = sign*rng.uniform(.21,.41)
        z = rng.uniform(-.06,.06)
        for n in range(2):
            p.tri((color,.53 if n else 1.36), (x-.145,.151,z), (x+.016,.151,z+.015),
                  (x+.114,.151,z+.008))
            z += .023
        x = sign*1.04
        p.tri(umber, (x-.036,.151,-.11),(x+.006,.151,-.036),(x-.013,.151,-.107))
    return p


def beam():
    p = Part('bridge-rail')
    # A hand-split rail. Latewood on one edge and a lighter planed face
    # remain legible on the short stock used for the roadside barriers.
    def ring(z,k):
        return [(k*u,k*v,z) for u,v in [(-.39,-.5),(.34,-.5),(.5,-.29),(.5,.32),
                                        (.27,.5),(-.34,.5),(-.5,.36),(-.5,-.33)]]
    a,b = ring(-.5,1),ring(.5,.946)
    p.face(oak,*a[::-1])
    p.face(cedar,*b)
    join(p,a,b,[0x905330,0x6E3A23,0x965129,0xAF6535,0xE2A362,0xD79659,0xEABB7C,0xB16C39])
    return p


def binding(p,x,y,z,r,turns,phase=0):
    # A low-sided hemp winding with a shadow in each groove. The last
    # two loops cross under the knot and leave a short tucked tail.
    def row(height,radius):
        return [(x+radius*sin(a),height+.006*sin(a+.68),z+radius*cos(a))
                for a in (phase+i*tau/8 for i in range(8))]
    step = .32*r
    base = row(y,r)
    for i in range(turns):
        mid = row(y+step*(i+.33),r*1.12)
        above = row(y+step*(i+1),r)
        join(p,base,mid,0x98592E)
        join(p,mid,above,flax if i%2 else 0xF5C779)
        base = above
    p.link(cedar,(x+r,y-.017,z-.3*r),(x+r*1.07,y+step*turns,z+.2*r),r*.24,r*.16,n=5)


def post(fence):
    p = Part('bridge-stake' if fence else 'bridge-pier')
    r = .057 if fence else .094
    low, high = (-.15,.502) if fence else (-1.31,.584)
    angle = (0,pi/8,0)
    p.profile(oak,(0,0,0),[(low,r,r),(high-.049,r*.95,r*.95),
                           (high,r*.71,r*.71)],n=8,tilt=angle)
    for side in (-1,1):
        def surface(u,v):
            return (u*r,v,side*r*.928*(1-.05*(v-low)/(high-.049-low)))
        a,b,c = surface(-.21,high-.078),surface(.17,high-.286),surface(.11,high-.094)
        p.tri(cedar, a,b,c) if side > 0 else p.tri(cedar, c,b,a)
    p.profile(iron,(0,high,0),[(-.069,r,r),(-.04,r*1.01,r*1.01)],n=8,tilt=angle)
    if fence:
        for side in (-1,1):
            lozenge(p, lambda u,v,w: (side*u,.338+v,side*(r*.917+w)),
                    .024,.031,.009,straw,brass)
    else:
        binding(p,0,.354,0,r,3,pi/8)
        p.profile(0x44332B,(0,0,0),[(-.72,.096,.096),(-.331,.096,.096),
                                   (-.305,.104,.104),(-.268,.104,.104)],n=8,tilt=angle)
    return p


def suspension():
    p = Part('bridge-suspension')
    p.place((3.41,0,0),'03  Suspension')
    half = 1.778
    for x in (-1.04,1.04):
        for direction in (-1,1):
            z = direction*half
            # The high pile, stay and anchor pin form a rigid triangle.
            p.profile(oak,(x,0,z),[(-1.33,.112,.112),(.17,.106,.106),
                                   (1.401,.092,.092),(1.463,.067,.067)],n=8)
            for h in (.245,1.143,1.383):
                p.link(iron,(x,h,z),(x,h+.044,z),.104,.103,n=8)
            binding(p,x,1.216,z,.096,5)
            binding(p,x,.331,z,.104,3)
            ax,az = x*1.144,z+direction*.866
            p.link(umber,(ax,-.64,az),(ax,.301,az),.105,.084,n=7)
            p.link(oak,(x,.935,z),(ax,.203,az),.069,.055,n=6)
            p.link(flax,(x,1.315,z),(ax,.205,az),.029,n=7)
            binding(p,ax,.155,az,.091,3)
        # A continuous three-lobed cable. The valleys turn seven times
        # along each side, following the slope between the anchor piles.
        hues = [(tone,k) for tone in [0xE9B163,0xC18246,0xF8CD8B] for k in [.56,1.03,1.12,.73]]
        for i in range(57):
            t = i/56
            y,z = 1.314-2.53*t*(1-t),half*(2*t-1)
            ring = []
            for j in range(12):
                a = tau*(7*t+j/12)
                r = .048 if j%4 else .031
                ring.append((x+r*cos(a),y+r*sin(a),z))
            if i:
                join(p,previous,ring,hues)
            previous = ring
            if i%7 or i in (0,56):
                continue
            p.link(flax,(x,-.06,z),(x,y,z),.022,.017,n=6)
            p.link(iron,(x,y-.084,z),(x,y+.05,z),.049,.067,n=7)
            binding(p,x,y-.048,z,.067,3)
            p.link(brass,(x,-.075,z),(x,.043,z),.046,.03,n=6)
            if x < 0:
                p.box(umber,(0,-.056,z),(2.3,.127,.137))
                for end in (-1,1):
                    p.box(iron,(1.094*end,-.056,z),(.054,.14,.15))


def lantern():
    p = Part('bridge-lantern')
    glass = Part('bridge-glass')
    glass.taper(0xFFEDA2,(0,0,0),.083,.095,.209,n=6)
    for i in range(6):
        x,z = sin(i*tau/6),cos(i*tau/6)
        p.link(iron,(x*.084,-.116,z*.084),(x*.096,.112,z*.096),.012,.01,n=4)
    p.profile(iron,(0,0,0),[(-.146,.074,.074),(-.121,.111,.111),(-.101,.106,.106)],n=6)
    p.profile(0x6B3926,(0,0,0),[(.099,.123,.123),(.122,.129,.129),(.188,.041,.041)],n=6)
    p.link(brass,(0,.11,0),(0,.129,0),.136,.13,n=6)
    p.link(brass,(0,.178,0),(0,.222,0),.039,.021,n=6)
    for at,group in [((1.003,.743,-1.751),'01  Limestone crossing'),
                     ((-1.003,.743,1.751),'01  Limestone crossing'),
                     ((-4.41,.727,1.778),'02  Oak ford'),
                     ((-2.41,.727,-1.778),'02  Oak ford'),
                     ((2.37,1.606,-1.778),'03  Suspension'),((2.37,1.606,1.778),'03  Suspension'),
                     ((-3.41,.645,-3.04),'04  Roadside')]:
        p.place(at,group)
        glass.place(at,group)


arch()
gatehouse()
boards = [plank(i) for i in range(3)]
rail = beam()
pier = post(False)
stake = post(True)
suspension()
lantern()
for i in range(14):
    z = (i-6.5)*1.778/6.5
    boards[i%3].place((-3.41,0,z),'02  Oak ford')
    boards[i%3].place((3.41,0,z),'03  Suspension')
for x in (-4.41,-2.41):
    side = x+3.41
    for i in range(5):
        pier.place((x,0,(i-2)*.889),'02  Oak ford')
        if i:
            z = (i-2.5)*.889
            for dx,y,w,h in [(1.007,.443,.095,.084),(.913,-.082,.203,.193),(.865,.16,.087,.058)]:
                rail.place((-3.41+side*dx,y,z),'02  Oak ford',scale=(w,h,.889))
            for direction in (-1,1):
                rail.place((x+side*direction*.047,-.322,z),'02  Oak ford',
                           (direction*atan(.479/.889),0,0),(.09,.098,hypot(.479,.889)))
for i in range(5):
    stake.place((-3.41+.626*i,0,-3.04),'04  Roadside')
    if i:
        for y in (.143,.34):
            rail.place((-3.41+.626*(i-.5),y,-3.04),'04  Roadside',(0,pi/2,0),(.056,.067,.626))
save(__file__)
