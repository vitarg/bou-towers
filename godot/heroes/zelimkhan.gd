extends Node3D

const MODEL = preload("res://heroes/zelimkhan.glb")
# The in-place Run clip covers 3.12 map units in 0.6s; Sprint covers 3.64 in 0.4333s.
const RUN_SPEED := 5.2
const SPRINT_SPEED := 8.4
const PISTOL_RANGE := 2.4

var player: AnimationPlayer
var _rifle: Node3D
var _pistol: Node3D
var _ring := MeshInstance3D.new()
var _rim := StandardMaterial3D.new()
var _shot_clip := &""
var _shot_time := 0.0
var _shot_yaw := 0.0
var _shot_fresh := false

func _init(shadow: CylinderMesh) -> void:
	name = "Zelimkhan"
	var actor := MODEL.instantiate()
	add_child(actor)
	player = actor.get_node("AnimationPlayer")
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	for clip in [&"Idle", &"Run", &"Sprint"]:
		player.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
	for clip in [&"ShootRifle", &"ShootPistol"]:
		player.get_animation(clip).loop_mode = Animation.LOOP_NONE
	_rifle = actor.find_child("Rifle", true, false)
	_pistol = actor.find_child("Pistol", true, false)
	_set_weapon(&"")

	var contact := MeshInstance3D.new()
	contact.mesh = shadow
	add_child(contact)
	var rim := TorusMesh.new()
	rim.inner_radius = .62
	rim.outer_radius = .71
	rim.rings = 40
	rim.ring_segments = 6
	_rim.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rim.material = _rim
	_ring.mesh = rim
	_ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_ring)

func _set_weapon(clip: StringName) -> void:
	if _rifle: _rifle.visible = clip == &"ShootRifle"
	if _pistol: _pistol.visible = clip == &"ShootPistol"

func act(direction: Vector2, boosted: bool) -> void:
	if not visible: return
	if direction != Vector2.ZERO:
		_shot_yaw = atan2(direction.x, direction.y)
	_shot_clip = &"ShootPistol" if (boosted or direction.length() <= PISTOL_RANGE) else &"ShootRifle"
	_shot_time = 0.0
	_shot_fresh = true

func sync(battle, height: float, aboard: bool, delta: float) -> void:
	var step: Vector2 = battle.hero - Vector2(position.x,position.z)
	position = Vector3(battle.hero.x,height,battle.hero.y)
	visible = battle.hero_kind==0
	if not visible:
		_shot_clip = &""
		_set_weapon(&"")
		return
	# Keep the marker on the water as the hull rises and falls.
	_ring.position.y = .03-height
	_ring.scale = Vector3(1.95,.2,1.95) if aboard else Vector3(1,.2,1)
	_rim.albedo_color = Color("efc682") if battle.boost>0 else Color("7df4ab")
	var direction: Vector2 = battle._hero_goal - battle.hero
	var running := not aboard and direction!=Vector2.ZERO
	if running:
		_shot_clip = &""
		_shot_fresh = false
		_set_weapon(&"")
		rotation.y = atan2(direction.x,direction.y)
		var sprinting: bool = battle.on_trail or (battle.state=="active" and battle.boost>0.0)
		var clip := &"Sprint" if sprinting else &"Run"
		if player.current_animation!=clip:
			player.play(clip,.08)
		# Measure actual travel so boosts, trail and double speed stay in step.
		player.advance(step.length()/(SPRINT_SPEED if sprinting else RUN_SPEED))
		return
	if step!=Vector2.ZERO:
		rotation.y = atan2(step.x,step.y)
	if _shot_clip != &"":
		rotation.y = _shot_yaw
		var rate := 1.45 if battle.boost > 0.0 else 1.0
		var clip_len := player.get_animation(_shot_clip).length
		if _shot_fresh:
			_shot_fresh = false
			player.play(_shot_clip, 0.0)
		_shot_time += delta * rate
		if _shot_time < clip_len:
			_set_weapon(_shot_clip)
			player.seek(_shot_time, true)
			return
		_shot_clip = &""
	_set_weapon(&"")
	if player.current_animation!=&"Idle":
		player.play(&"Idle",.08)
	player.advance(delta)
