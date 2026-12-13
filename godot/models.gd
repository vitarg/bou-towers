extends RefCounted

## Shared geometry for all maps. Coordinates are local to
## the ground contact. One draw per pawn or empty site, two per built tower.
## Keep this kit for the lifetime of the board so instances share meshes.
const TOWER_NAMES := ["frost", "falcon", "thunder"]
var _imports: Dictionary = {}
var _cache: Dictionary = {}
var _paint := StandardMaterial3D.new()
var _stone := StandardMaterial3D.new()

const GOLD := Color("f6c477")
const LIGHT_STONE := Color("d8b98b")
const ROCK := Color("8d7058")
const TIMBER := Color("6b3726")
const WOOD := Color("a65f39")
const SHADE := Color("31232a")
const COAT := [Color("048683"), Color("c23b31"), Color("dc8919")]
const TILE := [Color("155c63"), Color("933025"), Color("9d4c1d")]
const PALE := [Color("36bfaa"), Color("fa7150"), Color("ffcd53")]


func _init() -> void:
    for m in [_paint, _stone]:
        m.vertex_color_use_as_albedo = true
        m.vertex_color_is_srgb = true
        m.roughness = 0.96
    if ResourceLoader.exists("res://stone.png"):
        _stone.albedo_texture = load("res://stone.png")
        _stone.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
    else:
        _stone.albedo_color = LIGHT_STONE


func pad() -> Node3D:
    if not _cache.has("pad"):
        _site()
    return _instance("pad")


func tower(kind: int, level: int) -> Node3D:
    # Each GLB is optional. Cache misses as well as loaded scenes for this map.
    var path := "res://towers/%s-%d.glb" % [TOWER_NAMES[kind], level]
    if not _imports.has(path):
        _imports[path] = load(path) as PackedScene if ResourceLoader.exists(path) else null
    if _imports[path]:
        var holder := Node3D.new()
        holder.name = "Tower%d_%d" % [kind, level]
        holder.add_child(_imports[path].instantiate())
        return holder
    return reference_tower(kind, level)


func reference_tower(kind: int, level: int) -> MeshInstance3D:
    var key := "Tower%d_%d" % [kind, level]
    if not _cache.has(key):
        _make_tower(key, kind, level)
    return _instance(key)


func unit(kind: int) -> Node3D:
    var key := "Pawn%d" % kind
    if not _cache.has(key):
        _make_unit(key, kind)
    return _instance(key)


func _instance(key: String) -> MeshInstance3D:
    var node := MeshInstance3D.new()
    node.mesh = _cache[key]
    node.name = key
    node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    return node


# All parts baked into a single mesh. UVs follow the masonry courses
# on the sloping walls. Cap and side normals are deliberately split.
class Geometry:
    var points := PackedVector3Array()
    var normals := PackedVector3Array()
    var colors := PackedColorArray()
    var uv := PackedVector2Array()
    var indices := PackedInt32Array()
    var frame := Transform3D.IDENTITY

    func surface(mesh: ArrayMesh, mat: Material) -> void:
        var channels := []
        channels.resize(Mesh.ARRAY_MAX)
        channels[Mesh.ARRAY_VERTEX] = points
        channels[Mesh.ARRAY_NORMAL] = normals
        channels[Mesh.ARRAY_COLOR] = colors
        channels[Mesh.ARRAY_TEX_UV] = uv
        channels[Mesh.ARRAY_INDEX] = indices
        mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, channels)
        mesh.surface_set_material(mesh.get_surface_count() - 1, mat)

    func vertex(p: Vector3, n: Vector3, c: Color, u: float, v: float) -> void:
        points.append(frame * p)
        normals.append((frame.basis * n).normalized())
        colors.append(c)
        uv.append(Vector2(u, v))

    func face(a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: Color, tile := 1.0, base := 1.0) -> void:
        var i := points.size()
        var normal := (c - a).cross(b - a).normalized()
        var foot := paint.darkened(1.0 - base)
        vertex(a, normal, foot, 0, tile)
        vertex(b, normal, paint, 0, 0)
        vertex(c, normal, paint, 1, 0)
        vertex(d, normal, foot, 1, tile)
        indices.append_array([i, i+1, i+2, i, i+2, i+3])

    func lid(ring: PackedVector3Array, normal: Vector3, color: Color, top: bool) -> void:
        var start := points.size()
        for p in ring:
            vertex(p, normal, color, 0, 0)
        for k in range(1, ring.size()-1):
            if top:
                indices.append_array([start, start+k+1, start+k])
            else:
                indices.append_array([start, start+k, start+k+1])

    # The center, width, height, depth and taper define an upright prism.
    # Rotate about X for leaning body parts, about Z for trim.
    func part(x: float, y: float, z: float, w: float, h: float, d: float,
            paint: Color, taper := 1.0, sides := 4, pitch := 0.0, roll := 0.0,
            tiles := 1.0, base := 1.0) -> void:
        var low := PackedVector3Array()
        var high := PackedVector3Array()
        var center := Vector3(x, y, z)
        var basis := Basis(Vector3.RIGHT, pitch) * Basis(Vector3.BACK, roll)
        var half := basis.y * (h * 0.5)
        var scale := 0.5 / cos(PI / sides)
        for j in sides:
            var a := TAU * (j - 0.5) / sides
            var delta := basis * Vector3(w*sin(a)*scale, 0, d*cos(a)*scale)
            low.append(center + delta - half)
            high.append(center + delta*taper + half)
        for j in sides:
            var k := (j + 1) % sides
            face(low[j], high[j], high[k], low[k], paint, tiles, base)
        lid(high, basis.y, paint, true)
        lid(low, -basis.y, paint.darkened(0.13), false)


func _site() -> void:
    var g := Geometry.new()
    var mesh := ArrayMesh.new()
    # Faceted masonry around a recessed earth disk.
    g.part(0, .045, 0, 2.16, .09, 2.16, Color("674332"), .98, 24)
    g.part(0, .101, 0, 1.76, .04, 1.76, Color("9e764e"), 1, 24)
    g.part(0, .128, 0, 1.65, .022, 1.65, Color("c49f6f"), 1, 24)
    var blocks := ["c6a575", "efd2a1", "d1b386", "ddbf95", "d4ab7f"]
    for i in 16:
        var a := float(i) * TAU / 16.0
        var da := PI/16.0 - .009
        var v := Vector3(cos(a-da), 0, sin(a-da))
        var u := Vector3(cos(a+da), 0, sin(a+da))
        var paint := Color(blocks[i%blocks.size()])
        var h := Vector3(0, .184 if i%2 else .173, 0)
        g.face(1.13*u, 1.1*u+h, 1.1*v+h, 1.13*v, paint.darkened(.16))
        g.face(.84*v, .86*v+h, .86*u+h, .84*u, ROCK)
        g.face(.86*v+h, 1.1*v+h, 1.1*u+h, .86*u+h, paint)
    # Raised plus casts a small bevel shadow. Non-overlapping strokes.
    for j in 2:
        var inset := .055 if j == 0 else .0
        var y := .174 if j == 0 else .228
        var color := Color("765136") if j == 0 else Color("fff5d4")
        g.part(0, y, 0, .205+inset, .06, .88+inset, color)
        for k in [-1, 1]:
            g.part(k*(.27125+inset/2), y, 0, .3375, .06, .205+inset, color)
    g.surface(mesh, _paint)
    _cache["pad"] = mesh


func _make_tower(key: String, kind: int, level: int) -> void:
    var mesh := ArrayMesh.new()
    var g := Geometry.new()
    var wall := Geometry.new()
    var width := 1.54 if kind != 2 else 1.64
    var upper := 1.18 if kind != 2 else 1.39
    var top: float = 1.37 + [.45, .40, .46][kind]*(level-1) + [.0, -.015, -.015][kind]
    var accent: Color = COAT[kind]
    var edge: Color = PALE[kind]
    var tile: Color = TILE[kind]
    var wide := upper+.33
    g.part(0, .085, 0, 1.65, .17, 1.65, ROCK)
    g.part(0, .176, 0, 1.63, .085, 1.63, LIGHT_STONE, .97)
    wall.part(0, (top+.18)*.5, 0, width, top-.18, width, Color("fff1d2"),
        upper/width, 4, 0, 0, (top-.18)/1.94, .76)
    g.part(0, top-.014, 0, upper+.13, .093, upper+.13, TIMBER)
    g.part(0, top+.077, 0, wide, .102, wide, WOOD)
    g.part(0, top+.15, 0, wide+.04, .082, wide+.04, accent)
    # Dark gallery and bright overhanging balconies.
    g.part(0, top+.35, 0, upper*.94, .34, upper*.94, SHADE)
    for side in 4:
        g.frame = Transform3D(Basis(Vector3.UP, side*PI*.5), Vector3.ZERO)
        var face := wide/2
        if side == 0:
            g.part(0, .429, width*.5, .39, .61, .084, SHADE)
            for x in [-1, 0, 1]:
                g.part(.106*x, .414, width*.5+.044, .1, .51, .025, WOOD if x != 0 else TIMBER)
            g.part(0, .731, width*.5, .53, .095, .15, LIGHT_STONE)
            g.part(0, .147, width*.5+.072, .5, .122, .17, LIGHT_STONE)
        else:
            g.part(0, .58, width*.5-.035, .115, .259, .05, SHADE)
        for x in [-1, 1]:
            g.part(x*(face-.178), top+.343, face-.11, .113, .355, .11, WOOD)
            g.part(x*(face-.22), top-.052, face-.092, .094, .23, .115, TIMBER, 1, 4, .34)
            if level >= 2:
                g.part(x*(face-.19), top+.452, face-.10, .147, .079, .13, GOLD)
            if level == 3:
                g.part(x*(face-.25), top-.296, face-.072, .12, .566, .182, ROCK)
                g.part(x*(face-.25), top-.093, face-.012, .15, .166, .14, LIGHT_STONE)
        if level >= 2:
            g.part(0, top+.252, face-.037, wide-.07, .084, .085, accent)
            g.part(0, top+.312, face-.037, wide-.07, .035, .086, GOLD)
        _textile(g, face, top+.146, accent, level)
    g.frame = Transform3D.IDENTITY
    g.part(0, top+.51, 0, wide, .085, wide, TIMBER)
    g.part(0, top+.574, 0, wide+.06, .057, wide+.06, edge)
    match kind:
        0:
            # Three stepped teal roofs with visibly different crowns.
            var tiers := level+2
            var height := .395+.091*(level-1)
            for j in tiers:
                var size := wide*(1.025-.82*j/tiers)
                g.part(0, top+.60+height*(j+.5)/tiers, 0, size, height/tiers+.007, size,
                    tile if j%2 == 0 else accent, .88)
            g.part(0, top+.642+height, 0, .262, .111, .262, GOLD, .54)
            if level == 3:
                g.part(0, top+.763+height, 0, .16, .177, .16, edge, .24, 8)
        1:
            # Compact red roof and a cloth pennant on the ridge.
            g.part(0, top+.70, 0, wide+.022, .2, wide+.022, tile, .644)
            g.part(0, top+.863, 0, wide*.69, .144, wide*.69, accent, .37)
            g.part(0, top+.949, 0, .48, .054, .48, WOOD)
            var pole_h := .351+.099*(level-1)
            g.part(0, top+.95+pole_h/2, 0, .05, pole_h, .05, TIMBER)
            g.part(0, top+.95+pole_h, 0, .068, .07, .068, GOLD, 1, 6)
            g.part(.244, top+.80+pole_h, 0, .483, .209, .061, edge, 1, 4, 0, .093)
            g.part(.484, top+.823+pole_h, .035, .126, .222, .073, GOLD, 1, 4, 0, .093)
            if level >= 2:
                g.part(0, top+.804, 0, wide*.741, .046, wide*.741, GOLD, .949)
            if level == 3:
                g.part(-.203, top+.682+pole_h, 0, .401, .163, .053, GOLD, 1, 4, 0, -.071)
        2:
            # Broad golden belvedere with a central raised lantern.
            g.part(0, top+.635, 0, wide-.1, .08, wide-.1, tile)
            for j in 4:
                g.frame = Transform3D(Basis(Vector3.UP, j*PI*.5), Vector3.ZERO)
                g.part(.668, top+.72, .668, .278, .22, .278, accent)
                g.part(.668, top+.851, .668, .293, .074, .293, edge, .79)
                if level == 3:
                    g.part(0, top+.729, .668, .269, .18, .231, GOLD)
            g.frame = Transform3D.IDENTITY
            var dome := .2+.104*(level-1)
            g.part(0, top+.68+dome*.5, 0, .89, dome, .89, accent, .71, 8)
            g.part(0, top+.71+dome, 0, .667, .128, .667, edge, .57, 8)
            g.part(0, top+.823+dome, 0, .347, .153, .347, GOLD, .20, 8)
            if level >= 2:
                g.part(0, top+.689+dome*.65, 0, .818, .046, .818, edge, 1, 8)
    g.surface(mesh, _paint)
    wall.surface(mesh, _stone)
    _cache[key] = mesh


func _textile(g: Geometry, z: float, y: float, accent: Color, level: int) -> void:
    var length := .57+.23*(level-1)
    g.part(0, y-length/2, z+.034, .46, length, .041, accent)
    for k in [-1, 1]:
        g.part(k*.198, y-length/2, z+.061, .017, length, .018, GOLD)
    g.part(0, y-.257, z+.067, .184, .184, .019, GOLD, 1, 4, 0, PI/4)
    g.part(0, y-.257, z+.08, .087, .087, .014, accent, 1, 4, 0, PI/4)
    g.part(0, y-length+.045, z+.064, .443, .05, .024, GOLD)
    for k in range(1, level):
        g.part(0, y-.312-.181*k, z+.066, .102, .102, .02, GOLD, 1, 4, 0, PI/4)


func _make_unit(key: String, kind: int) -> void:
    var g := Geometry.new()
    var mesh := ArrayMesh.new()
    var skin := Color("dba175")
    var leather := Color("462e2c")
    var hat := Color("213142")
    var red := Color("c23832")
    var cream := Color("f6dfb4")
    var color: Color = [Color("365781"), Color("bc4028"), Color("3c465e"), Color("235452"), Color("662240")][kind]
    var trim: Color = [red, cream, Color("98abb9"), Color("e8a052"), GOLD][kind]
    var width: float = [.328, .278, .405, .331, .442][kind]
    var rider := kind == 3
    var chief := kind == 4
    var large := kind == 2 or chief
    var forward := .152 if kind == 1 else .043
    var reach := .10 if kind == 1 else .048

    # Plain, unmarked faces and muzzles on every variant.
    if rider:
        _horse(g)
        g.frame.origin = Vector3(0, .64, -.056)
        g.frame.basis = Basis.IDENTITY.scaled(Vector3.ONE*.941)
    if chief:
        g.frame.basis = Basis.IDENTITY.scaled(Vector3.ONE*1.49)

    for k in [-1, 1]:
        var x: float = k * (.217 if rider else width*.25)
        var leg := .253 if rider else .157
        var z: float = .082 if rider else k*reach
        g.part(x, leg+.109, z*.72, .122, .247, .12, hat, .807, 6, -.113 if rider else -k*.294)
        g.part(x, leg, z, .136, .214, .146, leather, 1.115, 6)
        g.part(x, leg-.108, z+.024, .15, .098, .206, SHADE, .925)
        g.part(x, leg+.086, z, .149, .046, .16, TIMBER, 1, 6)
    if chief:
        g.part(0, .48, -.18, .65, .68, .165, red, .69, 6, .207)
        g.part(0, .177, -.243, .666, .045, .177, GOLD, 1, 6, .207)
    if not rider:
        g.part(0, .414, 0, width*1.24, .239, .334, color, .807, 8)
        g.part(0, .333, 0, width*1.231, .038, .338, trim, .991, 8)
    g.part(0, .625, .015, width*.897, .422, .241, color, 1.214, 8, forward)
    g.part(0, .504, 0, width*1.113, .078, .314, leather, 1, 8)
    g.part(0, .501, .166, .081, .065, .044, GOLD)
    if not large:
        g.part(0, .666, .158, .048, .273, .041, trim, 1, 4, forward, .587)
    for k in [-1, 1]:
        var x: float = k*(width*.495+.036)
        g.part(x, .68, -reach*k*.65, .128, .256, .149, color, 1.06, 6, k*.296)
        g.part(x, .617, -reach*k+.064, .134, .206, .158, color, .965, 6, -.84)
        g.part(x, .552, -reach*k+.141, .141, .061, .161, trim, 1, 6, -.84)
        g.part(x, .514, -reach*k+.199, .111, .124, .121, skin, .877, 6, -.7)
        g.part(x, .792, .002, .166, .079, .211, trim, .84, 6)
        if large:
            g.part(x, .735, .002, .181, .094, .244, trim, .923, 6)
    if not chief:
        g.part(0, .821, .024, width*.966, .073, .29, trim, .96, 8)
    var head_z := .057 if kind == 1 else .024
    g.part(0, .964, head_z, .293, .255, .27, skin, 1.041, 10)
    if kind == 1:
        # Runner's floppy red cap and flared scarf.
        g.part(0, 1.112, head_z, .38, .119, .351, red, .86, 8, -.138)
        g.part(0, 1.195, head_z-.038, .318, .118, .322, red, .53, 8, -.24)
        g.part(-.123, .822, -.231, .136, .049, .364, cream, 1, 4, -.052, .295)
    elif kind == 2:
        # Slate cap and heavy padded coat.
        g.part(0, 1.093, head_z, .387, .069, .389, hat, .909, 8)
        g.part(0, 1.184, head_z, .354, .169, .364, trim, .609, 8)
        g.part(0, 1.291, head_z, .24, .051, .23, hat, .474, 8)
        g.part(0, .685, .166, .274, .25, .081, Color("667c93"), 1.15)
    elif chief:
        g.part(0, 1.158, head_z, .392, .218, .38, cream, 1.036, 10)
        g.part(0, 1.241, head_z, .418, .058, .399, GOLD, 1, 10)
        g.part(0, 1.288, head_z, .373, .052, .361, red, .787, 10)
        g.part(0, .842, .03, .404, .094, .322, cream, .92, 10)
        for k in [-1, 1]:
            g.part(.072*k, .683, .15, .027, .257, .038, GOLD, 1, 4, 0, -.433*k)
    else:
        g.part(0, 1.13, head_z, .345, .133, .342, hat, 1.09, 8)
        g.part(0, 1.224, head_z, .376, .064, .375, trim, 1, 8)
        g.part(0, 1.278, head_z, .371, .058, .372, hat, 1.05, 8)
        if rider:
            g.part(0, 1.323, head_z, .347, .045, .337, color, .887, 8)
    g.surface(mesh, _paint)
    _cache[key] = mesh


func _horse(g: Geometry) -> void:
    var coat := Color("985230")
    var mane := Color("42282b")
    for x in [-1, 1]:
        for z in [-1, 1]:
            var along: float = .319*z+.074*x*z
            g.part(.118*x, .535, along, .167, .432, .199, coat, 1.17, 6, x*z*.217)
            g.part(.118*x, .224, along-.020*x*z, .118, .392, .129, coat, .962, 6, -x*z*.127)
            g.part(.118*x, .139, along-.008*x*z, .14, .144, .153, LIGHT_STONE, .914, 6, -x*z*.127)
            g.part(.118*x, .062, along, .158, .124, .195, mane, .827, 6)
    g.part(0, .706, .009, .438, .973, .446, coat, 1, 8, PI/2)
    g.part(0, .986, .42, .297, .612, .309, coat, .707, 8, .411)
    g.part(0, .978, .294, .145, .637, .179, mane, .769, 6, .48)
    g.part(0, 1.228, .64, .223, .431, .265, coat, 1.222, 8, -1.055)
    for k in [-1, 1]:
        g.part(.077*k, 1.425, .477, .077, .154, .089, coat, .354, 5, -.086)
    g.part(0, .508, -.529, .161, .642, .19, mane, 1.125, 7, .321)
    g.part(0, .891, -.033, .494, .125, .578, Color("823131"), .88)
    g.part(0, .984, -.068, .392, .115, .358, TIMBER, .943)
