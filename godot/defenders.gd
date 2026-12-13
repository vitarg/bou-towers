extends Node3D
## Baked from the Three.js galleries by tools/export_defenders.mjs.
## The map clock drives both the actors and the cloth, including on pause.
const Models = preload("res://models.gd")
const Geometry = preload("res://geometry.gd")
const IVORY := Color("ffe6ae")
const CREWS := [
	[preload("res://defenders/outpost.glb"), preload("res://defenders/outpost-pair.glb")],
	[preload("res://defenders/falcon.glb"), preload("res://defenders/falcon-pair.glb")],
	[preload("res://defenders/rockfall.glb"), preload("res://defenders/rockfall-pair.glb")],
]
static var _banners := {}

var _flag: MeshInstance3D
var _gallery: Node3D
var _player: AnimationPlayer
var _release: Node3D
var _alternate_release: Node3D
var _phase: float
var _kind: int
var _action := &"Action"
var _started := -10.0

func setup(kind: int, level: int, seed_id: int) -> void:
	_kind = kind
	_phase = seed_id * 2.4
	_flag = create_flag(kind)
	_flag.position = Models.flag_anchor(kind,level)
	if level>1: _flag.scale = Vector3.ONE*1.18
	add_child(_flag)
	var actors: Node3D = CREWS[kind][int(level>1)].instantiate()
	actors.position.y = Models.platform_height(kind,level)
	add_child(actors)
	_gallery = actors.get_node("Gallery")
	_release = _gallery.find_child("Release",true,false)
	_alternate_release = _gallery.find_child("AlternateRelease",true,false)
	_player = actors.get_node("AnimationPlayer")
	_player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	# Face slightly across the gallery so both silhouettes read at the map angle.
	_face(1.04)
	animate(0.0)

func act(time: float, direction: Vector2) -> Vector3:
	_face(wrapf(atan2(direction.x,direction.y)-get_parent().rotation.y,-PI,PI))
	if _player.has_animation(&"Alternate"):
		_action = &"Alternate" if _action==&"Action" else &"Action"
	_started = time
	animate(time)
	return (_alternate_release if _action==&"Alternate" else _release).global_position

func _face(yaw: float) -> void:
	if _kind!=1:
		_gallery.rotation.y = yaw
		return
	# Keep both defenders clear of the central roof, as in the original gallery.
	var pair := _gallery.get_child_count()==2
	var split := pair and absf(yaw)>2.35
	var angle := 0.0 if split else clampf(yaw,-PI/2,PI/2)
	_gallery.rotation.y = angle
	for i in _gallery.get_child_count():
		var guard: Node3D = _gallery.get_child(i)
		var side := i*2-1 if pair else 0
		guard.rotation.y = yaw-angle
		guard.position.x = side*(.85 if split else .28)
		guard.position.z = -.43 if split else .84+.12*pow(sin(2*angle),2)

func animate(time: float) -> void:
	_flag.material_override.set_shader_parameter("clock",time+_phase)
	var age := time-_started
	var active := age<_player.get_animation(_action).length
	var clip := _action if active else &"Idle"
	if _player.current_animation!=clip: _player.play(clip)
	_player.seek(age if active else fposmod(time+_phase,_player.current_animation_length),true)

static func _mesh(g: Geometry) -> ArrayMesh:
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.roughness = .88
	var mesh := ArrayMesh.new()
	g.surface(mesh,mat)
	return mesh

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
