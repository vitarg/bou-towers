"""The Argun valley animals. Y up, eagle and sheep face +Z, swift faces +X."""

import os
import sys
from math import cos, sin, tau

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save


def section(z, y, w, h, count):
    return [(w * cos(i * tau / count), y + h * sin(i * tau / count), z)
            for i in range(count)]


def join(part, first, last, colors):
    for i in range(len(first)):
        j = (i + 1) % len(first)
        part.quad(colors[i % len(colors)], first[i], first[j], last[j], last[i])


def quill(part, base, tip, width, colors, curve=0):
    """Cambered vane with a clipped outer edge and a folded, tapered tip."""
    x, y, z = base
    dx, dy, dz = (b - a for a, b in zip(base, tip))
    k = width / (dx * dx + dz * dz) ** .5

    def at(t, side, height=0):
        w = k * (side + curve * t * (1 - t))
        return (x + dx * t - dz * w, y + dy * t + width * height, z + dz * t + dx * w)

    crown, rib = at(0, 0, .20), at(.66, 0, .19)
    for side, color in zip((-1, 1), colors):
        shoulder = at(.64, side)
        edge = at(.91 if side < 0 else .84, .74 * side)
        def face(*points):
            part.face(color, *(points if side > 0 else reversed(points)))
        face(crown, at(0, side * .59), shoulder, rib)
        face(rib, shoulder, edge, tip)


def covert(part, base, tip, width, color, arch=0):
    """Short, overlapping shield-shaped feathers on the upper wing."""
    x, y, z = base
    u, v, w = tip
    dx, dz = u - x, w - z
    k = width / (dx * dx + dz * dz) ** .5
    h = .4 * y + .6 * v + arch
    a = (x + .58 * dx, h + width * .20, z + .58 * dz)
    for side in (-1, 1):
        r = side * k
        edge = (x + .6 * dx - r * dz, h, z + .6 * dz + r * dx)
        points = (base, (x - r * dz * .59, y, z + r * dx * .59), edge, a)
        part.face((color, 1 if side > 0 else .76), *(points if side > 0 else reversed(points)))
        part.tri((color, .88), a, edge if side > 0 else tip, tip if side > 0 else edge)


def eagle():
    body, wing, hand = Part('eagle-body'), Part('eagle-wing'), Part('eagle-hand')
    body.place((0, 1.26, 0), 'Golden eagle')
    for s in (-1, 1):
        wing.place((0, 1.26, 0), 'Golden eagle', scale=(s, 1, 1))
        hand.place((s * .7, 1.26, 0), 'Golden eagle', scale=(s, 1, 1))

    # Dark chest lit by the ochre nape. The crown is a single unmarked volume.
    chest = (0x6B412C, 0x7C4B2D, 0x855736, 0x7C4B2D, 0x6B412C,
             0x593929, 0x5E4034, 0x71503D, 0x5E4034, 0x593929)
    back = section(-.363, .012, .038, .034, 10)
    body.face(0x44332C, *reversed(back))
    for z, y, w, h, tones in [
        (-.218, .008, .124, .090, (0x4C362E,)),
        (-.055, -.002, .167, .142, chest),
        (.102, .008, .155, .136, chest),
        (.218, .035, .105, .096, (0xB07339,) * 5 + (0x75452A,) * 5),
        (.310, .048, .096, .091, (0xAD6C33,)),
        (.372, .046, .080, .073, (0xAD6C33,)),
        (.405, .044, .049, .045, (0xAD6C33,)),
        (.416, .044, 0, 0, (0xAD6C33,)),
    ]:
        ring = section(z, y, w, h, 10)
        join(body, back, ring, tones)
        back = ring
    for i in range(-2, 3):
        d = abs(i)
        covert(body, (.027*i, .111-.012*d, .245), (.060*i, .138-.019*d, -.044+.035*d),
               .045, (0xE4A553, 0xD29044, 0xBA7336)[d], .015)
    for i in range(-4, 5):
        d = abs(i)
        quill(body, (.019*i, -.010, -.226), (.055*i, -.038-.006*d, -.693+.005*d*d),
              .040, (0x322B2E, 0x463637), .17*i)
        covert(body, (.015*i, .050-.004*d, -.242), (.047*i, -.012-.005*d, -.551+.005*d*d),
               .034, (0xB58B5F, 0xC29867, 0xB68958)[d % 3])

    # The leading edge is rounded; the back tapers to a knife edge under the coverts.
    def airfoil(part, rows):
        tones = (0xC28A4D, 0x9E693B, 0x835032, 0x573B31, 0x47312B, 0x6C4732, 0x91603D)
        previous = None
        for x, z, y, chord, rise in rows:
            rib = [(x, y + rise * h, z - chord * t) for t, h in (
                (0, 0), (.12, .74), (.39, 1), (.78, .68), (1, -.08), (.62, -.54), (.16, -.47))]
            if previous:
                join(part, rib, previous, tones)
            else:
                part.face(tones[-1], *rib)
            previous = rib
        part.face(tones[-1], *reversed(previous))

    airfoil(wing, [(.062, .170, .032, .37, .077), (.30, .148, .023, .36, .074),
                   (.49, .177, .031, .34, .058), (.715, .240, .025, .32, .053)])
    airfoil(hand, [(-.036, .224, .024, .316, .053), (.114, .244, .028, .265, .047),
                   (.27, .218, .041, .179, .031), (.403, .161, .044, .079, .016)])
    for i in range(8):
        x = .083 + i * .079
        quill(wing, (x, .012, -.065+i*.009), (x+.091, -.048, -.341-.05*sin(i*.45)),
              .059, (0x392D30, 0x543E38), -.75)
        covert(wing, (x, .063, .019+i*.011), (x+.061, -.003, -.247-.037*sin(.55*i)),
               .058, (0x9D623A, 0xA96F40, 0x90603B)[i % 3], .030)
        covert(wing, (x, .074-.004*i, .105+.004*i), (x+.033, .075-.003*i, -.176+.005*i),
               .053, (0xBB7B3E, 0xBC7A44, 0xC5874C)[i%3], .024)
    # Long splayed fingers continue beyond the wrist. Each tip curls up separately.
    for i, (x, y, z) in enumerate([
        (.188, -.048, -.356), (.359, -.035, -.353), (.503, -.009, -.304),
        (.616, .028, -.224), (.689, .061, -.112), (.708, .083, .020),
        (.670, .096, .132), (.557, .086, .210),
    ]):
        base = (.009+i*.036, .013+i*.003, -.047+i*.034)
        quill(hand, base, (x, y, z), .068-i*.002, (0x30292E, 0x473737), -1.32)
        if i < 7:
            covert(hand, (base[0], base[1]+.030, base[2]+.012),
                   (.56*x, y*.60+.014, .56*z+.44*base[2]), .058, (0x92613C, 0x775039)[i%2], .011)


def sheep():
    body, head = Part('sheep-body'), Part('sheep-head')
    thigh, shin = Part('sheep-thigh'), Part('sheep-shin')
    body.place((0, .462, 1.10), 'Hill sheep')
    head.place((0, .462, 1.344), 'Hill sheep', tilt=(-.38, 0, 0))
    for x in (-.128, .128):
        for side in (-1, 1):
            thigh.place((x, .426, 1.10 + side * .212), 'Hill sheep',
                        tilt=(-.13 * side, 0, 0), scale=(1, .215, 1))
            shin.place((x, .213, 1.10 + side * .240), 'Hill sheep',
                       tilt=(.13 * side, 0, 0), scale=(1, .215, 1))

    # Stagger the peaks of each row of wool on a continuous skin.
    cream = (0xFFF9E6, 0xFFF2D3, 0xFFFAEC, 0xFFEDC4)
    flax = (0xFAE6C7, 0xFFEECD, 0xF9E8C9, 0xF5DFBD)
    shade = (0xC5AC92, 0xD5BFA2, 0xD1B89C, 0xE2CCAF)
    last = None
    for band, (z, y, w, h, light) in enumerate([
        (-.460, .033, .075, .093, .80), (-.404, .035, .187, .185, .91),
        (-.341, .028, .240, .230, 1), (-.288, .026, .234, .221, .84),
        (-.182, .015, .279, .267, 1), (-.102, .017, .266, .248, .89),
        (.001, .011, .298, .274, 1), (.086, .009, .268, .249, .91),
        (.175, .013, .282, .261, 1), (.244, .020, .239, .226, .87),
        (.319, .017, .244, .220, 1), (.392, .006, .180, .171, .94),
        (.440, .003, .079, .102, .88),
    ]):
        ring, tones = [], []
        for i in range(16):
            a = tau * i / 16 + .10*sin(2.42*band)
            lock = cos(6*a + 1.87*band)
            bulge = 1 + .065*lock
            ring.append((cos(a)*w*bulge, y+sin(a)*h*bulge, z+.021*lock))
            altitude = sin(a+tau/32)
            colors = cream if altitude > .25 else shade if altitude < -.62 else flax
            tones.append((colors[(i + band//2) % 4], light))
        if last:
            join(body, last, ring, tones)
        else:
            body.face(0xE3C9AB, *reversed(ring))
        last = ring
    body.face(0xF5DEB5, *last)
    # Heavy woolly tail, tucked in at the waist.
    body.profile(0xFFF2D4, (0, 0, -.423), [
        (-.122, .036, .038, -.060), (-.063, .082, .076, -.047),
        (.044, .079, .062, -.019), (.090, .051, .041, .011),
    ], n=7)

    # Curved neck and a dark, continuous head. No markings on the front.
    head.profile(0xF7E1B8, (0, 0, .123), [
        (-.195, .087, .108), (-.092, .176, .158), (.040, .185, .181),
        (.153, .131, .134), (.175, .070, .105),
    ], n=8)
    last = None
    for z, w, h in [(-.146, .070, .086), (-.066, .137, .135), (.018, .139, .144),
                    (.109, .114, .118), (.167, .084, .080), (.197, .048, .047), (.206, 0, 0)]:
        ring = [(x, -.032 + y*cos(.81) - z*sin(.81), .331 + z*cos(.81) + y*sin(.81))
                for x, y, z in section(z, 0, w, h, 9)]
        if last:
            join(head, last, ring, (0x483633,))
        else:
            head.face(0x483633, *reversed(ring))
        last = ring
    head.profile(0xFFF7E5, (0, 0, .242), [
        (.056, .113, .106), (.103, .154, .140), (.166, .123, .101),
        (.197, .056, .051, -.015),
    ], n=9)
    for s in (-1, 1):
        # Drooping ears with a folded rim. Cross-sections run from root to tip.
        last = None
        for x, y, z, h, d in [(.098, .051, .28, .024, .031), (.188, .047, .223, .042, .076),
                              (.250, .009, .182, .028, .053), (.275, -.033, .172, .009, .018)]:
            ring = [(x*s, y+h*dy, z+d*dz) for dy, dz in
                    [(1, 0), (0, 1), (-.65, .71), (-1, -.5), (.31, -1)]]
            if last:
                first, second = (last, ring) if s > 0 else (ring, last)
                join(head, first, second, (0x57403A, 0x49332C, 0x382927, 0x382927, 0x57403A))
            last = ring
        head.face(0x382927, *(last if s > 0 else reversed(last)))

    # Unit-length leg segments, scaled between joints by the terrain solver.
    thigh.profile(0xE7CEA8, (0, 0, 0), [
        (-1.04, .044, .046), (-.82, .063, .067), (-.48, .094, .090), (0, .083, .091),
    ], n=6)
    shin.profile(0x5D4639, (0, 0, 0), [
        (-.89, .035, .041), (-.43, .033, .037, -.008), (-.11, .047, .049),
        (.044, .042, .043),
    ], n=6)
    shin.profile(0x30292A, (0, 0, .009), [
        (-1, .050, .064, .010), (-.92, .049, .064, .009), (-.736, .037, .042, -.007),
    ], n=6)


def swift():
    bird = Part('swift')
    bird.place((1.14, 1.22, 1.10), 'Swift')
    # This species banks around its longitudinal X axis in the flight shader.
    # The shoulders and wrists sit exactly on its two span thresholds.
    crown, chin, back = (.112, .023, 0), (.112, -.014, 0), (.045, .046, 0)
    belly, rump = (.030, -.043, 0), (-.085, .018, 0)
    keel, fork = (-.090, -.011, 0), (-.119, .011, 0)
    for s in (-1, 1):
        def patch(color, *pts):
            bird.face(color, *(pts if s > 0 else reversed(pts)))

        temple = (.112, .004, .023*s)
        shoulder, hip = (.021, .009, .048*s), (-.081, .006, .028*s)
        patch(0x384954, crown, back, temple)
        patch(0x384954, crown, temple, chin)
        patch(0x384954, chin, temple, belly)
        patch(0x415767, temple, back, shoulder)
        patch(0x465E66, temple, shoulder, belly)
        patch(0x2F4251, back, rump, hip, shoulder)
        patch(0x526B71, belly, shoulder, hip, keel)
        patch(0x2F3D47, rump, fork, hip)
        patch(0x2F3D47, hip, fork, keel)
        patch(0x273342, hip, (-.193, .022, .059*s), fork)

        wrist, elbow = (.076, .049, .171*s), (-.072, .023, .149*s)
        ridge, trailing = (.032, .047, .240*s), (-.052, .024, .208*s)
        finger, primary = (-.040, .037, .311*s), (-.078, .019, .286*s)
        tip = (-.162, .017, .368*s)
        patch(0x496678, shoulder, elbow, wrist)
        patch(0x314155, shoulder, hip, elbow)
        patch(0x466176, wrist, trailing, ridge)
        patch(0x314256, wrist, elbow, trailing)
        patch(0x394F60, ridge, primary, finger)
        patch(0x2A3948, ridge, trailing, primary)
        patch(0x2B3846, finger, primary, tip)
        patch(0x293847, primary, trailing, (-.141, .012, .327*s))
        patch(0x283645, trailing, elbow, (-.116, .012, .240*s))


eagle()
sheep()
swift()
save(__file__)
