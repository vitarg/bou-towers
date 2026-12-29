"""Zelimkhan's costume and equipment in Blender coordinates, in metres.

The character looks down -Y. Each row of a loft is a loop of editable edges.
Colour is painted on corners so folds can have sharp, contrasting edges.
"""
from math import cos, sin, tau

import bpy
from mathutils import Vector


SKIN, HAND = 0xed9b54, 0xd88749
INK, BEARD, LOCK = 0x25191b, 0x392524, 0x563832
FELT, PLUM, PILE = 0x2d2332, 0x433345, 0x584355
NAVY, COAT, BRAID = 0x17223f, 0x283e6e, 0x5475a2
CREAM, LINEN, HONEY = 0xffedbb, 0xf3cb86, 0xc28b50
LEATHER, SADDLE, HIDE = 0x542a22, 0x884a30, 0x311e23
BRASS, GOLD, EDGE = 0xbb7034, 0xe7a648, 0xffda85
IRON, STEEL, SILVER = 0x353c50, 0x8795ac, 0xc5d5e0
METALS = {BRASS, GOLD, EDGE, IRON, STEEL, SILVER}


def material(name, metal, rough):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    paint = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Paint"
    paint.location = (-500, 300)
    mat.node_tree.links.new(paint.outputs["Color"], shader.inputs["Base Color"])
    return mat


def mix(a, b, t):
    if t <= 0:
        return {a: 1.0}
    if t >= 1:
        return {b: 1.0}
    return {a: 1.0 - t, b: t}


def joint(a, b, low, high):
    return lambda x, y, z: mix(a, b, (z-low)/(high-low))


class Piece:
    def __init__(self, bone=None):
        self.bone = bone
        self.vertices = []
        self.weights = []
        self.faces = []
        self.paint = []

    def point(self, xyz):
        self.vertices.append(xyz)
        if self.bone:
            self.weights.append(self.bone(*xyz) if callable(self.bone) else {self.bone: 1})
        return len(self.vertices)-1

    def face(self, color, indices):
        self.faces.append(indices)
        self.paint.append((color, int(color in METALS)))

    def loft(self, loops, colors, caps=True):
        rings = [[self.point(p) for p in row] for row in loops]
        n = len(rings[0])
        if isinstance(colors, int):
            colors = [colors] * (len(rings)-1)
        if caps:
            self.face(colors[0], rings[0][::-1])
            self.face(colors[-1], rings[-1])
        for lower, upper, color in zip(rings[:-1], rings[1:], colors, strict=True):
            for i in range(n):
                self.face(color, (lower[i-1], lower[i], upper[i], upper[i-1]))

    def profile(self, colors, rows, n=12, warp=None, caps=True):
        """Rows: height, half-width, depth radius, optional Y and X offsets."""
        loops = []
        for j, (z, rx, ry, *offset) in enumerate(rows):
            cy, cx = (offset + [0, 0])[:2]
            row = []
            for i in range(n):
                a = tau*i/n
                p = (cx+rx*cos(a), cy+ry*sin(a), z)
                row.append(warp(*p, a, j) if warp else p)
            loops.append(row)
        self.loft(loops, colors, caps)

    def sweep(self, colors, rows, n=8, axis=(1, 0, 0)):
        """Elliptical cross sections along a curved path, first radius along axis."""
        path = [Vector(row[:3]) for row in rows]
        loops = []
        for i, p in enumerate(path):
            d = path[min(i+1, len(path)-1)] - path[max(i-1, 0)]
            v = d.cross(Vector(axis)).normalized()
            u = v.cross(d).normalized()
            loops.append([p + u*(cos(tau*k/n)*rows[i][3]) + v*(sin(tau*k/n)*rows[i][-1])
                          for k in range(n)])
        self.loft(loops, colors)

    def result(self, name, rig=None):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(material("Pigment", 0, .79))
        mesh.materials.append(material("Burnished", .32, .43))
        paint = mesh.color_attributes.new(name="Paint", type='BYTE_COLOR', domain='CORNER')
        mesh.color_attributes.active_color = paint
        for f, (color, slot) in zip(mesh.polygons, self.paint, strict=True):
            f.material_index = slot
            rgb = [(color >> i & 255) / 255 for i in (16, 8, 0)]
            x, y, z = f.center
            # Keep the face unmarked, including at the edges of the polygons.
            f.use_smooth = color == SKIN
            facet = sin(219*x + 72*y + 127*z)
            for i in f.loop_indices:
                v = mesh.vertices[mesh.loops[i].vertex_index].co
                value = 1 if color == SKIN else (
                    .94 + .055*facet + .10*f.normal.z + .42*(v.z-z))
                paint.data[i].color_srgb = (*[min(1, c*value) for c in rgb], 1)
        if rig:
            for i, weights in enumerate(self.weights):
                for bone, weight in weights.items():
                    group = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)
                    group.add([i], weight, 'REPLACE')
            obj.parent = rig
            obj.modifiers.new("Skeleton", 'ARMATURE').object = rig
        return obj


def portrait(p):
    p.bone = joint("chest", "head", 1.25, 1.34)
    p.profile(HAND, [(1.228, .065, .064), (1.356, .075, .065)])
    p.bone = "head"
    p.profile(SKIN, [
        (1.297, .073, .08, -.003), (1.346, .100, .095, -.006),
        (1.408, .112, .106, -.003), (1.49, .113, .106),
        (1.535, .092, .089, .01)], 16)
    for s in (-1, 1):
        p.sweep(HAND, [(s*.107, .007, 1.35, .012), (s*.112, .009, 1.37, .021, .016),
                       (s*.114, .014, 1.404, .022, .017), (s*.111, .018, 1.419, .013)])
    # Hair hugs the back of the skull, with narrow sideburns meeting the beard.
    p.profile(INK, [(1.323, .076, .042, .043), (1.383, .108, .060, .055),
                    (1.47, .119, .076, .043), (1.51, .104, .068, .034)])
    p.profile([INK, BEARD, BEARD, INK], [
        (1.232, .028, .038, -.075), (1.259, .069, .076, -.047),
        (1.304, .098, .103, -.022), (1.344, .11, .112, -.012),
        (1.36, .106, .11, -.009)], 12,
        lambda x,y,z,a,j: (x, y, z + .039*(1+sin(a))*(1-j/4)))
    for s in (-1, 1):
        p.sweep(BEARD, [(s*.091, -.019, 1.318, .021), (s*.101, -.024, 1.371, .012, .023),
                        (s*.107, -.028, 1.454, .012, .024), (s*.097, -.016, 1.491, .013)])
        # Two broad curls sweep away from the centre, then pinch to upturned tips.
        p.sweep([BEARD, LOCK, BEARD, BEARD, LOCK, BEARD], [
            (-s*.007, -.123, 1.363, .016, .021), (s*.029, -.127, 1.36, .019, .026),
            (s*.065, -.125, 1.348, .020, .025), (s*.104, -.115, 1.344, .018, .021),
            (s*.132, -.108, 1.353, .013, .016), (s*.146, -.106, 1.369, .009),
            (s*.151, -.102, 1.393, .0015)], axis=(0, 1, 0))

    # Slightly cocked papakha, with a tucked band, raised seams and recessed crown.
    def felt(x, y, z, a, j):
        fur = .0035*sin(a*7+j*.7) + .002*cos(a*12)
        return x + fur*cos(a) - .08*(z-1.45), y + fur*sin(a), z + x*.049 - .12*y
    p.profile([INK, FELT, PLUM, PILE, PLUM, FELT, PLUM, PILE, PLUM], [
        (1.432, .119, .119), (1.444, .133, .127), (1.466, .14, .137),
        (1.473, .15, .143), (1.581, .178, .166), (1.609, .182, .17),
        (1.637, .173, .162), (1.656, .15, .145), (1.658, .134, .127),
        (1.65, .12, .114)], 20, felt)


def scarf(p):
    p.bone = "chest"

    def fold(x, y, z, a, j):
        # Front point and irregular folds of a folded ivory wool hood.
        front = max(0, -sin(a))
        return x, y, z - front**3*(.064 + .115*x) + .008*sin(a*3+j*.65)

    p.profile([HONEY, LINEN, CREAM, LINEN, CREAM, LINEN, CREAM], [
        (1.199, .162, .129, .003), (1.217, .211, .147, .019),
        (1.233, .220, .155, .014), (1.25, .199, .16, .014),
        (1.258, .197, .151, .014), (1.28, .169, .157, .012),
        (1.313, .136, .14, .008), (1.329, .099, .102, .009)], 16, fold)
    p.sweep([LINEN, CREAM, CREAM, LINEN, HONEY], [
        (-.172, -.056, 1.239, .024, .022), (-.122, -.104, 1.23, .024, .029),
        (-.045, -.131, 1.203, .021, .026), (.039, -.14, 1.18, .018, .023),
        (.126, -.091, 1.213, .017, .024), (.173, -.036, 1.246, .015, .02)], axis=(0, 1, 0))


def cloak(p):
    def weight(x, y, z):
        if z > .92:
            return mix("chest", "cape", (1.194-z)/.212)
        return mix("cape", "cape_end", (.79-z)/.47)

    p.bone = weight
    # The shoulders roll forward, below them the two edges open to let the arms swing.
    # (height, half width, edge depth, spine depth, size of the flutes)
    rows = [
        (.205, .469, .13, .394, .052), (.221, .474, .126, .397, .052),
        (.232, .474, .125, .396, .051), (.248, .469, .122, .391, .050),
        (.489, .409, .113, .332, .043), (.792, .343, .12, .269, .035),
        (1.006, .303, .09, .224, .025), (1.12, .282, .064, .192, .02),
        (1.171, .265, .028, .176, .012), (1.21, .213, .012, .16, .009),
        (1.243, .146, .005, .145, .005), (1.264, .112, -.042, .111, .003)]
    loops = []
    for z, w, edge, spine, wave in rows:
        outer, inner = [], []
        for i in range(25):
            a = tau*i/48
            drape = sin(a)**.75
            fold = wave*(.74*cos(12*a) + .29*sin(7*a-z*2) + .14*cos(4*a))
            x = (w+.33*fold)*cos(a)
            y = edge + (spine-edge)*drape + fold*(.6+.4*drape)
            height = z + wave*(.73*sin(5*a) + .39*cos(9*a))*(1.15-z)
            outer.append((x, y, height))
            inner.append((x*.97, y-.014, height+.002))
        loops.append(outer+inner[::-1])
    p.loft(loops, [FELT, 0x95644b, PLUM, FELT, FELT, PLUM, PLUM, FELT, PLUM, PILE, FELT])
    for s in (-1, 1):
        p.bone = weight
        edge = [row[0 if s==1 else 24] for row in loops]
        p.sweep(0x875741, [(*point, .0065) for point in edge[:8]], n=5)

        # Soft triangular shoulder cap with the hem turned out over each sleeve.
        arm = "upper_arm." + ("L" if s==1 else "R")
        p.bone = joint(arm, "chest", 1.093, 1.245)
        p.profile([FELT, 0xa9775b, PLUM, PLUM, PILE, PLUM], [
            (1.083, .100, .123, .02, s*.227), (1.094, .107, .128, .02, s*.226),
            (1.102, .106, .129, .02, s*.225), (1.16, .119, .14, .024, s*.211),
            (1.194, .109, .132, .026, s*.198), (1.218, .103, .118, .031, s*.164),
            (1.24, .074, .098, .031, s*.116)], 10,
            lambda x,y,z,a,j:(x, y, z+(.223-abs(x))*(.48 if j < 3 else .22)))


def coat(p):
    p.bone = joint("pelvis", "chest", .87, .999)
    p.profile([NAVY, COAT, COAT, 0x304977, COAT, NAVY], [
        (.835, .159, .086), (.919, .161, .093), (.964, .17, .098),
        (1.067, .198, .117), (1.143, .208, .118, .007),
        (1.2, .199, .106, .017), (1.24, .121, .095, .013)], 16)
    p.sweep(NAVY, [(0, -.09, .914, .008), (0, -.103, .99, .008),
                   (0, -.117, 1.067, .008), (0, -.112, 1.16, .009)], n=6)
    p.bone = "chest"
    # Two fans of four cartridge cases. Each follows the curve of the chest.
    for s in (-1, 1):
        for i in range(4):
            x = .054+.031*i
            y = -.129 + .04*(i/3)**1.4
            z = 1.113 - .009*i
            p.sweep([NAVY, BRAID, COAT, NAVY, BRASS, GOLD, EDGE], [
                (s*(x-.018), y+.007, z-.105, .011),
                (s*(x-.017), y+.006, z-.099, .016), (s*(x-.016), y+.005, z-.092, .016),
                (s*(x-.005), y, z-.031, .016), (s*(x-.005), y, z-.025, .017),
                (s*(x-.004), y, z-.022, .014), (s*x, y, z+.003, .014),
                (s*x, y, z+.007, .011)], n=7)

    for side, s in (("L", 1), ("R", -1)):
        # One continuous panel from the front opening to the centre back.
        def hem(x, y, z):
            if z >= .81:
                return {"pelvis": 1}
            side_bend = .58 * max(0, 1-abs(y)/.13)
            # The front edge hangs below the belt and scabbard even at full stride.
            if y < -.06 and z < .75:
                side_bend += max(0, .265-abs(x))
            back = min(1, max(0, (y+.051)/.141))
            return {key: v for key, v in (
                ("pelvis", side_bend), ("hem_back", (1-side_bend)*back),
                ("hem."+side, (1-side_bend)*(1-back))) if v > 0}
        p.bone = hem
        loops, piping = [], []
        for z, width, depth, gap in [
                (.384,.297,.186,.063), (.4,.292,.184,.061), (.413,.289,.181,.059),
                (.52,.261,.162,.042), (.72,.214,.133,.018), (.797,.189,.111,.008),
                (.864,.166,.094,.001), (.891,.156,.09,0)]:
            strip = []
            for i in range(15):
                a = tau*i/28
                fold = .021 * sin(a*8-.4) * max(0, (.84-z)/.46)
                x = s*(width*sin(a) + gap*max(0,cos(a))**4 + fold*sin(a))
                y = -(depth+fold)*cos(a)
                strip.append((x, y, z + .032*sin(a)*max(0, (.855-z)/.47)))
            piping.append((*strip[0], .007))
            rim = strip + [(x*.971,y*.953,h) for x,y,h in strip[::-1]]
            loops.append(rim if s>0 else rim[::-1])
        p.loft(loops, [NAVY, BRAID, COAT, COAT, COAT, COAT, NAVY])
        p.sweep(BRAID, piping, n=5)


def belt(p):
    p.bone = "pelvis"
    p.profile([HIDE, SADDLE, LEATHER, SADDLE, HIDE], [
        (.839, .168, .098), (.845, .18, .105), (.852, .181, .106),
        (.9, .181, .106), (.907, .18, .105), (.912, .17, .096)], 16)
    p.sweep([BRASS, GOLD, EDGE], [
        (0, -.098, .877, .048, .038), (0, -.111, .877, .052, .037),
        (0, -.119, .877, .049, .034), (0, -.122, .877, .04, .026)])
    p.sweep([IRON, STEEL], [(0, -.12, .877, .034, .024), (0, -.125, .877, .034, .024),
                            (0, -.128, .877, .028, .019)], n=4)
    p.sweep(GOLD, [(0, -.127, .877, .014, .012), (0, -.132, .877, .011, .009)], n=4)
    for s in (-1, 1):
        for x,y in [(.063,-.098),(.109,-.083),(.144,-.062)]:
            p.sweep(BRASS, [(s*x,y,.874,.012),(s*x,y-.008,.874,.008)], n=6)
    # Leather suspension tabs bridge the gap from the curved belt to the weapons.
    for x, y in [(.098,-.123), (-.137,-.094)]:
        p.sweep([LEATHER, SADDLE, LEATHER], [
            (x,-.06,.893,.024,.021), (x,y+.018,.891,.021,.022),
            (x,y,.879,.019,.021), (x,y-.005,.866,.017,.017)], n=8)


def limbs(p, side, s):
    p.bone = joint("forearm."+side, "upper_arm."+side, .868, .99)
    p.profile([NAVY, COAT, 0x395488, COAT, NAVY, COAT, COAT, NAVY], [
        (.765, .055,.06,.015,s*.251), (.820,.061,.064,.024,s*.241),
        (.894,.065,.070,.041,s*.227), (.915,.072,.077,.037,s*.222),
        (.933,.067,.068,.04,s*.222), (.966,.078,.073,.042,s*.222),
        (1.04,.086,.084,.028,s*.215), (1.13,.078,.081,.03,s*.214),
        (1.183,.057,.063,.033,s*.208)], n=10,
        warp=lambda x,y,z,a,j:(x,y,z+.016*cos(2*a+.41*j) if 1<j<6 else z))
    p.bone = "forearm."+side
    p.profile([LINEN, CREAM, NAVY, BRAID, COAT, BRAID, NAVY], [
        (.725,.048,.045,.009,s*.255), (.73,.052,.049,.01,s*.255),
        (.749,.053,.051,.011,s*.254), (.751,.068,.065,.011,s*.254),
        (.762,.068,.065,.013,s*.252), (.796,.067,.067,.019,s*.247),
        (.802,.068,.067,.019,s*.246), (.808,.062,.064,.02,s*.245)], n=10)
    p.bone = "hand."+side
    p.profile(HAND, [
        (.627,.021,.027,-.004,s*.251), (.644,.042,.044,-.005,s*.254),
        (.683,.046,.048,.002,s*.259), (.708,.038,.042,.004,s*.256),
        (.75,.035,.038,.011,s*.254)], n=9)
    p.sweep(0xe39452, [(s*.247,-.016,.709,.022), (s*.223,-.027,.69,.022),
                       (s*.216,-.025,.665,.017),(s*.232,-.014,.655,.012)], n=7)
    for i, length in enumerate((.006, 0, .003, .011)):
        y = -.037 + .023*i
        p.sweep(HAND, [(s*.273,y,.678,.013,.017), (s*.276,y,.648+length,.014,.017),
                       (s*.255,y,.631+length,.013,.014), (s*.235,y,.638+length,.01,.01)],
                n=6, axis=(0,1,0))
    p.bone = joint("shin."+side, "thigh."+side, .341, .495)
    p.profile([INK, 0x3c3343, 0x302a39, 0x242030, 0x302a39], [
        (.25,.055,.05,.002,s*.127), (.322,.068,.07,-.009,s*.12),
        (.356,.077,.075,-.014,s*.12), (.379,.069,.073,-.015,s*.119),
        (.436,.074,.076,-.015,s*.118), (.795,.075,.069,0,s*.101)], n=9)
    p.bone = joint("foot."+side, "shin."+side, .085, .155)
    p.profile([LEATHER, SADDLE, LEATHER, HIDE, LEATHER, SADDLE, HIDE, SADDLE, LEATHER], [
        (.062,.055,.053,.002,s*.127), (.112,.054,.057,.003,s*.127),
        (.135,.062,.06,0,s*.127), (.155,.056,.055,0,s*.125),
        (.186,.057,.058,-.003,s*.125), (.278,.066,.069,-.01,s*.124),
        (.284,.076,.077,-.01,s*.124), (.295,.074,.076,-.01,s*.124),
        (.319,.072,.074,-.011,s*.124), (.324,.068,.07,-.011,s*.124)], n=10,
        warp=lambda x,y,z,a,j:(x, y, z+.012*cos(a+.8*j) if 1<j<5 else z))
    p.bone = "foot."+side
    p.profile([HIDE, SADDLE, HIDE, LEATHER, SADDLE, LEATHER], [
        (0,.061,.106,-.047,s*.127), (.014,.067,.114,-.049,s*.127),
        (.022,.067,.115,-.049,s*.127), (.029,.064,.112,-.048,s*.127),
        (.055,.064,.109,-.048,s*.127), (.073,.059,.096,-.038,s*.127),
        (.114,.051,.056,0,s*.127)], n=12)


def character(rig):
    p = Piece()
    portrait(p)
    coat(p)
    cloak(p)
    scarf(p)
    belt(p)
    for side, s in (("L", 1), ("R", -1)):
        limbs(p, side, s)
    return p.result("Zelimkhan", rig)


def firearm(rig, home, pistol=False):
    p = Piece("weapon_pistol" if pistol else "weapon_rifle")
    muzzle, bore = (.32, .071) if pistol else (.803, .057)
    walnut, grain = 0x9b5130, 0x713421
    if pistol:
        # A curved flared handle finished with a carved bone ball.
        p.sweep([STEEL, CREAM, LINEN, BRASS, SILVER, grain, walnut, walnut], [
            (0,.097,-.108,.008), (0,.093,-.098,.013), (0,.082,-.087,.026),
            (0,.07,-.069,.029), (0,.061,-.058,.021), (0,.057,-.054,.024),
            (0,.04,-.028,.021), (0,.024,-.007,.022), (0,-.013,.028,.023,.027)], n=10)
        p.sweep([walnut, grain, walnut, grain], [
            (0,.007,.012,.022,.025), (0,-.043,.031,.023,.029),
            (0,-.126,.04,.021,.022), (0,-.248,.045,.017,.016),
            (0,-.266,.046,.014,.012)])
        bands = (.168,.244)
    else:
        # Straight comb, angled heel and a narrow wrist behind the lock.
        p.sweep([HONEY, CREAM, grain, walnut, grain, walnut, walnut, grain, walnut], [
            (0,.326,-.051,.022,.061), (0,.321,-.05,.026,.067),
            (0,.303,-.048,.026,.066), (0,.231,-.028,.026,.055),
            (0,.17,-.021,.025,.048), (0,.13,-.023,.022,.031),
            (0,.036,-.002,.021,.024), (0,-.037,.018,.024,.033),
            (0,-.173,.024,.022,.028), (0,-.713,.033,.016,.018)], n=10)
        for s in (-1, 1):
            p.sweep([BRASS, CREAM], [
                (s*.022,.237,-.028,.043,.018), (s*.028,.237,-.028,.035,.015),
                (s*.03,.237,-.028,.027,.011)], n=4, axis=(0, 1, -.25))
        bands = (.221,.374,.529,.688)

    # Broad silver bands go over both the fore-end and the upper barrel.
    for i, d in enumerate(bands):
        w = .027-.006*i/len(bands)
        p.sweep([STEEL, SILVER, STEEL], [
            (0,-d+.011,bore-.017,w-.003,.034), (0,-d+.008,bore-.017,w,.038),
            (0,-d-.008,bore-.017,w,.038), (0,-d-.011,bore-.017,w-.003,.034)], n=10)
    p.sweep([IRON, STEEL, SILVER], [(0,-bands[0],bore-.055,.005),
                                     (0,.04-muzzle,bore-.055,.005),
                                     (0,.025-muzzle,bore-.055,.009),
                                     (0,.012-muzzle,bore-.055,.009)])
    # Trigger guard, hook, side plate, pivot and hammer.
    p.sweep(STEEL, [(0,-.012,bore-.044,.006), (0,-.026,bore-.083,.005),
                    (0,-.056,bore-.093,.005), (0,-.084,bore-.086,.005),
                    (0,-.095,bore-.049,.006)], n=6)
    p.sweep(IRON, [(0,-.047,bore-.038,.008), (0,-.044,bore-.067,.005),
                   (0,-.05,bore-.078,.002)], n=6)
    for s in (-1, 1):
        p.sweep([STEEL, SILVER, STEEL], [
            (s*.019,-.015,bore-.034,.009,.009), (s*.021,-.039,bore-.026,.008,.021),
            (s*.021,-.109,bore-.026,.008,.018), (s*.019,-.143,bore-.026,.006,.008)])
        for d in (.052,.114):
            p.sweep([BRASS, GOLD], [(s*.025,-d,bore-.026,.01),
                                    (s*.031,-d,bore-.026,.009),
                                    (s*.034,-d,bore-.026,.005)], n=7, axis=(0,1,0))
    p.sweep([IRON, STEEL, SILVER, IRON, STEEL], [
        (-.027,-.052,bore-.023,.008), (-.03,-.044,bore+.002,.008),
        (-.029,-.057,bore+.024,.008), (-.026,-.074,bore+.032,.008),
        (-.024,-.066,bore+.047,.01), (-.021,-.061,bore+.059,.008)], n=7)
    p.sweep([STEEL, IRON], [(-.022,-.109,bore-.016,.008),
                            (-.021,-.117,bore+.005,.008), (-.02,-.134,bore+.036,.006)], n=6)
    p.sweep(IRON, [(0,.031-muzzle,bore+.012,.007),
                   (0,.034-muzzle,bore+.025,.004)], n=5)

    # Recessed bore and silver crown. Keep its lip centred at the flash socket.
    rings = [(.022,.021), (.139,.019), (muzzle-.032,.015), (muzzle-.006,.017),
             (muzzle,.017), (muzzle,.01), (muzzle-.024,.01)]
    p.loft([[Vector((r*cos(tau*i/10), -d, bore+r*sin(tau*i/10))) for i in range(10)]
            for d, r in rings], [IRON, 0x4c5568, IRON, STEEL, STEEL, 0x191724])
    p.vertices = [home + v for v in p.vertices]
    return p.result("Pistol" if pistol else "Rifle", rig)


def dagger():
    p = Piece()
    # The double-edged blade stays inside its sheath, a separate loose part in Blender.
    p.profile(STEEL, [(-.335,.0005,.0005), (-.288,.009,.003),
                      (-.036,.014,.004), (.009,.014,.004)], n=4)
    # Tapered black leather sheath with a gilt chape and brass suspension.
    p.profile([BRASS, GOLD, EDGE, BRASS, GOLD, HIDE, LEATHER, HIDE, GOLD, BRASS, EDGE], [
        (-.373,.002,.003), (-.366,.006,.006), (-.36,.004,.004), (-.345,.005,.004),
        (-.294,.014,.01), (-.283,.014,.011), (-.276,.013,.01),
        (-.086,.017,.012), (-.036,.018,.013), (-.03,.021,.014),
        (-.005,.023,.017), (0,.022,.016)], n=10)
    p.profile([BRASS, EDGE, GOLD, LEATHER, HIDE, LEATHER, GOLD, BRASS, EDGE], [
        (.001,.021,.016), (.012,.023,.018), (.016,.021,.017), (.025,.014,.012),
        (.064,.011,.01), (.107,.014,.012), (.113,.017,.015),
        (.128,.029,.017), (.151,.028,.017), (.162,.022,.014)], n=10,
        warp=lambda x,y,z,a,j:(x,y,z+abs(x)*.28 if j==9 else z))
    for z, y, size in [(.14,-.016,.013), (.007,-.017,.009),
                       (-.019,-.016,.008), (-.298,-.009,.006)]:
        p.sweep([IRON, CREAM, GOLD], [(0,y+.004,z,size), (0,y-.002,z,size),
                                      (0,y-.004,z,.7*size), (0,y-.006,z,.38*size)], n=8)
    for z in (-.07,-.135,-.2):
        p.sweep(GOLD, [(0,-.009,z,.006,.024),(0,-.014,z,.004,.018)], n=4)
    return p.result("Shalta")
