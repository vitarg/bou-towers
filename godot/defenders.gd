extends Node3D
## Local +Z points out from the gallery. The map supplies the clock so cloth
## and gestures stop together when the battle is paused.
const Models = preload("res://models.gd")
const Geometry = preload("res://geometry.gd")
const COATS := [Color("195149"), Color("4a3036"), Color("6a4832")]
const IVORY := Color("ffe6ae")
const SKIN := Color("db9b6b")
const INK := Color("202330")
const BOOT := Color("39232a")
const GLOW := [Color("97fff4"), Color("ffdbad"), Color("fff498")]
const SPARK := [Vector3(-.092,.014,.390), Vector3(.026,.034,.399), Vector3(0,-.013,.32)]
const LIFT := [.70,.47,.86]
static var _figures := {}
static var _banners := {}

var _flag: MeshInstance3D
var _feet: Array[MeshInstance3D] = []
var _chests: Array[MeshInstance3D] = []
var _arms: Array[MeshInstance3D] = []
var _phase: float
var _kind: int
var _caster := -1
var _last_pulse := -10.0
var _yaw := 0.0

func setup(kind: int, level: int, seed_id: int) -> void:
	_kind = kind
	_phase = seed_id * 2.4
	_flag = create_flag(kind)
	_flag.position = Models.flag_anchor(kind,level)
	if level>1: _flag.scale = Vector3.ONE*1.18
	add_child(_flag)
	if not _figures.has(kind):
		_figures[kind] = [_legs(), _coat(kind), _sleeves(kind)]
	var parts: Array = _figures[kind]
	for i in mini(level,2):
		var stance := 0.0 if level==1 else (2*i-1)*(.33 if kind==0 else .44)
		var feet := _place(self,parts[0],Vector3(stance,Models.platform_height(kind,level),[.14,.84,.29][kind]))
		var chest := _place(feet,parts[1],Vector3(0,.382,0))
		_feet.append(feet)
		_chests.append(chest)
		_arms.append(_place(chest,parts[2],Vector3(0,.276,0)))
	animate(0.0)

func pulse(time: float, direction: Vector2) -> Vector3:
	_caster = (_caster+1)%_feet.size()
	_last_pulse = time
	_yaw = wrapf(atan2(direction.x,direction.y)-get_parent().rotation.y,-PI,PI)
	animate(time)
	return _arms[_caster].to_global(SPARK[_kind])

func animate(time: float) -> void:
	_flag.material_override.set_shader_parameter("clock",time+_phase)
	var age := time-_last_pulse
	var rest := smoothstep(.6,1.42,age)
	for i in _feet.size():
		var breath := sin(time*2.7+_phase+2.6*i)
		var cast := 1.0-smoothstep(.04,.44,age) if i==_caster else 0.0
		# Pass around the red tower's central roof to face a target behind it.
		if _kind==1:
			var side := signf(_yaw) if _feet.size()==1 else float(i*2-1)
			var travel := smoothstep(1.3,2.4,absf(_yaw))*(1.0-rest)
			var front := 0.0 if _feet.size()==1 else .44*side
			_feet[i].position.x = lerpf(front,.86*side,smoothstep(0,.5,travel))
			_feet[i].position.z = lerpf(.84,-.43,smoothstep(.5,1,travel))
		_feet[i].rotation.y = lerp_angle(_yaw,.35+_feet[i].position.x*.7,rest)
		_chests[i].rotation.x = .023*breath-.135*cast
		_arms[i].rotation.x = .16+.041*breath-LIFT[_kind]*cast

static func _place(parent: Node3D, mesh: Mesh, at: Vector3) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.position = at
	parent.add_child(node)
	return node

static func _mesh(g: Geometry) -> ArrayMesh:
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.roughness = .88
	var mesh := ArrayMesh.new()
	g.surface(mesh,mat)
	return mesh

static func _legs() -> ArrayMesh:
	var g := Geometry.new()
	for s in [-1,1]:
		g.link(INK,Vector3(s*.058,.352,-s*.02),Vector3(s*.11,.175,-s*.072),.057,.05)
		g.link(BOOT,Vector3(s*.104,.208,-s*.072),Vector3(s*.125,.048,-s*.091),.058,.048)
		g.part(s*.125,.038,.03-s*.091,.105,.075,.174,INK)
	return _mesh(g)

static func _coat(kind: int) -> ArrayMesh:
	var g := Geometry.new()
	var coat: Color = COATS[kind]
	var trim: Color = Models.COAT[kind]
	g.part(0,-.041,0,.432,.214,.356,coat,.615,10)
	g.part(0,.173,0,.236,.261,.159,coat,1.52,8)
	g.part(0,.313,0,.234,.066,.213,trim,.91,8)
	g.part(0,.059,0,.303,.065,.253,trim,.88,10)
	g.part(0,.048,0,.306,.032,.256,BOOT,.95,10)
	g.part(0,.048,.128,.046,.029,.012,Models.GOLD)
	for s in [-1,1]:
		g.link(trim,Vector3(0,.084,.111),Vector3(s*.063,.297,.107),.013,.013)
		for i in 5:
			var x: float = s*(.052+i*.018)
			g.part(x,.215,.122-i*.009,.013,.067,.017,IVORY)
	# A plain face, with a tucked beard below the jaw and a tall fur papakha.
	g.part(0,.405,.032,.174,.168,.168,SKIN,1.2,10)
	g.part(0,.407,-.033,.188,.181,.137,Color("422924"),1.1,9)
	g.part(0,.324,.058,.125,.092,.127,Color("422924"),1.47,9)
	var fur := Color("c6ae83") if kind==2 else Color("423129") if kind==0 else INK
	g.part(0,.535,.023,.254,.146,.254,fur,1.09,11)
	g.part(0,.614,.023,.278,.032,.278,fur,.79,11)
	for i in 10:
		var a := i*TAU/10
		g.part(.113*sin(a),.502,.023+.113*cos(a),.062,.093,.062,fur,1.1,6)
	return _mesh(g)

static func _sleeves(kind: int) -> ArrayMesh:
	var g := Geometry.new()
	var spark: Vector3 = SPARK[kind]
	for s in [-1,1]:
		var elbow := Vector3(s*.21,-.135,.09)
		var hand := spark+Vector3(s*.095,-.066,-.03)
		if kind==0:
			# One palm under the ice, one hand over the heart.
			hand = spark-Vector3.UP*.1 if s<0 else Vector3(.036,-.104,.146)
		elif kind==1:
			elbow.y = -.062
			hand.x += s*.016
		g.link(COATS[kind],Vector3(s*.155,0,0),elbow,.068,.052)
		g.link(Models.COAT[kind],elbow,hand,.055,.041)
		g.link(Models.GOLD,hand.move_toward(elbow,.068),hand.move_toward(elbow,.048),.046,.046)
		g.part(hand.x,hand.y,hand.z,.089,.092,.092,SKIN,.94,7)
	g.frame.origin = spark
	if kind==0:
		g.part(0,-.019,0,.041,.092,.041,GLOW[0],3.6,6)
		g.part(0,.096,0,.148,.138,.148,GLOW[0],.07,6)
	elif kind==1:
		for s in [-1,1]:
			g.link(GLOW[1],Vector3.ZERO,Vector3(s*.198,.1,0),.044,.006,4)
			g.link(Models.GOLD,Vector3(0,-.036,0),Vector3(s*.14,.009,0),.027,.007,4)
	else:
		g.part(0,0,0,.184,.146,.184,GLOW[2],.94,8)
		for s in [-1,1]:
			g.part(0,s*.081,0,.192,.042,.192,Models.GOLD,.96,8)
		g.part(0,.136,0,.132,.076,.132,GLOW[2],.18,8)
	return _mesh(g)

static func create_flag(kind: int) -> MeshInstance3D:
	if not _banners.has(kind):
		var g := Geometry.new()
		var bands := [0.0,.08,.45,.92,1.0]
		for i in 10:
			var a := i*.1
			var b := a+.1
			for j in 4:
				var low: float = bands[j]
				var high: float = bands[j+1]
				g.face(_hem(a,low),_hem(b,low),_hem(b,high),_hem(a,high),IVORY if j in [0,3] else Models.COAT[kind])
		_banners[kind] = _mesh(g)
	var flag := MeshInstance3D.new()
	flag.mesh = _banners[kind]
	var fabric := ShaderMaterial.new()
	fabric.shader = preload("res://flag.gdshader")
	flag.material_override = fabric
	flag.extra_cull_margin = .5
	return flag

static func _hem(u: float, v: float) -> Vector3:
	var edge := minf(u,.75) if v==.45 else u
	return Vector3(-edge*1.04,(v-1)*.56*(1-.22*u)-.11*sin(3*u),.21*u*(1-v))
