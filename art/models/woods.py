"""Caucasus high forest. Local Y is the tree axis, one unit to the leader."""
import os
import subprocess
import sys
from array import array
from math import cos, sin, tau
from pathlib import Path
from random import Random
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save


def radial(point, angle, reach, height=0, across=0):
    x, y, z = point
    c, s = cos(angle), sin(angle)
    return x+c*reach-s*across, y+height, z+s*reach+c*across


def painted_face(part, color, points):
    part.face(color, *(v[0] for v in points))
    for _, uv, normal in points:
        part.uv.append(uv)
        part.normals.append(Vector(normal).normalized())


def spray(p, base, angle, length, rise, width, droop, curl, dye, light, broad):
    """A cambered blade with a raised midrib, rolled edges and a turned tip.
    The normal field belongs to the whole branch, including its underside.
    """
    def knot(u, v, reach, lift, spread, roll):
        x = reach*length
        z = spread*width+curl*reach**2
        y = rise*reach+lift*droop
        point = radial(base, angle, x, y, z)
        uv = (.005 + .49*u + (.5 if broad else 0), .005 + .49*v)
        normal = radial((0, 0, 0), angle, 1, .61+roll+.37*v, spread*.72)
        return point, uv, normal

    hub = knot(.5, .54, .58, .28, 0, .35)
    edge = [
        knot(.5, 0, 0, 0, 0, .06),
        knot(1, .024, .17, -.64, .83, 0),
        knot(1, .84, .83, -1.14, 1, .06),
        knot(.5, 1, 1, .14 if broad else -.15, 0, .29),
        knot(0, .84, .74, -.86, -.96, .08),
        knot(0, .024, .11, -.52, -.86, 0),
    ]
    for j, gain in enumerate((.62, .91, 1.24, 1.4, 1.08, .73)):
        painted_face(p, (dye, light*gain), (edge[j], edge[(j+1) % 6], hub))


def bole(p, rows, colors):
    """Fluted root collar and stripes of exposed bark on the sunward side."""
    n = len(colors)
    last = None
    for k, (center, radius) in enumerate(rows):
        ring = [radial(center, -.37-tau*i/n, radius*(.63 if not k and i%2 else 1))
                for i in range(n)]
        if last:
            for i, ink in enumerate(colors):
                j = (i+1) % n
                p.quad((ink, .58 if k == 1 else 1), last[i], last[j], ring[j], ring[i])
        last = ring


def fir(i, widths, levels, lean, sweep):
    rand = Random(5237+i).uniform
    name = f'woods-cedar-{i}'
    at = ((i-2)*.77, 0, -1.6)
    wood = Part(name+'-bark').place(at, 'Silver firs')
    crown = Part(name).place(at, 'Silver firs')
    bole(wood, [((0, -.091, 0), .054), ((0, .125, 0), .021),
                ((lean*.92, .93, 0), .0036)],
         [0x6C462D, 0x9E6C42, 0x50342A, 0x754F39, 0x493127])
    # Broken lower twigs show through the open skirts.
    for a, y in ((.1, .181), (3.53, .218)):
        x = lean*(y-.125)/.875
        wood.link(0x71492D, (x, y, 0), radial((x, y, 0), a, .058, -.028), .007, 0, 3)
    arms = [[], []]
    for k, (radius, y, count) in enumerate(zip(widths, levels, (6, 6, 6, 6, 4, 4, 4))):
        phase = k*2.35+rand(-.21, .21)
        for j in range(count):
            a = phase+tau*j/count+rand(-.2, .2)
            h = y+rand(-.031, .031)
            root = (lean*(h-.125)/.875, h, 0)
            length = radius*rand(.87, 1.13)*(1+sweep*cos(a))
            rise = radius*rand(-.58, -.21)+.018*(k/6)**2
            width = radius*rand(.72, .94)
            dye = (0x417068, 0x457569, 0x4D7B63, 0x527F5B)[k//2]
            arms[j%2].append((root, a, length, rise, width, radius*rand(.38, .62),
                              radius*rand(-.28, .26), dye, rand(.77, 1.23)))
    for j in range(4):
        arms[j%2].append(((lean*.82, .815, 0), j*tau/4, .039, .188-j*.008,
                          .061, .031, lean*.08, 0x598955, 1.16))
    # The first half alone retains the leader and all seven branch levels.
    for arm in arms[0]+arms[1]:
        spray(crown, *arm, False)


def birch(i, lean, span, top):
    rand = Random(1217+i).uniform
    at = ((i-1)*.92, 0, 0)
    name = f'woods-birch-{i}'
    wood = Part(name+'-bark').place(at, 'Birches')
    crown = Part(name).place(at, 'Birches')
    knee = (-.025, .24, .011)
    fork = (lean*.51, .465, -.024)
    tip = (lean, .773, .04)
    bole(wood, [((0, -.09, 0), .059), ((-.01, .115, 0), .023), (knee, .019),
                (fork, .014), (tip, .004)], [0x8B6E52, 0xD6BF9B, 0xA58569, 0xE2CCAC, 0x71503C])
    # A split leader and several bent lateral branches give each group of
    # leaves its own anchor, with small windows of sky between the groups.
    arms = [[], []]
    for j in range(12):
        t = j/11
        a = j*2.39+rand(-.25, .25)
        r = span*(1-.82*t**3)*rand(.68, 1.03)
        start = knee if j < 5 else fork
        end = radial((lean*t, .46+t*top, 0), a, r, rand(-.04, .025))
        elbow = radial(start, a, r*.52, (end[1]-start[1])*.34)
        wood.link(0x876144, start, elbow, .009, .006, 3)
        wood.link(0x674A36, elbow, end, .006, 0, 3)
        for q in range(4):
            angle = a+q*tau/4+rand(-.24, .24)
            size = rand(.097, .127)*(1-.18*t)
            base = radial(end, angle, -.25*size, -.036)
            color = (0xBC6928, 0xCF8230, 0xDF983D, 0xEDB845)[j//3]
            arms[q%2].append((base, angle, size*rand(1.09, 1.51), size*rand(.74, 1.69),
                              size, size*.53, size*rand(-.3, .33), color, rand(.86, 1.18)))
    for arm in arms[0]+arms[1]:
        spray(crown, *arm, True)


def scrub():
    bush = Part('woods-scrub').place((-1.69, 0, .07), 'Understorey', scale=(.3,)*3)
    # The outer leaves trail over the bank. Two upright shoots fill the centre.
    for i, (radius, height) in enumerate(((.86, .51), (.69, .6), (.77, .62), (.64, .71),
                                          (.79, .55), (.23, 1.03), (.33, .92))):
        a = 2.4*i
        def leaf(u, v, reach, rise, w):
            at = radial((0, -.15, 0), a, reach*radius, rise*height, w)
            return at, (.505+.49*u, .005+.49*v), radial((0, 0, 0), a, 1, .48+v*.63, w*1.35)
        mid = leaf(.5, .57, .74, .78, 0)
        left, right = leaf(0, 0, .14, .01, -.33), leaf(1, 0, .13, .04, .33)
        l, r = leaf(0, 1, 1, .88, -.55), leaf(1, 1, .91, 1, .49)
        color = 0x7E9040 if i%2 else 0x8F953F
        for vertices, gain in (((left, right, mid), .52), ((right, r, mid), .86),
                               ((r, l, mid), 1.61), ((l, left, mid), 1.08)):
            painted_face(bush, (color, gain), vertices)


def meadow(flowers):
    name = 'flowers' if flowers else 'grass'
    p = Part('woods-'+name).place((1.36 if flowers else 1.79, 0, .1),
                                  'Understorey', scale=(.29,)*3)
    # Bent fans open out from alternating sides of a single low root.
    for i, (a, x, z, width) in enumerate(((.63, -.14, -.04, .55), (-.94, .13, .09, .47))):
        def corner(u, t):
            side = (u-.5)*2
            point = radial((x, -.092, z), a, side*width*(.72+.35*t)+.079*t,
                           t*(.91+.1*i+.087*side), t*(.21-.12*abs(side)))
            uv = ((.505 if flowers else .005)+.49*u, .505+.49*t)
            return point, uv, radial((0, 0, 0), a, .28*side*t, 1, .18*t)
        dye = 0xFFEAC0 if flowers else (0x9BAB53 if i else 0xA7A852)
        steps = 2 if flowers else 1
        for j in range(steps):
            v, w = j/steps, (j+1)/steps
            painted_face(p, (dye, 1+.08*j), (corner(v, 0), corner(v, 1), corner(w, 1), corner(w, 0)))


def classic_pine(name, ink, lean, skirts):
    p = Part(name).place((lean*19, 0, 1.6), 'Classic')
    bole(p, [((0, -.097, 0), .048), ((lean*.4, .49, 0), .012)],
         [0x4E3425, 0x95623C, 0x583D2A, 0x62402F, 0x775033])
    for k, (y, width, high) in enumerate(skirts):
        pivot = (lean*y, y, 0)
        top = (lean*high, high, 0)
        n = (10, 8, 8, 6)[k]
        ring = [radial(pivot, -tau*i/n+k*1.78, width*(.74 if i%2 else 1),
                       (.044 if i%2 else -.029)+.024*sin(i*1.9+k)) for i in range(n)]
        for i in range(n):
            lo, hi = ring[i], ring[(i+1) % n]
            p.tri((ink[k], (.82, 1.25, .97, .68)[i%4]), lo, hi, top)
            # Only the lowest tier is visible from below on the classic map.
            if not k:
                p.tri((ink[k], .46), hi, lo, (lean*y, y+.061, 0))


def classic_orchard(name, x, palette):
    p = Part(name).place((x, 0, 1.6), 'Classic')
    knee = (-.032, .32, .018)
    bole(p, [((0, -.09, 0), .062), (knee, .042), ((.041, .72, 0), .018)],
         [0x71402C, 0x835235, 0x57341E, 0xA96936, 0x65432F])
    for j in range(5):
        a = j*2.41
        center = radial((0, .545+j*.047, 0), a, .171 if j < 4 else .033)
        if j < 4:
            p.link(0x815134, knee, center, .022, 0, 3)
        w = .15 if j < 4 else .19
        base = radial(center, a, 0, -.154)
        top = radial(center, a, w*.32, w*1.34)
        low = [radial(center, a-i*tau/5, w*(1+.11*cos(i*2.41)), -.048) for i in range(5)]
        high = [radial(center, a-(i-.33)*tau/5, w*.91, w*(.45+.23*sin(i*1.9))) for i in range(5)]
        for i in range(5):
            u = (i+1)%5
            p.tri(palette[0], low[u], low[i], base)
            p.quad((palette[1], .75+.13*((i+j)%4)), low[i], low[u], high[u], high[i])
            p.tri((palette[2], .84+.23*(i%2)), high[i], high[u], top)


def classic_meadow():
    for flowers in (False, True):
        p = Part('woods-daisy' if flowers else 'woods-blades').place(
            (.28 if flowers else -.28, 0, 1.6), 'Classic', scale=(.22,)*3)
        for i, (a, h) in enumerate(((.34, .57), (2.76, .74), (4.39, .87))):
            root = radial((0, -.13, 0), a, .17)
            p.tri((0x94A844, .73+.17*i), radial(root, a, 0, 0, .23),
                  radial(root, a, 0, 0, -.23), radial(root, a, .51, h+.16))
        if flowers:
            p.tri(0x698644, (-.076, -.11, 0), (.064, -.11, 0), (0, .93, 0))
            p.tri(0x78913A, (0, -.11, .069), (0, -.11, -.073), (0, .93, 0))
            for j in range(5):
                a = j*tau/5
                p.tri(0xFFF2C9 if j%2 else 0xFBD273, (0, .82, 0),
                      radial((0, .91, 0), a, .336, 0, .18), radial((0, .91, 0), a, .288, .051, -.18))


def leaf():
    p = Part('woods-leaf').place((0, .22, 1.6), 'Understorey', scale=(2,)*3)
    ridge = (0, .01, -.004)
    edge = [(0, 0, -.077), (-.024, -.004, -.039), (-.039, .004, .017),
            (-.02, .001, .049), (.001, .003, .061), (.023, -.006, .048),
            (.039, .005, .012), (.02, -.002, -.032)]
    for j in range(len(edge)):
        p.tri(0xFFF4BC if j < 4 else 0xE0B68A, edge[j], edge[(j+1)%len(edge)], ridge)
    p.tri(0xB07948, (-.004, .004, .057), (.004, .003, .057), (.005, -.002, .081))


def pack_atlas():
    # Keep one atlas definition in the game. Pack a preview into the editable
    # scene only, so the GLB never duplicates the game's cutout texture.
    code = "import {sprays} from './src/argun/botany.js'; process.stdout.write(sprays().image.data)"
    data = subprocess.check_output(['node', '--input-type=module', '-e', code],
                                   cwd=Path(__file__).resolve().parents[2])
    image = bpy.data.images.new('Botany', width=512, height=512, alpha=True)
    image.colorspace_settings.name = 'Non-Color'
    pixels = array('f', (value/255 for y in reversed(range(512)) for value in data[y*2048:(y+1)*2048]))
    image.pixels.foreach_set(pixels)
    image.pack()
    mat = bpy.data.materials['Paint'].copy()
    mat.name = 'Foliage'
    nodes = mat.node_tree.nodes
    shader = nodes['Principled BSDF']
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.location = (-780, -40)
    paint = next(n for n in nodes if n.type == 'VERTEX_COLOR')
    mix = nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1
    mix.location = (-310, 210)
    link = mat.node_tree.links.new
    link(tex.outputs['Color'], mix.inputs[1])
    link(paint.outputs[0], mix.inputs[2])
    link(mix.outputs[0], shader.inputs['Base Color'])
    link(tex.outputs['Alpha'], shader.inputs['Alpha'])
    for obj in bpy.context.scene.objects:
        if obj.data.uv_layers:
            obj.data.materials[0] = mat
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.shading.type = 'MATERIAL'
                area.spaces.active.region_3d.view_rotation = Euler((.91, 0, .09)).to_quaternion()
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)


fir(0, (.191, .201, .168, .143, .124, .103, .071), (.32, .44, .54, .65, .73, .81, .894), .014, .02)
fir(1, (.218, .237, .216, .171, .148, .124, .081), (.31, .4, .52, .6, .69, .802, .898), -.029, -.03)
fir(2, (.183, .215, .193, .162, .158, .098, .066), (.27, .39, .513, .612, .73, .8, .874), .042, .12)
fir(3, (.172, .202, .184, .171, .148, .127, .074), (.35, .43, .56, .64, .7, .816, .87), -.058, -.21)
fir(4, (.203, .219, .215, .18, .133, .107, .073), (.299, .41, .523, .631, .721, .79, .89), .054, .16)
birch(0, .063, .19, .422)
birch(1, -.081, .205, .379)
birch(2, .026, .174, .465)
scrub()
meadow(False)
meadow(True)
classic_pine('woods-fir', (0x254E3E, 0x386F4D, 0x4D834C, 0x69A05D), -.038,
             ((.19, .218, .54), (.358, .197, .711), (.548, .158, .842), (.723, .123, 1)))
classic_pine('woods-spruce', (0x264E49, 0x336854, 0x40775C, 0x589263), .039,
             ((.264, .211, .58), (.415, .18, .705), (.53, .141, .859), (.67, .118, 1)))
classic_orchard('woods-orchard', -1.55, (0x768530, 0xB3B63E, 0xD3CA52))
classic_orchard('woods-maple', 1.55, (0xAA4C1B, 0xE18B26, 0xF8B949))
classic_meadow()
leaf()
save(__file__)
pack_atlas()
