"""Tower defenders and watchmen. Run in Blender from the repository root."""
import os
import sys
from math import cos, sin, tau, sqrt
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save


SKIN, HAIR, INK = 0xc88558, 0x38211d, 0x1b1b22
BOOT, HIDE, TAN, OAK = 0x30222a, 0x683722, 0xb46a37, 0x975029
STEEL, GOLD, BRASS, BONE = 0xc8d7dc, 0xf3b84e, 0xb8752c, 0xffecc4
UNIFORMS = {
    # coat, facing, fleece, crown, trim
    'archer': (0x195149, 0x149586, 0x43332a, .297, 0x73c1a8),
    'rifle':  (0x4a3036, 0xad2633, 0x2a2331, .319, 0xec855a),
    'cannon': (0x6a4832, 0xe7a138, 0xc6ae83, .273, 0xffd782),
}
SHOULDER_CLOTH = {'archer': 0x22c9bc, 'rifle': 0xe84240, 'cannon': 0xffb52c}


def seam(p, color, a, b):
    """Join two clockwise contours seen from below, one painted strip at a time."""
    for i in range(len(a)):
        p.quad(color, a[i-1], a[i], b[i], b[i-1])


def boot(p, x=0, z=0, yaw=0, lean=0, rise=0):
    # Section through the instep. Curve the toe up over the welt and let
    # the top of the boot follow the knee without tilting the sole.
    previous = None
    for y, w, d, offset, t, color in [
            (0, .051, .09, .029, 0, INK), (.016, .055, .097, .03, 0, INK),
            (.024, .055, .096, .03, 0, 0x87553a), (.05, .051, .087, .025, 0, BOOT),
            (.078, .046, .05, -.006, .08, 0x443034), (.112, .051, .053, -.006, .34, BOOT),
            (.176, .062, .067, 0, .85, BOOT), (.184, .068, .073, 0, .92, TAN),
            (.207, .07, .073, 0, 1, HIDE), (.216, .068, .071, 0, 1, 0x925332)]:
        ring = []
        for i in range(8):
            a = (i+.5)*tau/8
            u, v = w*sin(a), d*cos(a)+offset
            ring.append((x+t*lean+cos(yaw)*u+sin(yaw)*v, y,
                         z+t*rise+cos(yaw)*v-sin(yaw)*u))
        if previous:
            seam(p, color, previous, ring)
        else:
            p.face(INK, *reversed(ring))
        previous = ring
    p.face(BOOT, *ring)


def stance(balcony):
    p = Part('gar-rifle-legs' if balcony else 'gar-defender-legs')
    for s in (-1, 1):
        x, z = (s*.092, -.105-s*.012) if balcony else (s*.13, -s*.1)
        knee = -.027-s*.018 if balcony else -s*.066
        boot(p, x, z, .21*s, s*.108-x, knee-z)
        p.profile(INK, (s*.108, .177, knee), [
            (0, .05, .049), (.059, .061, .057, -.23*knee, -.006*s),
            (.107, .07, .065, -.62*knee, -.026*s), (.222, .065, .058, -knee, -.043*s)], n=8)
    return p


def crown(p, kind, top, rim):
    # Four panels meet at the woven diamond from the tower pennant.
    # Stitch them straight to the uneven shearling rim, without a hidden lid.
    cloth = SHOULDER_CLOTH[kind]
    def diamond(r, height):
        return [(r*sin(i*tau/4), top+height, r*cos(i*tau/4)-.009) for i in range(4)]
    outer, inner = diamond(.072, .005), diamond(.04, .008)
    for i, point in enumerate(outer):
        for j in range(6*i-3, 6*i+3):
            p.tri((cloth, 1.14 if j < 6*i else .9), rim[j], rim[j+1], point)
        p.tri(cloth, rim[6*i-3], point, outer[i-1])
    seam(p, BONE, outer, inner)
    p.face(cloth, *inner)


def face(kind):
    p = Part('gar-'+kind+'-head')
    _, _, fleece, top, _ = UNIFORMS[kind]
    # One uninterrupted skin surface, broad at the temples. The beard
    # follows the underside of the jaw and continues into the sideburns.
    p.profile(SKIN, (0, 0, .011), [
        (.001, .071, .079, .008), (.043, .096, .1, .003),
        (.125, .105, .105), (.171, .092, .093, -.003)], n=12)
    p.profile(HAIR, (0, 0, -.048), [
        (-.006, .068, .048), (.064, .109, .075), (.158, .108, .08)], n=10)
    beard = 0x59372a if kind == 'cannon' else HAIR
    chin, width = {'archer': (-.062, .034), 'rifle': (-.034, .052), 'cannon': (-.049, .066)}[kind]
    bottom, middle, jaw, cheeks = [], [], [], []
    for i in range(14):
        a = i*tau/14
        x, z = sin(a), cos(a)
        side = x*x
        bottom.append((width*x, chin+.018*side, .046*z+.077))
        middle.append((.087*x, -.016+.023*side, .082*z+.056))
        jaw.append((.104*x, .021+.02*side, .095*z+.036))
        cheeks.append((.102*x, .033+.05*side**2, .084*z+.036))
    p.face((beard, .78), *reversed(bottom))
    seam(p, (beard, .86), bottom, middle)
    seam(p, beard, middle, jaw)
    seam(p, (beard, 1.07), jaw, cheeks)
    p.face(beard, *cheeks)
    for s in (-1, 1):
        p.link(beard, (s*.087, .035, .031), (s*.095, .149, -.013), .021, .017, n=5)
        p.oval(SKIN, (s*.102, .079, -.003), (.019, .032, .022), n=6, rings=3)

    # Broken lower edge and twisted ridges of sheepskin. The wool curls
    # back over a slightly sunken cloth crown, distinct for each soldier.
    width = {'archer': .153, 'rifle': .14, 'cannon': .148}[kind]
    n = 24
    def curl(i, r, y):
        a = i*tau/n + .73*(y-.15)
        r += .005*sin(4*a+.8)+(-1)**i*.004
        return (r*sin(a), y+.005*cos(7*a), .957*r*cos(a)-.009)
    locks = []
    for i in range(n):
        a = i*tau/n
        locks.append([curl(i, .085, .15), curl(i, .126, .144+.004*sin(9*a)),
                      curl(i, width, .177+.012*cos(4*a)), curl(i, width-.003, top-.026+.01*cos(5*a)),
                      curl(i, width-.015, top), curl(i, width-.032, top-.003)])
    for i, b in enumerate(locks):
        a = locks[i-1]
        for j, k in enumerate((.59, .83, 1, 1.14, .81)):
            p.quad((fleece, k*(.995+.14*sin(9*i*tau/n))), a[j], b[j], b[j+1], a[j+1])
    crown(p, kind, top, [lock[-1] for lock in locks])
    for i in range(0, n, 2):
        a = i*tau/n
        v = curl(i, width+.004, .191+.01*cos(4*a))
        tip = curl(i, width-.017, .14+.007*sin(3*a))
        p.tri((fleece, .75), locks[i-1][2], tip, v)
        p.tri((fleece, 1.14), v, tip, locks[i+1][2])
        p.tri((fleece, .94), v, locks[i+1][2], locks[i][3])
        p.tri((fleece, .84), locks[i-1][2], v, locks[i][3])
    return p


def skirt(p, coat, facing, trim):
    # The lower coat opens at the front. Each pleat narrows into the sash.
    old = None
    for y, w, depth, gap, fold, color in [
            (-.157, .218, .178, .225, .01, coat), (-.14, .215, .173, .213, .01, facing),
            (-.134, .213, .17, .203, .009, trim), (.034, .14, .106, .008, .002, coat)]:
        rim = []
        for i in range(21):
            a = gap+i*(tau-2*gap)/20
            r = fold*((i % 2)*2-1)
            rim.append(((w+r)*sin(a), y+fold*cos(a*3), (depth+r)*cos(a)-.01))
        if old:
            for i in range(20):
                p.quad((color, 1 if i%2 else .81), old[i], old[i+1], rim[i+1], rim[i])
        old = rim
    for s in (-1, 1):
        p.link(facing, (0, .027, .104), (s*.047, -.151, .155), .008, .011, n=4)
    p.tri((coat, .5), (-.052, -.143, .138), (.052, -.143, .138), (0, .031, .095))


def jacket(kind):
    p = Part('gar-'+kind+'-defender')
    coat, facing, _, _, trim = UNIFORMS[kind]
    skirt(p, coat, facing, trim)
    p.profile(coat, (0, 0, 0), [
        (.007, .142, .107), (.111, .155, .112), (.226, .188, .133),
        (.266, .189, .119), (.303, .124, .085)], n=12)
    p.taper(facing, (0, .313, 0), .113, .1, .058, .92, 10)
    p.taper(trim, (0, .338, 0), .103, .102, .009, .92, 10)
    for s in (-1, 1):
        # Contrasting lapels and four ivory cartridge caps in slanted loops.
        shoulder, waist = (s*.068, .297, .092), (s*.005, .081, .112)
        p.link(facing, shoulder, (s*.036, .211, .13), .021, .016, n=5)
        p.link(facing, (s*.036, .211, .13), waist, .016, .009, n=5)
        p.box(BOOT, (s*.1, .207, .109), (.107, .08, .029), (.074, .437*s, .106*s))
        for i in range(4):
            x, z = s*(.058+i*.024), .145-i*.011
            y = .173+i*.004
            p.link(BONE, (x, y+.018, z-.006), (x, y+.081, z), .008, .009, n=5)
            p.link(GOLD, (x, y+.078, z), (x, y+.094, z+.001), .011, .009, n=5)
        p.link(HIDE, (s*.047, .187, .148), (s*.15, .203, .101), .015, .014, n=5)
        # Back yoke and piping follow the shoulder blades.
        p.link((facing, .71), (0, .198, -.126), (s*.092, .227, -.116), .009, n=4)
        p.link((facing, .71), (s*.092, .227, -.116), (s*.157, .26, -.061), .009, n=4)
        p.link((coat, 1.37), (s*.058, .097, -.103), (s*.092, .227, -.116), .006, n=4)
    # Broad woven sash under a leather belt, diamond boss and dirk.
    p.taper(facing, (0, .053, 0), .158, .154, .08, .83, 12)
    p.taper(BOOT, (0, .05, 0), .161, .159, .043, .84, 12)
    p.box(BRASS, (0, .049, .133), (.067, .04, .014))
    p.box(GOLD, (0, .049, .143), (.039, .039, .008), (0, 0, tau/8))
    p.box(BOOT, (0, .049, .149), (.018, .018, .006), (0, 0, tau/8))
    p.link(INK, (-.076, .046, .125), (-.213, -.123, .098), .025, .014, n=5)
    p.link(GOLD, (-.201, -.108, .101), (-.221, -.132, .096), .017, .008, n=5)
    p.link(BONE, (-.079, .047, .128), (-.046, .094, .139), .014, .012, n=5)
    p.link(BRASS, (-.092, .061, .128), (-.065, .04, .132), .011, n=5)
    if kind == 'archer':
        quiver(p)
    elif kind == 'rifle':
        p.box(HIDE, (.167, .036, .062), (.092, .103, .09), (0, .35, 0), bevel=.011)
        p.box(TAN, (.181, .059, .102), (.093, .052, .017), (0, .35, 0))
        p.box(GOLD, (.185, .038, .114), (.024, .023, .008), (0, .35, 0))
    else:
        # The gunner keeps a curved powder horn in a two-point sling.
        for s in (-1, 1):
            p.link(HIDE, (-.139, .283, s*.08), (-.038, .179, s*.132), .023, n=5)
            p.link(HIDE, (-.038, .179, s*.132), (.133, .044, s*.113), .023, n=5)
        p.link(HIDE, (-.139, .283, -.08), (-.139, .283, .08), .023, n=5)
        p.link(0xcc9e61, (.145, .025, .117), (.178, -.053, .1), .047, .032)
        p.link(BONE, (.178, -.053, .1), (.17, -.094, .039), .032, .011)
        p.link(BRASS, (.143, .031, .12), (.154, .007, .112), .048)
        p.link(BOOT, (.17, -.09, .044), (.167, -.098, .031), .015)
    return p


def quiver(p):
    a, b = Vector((-.145, .012, -.115)), Vector((.195, .369, -.116))
    p.link(HIDE, a, b, .053, .076, n=9)
    for t, r, color in ((.035, .059, BRASS), (.71, .074, TAN), (.9, .079, TAN), (.967, .079, GOLD)):
        p.link(color, a.lerp(b, t), a.lerp(b, t+.04), r, n=9)
    p.link(INK, b, b+(b-a)*.012, .066)
    for i in range(4):
        x, y = .282+.041*i, .562-.035*i
        start = Vector((.165+.017*i, .389-.017*i, -.115))
        end = Vector((x, y, -.12+.011*(i % 2)))
        p.link(OAK, start, end, .009, .008, n=5)
        p.link(0xbf4230, start.lerp(end, .88), end, .01, .008, n=5)
        for s in (-1, 1):
            p.oval(BONE, start.lerp(end, .695)+Vector((.012*s, -.012*s, 0)),
                   (.012, .059, .007), (0, 0, -.54-.17*i), n=4, rings=2)


def arrow():
    p = Part('gar-arrow')
    p.link(0xb77b3f, (0, 0, -.63), (0, 0, -.084), .011, .012, n=6)
    p.link(HIDE, (0, 0, -.138), (0, 0, -.09), .014, n=6)
    p.link(BRASS, (0, 0, -.121), (0, 0, -.112), .015, n=5)
    # Ridged steel broadhead and red-tipped vanes. The point is the origin
    # of the live projectile, and the same part comes to rest on the road.
    for s in (-1, 1):
        ridge, base = (0, .016*s, -.065), (0, 0, -.108)
        for side in (-1, 1):
            wing = (.036*side, 0, -.093)
            p.tri(STEEL if side*s < 0 else 0x8798a4, (0, 0, 0), ridge, wing)
            p.tri(0x536171, ridge, base, wing)
    for i in range(3):
        a = i*tau/3+.21
        def vane(r, z):
            return (r*sin(a), r*cos(a), z)
        p.quad(BONE, vane(.008, -.448), vane(.046, -.523), vane(.047, -.584), vane(.008, -.567))
        p.quad(0xd04725, vane(.008, -.567), vane(.047, -.584), vane(.042, -.613), vane(.008, -.602))
    return p


def bow(p):
    cord = Part('gar-bowstring')
    p.link(HIDE, (.127, .05, .454), (.127, .188, .454), .023)
    for s in (-1, 1):
        # A layered horn bow with recurved tips. The string runs to the
        # inside of each horn and can flex without distorting the limbs.
        edge = None
        for h, z, width, thickness, color in [
                (.049, .454, .021, .021, HIDE), (.068, .454, .024, .023, GOLD),
                (.129, .468, .023, .017, OAK), (.241, .453, .022, .015, OAK),
                (.337, .411, .02, .014, OAK), (.417, .331, .017, .013, OAK),
                (.459, .27, .015, .012, HIDE), (.477, .252, .015, .012, BRASS),
                (.505, .243, .012, .011, BONE), (.529, .257, .009, .009, BONE),
                (.551, .278, .004, .003, GOLD)]:
            x = .127 + .03*(h/.515)**2
            ring = [(x+width*u, .122+s*h, z+s*thickness*v) for u, v in
                    ((-1, .34), (0, 1), (1, .34), (1, -.62), (0, -.95), (-1, -.62))]
            if edge:
                for i in range(6):
                    c = 0xe7a358 if color == OAK and i in (1, 2) else color
                    p.quad(c, edge[i-1], edge[i], ring[i], ring[i-1])
            edge = ring
        p.face(GOLD, *ring)
        cord.link(0xfde5b5, (0, .515*s, 0), (0, 0, -.239), .0038, n=4)
        cord.link(TAN, (0, .046*s, -.218), (0, 0, -.239), .0052, n=4)
    return cord


def rifle(p, standing=False):
    # One pattern for the standing gun and the shoulder-fired one. On the
    # watchtower the pivot is the trigger hand. In battle it is the shoulder.
    def point(x, y, z):
        return (x-.105, z-.23, .093-y) if standing else (x, y, z)

    def link(color, a, b, r, end=None, n=6):
        p.link(color, point(*a), point(*b), r, end, n=n)

    # Dropped heel, concave wrist and a narrow fore-end. Painted ridges on
    # the upper flanks show the grain of polished walnut at game scale.
    old = None
    for z, x, y, w, h, color in [
            (-.085, .143, .08, .039, .054, BRASS), (-.069, .143, .08, .039, .054, GOLD),
            (.032, .139, .085, .037, .049, HIDE), (.135, .12, .095, .03, .028, HIDE),
            (.215, .105, .093, .032, .033, OAK), (.344, .105, .092, .029, .028, OAK),
            (.511, .105, .094, .023, .021, OAK), (.802, .105, .099, .016, .014, OAK)]:
        ring = [point(x+w*cos((i+.5)*tau/8), y+h*sin((i+.5)*tau/8), z) for i in range(8)]
        if old:
            for i in range(8):
                mult = (1, 1.4, 1.1, 1.25, 1, .84, .65, .71)[i]
                p.quad((color, mult), old[i-1], old[i], ring[i], ring[i-1])
        else:
            p.face(BRASS, *reversed(ring))
        old = ring
    p.face(BRASS, *ring)
    link(0x343546, (.105, .122, .202), (.105, .122, .908), .027, .018, n=9)
    for z, r in ((.346, .038), (.536, .032), (.769, .027)):
        link(GOLD, (.105, .111, z), (.105, .111, z+.018), r, n=8)
    link(STEEL, (.105, .122, .866), (.105, .122, .908), .022, .023, n=9)
    link(INK, (.105, .122, .908), (.105, .122, .91), .015, n=9)
    # Engraved lock plate, flint hammer and brass trigger guard.
    for s in (-1, 1):
        link(0x9ca9ae, (.105+s*.024, .113, .192), (.105+s*.026, .113, .302), .021, .017)
        link(BRASS, (.105+s*.039, .117, .216), (.105+s*.048, .117, .216), .011)
    link(BRASS, (.146, .12, .226), (.146, .164, .199), .013, .009)
    link(GOLD, (.146, .164, .196), (.146, .169, .224), .012)
    link(STEEL, (.146, .169, .219), (.146, .154, .24), .009, .005)
    guard = [(.204, .072), (.217, .045), (.276, .045), (.292, .07)]
    for (z, y), (v, h) in zip(guard, guard[1:]):
        link(BRASS, (.105, y, z), (.105, h, v), .006, n=4)
    link(INK, (.105, .072, .243), (.105, .052, .253), .006, n=4)


def palm(p, at, s=1):
    p.oval(SKIN, at, (.044, .049, .043), n=7, rings=4)
    x, y, z = at
    p.oval((SKIN, 1.08), (x-.028*s, y+.005, z+.02), (.021, .034, .02), n=5, rings=3)


def upper(p, kind, shoulder, elbow):
    v = Vector(elbow)-Vector(shoulder)
    origin, tilt = Vector(shoulder), along(v)
    cloth, coat = SHOULDER_CLOTH[kind], UNIFORMS[kind][0]
    # Keep the bright shoulder and its piping on the moving sleeve.
    previous = None
    for y, w, depth, color in [
            (-.049, .031, .03, cloth), (-.014, .069, .067, (cloth, 1.13)),
            (.051, .072, .071, cloth), (.066, .071, .07, BONE),
            (v.length, .052, .05, coat)]:
        ring = [origin + tilt @ Vector((w*sin(i*tau/8), y, depth*cos(i*tau/8))) for i in range(8)]
        if previous:
            seam(p, color, previous, ring)
        else:
            p.face(color, *reversed(ring))
        previous = ring
    p.face(coat, *ring)


def lower(p, kind, elbow, hand):
    v = Vector(hand)-Vector(elbow)
    coat, facing, _, _, trim = UNIFORMS[kind]
    d, tilt = v.length, along(v)
    p.profile(coat, elbow, [(-.041, .028, .028), (-.011, .056, .054),
                            (.073, .053, .052), (d-.03, .038, .041)], n=7, tilt=tilt)
    cuff = Vector(elbow)+v*.655
    p.taper(facing, cuff, .055, .044, .077, n=7, tilt=tilt)
    p.taper(trim, cuff+v*.097, .049, .048, .012, n=7, tilt=tilt)


def along(direction):
    return Vector((0, 1, 0)).rotation_difference(direction).to_matrix()


def pose(arm, forearm, base, wrist, side, group):
    # Arrange the editable pieces in Blender in the same stance as the rig.
    direction = Vector(wrist)
    axis = direction.normalized()
    u = (.205**2-.224**2+direction.length_squared)/(2*direction.length)
    outward = (Vector(side)-axis*axis.dot(side)).normalized()
    joint = axis*u+outward*sqrt(.205**2-u*u)
    arm.place(base, group, along(joint))
    forearm.place(Vector(base)+joint, group, along(direction-joint))


def marksman(x, kind, group):
    archer = kind == 'archer'
    arm, hand = Part('gar-'+kind+'-elbow'), Part('gar-'+kind+'-draw')
    upper(arm, kind, (0, 0, 0), (0, .205, 0))
    lower(hand, kind, (0, 0, 0), (0, .224, 0))
    palm(hand, (0, .224, 0))
    pose(arm, hand, (x+.166, .658, 0), (.012, .122, .006) if archer else (-.026, .087, .245),
         (1, .17, -.67) if archer else (.68, -1, -.28), group)
    p = Part('gar-'+kind+'-arms').place((x, .658, 0), group)
    elbow = (-.115, .022, .226)
    grip = (.123, .087, .451) if archer else (.079, .079, .441)
    upper(p, kind, (-.159, 0, 0), elbow)
    lower(p, kind, elbow, grip)
    palm(p, grip, -1)
    if archer:
        bow(p).place((x+.157, .78, .245), group)
        arrow().place((x+.157, .78, .636), group)
    else:
        rifle(p)
        charge = Part('gar-rifle-charge')
        charge.link(BONE, (0, 0, -.028), (0, 0, .046), .016, n=6)
        charge.link(BRASS, (0, 0, .038), (0, 0, .051), .017, n=6)
        charge.link(GOLD, (0, 0, .051), (0, 0, .065), .016, .009, n=6)
        charge.place((x+.177, .473, .068), group, (-tau/4, 0, -.1))
    return arm


def gunner(x, group):
    for s, name in ((-1, 'left'), (1, 'right')):
        p = Part('gar-cannon-'+name+'-arm')
        elbow, grip = (.057*s, -.143, .051), (.01*s, -.135, .254)
        upper(p, 'cannon', (0, 0, 0), elbow)
        lower(p, 'cannon', elbow, grip)
        palm(p, grip, s)
        p.place((x+s*.16, .658, 0), group)
    p = Part('gar-cannonball')
    p.oval(0x4a4541, (0, 0, 0), (.131, .131, .131), n=10, rings=6)
    p.place((x-.17, .131, .564), group)


def sentry(x, sleeve, jacket, hat):
    group = 'Watchman'
    jacket.place((x, .382, 0), group)
    hat.place((x, .703, .023), group, (.09, -.12, 0))
    shoe = Part('gar-watch-boot')
    boot(shoe)
    leg = Part('gar-watch-leg')
    leg.profile(INK, (0, 0, 0), [
        (0, .055, .057), (.067, .071, .07), (.123, .081, .079), (.211, .082, .082)], n=8)
    forearm, hand = Part('gar-watch-cuff'), Part('gar-watch-hand')
    lower(forearm, 'rifle', (0, 0, 0), (0, .224, 0))
    palm(hand, (0, 0, 0))
    for s in (-1, 1):
        shoe.place((x+s*.105, 0, 0), group, (0, s*.093, 0))
        leg.place((x+s*.105, .179, 0), group)
        pose(sleeve, forearm, (x+s*.166, .65, 0), (-s*.034, -.04, .257), (s*.84, -1, 0), group)
        hand.place((x+s*.132, .61, .257), group, (.56, -.25*s, -.18*s))
    gun = Part('gar-watch-rifle')
    rifle(gun, True)
    gun.place((x-.365, .32435, .058), group, along((-.135, 1, 0)))


legs = stance(False)
for position, role in ((-1.42, 'archer'), (-.47, 'rifle'), (.45, 'cannon')):
    name = role.title()
    (stance(True) if role == 'rifle' else legs).place((position, 0, 0), name)
    torso = jacket(role).place((position, .382, 0), name)
    head = face(role).place((position, .703, .023), name)
    if role == 'cannon':
        gunner(position, name)
    else:
        sleeve = marksman(position, role, name)
        if role == 'rifle':
            sentry(1.48, sleeve, torso, head)

save(__file__)
