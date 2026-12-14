extends Node3D
## The ground receives shadows from the raised scenery. The optional ferry
## and waterwheel move independently of the static meshes.

const SUMMER := 0
const AUTUMN := 1
const WINTER := 2
const DUSK := 3
const SPRING := 4
const HARVEST := 5
const Mill := preload("res://mill.gd")
const LOAM := [Color("47773e"), Color("825438"), Color("84a1c0"),Color("223154"),Color("3c825d"),Color("705646")]
const MEADOW := [Color("a7bf53"), Color("dfa148"), Color("ebf2ff"),Color("327879"),Color("bfdc67"),Color("bbba55")]
const SHOULDER := [Color("b8ae62"), Color("cb964d"), Color("b8c2c5"),Color("69545d"),Color("d0c077"),Color("9f764b")]
const TRACK := [Color("dfb779"), Color("ddb478"), Color("b69a82"),Color("a57368"),Color("e1b688"),Color("de9662")]
const BOULDER := [Color("878879"), Color("9a876e"), Color("76879b"),Color("6d6483"),Color("95928d"),Color("968174")]
const LIGHT := Vector3(-0.56, 0.67, 0.49)
const CLEAR := Color(0,0,0,0)
const TAU_6 := TAU / 6.0
const SNOW := Color("f4faff")

static var _grain: Texture2D
# Each level has a fixed layout and seed. Keep just the last landscape for retries.
static var _cached_level := -1
static var _ground_mesh: ArrayMesh
static var _valley_mesh: ArrayMesh
static var _shadow_mesh: ArrayMesh
static var _cached_shore := PackedFloat32Array()

var _scenery := ShaderMaterial.new()

var wheel: MeshInstance3D
var _rng := RandomNumberGenerator.new()
var _season: int
var _center: Vector2
var _pads: PackedVector2Array
var _paths: Array
var _points := PackedVector3Array()
var _colors := PackedColorArray()
var _shadow_data: Array[Vector4] = []
var _lights: Array[Vector3] = []
var _garland: Array[Vector3] = []

# Clearance cached at quarter-unit intervals around the trails and pads.
const SCALE := 4
const STRIDE := 256
const ROWS := 176
var _clearances := PackedFloat32Array()

func setup(index: int, map: Dictionary) -> void:
    _season = index
    if not _grain:
        var noise := FastNoiseLite.new()
        noise.frequency = .24
        noise.fractal_octaves = 3
        var tile := noise.get_seamless_image(256, 256)
        tile.generate_mipmaps()
        _grain = ImageTexture.create_from_image(tile)
    _scenery.shader = preload("res://terrain.gdshader")
    _scenery.set_shader_parameter("grain", _grain)
    var mist := Color("9f849e") if index==DUSK else Color("c3d6e0")
    _scenery.set_shader_parameter("mist", Color("fbd8b7") if index==HARVEST else mist)
    _center = map.village
    if _cached_level != index:
        _generate_landscape(map)
        _cached_level = index
    _shore = _cached_shore
    # Keep nearly coplanar dirt, water and trails out of the shadow map.
    var ground := _add_mesh(_ground_mesh)
    ground.name = "Ground"
    ground.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    _add_mesh(_valley_mesh)
    _add_mesh(_shadow_mesh, true)
    if _season==HARVEST:
        wheel = Mill.make_wheel(self)

func _generate_landscape(map: Dictionary) -> void:
    _rng.seed = 73817 + _season * 2027
    _paths = map.paths
    _pads = map.pads
    _cache_distances()
    _meadow()
    if _season==HARVEST:
        _mark(Vector2(-13.7,-.12),2.64)
    if _season==SPRING:
        _lake()
    else:
        _river()
    for i in _paths.size():
        _road(_paths[i], i)
    _ground_mesh = _bake()
    _ridges()
    _village()
    if _season==DUSK:
        _beacons()
    if _season==HARVEST:
        Mill.scenery(self)
        Mill.fields(self)
    _woodland()
    _underbrush()
    _foothills()
    _valley_mesh = _bake()
    _shadows()
    if _season==HARVEST:
        Mill.mist(self)
    if _season==DUSK:
        _halos()
    _shadow_mesh = _bake()
    _cached_shore = _shore
    _shadow_data.clear()
    _lights.clear()
    _garland.clear()
    _clearances.clear()

func _cache_distances() -> void:
    _clearances.resize(STRIDE * ROWS)
    _clearances.fill(4.0)
    for trail: PackedVector2Array in _paths:
        var anchor: Vector2 = trail[0]
        for p in trail:
            if p.distance_squared_to(anchor) < 0.04 and p != trail[0]:
                continue
            var count := maxi(1, ceili(p.distance_to(anchor) * 3.0))
            for j in count:
                _mark(anchor.lerp(p, float(j) / count), 0.82)
            anchor = p
        _mark(trail[-1], 0.82)
    for p in _pads:
        _mark(p, 1.20)
        _ao(p.x+.066,p.y-.065,1.76,.69)

func _mark(p: Vector2, radius: float) -> void:
    var px := p.x * SCALE + STRIDE / 2
    var pz := p.y * SCALE + ROWS / 2
    for iz in range(maxi(0, int(pz)-14), mini(ROWS, int(pz)+15)):
        var dy := (pz - iz) * (pz - iz)
        var row := iz * STRIDE
        for ix in range(maxi(0, int(px)-14), mini(STRIDE, int(px)+15)):
            var d := sqrt((px - ix) * (px - ix) + dy) / SCALE - radius
            _clearances[row + ix] = minf(_clearances[row + ix], d)

func _clearance(x: float, z: float) -> float:
    return _clearances[(roundi(z*SCALE) + ROWS/2) * STRIDE + roundi(x*SCALE) + STRIDE/2]

func _bake() -> ArrayMesh:
    var arrays := []
    arrays.resize(Mesh.ARRAY_MAX)
    arrays[Mesh.ARRAY_VERTEX] = _points
    arrays[Mesh.ARRAY_COLOR] = _colors
    var surface := ArrayMesh.new()
    surface.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
    _points = PackedVector3Array()
    _colors = PackedColorArray()
    return surface

func _add_mesh(surface: ArrayMesh, shadow := false) -> MeshInstance3D:
    var node := MeshInstance3D.new()
    node.name = "GroundShadows" if shadow else "Valley"
    node.mesh = surface
    if shadow:
        var mat := StandardMaterial3D.new()
        mat.vertex_color_use_as_albedo = true
        mat.vertex_color_is_srgb = true
        mat.cull_mode = BaseMaterial3D.CULL_DISABLED
        mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
        mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
        mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
        mat.render_priority = -2
        node.material_override = mat
        node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    else:
        node.material_override = _scenery
        node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED
    add_child(node)
    return node

func _rand(a: float, b: float) -> float:
    return _rng.randf_range(a, b)

func _tri(a: Vector3, b: Vector3, c: Vector3, ca: Color, cb: Color = CLEAR, cc: Color = CLEAR) -> void:
    _points.push_back(a)
    _points.push_back(b)
    _points.push_back(c)
    _colors.push_back(ca)
    _colors.push_back(cb if cb != CLEAR else ca)
    _colors.push_back(cc if cc != CLEAR else ca)

func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color) -> void:
    _tri(a,b,c,col)
    _tri(c,d,a,col)

func _shade(c: Color, power: float) -> Color:
    return Color(c.r*power, c.g*power, c.b*power)

func _ao(x: float, z: float, radius: float, weight: float) -> void:
    _shadow_data.append(Vector4(x, z, radius, weight))

func _shadows() -> void:
    # Centre of shadow displaced away from the sun, as seen from the camera.
    for s in _shadow_data:
        var center := Vector3(s.x, 0.006, s.y)
        var a := center + Vector3(s.z,0,0)
        var core := Color(0.055,0.091,0.135,s.w)
        var fade := Color(core, 0.0)
        for i in range(1, 9):
            var angle := TAU * i / 8.0
            var b := center + Vector3(cos(angle)*s.z, 0, sin(angle)*s.z*0.87)
            _tri(center, a, b, core, fade, fade)
            a = b

func _box(center: Vector3, size: Vector3, col: Color, yaw: float = 0.0, taper: float = 1.0) -> void:
    var r := Vector3(cos(yaw),0,-sin(yaw)) * size.x * 0.5
    var f := Vector3(sin(yaw),0,cos(yaw)) * size.z * 0.5
    var low := center - Vector3.UP * size.y * 0.5
    var high := low + Vector3.UP * size.y
    var edges := [-r-f, r-f, r+f, -r+f]
    var glow := [0.52, 0.63, 0.83, 0.89]
    for i in 4:
        var a: Vector3 = edges[i]
        var b: Vector3 = edges[(i+1)%4]
        _quad(low+a,low+b,high+b*taper,high+a*taper,_shade(col,glow[i]))
    _quad(high+edges[0]*taper, high+edges[1]*taper, high+edges[2]*taper, high+edges[3]*taper, _shade(col,1.08))

func _meadow() -> void:
    # Large fields of light break up the grass, with a warmer border near paths.
    var prev: Array[Vector3] = []
    var prev_col: Array[Color] = []
    for z_unit in range(-20,21):
        var row: Array[Vector3] = []
        var hues: Array[Color] = []
        var z0 := z_unit * (1.05 if absi(z_unit)==20 else .60)
        for i in 65:
            var x := (i-32)*(.98 if i==0 or i==64 else .61) + _rand(-0.19,0.19)
            var z := z0 + _rand(-0.19,0.19)
            var dist := _clearance(x,z)
            var n := 0.61 + 0.22*cos(x*1.1+z*.83) + 0.18*sin(z*1.2-x*.77)
            n += .12*sin(3.2*x+z) + _rand(-.17,.17)
            var col: Color = LOAM[_season].lerp(MEADOW[_season],clampf(n,0,1))
            var trail := 1.0 - smoothstep(-.17, .86, dist + .12*sin(x*4.3-z))
            col = col.lerp(SHOULDER[_season],.81*trail)
            var edge := maxf((absf(x)-10.0)/5.8, (absf(z)-5.1)/3.9)
            col = col.lerp(Color("233d47") if _season!=WINTER else Color("50678e"), smoothstep(0.0,1.42,edge)*.87)
            if _season==DUSK:
                col=col.lerp(Color("181334"), smoothstep(.08,1.33,edge)*.87)
            if _season==HARVEST:
                var light := smoothstep(-11.,12.,x-z*.47)
                col=col.lerp(Color("40304a"),.17*(1.-light)).lerp(Color("fdb352"),.15*light)
            col.a = 0.0
            row.append(Vector3(x,0,z))
            hues.append(col)
            if i>0 and not prev.is_empty():
                _tri(prev[i-1],prev[i],row[i],prev_col[i-1],prev_col[i],col)
                _tri(row[i-1],prev[i-1],row[i],hues[i-1],prev_col[i-1],col)
        prev = row
        prev_col = hues

# Irregular ledges have cool shadow planes and warm upper facets.
func _crag(center: Vector3, size: Vector3, tint: Color, snowline: float) -> void:
    var phase := _rand(0,TAU)
    var n := 7
    var crown := center + Vector3(_rand(-0.44,0.44)*size.x,size.y,_rand(-0.28,0.18)*size.z)
    var base: Array[Vector3] = []
    var lip: Array[Vector3] = []
    for i in n:
        var a := phase + TAU*i/n
        var p := Vector3(sin(a)*size.x,0,cos(a)*size.z)*_rand(.80,1.22)
        base.append(center + p)
        var ledge := center.lerp(crown, _rand(.39,.75)) + p*_rand(.41,.70)
        lip.append(ledge)
    for i in n:
        var j := (i+1)%n
        var level := (lip[i].y+lip[j].y)*.5
        var amount := smoothstep(snowline-.63,snowline+.52,level)
        var face := (lip[i]-base[i]).cross(base[j]-base[i]).normalized()
        var power := clampf(-face.dot(LIGHT),-1,1)
        var col := _shade(tint, .71+.29*power+_rand(-.11,.085))
        var shaded := _shade(col.lerp(Color("38484a"),.43),.73)
        var sun := _shade(tint, .88+.23*power)
        var summit := sun.lerp(_shade(SNOW,.87+.13*power),amount)
        if _season==SPRING and crown.z< -4.0:
            var frost := smoothstep(.47,2.4,level)
            shaded = Color("20394a")
            col = col.lerp(Color("98acc4"),.35*frost)
            summit = summit.lerp(Color("f0f9ff"),.76*frost)
        if _season==HARVEST:
            var sunrise := smoothstep(-.7,1.67,level)*clampf(.81-power*.71,0,1)
            shaded = Color("36263c")
            col = Color("914f59").lerp(Color("ff9c62"),sunrise)
            summit = Color("675678").lerp(Color("ffdb82"),sunrise)
            if crown.z < -5.:
                var dawn := smoothstep(-11.,12.,crown.x)
                col = col.lerp(Color("ff9551"),smoothstep(.0,1.65,level)*(.29+.43*dawn))
                summit = summit.lerp(Color("ffd577"),.49+.43*dawn)
        if _season==DUSK:
            var alpenglow := smoothstep(.72,4.4,crown.y) if crown.z < -2.0 else .09
            var rose := clampf((power+.36)*.91+.26, .0,1.0)*alpenglow
            shaded = Color("181530")
            col = Color("292b53").lerp(Color("764168"),rose*.78)
            if crown.z < -6.:
                col=col.lerp(Color("bd627a"),.29*smoothstep(-1.,3.,level))
            summit = Color("39355d").lerp(Color("ff8466"),rose*.63)
        shaded.a = 0.0
        col.a = 0.0
        summit.a = 0.0
        _tri(base[i],lip[i],lip[j],shaded,col,col)
        _tri(base[j],base[i],lip[j],shaded,shaded,col.darkened(.055))
        _tri(lip[i],lip[j],crown, summit,summit,summit.lightened(.03))

# The valley wall is continuous even above the peaks on tall tablet displays.
func _ridges() -> void:
    var low := Color("38444a")
    var rock := Color("848687")
    var cap := Color("e2ecf6")
    if _season==DUSK:
        low=Color("181530")
        rock=Color("67385e")
        cap=Color("fc957e")
    elif _season==HARVEST:
        low=Color("49323f")
        rock=Color("ac5652")
        cap=Color("ffd477")
    var snowline: float = [2.85, 2.45, 1.75, 3.8, 2.0, 3.1][_season]
    var prev: Array[Vector3] = []
    var prev_col: Array[Color] = []
    for j in 21:
        var d := j*.71
        var row: Array[Vector3] = []
        var hues: Array[Color] = []
        # Sweep around three sides, with the passes cut through the first foothills.
        for i in 153:
            var s := (i-76)*.52
            var side := absf(s)
            var x := clampf(s,-15.65,15.65)+signf(s)*d*smoothstep(13.5,15.65,side)+_rand(-.16,.16)
            var z := -7.42+maxf(side-15.65,0.)-d*(1.-smoothstep(15.65,17.8,side))+_rand(-.17,.17)
            var band := s*.75+sin(.62*s+_season)*.84+_season
            var fold := sin(band)+.53*cos(s*1.68+d*.39)+.27*sin(s*3.47+d*.71)
            var rise := d-1.12+.68*sin(s*.72)+.87*sin(s*.35+_season)
            var height := minf(rise*(1.02+.26*fold), 4.6+2.1*fold-absf(d-5.7)*.92)
            height=maxf(height,(d-8.0)*1.31+fold)
            if side>13.5 and d<6.0:
                height=minf(height,1.9*(_clearance(x,z)-.35))
            if j==0: height=-.5
            var y := maxf(-.2,height+_rand(-.21,.21))
            var snow := smoothstep(snowline-.93,snowline+.42,y+.39*fold+_rand(-.31,.31))
            snow *= 1.0-.95*smoothstep(13.5,22.,side)
            var tone := low.lerp(rock,smoothstep(-.68,2.5,y)).lerp(cap,snow)
            var lit := .88+.23*cos(band)+.14*cos(s*2.7+d*.54)
            tone = _shade(tone, lit+_rand(-.055,.055))
            tone.a = 0.0
            row.append(Vector3(x,y,z))
            hues.append(tone)
            if j>0 and i>0:
                _tri(prev[i-1],prev[i],row[i],prev_col[i-1],prev_col[i],tone)
                _tri(row[i-1],prev[i-1],row[i],hues[i-1],prev_col[i-1],tone)
        prev=row
        prev_col=hues

    for i in range(-12,13):
        var z := _rand(12.6,14.7)
        var size := Vector3(_rand(3.1,5.4),_rand(3.2,5.6),_rand(2.9,4.0))
        _crag(Vector3(2.45*i,-.1,z),size,Color("2e4545"),8.0)

func _river_x(z: float) -> float:
    if _season==WINTER:
        return 12.13+3.33*exp(-pow((z-1.6)/3.38,2))+.30*cos(z*.84)
    if _season==DUSK:
        return -12.32+.54*sin(z*.85)-.56*cos(z*.65+1.07)-.65*exp(-pow((z-2.7)/1.8,2))
    if _season==HARVEST:
        # The mill race cuts across the valley between the two bridges.
        var d := z-Mill.HUB.z
        return Mill.HUB.x - 1.23*sin(d*1.31)*exp(-d*d*.32) + .32*sin(.68*d)
    return -12.10+0.66*sin(z*.85)-.62*cos(z*.65+1.07)-.37*exp(-pow((z+.55)/2.3,2))

func _half_width(z: float) -> float:
    if _season==HARVEST:
        return 1.07 + .49*exp(-pow(z-Mill.HUB.z,2)*2.1) + .065*sin(2.6*z)
    return 1.02+.11*sin(z*1.46)+.085*cos(z*2.7)+.12*smoothstep(-5,7,z)

func _bank(x: float, z: float) -> float:
    if _season==SPRING:
        var d := (Vector2(x,z)-LAKE_CENTER)/LAKE_SIZE
        if d.length_squared()>4.: return 4.
        var f := fposmod(d.angle()/TAU,1.0)*SHORE
        var i := floori(f)
        var r := lerpf(_shore[i%SHORE],_shore[(i+1)%SHORE],f-i)
        return LAKE_SIZE.y*(d.length()-r)
    return absf(x-_river_x(z))-_half_width(z)

func _river() -> void:
    var prev: Array[Vector3] = []
    var deep := Color("17768c") if _season!=WINTER else Color("4a87a0")
    var shallows := Color("52cec6") if _season!=WINTER else Color("a6eaff")
    if _season==DUSK:
        deep=Color("155092")
        shallows=Color("19cabb")
    if _season==HARVEST:
        deep=Color("116084")
        shallows=Color("39c3b4")
    for iz in range(-37,39):
        var z := iz*.34
        var half := _half_width(z)
        var cx := _river_x(z)
        var row: Array[Vector3] = []
        for j in 11:
            var u := (j-5)*.25
            var x := cx + u*(half+_rand(-.06,.06))
            var p := Vector3(x,.002,z+_rand(-.077,.077))
            row.append(p)
            if j>0 and not prev.is_empty():
                var shallow := absf(u-.125)
                var col := deep.lerp(shallows,clampf(shallow*.81+_rand(-.18,.18),.0,.98))
                if j==1 or j==10:
                    col = _shade(BOULDER[_season],_rand(.46,.61))
                _tri(prev[j-1],prev[j],p,col)
                _tri(prev[j-1],p,row[j-1],_shade(col,_rand(.93,1.06)))
        prev = row
        for sign_x in [-1.0,1.0]:
            var x: float = cx + sign_x*half*_rand(.89,1.20)
            var radius := _rand(.14,.37)
            if absf(z)<11.0 and _clearance(x,z) > radius+.23:
                _stone(x,z,radius,BOULDER[_season])
    for i in 315:
        var z := _rand(-13,13)
        var x := _river_x(z)+_half_width(z)*_rand(-.98,.98)
        var dir := Vector3(_river_x(z+.12)-_river_x(z-.12),0,.24)*_rand(.22,1.44)
        var w := _rand(.017,.051)
        var p := Vector3(x,.004,z)
        var col := shallows.lerp(SNOW,_rand(.31,.96))
        _tri(p, p+dir, p+Vector3(w,0,.016),col)

# Lay straight timber spans between the two dry banks. Side faces on
# individual planks would overlap at bends, so only the deck is segmented.
func _bridge(start: Vector2, finish: Vector2) -> void:
    var span := start.distance_to(finish)
    var dir := (finish-start)/span
    var w := Vector3(-dir.y,0,dir.x)
    var along := Vector3(dir.x,0,dir.y)
    var yaw := atan2(w.x,w.z)-PI*.5
    var center := Vector3((start.x+finish.x)*.5,.010,(start.y+finish.y)*.5)
    _box(center,Vector3(1.96,.008,span),Color("483528"),yaw)
    var count := ceili(span/.24)
    var plank := span/count
    for i in count:
        var a := center+along*(i*plank-span*.5)+Vector3.UP*.009
        var b := a+along*plank*.945
        var width := w*_rand(.94,.99)
        var hue := _shade(Color("885531"),_rand(.80,1.18))
        _quad(a-width,a+width,b+width,b-width,hue)
    for d in [-1,1]:
        var out: Vector3 = center+w*.90*d
        _box(out+Vector3.UP*.071,Vector3(.10,.12,span),Color("714026"),yaw)
        _box(out+Vector3.UP*.35,Vector3(.105,.078,span),Color("875234"),yaw)
        var posts := ceili(span*.88)
        for j in posts+1:
            var pos := out+along*span*(float(j)/posts-.5)
            _box(pos+Vector3.UP*.23,Vector3(.16,.50,.16),Color("62371f"),yaw)
            _box(pos+Vector3.UP*.43,Vector3(.17,.047,.18),Color("a47549"),yaw)

    if _season==DUSK:
        var back := center + w * (-.9 if w.z>0 else .9)
        for hand in [-1, 1]:
            var post: Vector3 = back+along*span*.50*hand
            _box(post+Vector3.UP*.94,Vector3(.095,1.88,.095),OAK,yaw)
            _box(post+Vector3.UP*1.83,Vector3(.21,.10,.21),GOLD,yaw)
            _lantern(post+w*(1.8 if w.z>0 else -1.8),.7)
        var middle := back+Vector3.UP*1.74
        _strand(middle-along*span*.5,middle+along*span*.5,6)

func _road(path: PackedVector2Array, branch: int) -> void:
    var prev: Array[Vector3] = []
    var steps := 0.0
    var prev_fence: Vector3
    var fence_side := 1
    var fence_length := 0
    var coincident := -1
    var bridge_start := -1
    # Incoming track continues under the rock walls past the spawn.
    var entry_dir := path[0].direction_to(path[1])
    var extended := -entry_dir*8.0
    var normal := Vector2(-entry_dir.y,entry_dir.x)
    for edge in [-.96,-.77,-.55,-.39,.39,.55,.77,.96]:
        var start: Vector2 = path[0]+extended+normal*edge
        prev.append(Vector3(start.x,.009,start.y))
    if branch>0:
        var a: PackedVector2Array = _paths[0]
        var overlap := 0
        while overlap < mini(a.size(),path.size()) and a[-1-overlap] == path[-1-overlap]:
            overlap += 1
        coincident = path.size()-overlap+2
    for i in path.size():
        if i==coincident: break
        var p := path[i]
        var tangent := (path[mini(path.size()-1,i+1)]-path[maxi(i-1,0)]).normalized()
        var n := Vector2(-tangent.y,tangent.x)
        var across := Vector3(n.x,0,n.y)
        var y := .008 + branch*.002
        var center := Vector3(p.x,y,p.y)
        var row: Array[Vector3]=[]
        var drift := _rand(-.058,.058)
        var d := _bank(p.x,p.y)
        for offset in [-.96+drift,-.77+drift,-.55,-.39,.39,.55,.77-drift,.96-drift]:
            row.append(center+across*offset)
        if not prev.is_empty():
            var tint: Color = TRACK[_season]
            var fade := smoothstep(0.0,6.0,coincident-i) if branch>0 else 1.0
            var shoulder: Color = tint.lerp(SHOULDER[_season],.85*fade)
            var verge := tint.lerp(Color("935129"),.23*fade)
            var rut := tint.lerp(Color("935129"),.31*fade)
            var colors := [shoulder,verge,rut,tint,rut,verge,shoulder]
            for j in 7:
                var dirt := _shade(colors[j],_rand(.968,1.032))
                dirt.a = 0.0
                _quad(prev[j],prev[j+1],row[j+1],row[j],dirt)
            if i>0: steps += p.distance_to(path[i-1])
        prev = row
        if d<.56:
            if bridge_start<0:
                bridge_start=maxi(i-1,0)
            fence_length=0
            continue
        if bridge_start>=0:
            _bridge(path[bridge_start],path[i])
            bridge_start=-1
            continue
        if i%2==0:
            if fence_length<=0 and _rng.randf()<.095 and i<path.size()-15:
                fence_side = 1 if _rng.randf()>.5 else -1
                fence_length = 4
                prev_fence = Vector3.ZERO
            if fence_length>0:
                var pos: Vector3 = center+across*(fence_side*1.23)
                if _clearance(pos.x,pos.z)<.21 or _bank(pos.x,pos.z)<.35:
                    fence_length=0
                else:
                    _box(pos+Vector3.UP*.21,Vector3(.092,.42,.092),Color("875332"))
                    if prev_fence != Vector3.ZERO:
                        var length := pos.distance_to(prev_fence)
                        var yaw := atan2(pos.x-prev_fence.x,pos.z-prev_fence.z)
                        if length<1.34:
                            for h in [.14,.285]:
                                _box((pos+prev_fence)*.5+Vector3.UP*h,Vector3(.065,.067,length+.04),Color("ac7045"),yaw)
                    fence_length-=1
                    prev_fence=pos
        if steps>4.65 and (branch==0 or i<coincident-6):
            steps=0.0
            var forward := Vector3(tangent.x,0,tangent.y)
            var origin := center+Vector3.UP*.004
            var color: Color = TRACK[_season].lightened(.51)
            for k in 2:
                for side in [-1.0,1.0]:
                    var edge: Vector3 = origin-forward*.13+across*.16*side
                    _quad(edge,origin,origin+forward*.074,edge+forward*.074,color)
                origin+=forward*.146
        for j in 4:
            var edge := _rand(-.96,.96)
            var k: Vector3 = center+across*edge+Vector3.UP*.002
            var radius := _rand(.025,.079) * (1.55 if absf(edge)>.68 else .72)
            var tint := _shade(TRACK[_season],_rand(.61,1.12))
            var a := k-Vector3.RIGHT*radius
            var b := k+Vector3.RIGHT*radius
            _tri(a,b,k+Vector3(.01,0,-radius*1.35),tint)
            _tri(a,b,k+Vector3(0,0,radius),tint.darkened(.22))

func _edge_light(x: float, z: float) -> float:
    var d := maxf((absf(x)-9.8)/6.7, (absf(z)-5.1)/4.3)
    return 1.0 - .41*smoothstep(.15,1.31,d)

func _stone(x: float,z: float,r: float,c: Color) -> void:
    var tone := _shade(c, _rand(.78,1.16)*_edge_light(x,z))
    _ao(x+r*.23,z-r*.07,r*1.96,.55)
    _lump(Vector3(x,-r*.10,z),Vector3(r,r*_rand(.62,1.40),r*_rand(.68,1.34)),tone,_season==WINTER)

# Broken five-sided stones and little clusters of leaves.
func _lump(p: Vector3, extent: Vector3, tint: Color, frost: bool) -> void:
    var phase := _rand(0,TAU)
    var tilt := Vector3(extent.x*_rand(-.24,.24),0,extent.z*_rand(-.25,.25))
    var peak := p+tilt+Vector3.UP*extent.y
    var prev: Vector3
    var shoulder: Vector3
    var foot: Vector3
    var edge: Vector3
    for i in 6:
        var a := phase + TAU*i/5
        var offset := Vector3(cos(a)*extent.x,0,sin(a)*extent.z)
        var base := p+offset
        var lip := p+offset*.66+tilt+Vector3.UP*(_rand(.48,.81)*extent.y)
        if i==0:
            foot=base
            edge=lip
        else:
            if i==5:
                base=foot
                lip=edge
            var sun := .83+.25*sin(a-1.42)
            var side := _shade(tint, sun)
            var top := _shade(Color("d2e3ec") if frost else tint, .91+sun*.21)
            _quad(prev,base,lip,shoulder,side)
            _tri(peak,shoulder,lip,top)
        prev=base
        shoulder=lip

func _free(x: float, z: float, r: float) -> bool:
    if absf(x-_center.x)<2.57+r and absf(z-_center.y)<2.13+r:
        return false
    return _clearance(x,z)>r+.10 and _bank(x,z)>r

func _pine(p: Vector3,h: float) -> void:
    var base := Color("20573e").lerp(Color("406e46"),_rng.randf())
    if _season==WINTER:
        base=base.lerp(Color("32607c"),.56)
    if _season==SPRING:
        base=base.lerp(Color("166d70"),.51)
    if _season==DUSK:
        base=base.lerp(Color("00557f"),.61)
    if _season==HARVEST:
        base=base.lerp(Color("233852"),.50)
    var phase := _rand(-PI,PI)
    base = _shade(base,_edge_light(p.x,p.z))
    var top := _shade(base,1.23)
    var dark := _shade(base,.73)
    for k in 3:
        var offset := Vector3.UP*h*(.12+.226*k)
        var lean := Vector3(.026*k,0,.017*k)
        var peak := p+offset+lean+Vector3.UP*h*(.51-.018*k)
        var radius := (.197-.046*k)*h
        var prev: Vector3
        var first: Vector3
        var bright: Color = top.lerp(SNOW, .82+.079*k) if _season==WINTER else top
        for i in 7:
            var a := phase+TAU_6*i
            var polar := Vector3(cos(a),0,sin(a))
            var tip := p+offset+polar*radius*_rand(.84,1.18)+Vector3.UP*_rand(-.04,.04)*h
            if i==0:
                first=tip
            else:
                if i==6:
                    tip=first
                var lit := .79 + .24*sin(a-1.24) + .094*k
                var shade := _shade(dark,lit)
                if _season==WINTER:
                    var lip := prev.lerp(peak,.22)
                    var snow := tip.lerp(peak,.22)
                    var frost := _shade(Color("aec9db"),lit)
                    _quad(prev,tip,snow,lip,shade)
                    _tri(lip,snow,peak,frost,frost,_shade(bright,lit))
                else:
                    _tri(prev,tip,peak,shade,shade,_shade(bright,lit))
            prev=tip
        phase+=.48

func _tree(x: float,z: float,h: float,broad: bool) -> void:
    var p := Vector3(x,0,z)
    _ao(x+h*.16,z-h*.04,h*.47,.66)
    _ao(x,z,h*.23,.47)
    _box(p+Vector3.UP*h*.16,Vector3(.073,.32,.073)*h,Color("673c25"))
    if not broad:
        _pine(p,h)
        return
    var leafy := Color("91ae37").lerp(Color("edba46"),_rng.randf())
    if _season==AUTUMN:
        leafy=Color("b13920").lerp(Color("ffaa30"),_rng.randf())
    if _season==DUSK:
        leafy=Color("783867").lerp(Color("ed7647"),_rng.randf())
    if _season==SPRING:
        _blossom(p,h)
        return
    if _season==HARVEST:
        leafy=Color("b34e2c").lerp(Color("f79f39"),_rng.randf())
    leafy=_shade(leafy,_edge_light(x,z))
    for i in 3:
        var offset := Vector3((i-1)*.178,.25+(.15 if i==1 else 0),_rand(-.16,.16))
        _lump(p+offset*h,Vector3(.205,_rand(.34,.45),.23)*h,_shade(leafy,_rand(.81,1.13)),false)

func _woodland() -> void:
    # Groves hug the edges. Test silhouettes at ground and canopy height in
    # camera space, keeping the track and every build site legible.
    for j in range(-8,14):
        for i in range(-17,18):
            var x := i*.95+_rand(-.43,.43)
            var z := j*.95+_rand(-.43,.43)
            var edge := maxf((absf(x)-11.1)/5.0, (absf(z)-5.9)/3.3)
            var density := smoothstep(-.4,.91,edge)
            if _rng.randf()>density*1.10+.074:
                continue
            var h := _rand(.92,2.14)+density*_rand(.47,1.74)
            var broad: bool = _rng.randf() < [.17,.54,.0,.27,.39,.2][_season]
            var r := h*(.35 if broad else .24)
            if not _free(x,z,r) or not _free(x,z-h*.36,r) or not _free(x,z-h*.62,r*.36):
                continue
            if absf(x)>15.8 or z< -8.13:
                continue
            _tree(x,z,h,broad)

func _underbrush() -> void:
    for i in 590:
        var x := _rand(-18.5,18.5)
        var z := _rand(-10.0,11.75)
        var r := .052+pow(_rng.randf(),2.75)*.39
        if not _free(x,z,r):
            continue
        if _rng.randf()<.71:
            _stone(x,z,r,BOULDER[_season])
            if r>.20:
                _stone(x+r,z+r*.61,r*.51,BOULDER[_season])
        else:
            var leaf: Color = [Color("80a13e"),Color("c1562a"),Color("568489"),Color("6b3976"),Color("73ae47"),Color("bc712d")][_season]
            _ao(x,z,r*1.8,.47)
            _lump(Vector3(x,0,z),Vector3(r,r*1.39,r),leaf,_season==WINTER)
            _lump(Vector3(x+r*.61,0,z+r*.54),Vector3(r*.61,r*.89,r*.52),leaf.lightened(.11),_season==WINTER)
    var blade: Color = [Color("cde363"),Color("ffcc55"),Color("d5d9c0"),Color("7ad4c0"),Color("e6f290"),Color("eeb345")][_season]
    for i in 2600:
        var x := _rand(-17.5,17.5)
        var z := _rand(-10,11.11)
        if not _free(x,z,0.0):
            continue
        var grass := _shade(blade,_rand(.78,1.14)*_edge_light(x,z))
        var root := grass.darkened(.43)
        var h := _rand(.072,.203)
        if _season==WINTER:
            if i%3!=0: continue
            h*=.86
        var p := Vector3(x,.002,z)
        var bloom := _rng.randf()<.075 and _season!=WINTER
        if _season==SPRING:
            var field := sin(x*1.72-z*.97)+cos(z*2.7+x*.73)
            if field>.46 or bloom:
                var hue := Color("fb7e7b") if sin(x+z)>.42 else Color("fff3dc")
                for k in 4:
                    var petal := p+Vector3(_rand(-.21,.21),.09,_rand(-.21,.21))
                    var r := _rand(.028,.075)
                    _tri(petal+Vector3(-r,0,0),petal+Vector3(r,0,0),petal+Vector3(0,r,-r),hue)
        for k in [-1,0,1]:
            var a := p+Vector3(k*h*.32,0,0)
            var b := a+Vector3(h*.42,0,0)
            var tip := a+Vector3(h*(k*.64+.21),h*_rand(.6,1.18),-h*.23)
            _tri(a,b,tip,root,root,grass)
            if bloom:
                var c := Color("fff7da") if i%2 else Color("ffc138")
                _tri(tip+Vector3(-.043,0,0),tip+Vector3(.042,0,0),tip+Vector3(0,.062,-.037),c)

func _foothills() -> void:
    for side in [-1,1]:
        for i in 28:
            var x := _rand(-15.45,15.45)
            var z: float = side*_rand(6.48,8.60)
            var r := _rand(.29,.76)
            if not _free(x,z,r+.27) or not _free(x,z-r,r+.23):
                continue
            _crag(Vector3(x,-.06,z),Vector3(r,r*_rand(1.36,2.46),r*.82),
                    BOULDER[_season],.5 if _season==WINTER else 3.0)
            _ao(x+r*.31,z-r*.14,2*r,.59)
            _stone(x+r,z+.07,r*.45,BOULDER[_season])

const SANDSTONE := Color("b69a76")
const LIME := Color("d3bd96")
const OAK := Color("73442c")
const DARK := Color("473430")
const TEAL := Color("176064")
const RUST := Color("9f4126")
const GOLD := Color("ffd481")

# All local village coordinates mirror together for the reverse winter route.
func _v(x: float, y: float, z: float) -> Vector3:
    return Vector3(_center.x+x*signf(_center.x),y,_center.y+z)

func _block(x: float,y: float,z: float,w: float,h: float,d: float,col: Color,taper: float=1.0) -> void:
    _box(_v(x,y,z),Vector3(w,h,d),col,0,taper)

# Build in local coordinates, then turn the entire building, including its trim.
func _place(first: int, x: float, y: float, z: float, angle: float) -> void:
    var origin := _v(0,0,0)
    var destination := _v(x,y,z)
    var turn := Basis(Vector3.UP,angle*signf(_center.x))
    for i in range(first,_points.size()):
        _points[i] = destination + turn*(_points[i]-origin)

func _slant(x: float,y: float,z: float,w: float,h: float,d: float,col: Color,pitch: float) -> void:
    var first := _points.size()
    var center := _v(x,y,z)
    _box(center,Vector3(w,h,d),col)
    var tilt := Basis(Vector3.RIGHT,pitch)
    for i in range(first,_points.size()):
        _points[i] = center + tilt*(_points[i]-center)

func _wall(a: Vector2, b: Vector2, floor_y: float, h: float, rows: int) -> void:
    var length := a.distance_to(b)
    var angle := -a.direction_to(b).angle()*signf(_center.x)
    var middle := (a+b)*.5
    _box(_v(middle.x,floor_y+h*.5,middle.y),Vector3(length,h-.03,.17),Color("75634e"),angle)
    var course := h/rows
    for j in rows:
        var offset := 0.0
        while offset < length-.01:
            var w := length-offset if length-offset < .61 else _rand(.25,.43)
            var p := a.lerp(b,(offset+w*.5)/length)
            var cap := j == rows-1
            var stone := SNOW if cap and _season==WINTER else _shade(LIME,_rand(.79,1.05))
            var size := Vector3(w-.009,course-.008,_rand(.20,.24)+(.04 if cap else 0.))
            _box(_v(p.x,floor_y+course*(j+.5),p.y),size,stone,angle+_rand(-.03,.03))
            offset += w

func _village() -> void:
    var start := _points.size()
    var state := _rng.state
    _ao(_center.x,_center.y,4.55,.76)
    for k in [-1.52,0,1.52]:
        for side in [-1,1]:
            _ao(_center.x+side*2.08,_center.y+k,1.44,.55)
            _ao(_center.x+k,_center.y+side*1.77,1.34,.66)
    # The road climbs from the gate past the well to the upper terrace.
    _block(0,.044,-.15,4.86,.094,3.83,Color("bb9664"))
    _block(-.24,.044,1.93,4.38,.094,.36,Color("bb9664"))
    _block(0,.33,-1.15,4.83,.48,1.89,Color("a58967"))
    _wall(Vector2(-2.39,-.18),Vector2(-.76,-.18),.09,.49,3)
    _wall(Vector2(.09,-.18),Vector2(2.39,-.18),.09,.49,3)
    for i in 6:
        var h := .08*(i+1)
        _block(-.335,.09+h*.5,.73-i*.163,.85,h,.17,_shade(LIME,_rand(.87,1.06)))
    _block(1.34,.155,.86,1.88,.13,1.62,Color("96826b"))
    _block(.94,.15,1.71,.60,.12,.27,LIME)
    _block(-.82,.047,2.22,1.42,.09,.26,LIME)
    _block(-.82,.023,2.42,1.42,.046,.16,SANDSTONE)
    for p in [Vector2(-.92,1.99),Vector2(-.8,1.74),Vector2(-.92,1.45),Vector2(-.70,1.19),Vector2(-.46,.96)]:
        _box(_v(p.x,.094,p.y),Vector3(.38,.022,.20),LIME,_rand(-.48,.37),.86)

    _wall(Vector2(-2.38,-2.05),Vector2(-2.38,2.04),0,.76,5)
    _wall(Vector2(2.38,-2.05),Vector2(2.38,1.59),0,.76,5)
    _wall(Vector2(2.38,1.59),Vector2(1.91,2.04),0,.57,4)
    _wall(Vector2(-.06,2.04),Vector2(1.91,2.04),0,.57,4)
    _wall(Vector2(-2.38,2.04),Vector2(-1.58,2.04),0,.57,4)
    for corner in [Vector2(-2.38,2.04),Vector2(2.38,1.59),Vector2(1.91,2.04)]:
        _block(corner.x,.39,corner.y,.282,.78,.282,SANDSTONE)
        _block(corner.x,.80,corner.y,.327,.072,.327,SNOW if _season==WINTER else LIME)
    for x in [-1.58,-.06]:
        _block(x,.53,2.04,.28,1.06,.28,SANDSTONE)
        _block(x,1.04,2.04,.36,.10,.36,Color("665d4f"))
        _block(x,1.12,2.04,.29,.08,.29,SNOW if _season==WINTER else LIME)
        _block(x,.76,2.19,.21,.46,.023,TEAL)
        _quad(_v(x-.072,.76,2.205),_v(x,.86,2.205),_v(x+.072,.76,2.205),_v(x,.66,2.205),GOLD)

    _house(-1.62,.57,-1.18,.094,1.33,1.42,1.73,Color("c4a67f"),1)
    _house(1.62,.57,-1.28,-.091,1.32,1.46,1.89,Color("d4b997"),-1)
    _house(1.34,.22,.85,-.071,1.60,1.26,1.23,Color("e0c29a"),-1)
    _keep()
    _courtyard()
    if _season==DUSK:
        for i in range(start,_colors.size()):
            if _colors[i].r<.82 and _colors[i].g<.79:
                _colors[i]=_colors[i].lerp(Color("281f4b"),.32)
    _rng.state = state

func _courtyard() -> void:
    # Trestles, clothesline and a striped stall under the lanterns.
    for x in [-2.15,-1.12]:
        _block(x,.63,.115,.045,1.08,.045,DARK)
    _block(-1.635,1.12,.115,1.07,.024,.026,DARK)
    for i in 4:
        _slant(-2.01+i*.25,.95,.125,.212,.36,.02,[TEAL,LIME,RUST,GOLD][i],_rand(-.25,.04))
    for x in [-2.13,-1.64]:
        _block(x,.60,.52,.056,.98,.054,OAK)
    for i in 5:
        _slant(-2.14+.134*i,1.08,.64,.134,.05,.50,RUST if i%2 else LIME,.19)
    _block(-1.89,.31,.69,.60,.44,.28,OAK)
    for i in 3:
        _lump(_v(-2.06+.16*i,.53,.69),Vector3(.09,.11,.08),GOLD,false)
    _block(-1.99,.60,1.43,.11,1.02,.12,OAK)
    for i in 7:
        var crown := _v(-1.99+_rand(-.23,.23),_rand(.80,1.34),1.43+_rand(-.23,.23))
        _lump(crown,Vector3(.32,.43,.32),_shade(Color("788e39"),_rand(.76,1.14)),_season==WINTER)

    var well := _v(.005,.245,1.35)
    for i in 10:
        var angle := TAU*i/10
        var offset := Vector3(sin(angle),0,cos(angle))*.257
        _box(well+offset,Vector3(.19,.31,.105),_shade(SANDSTONE,_rand(.84,1.1)),angle)
        _box(well+offset+Vector3.UP*.191,Vector3(.20,.091,.156),LIME,angle)
    _box(well+Vector3.UP*.18,Vector3(.40,.012,.40),Color("2d3e3a"))
    for x in [-.27,.28]:
        _block(x,.79,1.35,.055,.7,.061,DARK)
    _block(.005,1.11,1.35,.80,.077,.085,OAK)
    _block(.005,.77,1.35,.023,.69,.023,DARK)
    for p in [Vector2(-.40,1.57),Vector2(.32,1.64),Vector2(.22,.62),Vector2(2.19,1.51)]:
        _lump(_v(p.x,.09,p.y),Vector3(.125,.28,.125),Color("b56137"),false)
        _block(p.x,.354,p.y,.147,.06,.147,Color("ca754a"))
        _block(p.x,.39,p.y,.098,.017,.098,DARK)
    for x in [1.73,1.98]:
        _slant(x,.97,1.715,.045,1.77,.049,OAK,-.224)
    for i in 9:
        _block(1.855,.247+i*.18,1.88-.041*i,.31,.041,.046,DARK)

func _house(x: float, y: float, z: float, angle: float, w: float, d: float, h: float, plaster: Color, entry: int) -> void:
    var first := _points.size()
    var half := w*.5
    var front := d*.5
    var door := entry*w*.21
    var glass := Color("ffe173") if _season==DUSK else Color("302721")
    _block(0,h*.5,0,w,h,d,plaster)
    _block(0,.09,0,w+.05,.18,d+.05,Color("908067"))
    for s in [-1,1]:
        for j in floori(h/.18):
            var width := _rand(.14,.28)
            _block(s*(half-width*.5+.013),j*.18+.09,front-.082,width,.17,.20,_shade(LIME,_rand(.8,1.02)))
        _block(half*s,.57,-.17,.052,.30,.19,glass)
        _block(half*s,.75,-.17,.105,.067,.31,OAK)
        _box(_v(-door+s*.218,.52,front+.04),Vector3(.126,.32,.045),TEAL,-.20*s*signf(_center.x))

    _block(-door,.52,front+.017,.29,.31,.05,glass)
    _block(-door,.52,front+.043,.035,.31,.046,OAK)
    _block(door,.375,front+.025,.42,.75,.052,DARK)
    for i in range(-2,3):
        _block(door+i*.067,.34,front+.058,.062,.68,.035,OAK)
    for rail in [.11,.59]:
        _block(door,rail,front+.083,.33,.045,.02,DARK)
    _block(door,.767,front+.044,.52,.083,.11,OAK)
    if h>1.5:
        _block(0,.981,front+.17,w+.09,.09,.42,DARK)
        for i in range(-1,2):
            _block(i*w*.28,1.32,front+.016,.23,.47,.045,glass)
            _block(i*(half-.055),(h-.075)*.5,front+.33,.064,h-.075,.067,OAK)
        for i in 9:
            _block((i-4)*.13,1.15,front+.344,.037,.28,.04,OAK)
        _block(0,1.31,front+.34,w+.018,.06,.077,DARK)
        _block(0,1.085,front+.399,.42,.46,.017,RUST)
        for rail in [.91,1.26]:
            _block(0,rail,front+.411,.42,.04,.014,GOLD)
        _slant(0,h-.063,front+.22,w+.18,.067,.49,OAK,.15)
    else:
        _slant(door,.89,front+.22,.77,.063,.51,OAK,.18)
        for s in [-1,1]:
            _block(door+s*.32,.4,front+.42,.051,.84,.051,DARK)

    # Timber joists, slate, packed earth and a raised stone parapet.
    var roof := h+.136
    var cap := SNOW if _season==WINTER else LIME
    var earth := Color("5c4270") if _season==DUSK else Color("c29d69")
    var joist := h-.118 if h>1.5 else h-.055
    for i in ceili((w-.10)/.22):
        _block(-half+.09+i*.22,joist,.025,.078,.085,d+.29,Color("955f38"))
    _block(0,h,0,w+.21,.075,d+.22,DARK)
    _block(0,h+.07,0,w+.19,.092,d+.20,Color("a98251"))
    _block(0,h+.12,0,w+.035,.028,d+.04,SNOW if _season==WINTER else earth)
    for s in [-1,1]:
        _block(0,h+.16,s*(front+.06),w+.20,.108,.085,cap)
        _block(s*(half+.06),h+.16,0,.085,.108,d+.04,cap)
    var cx := -entry*(half-.28)
    var cz := -front+.27
    _block(cx,h+.36,cz,.21,.48,.22,Color("987357"))
    _block(cx,h+.60,cz,.26,.07,.27,cap)
    _block(cx,h+.64,cz,.142,.023,.15,DARK)
    if h<1.5:
        _block(-.15,roof+.01,.06,1.11,.02,.72,RUST)
        for s in [-1,1]:
            _block(-.15+s*.486,roof+.023,.06,.037,.011,.64,GOLD)
            _block(-.15,roof+.023,.06+s*.303,.94,.011,.04,GOLD)
        for i in range(-1,2):
            _box(_v(-.15+i*.283,roof+.023,.06),Vector3(.173,.01,.173),GOLD,PI*.25)
            _box(_v(-.15+i*.283,roof+.032,.06),Vector3(.103,.01,.103),Color("632d21"),PI*.25)
    elif entry==1:
        for i in 7:
            var y_log := roof+.064 if i<4 else roof+.163
            var z_log := i*.117-(.02 if i<4 else .43)
            _block(.214,y_log,z_log,.64,.105,.106,OAK)
            _block(.536,y_log,z_log,.016,.088,.089,Color("c3935e"))
    else:
        for i in 2:
            var tray := _v(-.34+.48*i,roof+.041,.06+.14*i)
            _box(tray,Vector3(.40,.078,.40),Color("97653b"),-.22+i*.34,1.13)
            for j in 5:
                var pos := tray+Vector3(cos(j*TAU/5)*.117,.04,sin(j*TAU/5)*.117)
                _lump(pos,Vector3(.081,.11,.08),Color("e8932d"),false)
    _place(first,x,y,z,angle)

func flag_anchor() -> Vector3:
    return _v(-.66,5.08,-1.02)

func _keep() -> void:
    var start := _points.size()
    var height := 3.40
    _block(0,-.071,0,1.77,.18,1.81,Color("8e7c63"),.97)
    _block(0,height*.5,0,1.53,height,1.53,Color("75664f"),.87/1.53)
    # Split each tapered face into courses. The projecting top and side
    # of each block catch the light independently of the recessed mortar.
    for side in 4:
        var first := _points.size()
        var light: float = [.88,.73,.60,.94][side]
        for j in 18:
            var low := height*j/18
            var high := height*(j+1)/18-.009
            var bottom := .78-.33*low/height
            var top := .78-.33*high/height
            var a := -1.0
            while a<1.0:
                var b := a+_rand(.23,.44)/bottom
                if b>1.0-.17/bottom:
                    b=1.0
                var edge := b-.014
                var depth := _rand(.006,.026)
                var left := _v(a*top,high-.018,top+depth)
                var right := _v(edge*top,high-.018,top+depth)
                var foot := _v(edge*bottom,low,bottom+depth)
                _quad(_v(a*bottom,low,bottom+depth),foot,right,left,_shade(LIME,_rand(.79,1.06)*light))
                _quad(left,right,_v(edge*top,high,top-.014),_v(a*top,high,top-.014),LIME)
                _quad(right,foot,_v(edge*bottom,low,bottom-.016),_v(edge*top,high,top-.016),_shade(SANDSTONE,.63))
                a=b
        for y in [.55,1.41,2.32]:
            var face: float = .78-.33*y/height
            for s in [-1,1]:
                _block(.36*s,y,face+.03,.10,.27,.068,GOLD if _season==DUSK else Color("28211d"))
                _block(.36*s,y+.16,face+.026,.22,.07,.131,LIME)
                _block(.36*s,y-.16,face+.058,.18,.053,.104,SANDSTONE)
        for s in [-1,1]:
            _block(.205*s,height-.45,.55,.128,.26,.18,SANDSTONE,1.32)
            _block(.205*s,height-.275,.63,.156,.20,.31,LIME)
        _block(0,height-.28,.65,.31,.22,.071,DARK)
        _block(0,height-.415,.64,.59,.08,.28,SANDSTONE)
        _block(0,height-.14,.64,.64,.104,.31,LIME)
        _place(first,0,0,0,side*PI*.5)

    _block(0,.35,.793,.444,.70,.053,DARK)
    for i in range(-2,3):
        _block(i*.077,.33,.822,.073,.66,.041,OAK if i%2 else Color("955f38"))
    for rail in [.18,.52]:
        _block(0,rail,.858,.401,.048,.036,DARK)
    for s in [-1,1]:
        _block(.238*s,.34,.803,.088,.68,.148,LIME)
    _block(0,.733,.80,.62,.107,.186,LIME)
    _block(.11,.35,.865,.043,.045,.045,GOLD)
    _block(0,1.895,.738,.512,1.37,.038,TEAL)
    _block(0,2.58,.74,.72,.066,.071,OAK)
    _tri(_v(-.256,1.21,.757),_v(.256,1.21,.757),_v(0,1.00,.757),TEAL)
    for s in [-1,1]:
        _block(.224*s,1.895,.759,.021,1.37,.015,GOLD)
        _block(.30*s,2.58,.64,.047,.051,.23,OAK)
    for j in 3:
        var w := .17-.06*j
        var r := .39-.132*j
        var f := .761+j*.005
        _quad(_v(-w,1.91,f),_v(0,1.91+r,f),_v(w,1.91,f),_v(0,1.91-r,f),TEAL if j==1 else GOLD)

    _block(0,height-.056,0,1.49,.109,1.49,TEAL)
    for i in 11:
        var w := 1.56-i*.129
        var slate: Color = [Color("536062"),Color("606b6a"),Color("687676"),Color("495455")][i%4]
        if _season==WINTER and i>1: slate=Color("cadfed")
        if _season==DUSK: slate=Color("20697d").lerp(Color("ffb25d"),i*.081)
        _block(0,height+.04+i*.082,0,w,.085,w,slate,(w-.043)/w)
    _block(0,height+.986,0,.19,.175,.19,LIME,.53)
    _place(start,-.045,.73,-1.046,.076)
    var anchor := flag_anchor()
    _box(anchor+Vector3.DOWN*.452,Vector3(.059,1.055,.06),OAK)
    _box(anchor+Vector3.UP*.135,Vector3(.109,.177,.109),GOLD,0,.25)


# Dusk light pools share the contact-shadow surface. The narrow, bright halo
# faces the orthographic camera, while the larger pool lies on the ground.
func _beacons() -> void:
    var stall := _v(-1.64,1.92,.52)
    var roof := _v(.82,1.98,1.48)
    _box(stall+Vector3.DOWN*.43,Vector3(.06,.91,.06),OAK)
    _box(roof+Vector3.DOWN*.24,Vector3(.06,.54,.06),OAK)
    _strand(stall,roof,5)
    for side in [-1,1]:
        _lantern(Vector3(side*.84, .04, -2.11), .82)
    for p in [
        Vector2(-6.9,-6.47), Vector2(-7.65,-1.07), Vector2(-10.62,.52),
        Vector2(-9.45,5.63), Vector2(-5.4,5.66), Vector2(-1.83,2.4),
        Vector2(3.49,-3.28), Vector2(6.75,-6.19), Vector2(10.49,-3.81),
        Vector2(14.55,-2.61), Vector2(11.45,3.01), Vector2(7.21,1.03),
        Vector2(6.82,4.8), Vector2(3.84,6.81),
    ]:
        if _clearance(p.x,p.y)>.25:
            _lantern(Vector3(p.x,0,p.y),1.)

# A suspended strand near the market and across the back rail of the bridge.
func _strand(start: Vector3, end: Vector3, count: int) -> void:
    var previous := start
    var lip := Vector3.UP*.033
    for i in range(1, count+1):
        var t := float(i)/count
        var here := start.lerp(end,t) + Vector3.DOWN * (1.1*t*(1.-t))
        _quad(previous,here,here+lip,previous+lip,Color("3a2531"))
        previous=here
        if i==count: break
        var bulb := here+Vector3.DOWN*.125
        _box(bulb,Vector3(.146,.20,.146),Color("fff984"),.28)
        _box(bulb+Vector3.UP*.101,Vector3(.172,.044,.172),GOLD,.28)
        _box(bulb+Vector3.DOWN*.105,Vector3(.133,.042,.133),RUST,.28)
        _garland.append(bulb)

func _lantern(base: Vector3, k: float) -> void:
    var post := Color("472840")
    var brass := Color("ffac4a")
    _mark(Vector2(base.x,base.z),.43)
    _box(base+Vector3.UP*.13*k,Vector3(.34,.26,.34)*k,Color("897275"),.28,.76)
    _box(base+Vector3.UP*.46*k,Vector3(.114,.68,.114)*k,post)
    _box(base+Vector3.UP*.78*k,Vector3(.38,.115,.38)*k,post,.28)
    _box(base+Vector3.UP*.834*k,Vector3(.31,.063,.31)*k,brass,.28)
    _box(base+Vector3.UP*.98*k,Vector3(.25,.33,.25)*k,Color("fffda4"),.28,1.12)
    _box(base+Vector3.UP*1.16*k,Vector3(.41,.069,.41)*k,brass,.28)
    _box(base+Vector3.UP*1.24*k,Vector3(.43,.14,.43)*k,post,.28,.21)
    _box(base+Vector3.UP*1.35*k,Vector3(.073,.126,.073)*k,brass)
    _lights.append(base+Vector3.UP*.98*k)

func _halos() -> void:
    var up := Vector3(0,17,-26).normalized()
    var towards_camera := Vector3(0,26,17).normalized()
    for pos in _lights:
        _aura(Vector3(pos.x,.032,pos.z),Vector3.FORWARD,2.25,Color("ff9226b4"))
        var center := pos+towards_camera*.411
        _aura(center,up,.96,Color("ff711ace"))
        _aura(center,up,.335,Color("fffdd2ff"))
        _aura(center,up,.20,Color("fffcadff"))
    for pos in _garland:
        _aura(Vector3(pos.x,.041,pos.z),Vector3.FORWARD,1.2,Color("ef7f2778"))
        _aura(pos+towards_camera*.18,up,.54,Color("ff8c229a"))
        _aura(pos+towards_camera*.18,up,.22,Color("fff9aaff"))
    for origin in [_v(0,1.63,.37),_v(-1.54,1.54,.12),_v(1.34,1.31,-.17),_v(1.21,1.1,1.80)]:
        _aura(origin,up,.97,Color("ff8b38a0"))

func _aura(center: Vector3, up: Vector3, radius: float, color: Color) -> void:
    var bright := Color(color,color.a*.48)
    var edge := Color(Color("ff6413"),0.)
    var previous := Vector3.RIGHT*radius
    for i in range(1,13):
        var angle := TAU*i/12.0
        var outer := radius*(cos(angle)*Vector3.RIGHT+sin(angle)*up)
        var a := center+previous*.34
        var b := center+outer*.34
        _tri(center,a,b,color,bright,bright)
        _tri(a,center+previous,b,bright,edge,bright)
        _tri(center+previous,center+outer,b,edge,edge,bright)
        previous=outer

# An irregular shoreline shared by the water, the drift of glints and
# the vegetation clearance. Pull the shore back near roads and building sites.
const LAKE_CENTER := Vector2(-8,-.4)
const LAKE_SIZE := Vector2(5.34,3.50)
const SHORE := 72
var _shore := PackedFloat32Array()

func _lake_point(i: int, radius: float) -> Vector2:
    return LAKE_CENTER + LAKE_SIZE*Vector2.from_angle(TAU*i/SHORE)*radius*_shore[i]

func _lake() -> void:
    _shore.resize(SHORE)
    for i in SHORE:
        var a := TAU*i/SHORE
        _shore[i] = 1.+.069*cos(3*a+1.6)+.06*sin(5*a)-.06*cos(8*a+.36)+_rand(-.027,.027)
        var p := _lake_point(i,1.)
        while _clearance(p.x,p.y)<.64 and _shore[i]>.57:
            _shore[i]-=.022
            p=_lake_point(i,1.)
    _basin()
    _shoreline()
    _landing()

func _basin() -> void:
    # Irregular triangles through the deep water keep the reflection from
    # radiating out like spokes. The surrounding strips form the shallows.
    var water := PackedVector2Array()
    var colors := PackedColorArray()
    for i in SHORE:
        water.append(_lake_point(i,.81))
    for j in range(-10,11):
        for i in range(-7,8):
            var p := LAKE_CENTER+Vector2(i*.62+_rand(-.24,.24),j*.30+_rand(-.095,.095))
            if _bank(p.x,p.y)<-1.08: water.append(p)
    for p in water:
        var facet := sin(p.y*6.2+p.x*.47)*.073+_rand(-.056,.056)
        var deep := smoothstep(.5,3.8,-_bank(p.x,p.y))
        var col := Color("11bfcf").lerp(Color("1d66b3"),deep)
        var pine := 1.-smoothstep(-2.8,-.25,p.y-.41*cos(p.x*3.))
        col = col.lerp(Color("135d89"),pine*.68)
        colors.append(_shade(col.lerp(Color("4cede0"),.18*smoothstep(-1.,1.6,p.y)),1.+facet))
    var triangles := Geometry2D.triangulate_delaunay(water)
    var vertices := PackedVector3Array()
    for p in water:
        vertices.append(Vector3(p.x,.002,p.y))
    for j in range(0,triangles.size(),3):
        var a := triangles[j]
        var b := triangles[j+1]
        var c := triangles[j+2]
        var center := (water[a]+water[b]+water[c])/3.
        if _bank(center.x,center.y)<-.40:
            _tri(vertices[a],vertices[b],vertices[c],colors[a],colors[b],colors[c])
    for ring in [.9,.974,.989,1.,1.029,1.069]:
        var row := PackedVector3Array()
        var tints := PackedColorArray()
        for i in SHORE:
            var p := _lake_point(i,ring)
            var h := .0025
            var col := Color("44d6cd").lerp(Color("b0f2d6"),smoothstep(.88,.985,ring))
            if ring>=1.:
                h = .004 if ring==1. else (.078 if ring==1.029 else -.004)
                col = Color("93b9a2") if ring==1. else Color("beae85")
            elif ring==.989:
                col=col.lerp(Color("effff8"),_rand(.15,.83))
            row.append(Vector3(p.x,h,p.y))
            tints.append(_shade(col,_rand(.85,1.11)))
        for i in SHORE:
            var k := (i+1)%SHORE
            _tri(row[i],row[k],vertices[k],tints[i],tints[k],colors[k])
            _tri(vertices[i],vertices[k],row[i],colors[i],colors[k],tints[i])
        vertices=row
        colors=tints
    # Short, tapered strokes of sky on the surface, carried almost horizontally.
    for i in 122:
        var p := _lake_point(i%SHORE, sqrt(_rng.randf())*.92)
        var a := Vector3(p.x,.004,p.y)
        var length := _rand(.055,.34)
        var tint := Color("4793ce").lerp(Color("b6f9fa"),_rand(.02,.85))
        _tri(a-Vector3(length,0,0),a+Vector3(length,0,.026),a+Vector3(0,0,_rand(.03,.09)),tint)

func _shoreline() -> void:
    for i in SHORE:
        var p := _lake_point(i,_rand(.99,1.06))
        if i%7<4 and i not in [17,18,19]:
            var r := _rand(.09,.30)
            _stone(p.x,p.y,r,BOULDER[SPRING])
            _stone(p.x+r,p.y+r*.48,r*.51,BOULDER[SPRING])
        if i%13<3:
            for j in 9:
                var toe := Vector3(p.x+_rand(-.15,.15),.009,p.y+_rand(-.11,.11))
                var tip := toe+Vector3(_rand(-.13,.19),_rand(.21,.56),0)
                _tri(toe,toe+Vector3(.064,0,0),tip,Color("457845"),Color("599049"),Color("d9ea73"))

    # Flowering plum groves frame the water without hiding the roads.
    _tree(-12.40,2.10,2.10,true)
    _tree(-11.57,2.38,1.5,false)
    _tree(-2.51,-2.27,1.62,true)
    _tree(-3.39,-2.95,1.05,false)
    _tree(-14.21,-2.23,1.59,false)
    _stone(-8.05,-3.36,.38,Color("798687"))
    _stone(-7.49,-3.55,.37,Color("8b9289"))
    _tree(-8.40,-3.83,1.38,false)

func _landing() -> void:
    var root := Vector3(-7.84,.12,3.8)
    var oak := Color("7e422a")
    var cedar := Color("bf7740")
    var yaw := -.183
    var along := Vector3.FORWARD.rotated(Vector3.UP,yaw)
    var across := Vector3(-along.z,0,along.x)
    _box(root+along*.92,Vector3(.72,.087,2.0),oak,yaw)
    for i in 10:
        var center := root+along*(i*.20)+Vector3.UP*.064
        _box(center,Vector3(_rand(.79,.87),.074,.185),_shade(cedar,_rand(.84,1.1)),yaw)
    for i in 3:
        for side in [-.42,.42]:
            var post: Vector3 = root+along*(i*.86)+across*side
            _box(post,Vector3(.117,.55,.119),oak,yaw)
            _box(post+Vector3.UP*.281,Vector3(.119,.021,.12),Color("e4b978"),yaw)
            _ao(post.x,post.z,.32,.61)
    # Moored skiff. A single tapered hull, with a bright rail and two benches.
    var hull := root+along*1.56-across*.91
    _ao(hull.x,hull.z,.76,.63)
    _skiff(hull,yaw)

func make_ferry() -> MeshInstance3D:
    _skiff(Vector3.ZERO,0.)
    var ferry := _add_mesh(_bake())
    ferry.name = "Ferry"
    ferry.visible = false
    return ferry

func _skiff(hull: Vector3, yaw: float) -> void:
    var along := Vector3.FORWARD.rotated(Vector3.UP,yaw)
    var across := Vector3(-along.z,0,along.x)
    var oak := Color("7e422a")
    var lip := Vector3.UP*.19
    var rail := Color("ffb757")
    var end := hull-along*.73
    _tri(end-across*.16,end+across*.16,hull,oak)
    _quad(end-lip-across*.16,end-lip+across*.16,end+lip+across*.16,end+lip-across*.16,Color("713a2a"))
    _box(end+lip,Vector3(.34,.025,.06),rail,yaw)
    for hand in [-1,1]:
        var stern: Vector3 = end+across*.16*hand
        for edge in [Vector2(-.42,.30),Vector2(.23,.32),Vector2(.61,.20),Vector2(.91,0)]:
            var tip: Vector3 = hull+along*edge.x+across*(edge.y*hand)
            _tri(stern,tip,hull,oak)
            _quad(stern-lip,tip-lip,tip+lip,stern+lip,Color("9b452d"))
            _quad(stern+lip,tip+lip,tip.lerp(hull,.135)+lip,stern.lerp(hull,.135)+lip,rail)
            stern=tip
    for offset in [-.36,.23]:
        _box(hull+along*offset+Vector3.UP*.113,Vector3(.59,.051,.157),Color("df9f63"),yaw)

func _blossom(p: Vector3, h: float) -> void:
    var bloom := Color("ef7fa2").lerp(Color("fff2e4"),_rng.randf())
    var shade := _edge_light(p.x,p.z)
    for i in 6:
        var a := i*TAU/5.0
        var offset := Vector3(.20*cos(a),_rand(.31,.44),.17*sin(a))
        if i==5:
            offset = Vector3(0,.51,0)
            bloom=bloom.lerp(Color("fff7dd"),.47)
        var tint := _shade(bloom,shade*_rand(.89,1.08))
        var center := p+offset*h
        var stem := p+Vector3.UP*h*.25
        _tri(stem-Vector3.RIGHT*h*.037,stem+Vector3.RIGHT*h*.037,center,Color("824327"))
        _lump(center,Vector3(.193,.266,.21)*h,tint,false)
        var tip := center+Vector3.UP*h*.26
        for k in 2:
            var leaf := tip+Vector3(.062*cos(k*TAU/3+a),-.021,.068*sin(k*TAU/3+a))*h
            _tri(leaf,leaf+Vector3(.046,0,0)*h,leaf+Vector3(.018,.012,.05)*h,_shade(Color("ffeee3"),shade))
