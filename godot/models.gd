extends RefCounted

## Shared geometry for all maps. Coordinates are local to the ground contact.
## Keep this kit for the lifetime of the board so instances share meshes.
const Geometry = preload("res://geometry.gd")
const Pawn = preload("res://pawns.gd")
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


func unit(kind: int) -> Pawn:
    return Pawn.new(kind)


func _instance(key: String) -> MeshInstance3D:
    var node := MeshInstance3D.new()
    node.mesh = _cache[key]
    node.name = key
    return node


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


static func platform_height(kind: int, level: int) -> float:
    return [2.98, 3.17, 1.98][kind] + .16*(level-1)


static func flag_anchor(kind: int, level: int) -> Vector3:
    var h := platform_height(kind, level)
    if kind == 0: return Vector3(-.77, h+1.28, -.69)
    return Vector3(-1.03, h+(1.45 if kind == 1 else 1.28), -1.01)


func _make_tower(key: String, kind: int, level: int) -> void:
    var mesh := ArrayMesh.new()
    var g := Geometry.new()
    var wall := Geometry.new()
    var h := platform_height(kind, level)
    var cloth: Color = COAT[kind]
    var trim := GOLD if level > 1 else WOOD
    var foot: float = [.725, .75, .772][kind]
    var neck: float = [.54, .485, .68][kind]
    var ledge: float = [.90, 1.12, 1.15][kind]
    var rng := RandomNumberGenerator.new()
    rng.seed = 1983+kind
    # The lowest course and its cap fit within the round building site.
    g.part(0, .075, 0, 2.22, .15, 2.22, ROCK, .98, 20)
    g.part(0, .15, 0, 2.21, .06, 2.21, LIGHT_STONE, 1, 20)
    g.part(0, h*.5+.045, 0, foot*2-.026, h-.27, foot*2-.026, Color("76654e"), neck/foot)
    g.part(0, h-.18, 0, ledge*2-.1, .21, ledge*2-.1, TIMBER)
    var plank := ledge*2/13
    for i in range(-6, 7):
        g.part(i*plank, h-.04, 0, plank-.009, .08, ledge*2, WOOD if i%3 else Color("b47c48"))
    for side in 4:
        g.frame = Transform3D(Basis(Vector3.UP, side*PI*.5), Vector3.ZERO)
        wall.frame = g.frame
        _masonry(g, wall, rng, foot, neck, h-.09)
        _facade(g, side, foot, neck, h, kind, level)
        _gallery(g, kind, level, h, ledge, neck, trim)
    g.frame = Transform3D.IDENTITY
    if kind == 1:
        _summit(g, h, level)
    elif kind == 2:
        # A low gold lantern behind the open foredeck.
        g.part(0, h+.1, -.34, .66, .2, .66, TIMBER, .89, 8)
        g.part(0, h+.23, -.34, .63, .1, .63, GOLD, 1, 8)
        g.part(0, h+.43, -.34, .42, .31, .42, Color("fff1a1"), .90, 8)
        for side in 4:
            g.frame = Transform3D(Basis(Vector3.UP, side*PI*.5), Vector3(0, 0, -.34))
            g.part(.16, h+.42, .16, .042, .32, .042, WOOD)
        g.frame = Transform3D.IDENTITY
        g.part(0, h+.64, -.34, .63, .18, .63, cloth, .42, 8)
        g.part(0, h+.79, -.34, .225, .15, .225, GOLD, .14, 8)
    var anchor := flag_anchor(kind, level)
    var length := anchor.y-h+.28
    g.part(anchor.x, anchor.y-length*.5, anchor.z, .064, length, .064, TIMBER, 1, 8)
    g.part(anchor.x, anchor.y+.09, anchor.z, .124, .18, .124, GOLD, .1, 6)
    g.surface(mesh, _paint)
    wall.surface(mesh, _stone)
    _cache[key] = mesh


# Regions of stone.png which lie inside individual limestone blocks.
const STONES := [
    Rect2(.023, .011, .207, .058), Rect2(.286, .013, .126, .055),
    Rect2(.467, .014, .134, .048), Rect2(.681, .011, .162, .055),
    Rect2(.11, .092, .225, .05), Rect2(.420, .101, .135, .048),
    Rect2(.628, .093, .132, .048), Rect2(.775, .168, .182, .047)
]


func _masonry(g: Geometry, wall: Geometry, rng: RandomNumberGenerator, foot: float, neck: float, h: float) -> void:
    var rows := roundi((h-.18)/.19)
    for row in rows:
        var lo := .18+(h-.18)*row/rows
        var hi := .18+(h-.18)*(row+1)/rows-.009
        var base := lerpf(foot, neck, lo/h)
        var top := lerpf(foot, neck, hi/h)
        var a := -1.0
        while a < 1.0:
            var b := a+rng.randf_range(.25, .54)/base
            if b > 1.0-.21/base: b = 1.0
            var depth := rng.randf_range(.006, .025)
            var left := Vector3(a*base, lo, base+depth)
            var right := Vector3(b*base-.009, lo, base+depth)
            var tl := Vector3(a*top, hi-.017, top+depth)
            var tr := Vector3(b*top-.009, hi-.017, top+depth)
            var region: Rect2 = STONES[rng.randi_range(0, STONES.size()-1)]
            wall.face(left, tl, tr, right, Color.WHITE, 1.0, .92)
            for i in range(wall.uv.size()-4, wall.uv.size()):
                wall.uv[i] = region.position+wall.uv[i]*region.size
            var bevel := Vector3(0, .017, -depth-.013)
            g.face(tl, tl+bevel, tr+bevel, tr, LIGHT_STONE)
            g.face(right, tr, tr+bevel, right-Vector3.BACK*(depth+.013), ROCK)
            a = b


func _facade(g: Geometry, side: int, foot: float, neck: float, h: float, kind: int, level: int) -> void:
    for y in [.65, 1.54]:
        if y > h-.75: continue
        var z := lerpf(foot, neck, y/(h-.09))
        for x in [-.43, .43]:
            g.part(x, y, z+.03, .102, .32, .062, SHADE)
            g.part(x, y+.18, z+.029, .27, .075, .13, LIGHT_STONE)
            g.part(x, y-.17, z+.06, .22, .06, .10, ROCK)
    if side%2 == 0:
        var z := lerpf(foot, neck, .26/(h-.09))+.065
        g.part(0, .5, z-.04, .51, .76, .09, SHADE)
        for i in range(-2, 3):
            g.part(i*.089, .5, z+.012, .084, .72, .04, WOOD if i%2 else TIMBER)
        for y in [.33, .68]:
            g.part(0, y, z+.047, .46, .056, .04, SHADE)
        for x in [-.28, .28]:
            g.part(x, .49, z, .1, .71, .14, LIGHT_STONE)
        g.part(0, .92, z, .78, .14, .22, LIGHT_STONE)
        g.part(.13, .5, z+.079, .062, .062, .06, GOLD, 1, 8)
    if level == 1 or (kind == 1 and level == 2):
        var length := .48 if kind == 2 else .93
        var bottom := h-.33-length*1.16
        _textile(g, lerpf(foot, neck, bottom/(h-.09))+.069, h-.33, COAT[kind], .5, length)


func _gallery(g: Geometry, kind: int, level: int, h: float, half: float, neck: float, trim: Color) -> void:
    var cloth: Color = COAT[kind]
    for sign_x in [-1, 1]:
        var x: float = sign_x*half*.65
        var brace := Vector3(sign_x*neck*.72, h-.91, neck)
        g.link(TIMBER, brace, Vector3(x, h-.19, half), .062, .062, 4)
        g.part(x, h-.25, half-.16, .17, .17, .53, WOOD)
        g.part(x, h-.25, half+.11, .115, .115, .022, trim)
        if level == 3:
            g.part(x, h-.43, half-.07, .165, .33, .15, GOLD, .83)
    g.part(0, h-.123, half, half*2, .16, .076, cloth)
    g.part(0, h-.036, half, half*2+.08, .065, .099, trim)
    if kind == 1:
        for x in [-half+.05, 0]:
            g.part(x, h+.12, half-.05, .095, .31, .095, TIMBER)
        g.part(0, h+.24, half-.05, half*2, .075, .086, trim)
        if level == 3:
            _textile(g, half+.12, h+.18, cloth, .66, 1.04)
        return
    var corner := half-.145
    var height := .31 if kind == 2 else .46
    g.part(0, h+.076, half-.098, half*2, .16, .19, ROCK)
    g.part(corner, h+height*.5, corner, .32, height, .32, LIGHT_STONE, .875)
    g.part(corner, h+height, corner, .37, .08, .37, GOLD if level > 1 else Color("e6d3ac"))
    g.part(0, h+.12, half-.10, half*2-.56, .14, .223, cloth)
    g.part(0, h+.21, half-.10, half*2-.58, .066, .24, trim)
    if level > 1:
        _textile(g, half+.16, h+.17, cloth, .62, .76 if kind == 2 else 1.02)
    if level == 3:
        g.part(corner, h+height+.133, corner, .18, .18, .18, cloth, .20, 6)


func _summit(g: Geometry, h: float, level: int) -> void:
    var y := h+1.04
    g.part(0, h+.51, 0, .84, 1.02, .84, LIGHT_STONE, .905)
    for side in 4:
        g.frame = Transform3D(Basis(Vector3.UP, side*PI*.5), Vector3.ZERO)
        for x in [-.22, .22]:
            g.part(x, y-.51, .43, .13, .24, .17, ROCK, 1.18)
            g.part(x, y-.33, .49, .15, .21, .23, LIGHT_STONE)
        g.part(0, y-.31, .505, .32, .23, .069, SHADE)
        g.part(0, y-.45, .495, .63, .088, .22, ROCK)
        g.part(0, y-.16, .495, .68, .11, .22, LIGHT_STONE)
    g.frame = Transform3D.IDENTITY
    g.part(0, y-.064, 0, 1.315, .105, 1.315, COAT[1])
    var shingles := [Color("8e3931"), Color("a94136"), Color("914236"), Color("812f29")]
    for i in 11:
        var width := 1.36-i*.107
        var tint: Color = GOLD if level > 1 and i%4 == 0 else shingles[i%4]
        g.part(0, y+.044+.088*i, 0, width, .091, width, tint, 1.0-.045/width)
    g.part(0, y+1.058, 0, .20, .184, .20, GOLD if level > 1 else LIGHT_STONE, .475)


func _textile(g: Geometry, z: float, y: float, cloth: Color, width: float, length: float) -> void:
    for side in [-1, 1]:
        g.part(side*width*.56, y, z-.14, .055, .06, .28, TIMBER)
        g.part(side*width*.426, y-length*.5, z+.022, .019, length, .014, Color("ffe6ae"))
    g.part(0, y, z, width*1.3, .07, .07, TIMBER)
    g.part(0, y-length*.5, z, width, length, .038, cloth)
    var bottom := Vector3(0, y-length, z+.019)
    var edge := Vector3.RIGHT*width*.5
    g.lid(PackedVector3Array([bottom-edge, bottom+edge, bottom-Vector3.UP*length*.16]), Vector3.BACK, cloth, false)
    var center := Vector3(0, y-length*.48, z+.023)
    for i in 3:
        var span: float = [.32, .19, .08][i]
        var dx := Vector3.RIGHT*width*span
        var dy := Vector3.UP*length*span
        g.face(center-dx, center+dy, center+dx, center-dy, cloth if i == 1 else Color("ffe6ae"))
        center.z += .004
