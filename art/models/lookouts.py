"""The village keep, the seven beacons and their woven colours."""
import os
import sys
from math import cos, sin, pi
from random import Random

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save


lime = 0xe7cca2
ochre = 0xc3a17a
shale = 0x536069
oak = 0x75442d
soot = 0x241e22
iron = 0x33363e
bronze = 0xc58339
gold = 0xffc15b
ivory = 0xffe6aa
teal = 0x097787
night = 0x103e50
stone = (0xac9379, 0xcbac83, 0xc3ad8b, 0xb69b77, 0xc9ae8f, 0xd5b98d)
rng = Random(2471)
village = '01 Village keep'
post = '02 Beacon'
site = (3.4, 2, 0)


def wall(side):
    """Horizontal, up and out on one wall of a square shaft."""
    c, s = ((1, 0), (0, 1), (-1, 0), (0, -1))[side]
    return lambda x, y, z: (x*c + z*s, y, z*c - x*s)


def slab(p, color, side, at, size, bevel=0):
    p.box(color, wall(side)(*at), size, tilt=(0, side*pi/2, 0), bevel=bevel)


def ledge(p, y, r, h, top, color, cap=True):
    for i in range(4):
        pt = wall(i)
        p.quad(color, pt(-r, y, r), pt(r, y, r), pt(top, y+h, top), pt(-top, y+h, top))
    if cap:
        p.quad(color, *[wall(i)(-top, y+h, top) for i in range(4)])


def masonry(p, low, high, bottom, neck, courses):
    """Stagger split limestone around clipped corners. The top edges catch the sun."""
    radius = lambda y: bottom + (neck-bottom)*(y-low)/(high-low)
    step = (high-low)/courses
    for side in range(4):
        pt = wall(side)
        p.quad(0x75614e, pt(-bottom, low, bottom), pt(bottom, low, bottom),
               pt(neck, high, neck), pt(-neck, high, neck))
        for i in range(courses):
            y = low + i*step
            width = radius(y)
            n = max(3, round(width*4)+1)
            edge = (.35 if (i+side) % 2 else .53)
            cuts = [-.96, -1+edge]
            cuts.extend(-1+edge+(1.12*k+rng.uniform(-.135, .135))/(n-2) for k in range(1, n-2))
            cuts.extend([edge+.12, .96])
            light = (.69+.31*i/courses)*rng.uniform(.95, 1.07)
            for j, (a, b) in enumerate(zip(cuts, cuts[1:])):
                end = j in (0, n-1)
                hue = rng.choice(stone[2:] if end else stone)
                d = bottom * (.035 if end else rng.uniform(.013, .029))

                def at(x, v, relief=d):
                    h = y + v*step
                    r = radius(h)
                    return pt(x*r, h, r+relief)

                l, r = a+.009, b-.009
                chip = rng.uniform(.018, .072)
                A, B = at(l, .015), at(r, .015)
                C, D, E = at(r, .78), at(r-chip, .893), at(l+.012, .924)
                p.face((hue, light), A, B, C, D, E)
                p.quad((hue, light*1.23), D, at(r, .994, 0), at(l, .994, 0), E)
                p.tri((hue, light*1.37), C, at(r, .994, 0), D)
                p.quad((hue, light*.67), B, at(b, 0, 0), at(b, .994, 0), C)
                p.quad((hue, light*.79), at(a, 0, 0), A, E, at(a, .994, 0))
            # A broad cut runs around the arris instead of four sharp protrusions.
            point = wall((side+1) % 4)
            def corner(v, shift):
                h = y+v*step
                r = radius(h)
                return pt(.949*r, h, r+shift), point(-.949*r, h, r+shift)
            u, v = corner(.013, bottom*.035)
            a, b = corner(.92, bottom*.035)
            c, d = corner(.993, bottom*.011)
            p.quad((ochre, light), u, v, b, a)
            p.quad((lime, light), a, b, d, c)


def window(p, side, x, y, z, width, height, lip):
    # The illuminated panes are still drawn by village.js, just inside the reveals.
    pt = wall(side)
    def frame(w, h, depth):
        return [pt(x+u*w, y+v*h, z+depth) for u, v in ((-1,-1),(1,-1),(1,1),(-1,1))]
    back = frame(width/2, height/2, lip*.59)
    front = frame(width*.64, height*.55, lip)
    p.quad(soot, *back)
    for i in range(4):
        j = (i+1) % 4
        p.quad((0x8c6b4c, .82 if i else 1.35), front[i], front[j], back[j], back[i])
    for k in (-1, 1):
        slab(p, lime if k == 1 else ochre, side, (x, y+k*height*.61, z+lip*.58),
             (width*2.08, height*.215, lip*1.31))


def gate(mason, joinery):
    """Oak gate with a recessed fan of planks, iron straps and dressed voussoirs."""
    for i in range(7):
        x = .059*(i-3)
        h = .788-.136*(i/3-1)**2
        joinery.box((oak, 1.12 if i % 2 else .89), (x, h/2+.065, .927), (.059, h, .049))
    for y in (.202, .585):
        joinery.box(iron, (0, y, .966), (.44, .054, .03))
        for x in (-.166, -.056, .056, .166):
            joinery.link(bronze, (x, y, .977), (x, y, .993), .014, .009, n=5)
    joinery.link(gold, (.126, .393, .94), (.126, .393, 1.025), .027, .031, n=6)
    for x in (-.26, .26):
        for i in range(3):
            mason.box(stone[5-i], (x, .177+i*.208, .899), (.115, .205, .209))
    mason.box(lime, (0, .051, .912), (.71, .099, .19), bevel=.013)
    def arc(a, r, z):
        return (sin(a)*r, .694+cos(a)*r*.83, z)
    for i in range(9):
        a = (i/9-.5)*pi
        b = a+pi/9-.013
        top, z = (.37, 1.04) if i == 4 else (.328, 1.008)
        mason.quad(lime if i % 2 == 0 else ochre, arc(a,.205,z), arc(b,.205,z), arc(b,top,z), arc(a,top,z))
        mason.quad(ochre, arc(a,top,z), arc(b,top,z), arc(b,top,.774), arc(a,top,.774))
        mason.quad(0x94704d, arc(a,.205,.917), arc(b,.205,.917), arc(b,.205,z), arc(a,.205,z))
        if i == 4:
            for angle in (a, b):
                mason.quad(ochre, arc(angle,.205,z), arc(angle,top,z), arc(angle,top,.91), arc(angle,.205,.91))


def bracket(p, side, x, y, z, scale):
    """A pair of stepped stone consoles spreading out under a gallery."""
    pt = wall(side)
    def at(k, h, d):
        return pt(x+k*scale, y+h*scale, z+d*scale)
    for j in range(2):
        u, v = .066+j*.011, .075+j*.011
        a, b = -.33+j*.164, -.17+j*.164
        r, s = .08+j*.108, .185+j*.108
        lo = [at(-u,a,r), at(u,a,r), at(u,a,-.055), at(-u,a,-.055)]
        hi = [at(-v,b,s), at(v,b,s), at(v,b,-.055), at(-v,b,-.055)]
        for k in (0, 1, 3):
            l = (k+1)%4
            p.quad(lime if j else ochre, lo[k], lo[l], hi[l], hi[k])
        p.quad(0x82715f, *lo[::-1])


def mast(p):
    x, z = -.752, -.416
    p.link(oak, (x, 3.981, z), (x, 5.129, z), .041, .029)
    for y in (4.17, 4.528, 5.025):
        p.link(bronze, (x,y,z), (x,y+.059,z), .051, .049)
    p.profile(gold, (x,5.08,z), [(0,.032,.032), (.054,.076,.076), (.228,.006,.006)], n=6)


def hanging(p, side, y, z, width):
    pt = wall(side)
    p.link(oak, pt(-width*.641,y,z), pt(width*.641,y,z), width*.051, n=6)
    for k in (-1, 1):
        slab(p, oak, side, (k*width*.526, y, z-width*.218), (width*.077,width*.104,width*.473))
        p.link(gold, pt(k*width*.614,y,z), pt(k*width*.682,y,z), width*.065, width*.047, n=6)


def slate_roof(p):
    # Separate ridges and sunlit tread on each of the nine courses.
    tiles = (0x4c6069, 0x657980, 0x5d6e71, 0x53656e)
    for row in range(9):
        y = 4.123 + row*.106
        r = .879-row*.084
        top = r-.044
        count = max(1, round(r*4))
        for i in range(4):
            pt = wall(i)
            for j in range(count):
                a, b = 2*j/count-1, 2*(j+1)/count-1
                hue = rng.choice(tiles)
                p.quad((hue, .65), pt(a*r,y,r), pt(b*r,y,r), pt(b*r,y+.024,r), pt(a*r,y+.024,r))
                p.quad(hue, pt(a*r,y+.024,r), pt(b*r,y+.024,r),
                       pt(b*top,y+.106,top), pt(a*top,y+.106,top))
            edge = r-.09 if row < 8 else 0
            if edge:
                p.quad(0x84928e, pt(-top,y+.106,top), pt(top,y+.106,top),
                       pt(edge,y+.106,edge), pt(-edge,y+.106,edge))
            else:
                p.tri(shale, pt(-top,y+.106,top), pt(top,y+.106,top), pt(0,y+.106,0))
    ledge(p, 5.077, .124, .082, .112, 0xd6c197)
    ledge(p, 5.159, .109, .165, .043, lime)


def keep():
    mason, joinery = Part('watch-keep'), Part('watch-joinery')
    roof, cloth = Part('watch-roof'), Part('watch-hangings')
    for part in (mason, joinery, roof, cloth):
        part.place((0,0,0), village)
    masonry(mason, -.034, 3.696, .904, .545, 17)
    ledge(mason, -.102, .982, .173, .939, 0x96806a)
    gate(mason, joinery)
    ledge(mason, 1.104, .843, .066, .832, 0xcfb088)
    ledge(mason, 3.27, .628, .076, .646, ochre)
    for i in range(4):
        for h in (.69, 1.7, 2.82):
            for x in (-.43, .43):
                window(mason, i, x, h, .9-.39*h/4.06, .106, .283, .088)
        for x in (-.254,.254):
            bracket(mason, i, x, 3.65, .554, 1)
            slab(mason, lime, i, (x, 3.845, .661), (.169,.247,.346))
        slab(mason, 0x9e8367, i, (0,3.669,.665), (.736,.104,.371))
        slab(mason, lime, i, (0,3.709,.678), (.781,.043,.384))
        slab(mason, soot, i, (0,3.84,.64), (.366,.241,.205))
        slab(mason, lime, i, (0,3.975,.677), (.736,.073,.397))
        hanging(joinery, i, 3.194, .838, .591)
        tapestry(cloth, i, 3.194, .838, .591, 1.852)
    ledge(mason, 3.69, .555, .298, .524, 0x9e876b)
    ledge(mason, 3.962, .633, .087, .811, ochre)
    ledge(mason, 4.049, .814, .074, .855, lime)
    # Painted oak under the eaves, with a row of brass nail heads.
    for i in range(4):
        pt = wall(i)
        slab(joinery, 0x134956, i, (0,4.075,.836), (1.7,.062,.047))
        for j in range(-4, 5):
            x = j*.188
            joinery.quad(gold, pt(x,4.05,.862), pt(x+.043,4.075,.862),
                         pt(x,4.1,.862), pt(x-.043,4.075,.862))
    mast(joinery)
    slate_roof(roof)


def weave(p, points, colors, reverse=False):
    """Neighbours share a seam, including where the gold braid turns to a point."""
    for i, (left, right) in enumerate(zip(points, points[1:])):
        if reverse:
            left, right = right, left
        for j, hue in enumerate(colors(i)):
            p.quad(hue, left[j], left[j+1], right[j+1], right[j])


def tapestry(p, side=0, y=0, z=0, width=1, drop=1):
    # Stacked diamonds and a pair of stepped chevrons above a fringed hem.
    pt = wall(side)
    columns = []
    for i in range(13):
        x = i/12-.5
        d = abs(i-6)
        a = .047*max(0, 4-d)
        b = .047*max(0, 3-d)
        c = .045*max(0, 1-d)
        peak = .038*abs(d-3)
        ribs = (0, .051, .114+peak, .145+peak, .462-a, .462-b, .462-c,
                .462+c, .462+b, .462+a, .788-peak, .829-peak, .859, .893, 1)
        def point(v):
            height = v-max(0, v-.893)*d*.126
            depth = .028 + (.073+.052*sin(13*x+.2))*v
            return pt(width*x, y-drop*height, z+width*depth)
        columns.append([point(v) for v in ribs])

    def bands(i):
        border = i in (0,11)
        dye = night if border else teal
        gain = .91+.16*sin(1.13*i)
        ornament = (bronze, dye, gold, dye, ivory, night, gold, night, ivory,
                    dye, gold, dye, ivory, night if i%2 else teal)
        return [(color, gain) for color in ornament]
    weave(p, columns, bands)


def pennant(at_bridge):
    # The upper and lower tails split beyond the last diamond.
    p = Part('watch-pennon' if at_bridge else 'watch-flag')
    if at_bridge:
        p.place((3, 3.17, 0), '03 Bridge pennon', scale=(.861,.362,.861))
    else:
        p.place((-.752, 5.059, -.416), village)
    cols = []
    for i in range(17):
        u = i/16
        d = abs(i-6)
        a, b, c = .077*max(0,4-d), .062*max(0,3-d), .052*max(0,2-d)
        def point(v):
            if at_bridge:
                return (u, -(v*(1-.858*u)+.435*u+.15*u*u), .108*u*sin(8*u))
            tail = u-.55*max(0, u-.66)*(1-2*abs(.5-v))
            return (-tail*1.084, -v*.525*(1-.146*u)-.114*sin(3.4*u),
                    .089*sin(6.7*u)+.213*u*v)
        cols.append([point(v) for v in (0, .058, .108, .5-a, .5-b, .5-c, .5+c, .5+b, .5+a, .892, .942, 1)])
    def bands(i):
        base = (night, gold, teal, ivory, night, gold, night, ivory, teal, gold, night)
        if i in (1, 11):
            base = (bronze, *([gold]*9), bronze)
        return [(hue, 1+.17*sin(.52*i)) for hue in base]
    weave(p, cols, bands, reverse=not at_bridge)


def paving(p, side):
    """A pale border around a fan of slabs, blackened near the fire."""
    pt = wall(side)
    def pos(t, r, h=.052):
        return pt(t*r, h, r)
    p.quad(lime, pos(-1,.521), pos(1,.521), pos(1,.463), pos(-1,.463))
    for i in range(4):
        a = i*.5-1
        b = a+.5
        tone = rng.choice(stone[1:])
        p.quad((tone,.67), pos(a,.463), pos(a+.034,.463), pos(a+.034,.253), pos(a,.253))
        p.quad(tone, pos(a+.034,.463), pos(b,.463), pos(b,.253), pos(a+.034,.253))
        p.quad((tone,.52), pos(a,.253), pos(b,.253), pos(b,.192), pos(a,.192))
        p.tri(0x5a4940, pos(a,.192), pos(b,.192), (0,.052,0))


def beacon():
    shaft = Part('watch-shaft').place(site, post)
    masonry(shaft, -2, 0, .492, .348, 11)
    for side in (1, 2):
        window(shaft, side, 0, -.602, .392, .086, .291, .048)
    cap = Part('watch-deck').place(site, post)
    ledge(cap, -.164, .36, .053, .397, ochre)
    ledge(cap, -.111, .393, .069, .478, shale)
    ledge(cap, -.042, .517, .069, .517, 0xc3a17a)
    ledge(cap, .027, .52, .025, .521, lime, cap=False)
    for side in range(4):
        paving(cap, side)
        for x in (-.263, .263):
            bracket(cap, side, x, -.049, .354, .53)
        # A low step on either side keeps the guard's entire stride clear.
        slab(cap, ochre, side, (.398,.099,.398), (.198,.094,.198))
        slab(cap, 0x907866, side, (.398,.152,.398), (.219,.028,.219))
        slab(cap, lime, side, (.398,.175,.398), (.233,.038,.233), bevel=.009)
    gear = Part('watch-rack').place(site, post)
    banner = Part('watch-banner')
    for side in (0, 3):
        hanging(gear, side, -.231, .494, .465)
        x,y,z = wall(side)(0, -.231, .494)
        banner.place((site[0]+x,site[1]+y,z), post, (0, side*pi/2, 0), (.465,1.116,.465))
    tapestry(banner)
    brazier(gear)


def brazier(p):
    """A charred grate, open straps, bronze edging and split firewood."""
    def ring(a, r, h):
        return (sin(a)*r, h, cos(a)*r)
    for i in range(10):
        a, b = pi*i/5, pi*(i+1)/5
        p.tri(soot, ring(a,.233,.104), ring(b,.233,.104), (0,.104,0))
        for y, h, r in ((.09,.043,.239), (.241,.04,.301)):
            def at(angle, dy, dr):
                return ring(angle, r+dr, y+dy)
            p.quad(iron, at(a,0,-.013), at(b,0,-.013), at(b,h,0), at(a,h,0))
            p.quad(0x9a8b7b, at(a,h,0), at(b,h,0), at(b,h,-.024), at(a,h,-.024))
            p.quad(0x653f33, at(b,0,-.032), at(a,0,-.032), at(a,h,-.024), at(b,h,-.024))
            if y > .2:
                p.quad(bronze, at(a,h-.011,0), at(b,h-.011,0), at(b,h,.004), at(a,h,.004))
        girth = .077
        for start, end, hue in ((-girth,.043,iron), (.043,girth,0x6a6770)):
            p.quad(hue, ring(a+start,.225,.082), ring(a+end,.225,.082),
                   ring(a+end,.307,.294), ring(a+start,.307,.294))
        if i % 2 == 0:
            p.box(iron, ring(a,.183,.081), (.048,.058,.068), tilt=(0,a,0))
            p.link(gold, ring(a,.299,.259), ring(a,.309,.259), .012, .008, n=5)
    for i in range(3):
        for k in (-1, 1):
            t = i*1.32+.34
            def log(u):
                return (u*cos(t)+k*.067*sin(t), .151+.064*i, k*.067*cos(t)-u*sin(t))
            r = .203+.009*i
            p.link((0x824529, 0xae6735, 0x643a2c)[i], log(-r), log(r), .049, .044, n=6)
            p.link(0xd89655, log(r), log(r+.003), .033, n=5)


def hatch():
    p = Part('watch-hatch').place((3.42, 0, 1.55), '04 Gallery hatch')
    p.box(soot, (0,.002,0), (.545,.026,.612))
    for k in (-1, 1):
        p.box(oak, (k*.273,.009,0), (.044,.037,.66), bevel=.006)
        p.box(0x95623c, (0,.008,k*.307), (.502,.036,.046))
        for x in (-.192,.192):
            p.link(bronze, (x,.023,k*.307), (x,.036,k*.307), .012, .009, n=5)


keep()
pennant(False)
pennant(True)
beacon()
hatch()
save(__file__)
