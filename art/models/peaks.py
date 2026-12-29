"""Folded slate escarpments, a hanging glacier and wind-shaped treeline firs."""
import os
import sys
from math import pi, sin
from random import Random
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save


def stitch(part, upper, lower, ice=False):
    """Split each bed along its shallower diagonal. Paint snow on the shelves."""
    for a, b, c, d in zip(upper, lower, lower[1:], upper[1:]):
        facets = ((a, b, c), (c, d, a)) if (c-a).length < (b-d).length else ((a, b, d), (d, b, c))
        for u, v, w in facets:
            normal = (v-u).cross(w-u).normalized()
            y = (u.y+v.y+w.y)/3
            if ice:
                light = normal.y + .28*(y+.45)
                ink = (0xF5FAFC if light > .74 else 0xC2DCE6 if light > .47 else
                       0x87A4B7 if light > .31 else 0x536777 if light > .08 else 0x394751)
            elif y < -.32 and normal.y > .48:
                ink = 0x677452 if normal.y > .74 else 0x535D4E
            elif normal.y > .71:
                ink = 0x9B9786 if y < -.13 else 0xB6B6A9
            else:
                ink = 0x697176 if normal.y > .32 else 0x495563
            part.tri(ink, u, v, w)


def finish(part):
    # Leave broad flutes in the lighting normals, finer chips in the face normals.
    field = [Vector() for _ in part.vertices]
    points = list(map(Vector, part.vertices))
    for a, b, c in part.faces:
        n = (points[b]-points[a]).cross(points[c]-points[a]).normalized()
        for i in (a, b, c):
            field[i] += n
    for n in field:
        n.normalize()
    part.normals = [field[i] for face in part.faces for i in face]
    return part


def spur(k, lean, teeth, flutes):
    """Both side seams run from y=0 to -1. Only the interior fans out."""
    part = Part(f'peaks-spur-{k}')
    rand = Random(417+k).uniform
    beds = [0, .036, .081, .155, .217, .288, .38, .49, .63, .80, 1]
    ledges = [0, .017, -.005, .006, -.018, .003, .026, .004, .022, 0, 0]
    for j, t in enumerate(beds):
        row = []
        for i, (tooth, flute) in enumerate(zip(teeth, flutes)):
            u = i/(len(teeth)-1)
            if i in (0, len(teeth)-1):
                row.append(Vector((u, -t, t)))
                continue
            taper = sin(pi*u)
            drift = lean*sin(4.6*t)+.044*sin(7*t+6*u)
            x = u+drift*taper+rand(-.012, .012)
            y = -t+.0075*tooth*(1-t)**3+rand(-.009, .009)
            # Narrow fluting gives way to wider fans of scree at the toe.
            rib = .01*flute*(.28+.51*sin(3.23*t))
            fan = .076*sin(9*u+3*t+k)*taper*t
            z = t + rib + fan + ledges[j]*taper + rand(-.018, .018)
            row.append(Vector((x, y, z)))
        if j:
            stitch(part, above, row)
        above = row
    return finish(part)


# Slanted comb, double buttress, talus tongue, split tower, broad saddle.
spurs = [
    spur(0, .15, [0, 1, 0, 3, 5, 2, 4, 1, 0, -3, 0, -1, 1, 0, 0],
                 [0, 3,-4,-1,10, 4, 8, 2,-2, -8, 1, -3, 4, 2, 0]),
    spur(1,-.12, [0,-1, 2, 3, 2,-1,-3, 1, 3, 5, 3, 4, 2, 1, 0],
                 [0,-4, 0,10, 4,-1,-6,-2, 1, 7, 4,11, 6, 2, 0]),
    spur(2, .06, [0,-2,-1,-4,-2, 1, 3, 2, 5, 2, 1, 0,-1,-3, 0],
                 [0, 0, 2,-3,-5, 1, 9, 6,14, 8, 5,-3,-4,-6, 0]),
    spur(3,-.17, [0, 2, 1, 3, 4, 1, 2,-3,-1,-2, 1, 4, 2, 3, 0],
                 [0, 3, 2, 6, 9, 4, 0,-7,-5,-6, 1, 9, 4, 5, 0]),
    spur(4, .08, [0, 1,-2, 0,-2,-5,-4,-6,-3,-4,-2, 2, 0, 2, 0],
                 [0, 5,-1, 3,-3,-6,-4,-7,-1, 0, 4,10, 1, 3, 0]),
]


def glacier(name, spine, cut, drift):
    """Cross sections from the lee rim to the moraine, in summit-local space.
    Each pin sets the altitude, overhang and reach of one rock rib or chute.
    """
    part = Part('peaks-'+name)
    rand = Random(931+cut).uniform
    lines = []
    for a, b in zip(spine, spine[1:]):
        for j in range(cut):
            f = j/cut
            x, y, z, reach = [(.01*((1-f)*m+f*n)) for m, n in zip(a, b)]
            if j:
                y += rand(-.021, .002)
                z += rand(-.022, .022)
                reach += rand(-.074, .074)
            lines.append((x, y, z, reach))
    lines.append([v*.01 for v in spine[-1]])
    # Paired narrow beds form cornices above the steep walls. Farther down,
    # the exposed rock gives way to long sweeps of glacial debris.
    beds = [
        (0, 0), (.014, .043), (.042, .049), (.089, .073), (.106, .12),
        (.17, .147), (.25, .184), (.269, .248), (.324, .28), (.39, .313),
        (.437, .396), (.465, .433), (.536, .469), (.63, .55), (.777, .72), (1, 1),
    ]
    for j, (fall, forward) in enumerate(beds):
        row = []
        for u, h, lip, toe in lines:
            if not j:
                row.append(Vector((u, h, lip)))
                continue
            fold = sin(6*u+fall*2.7)*.044 + sin(14*u-3*fall)*.018
            sweep = sin(pi*fall)
            x = u + drift*fall + fold*sweep + rand(-.006, .006)
            y = h-(1+h)*fall + (fold*.6+rand(-.016, .016))*sweep
            z = lip+(toe-lip)*forward + fold*sweep + rand(-.012, .012)
            row.append(Vector((x, y, z)))
        if j:
            stitch(part, above, row, True)
        else:
            crest = row
        above = row
    # The far face is only seen over the lip and in the Blender turntable.
    back = [Vector((x+drift, -1, -.6*toe)) for x, _, _, toe in lines]
    stitch(part, crest[::-1], back[::-1], True)
    return finish(part)


# The dominant horn has a sheer left wall, a thin ice lip at the high point,
# a recessed snowy bowl and a second, lower tooth to the right.
horn = glacier('horn', [
    (-100,-83,-14,18), (-82,-66,-9,42), (-67,-58,7,65), (-55,-49,-10,49),
    (-49,-35, 3,91), (-37,-32,7,77), (-34,-29,-6,49), (-28,-31,-9,55),
    (-22,-23, 8,86), (-16,-22,4,70), (-11,-17,-3,64), (-6,-5,5,111),
    (0,0,0,96), (6,-3,-5,83), (11,-10,-14,70), (17,-9,-18,64),
    (23,-16,-6,88), (29,-13,2,111), (36,-25,-7,79), (43,-31,5,97),
    (49,-30,3,102), (58,-42,-7,65), (65,-49,0,84), (77,-54,-6,56),
    (87,-73,-14,32), (100,-84,-16,18),
], 4, .24)
shoulder = glacier('shoulder', [
    (-100,-87,-7,18), (-78,-60,3,57), (-64,-49,-2,49), (-54,-32,11,93),
    (-45,-33,0,84), (-34,-22,-9,63), (-22,-14,4,95), (-17,-6,6,112),
    (-9,-9,-2,71), (0,0,0,81), (14,-13,-5,64), (23,-29,2,88),
    (31,-28,3,94), (45,-38,-4,56), (58,-45,1,86), (69,-63,-5,66),
    (81,-67,-6,49), (100,-85,-19,18),
], 2, -.29)
blade = glacier('blade', [
    (-100,-85,-12,16), (-76,-68,-7,45), (-67,-49,0,64), (-45,-44,7,87),
    (-31,-37,-2,58), (-27,-24,8,90), (-9,-11,-6,71), (0,0,0,111),
    (8,-8,3,91), (18,-28,-7,57), (33,-39,1,76), (43,-37,4,87),
    (59,-54,-4,56), (72,-61,2,62), (100,-83,-8,18),
], 2, .11)


def fir(k, lean, width):
    """Three folded fans. The leader and leeward boughs break the silhouette."""
    p = Part(f'peaks-fir-{k}')
    for j, (top, bottom, spread) in enumerate([(1, .52, .54), (.78, .23, .79), (.56, -.12, 1)]):
        r = width*spread
        tip = (top*lean, top, .024*j)
        left = (lean*bottom-r, bottom, .01*j)
        right = (lean*bottom+r, bottom+.047*(k-1), .01*j)
        fold = (-lean*.7, bottom+.054, r*.93)
        p.tri([0x3E6550, 0x305345, 0x24453B][j], tip, left, fold)
        p.tri([0x284837, 0x203F37, 0x16312D][j], tip, fold, right)
        if j:
            p.tri(0x1B3B30, tip, right, (0, bottom, -r*.96))
    return p


firs = [fir(0, .042, .218), fir(1, -.031, .172), fir(2, -.06, .237)]
horn.place((0, 23.77, -32), 'Glacier', scale=(17.64, 22.17, 17.43))
shoulder.place((-5.76, 20.08, -34.3), 'Glacier', scale=(12.4, 18.48, 14.4))
blade.place((-3.29, 17.17, -26.9), 'Glacier', scale=(9.1, 15.57, 9.72))
blade.place((3.82, 18.19, -29.1), 'Glacier', scale=(8.82, 16.59, 11.63))
shoulder.place((12.1, 16.75, -37.32), 'Glacier', scale=(10.94, 15.15, 15.1))
for i, spur in enumerate(spurs):
    x = i*8-20
    spur.place((x, 6, -8), 'Pass', scale=(8, 10, 10))
    for j, (u, y, z) in enumerate(spur.vertices):
        if -.51 < y < -.17 and j % 3 == 1:
            h = .95+sin(j*3.79)*.33
            firs[(j//3) % 3].place((x+8*u, 6+10*y, -8+10*z), 'Timberline', scale=(h, h, h))

save(__file__)
