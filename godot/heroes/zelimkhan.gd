extends Node3D

const MODEL = preload("res://heroes/zelimkhan.glb")
const PALETTE_SIZE := 16 # Matches the two arrays in zelimkhan.gdshader.
# The in-place Run clip covers 3.12 map units in 0.6s; Sprint covers 3.64 in 0.4333s.
const RUN_SPEED := 5.2
const SPRINT_SPEED := 8.4
const PISTOL_RANGE := 2.4
const DUST_STEP := .95

static var _meshes: Dictionary[ArrayMesh, ArrayMesh] = {}

var player: AnimationPlayer
var _rifle: Node3D
var _pistol: Node3D
var _ring := MeshInstance3D.new()
var _rim := StandardMaterial3D.new()
var _shot_clip := &""
var _shot_time := 0.0
var _shot_yaw := 0.0
var _shot_fresh := false
var _dust_dist := 0.0
var _dust_side := 1.0
var _victory_time := -1.0
var _victory_done := false

static func _supports_palette(mat: StandardMaterial3D, has_colors: bool) -> bool:
	if not mat or mat.next_pass or mat.transparency!=BaseMaterial3D.TRANSPARENCY_DISABLED: return false
	if mat.vertex_color_use_as_albedo!=has_colors or mat.vertex_color_is_srgb: return false
	if mat.cull_mode!=BaseMaterial3D.CULL_BACK or mat.shading_mode!=BaseMaterial3D.SHADING_MODE_PER_PIXEL:
		return false
	if mat.diffuse_mode!=BaseMaterial3D.DIFFUSE_BURLEY or mat.specular_mode!=BaseMaterial3D.SPECULAR_SCHLICK_GGX:
		return false
	if mat.metallic_specular!=.5: return false
	for feature in BaseMaterial3D.FEATURE_MAX:
		if mat.get_feature(feature): return false
	for channel in BaseMaterial3D.TEXTURE_MAX:
		if mat.get_texture(channel): return false
	return true

# Draw each animated mesh in one pass, keeping its skin and full-detail triangles.
# If an imported part needs more than a palette, keep its original surfaces.
static func _batch(source: ArrayMesh) -> ArrayMesh:
	var count := source.get_surface_count()
	if count < 2 or count > PALETTE_SIZE or source.get_blend_shape_count(): return source
	var format := source.surface_get_format(0)
	var required := Mesh.ARRAY_FORMAT_INDEX | Mesh.ARRAY_FORMAT_BONES
	var has_colors := (format & Mesh.ARRAY_FORMAT_COLOR)!=0
	if (format & required)!=required: return source
	if format & (Mesh.ARRAY_FORMAT_TEX_UV2 | Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS): return source
	var colors := PackedColorArray()
	var finish := PackedVector2Array()
	colors.resize(PALETTE_SIZE)
	finish.resize(PALETTE_SIZE)
	for i in count:
		if source.surface_get_format(i)!=format or source.surface_get_primitive_type(i)!=Mesh.PRIMITIVE_TRIANGLES:
			return source
		var mat := source.surface_get_material(i) as StandardMaterial3D
		if not _supports_palette(mat,has_colors): return source
		colors[i] = mat.albedo_color
		finish[i] = Vector2(mat.metallic,mat.roughness)

	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	var slots := PackedVector2Array()
	for i in count:
		var part := source.surface_get_arrays(i)
		var indices: PackedInt32Array = part[Mesh.ARRAY_INDEX]
		var offset := slots.size()
		for j in indices.size(): indices[j] += offset
		part[Mesh.ARRAY_INDEX] = indices
		var slot := PackedVector2Array()
		slot.resize(part[Mesh.ARRAY_VERTEX].size())
		slot.fill(Vector2(i,0))
		slots.append_array(slot)
		for channel in Mesh.ARRAY_MAX:
			if part[channel]==null: continue
			if i==0: arrays[channel] = part[channel]
			else: arrays[channel].append_array(part[channel])
	arrays[Mesh.ARRAY_TEX_UV2] = slots
	# The shader multiplies the palette by vertex colour. Unpainted meshes use the palette alone.
	if not has_colors:
		var white := PackedColorArray()
		white.resize(slots.size())
		white.fill(Color.WHITE)
		arrays[Mesh.ARRAY_COLOR] = white
	var material := ShaderMaterial.new()
	material.shader = preload("res://heroes/zelimkhan.gdshader")
	material.set_shader_parameter("tint",colors)
	material.set_shader_parameter("metallic_roughness",finish)
	var merged := ArrayMesh.new()
	merged.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	merged.surface_set_material(0,material)
	return merged

func _init(shadow: CylinderMesh) -> void:
	name = "Zelimkhan"
	var actor := MODEL.instantiate()
	for part: MeshInstance3D in actor.find_children("*","MeshInstance3D",true,false):
		var source := part.mesh as ArrayMesh
		if not source or not part.skin or part.material_override: continue
		if range(part.get_surface_override_material_count()).any(part.get_surface_override_material): continue
		if not _meshes.has(source): _meshes[source] = _batch(source)
		part.mesh = _meshes[source]
	add_child(actor)
	player = actor.get_node("AnimationPlayer")
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	for clip in [&"Idle", &"Run", &"Sprint", &"Boat"]:
		player.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
	for clip in [&"ShootRifle", &"ShootPistol", &"RunShootPistol", &"Victory"]:
		player.get_animation(clip).loop_mode = Animation.LOOP_NONE
	_rifle = actor.find_child("Rifle", true, false)
	_pistol = actor.find_child("Pistol", true, false)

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

static func is_pistol_shot(direction: Vector2, boosted: bool, moving := false) -> bool:
	return moving or boosted or direction.length() <= PISTOL_RANGE

func muzzle_point(direction: Vector2, pistol: bool) -> Vector3:
	var d := direction.normalized() if direction.length_squared() > 0.0001 else Vector2(sin(rotation.y), cos(rotation.y))
	var forward := Vector3(d.x, 0.0, d.y)
	var right := Vector3(-d.y, 0.0, d.x)
	if pistol:
		return position + Vector3(0.0, 1.20, 0.0) + forward * .76 + right * .155
	return position + Vector3(0.0, 1.16, 0.0) + forward * 1.02 + right * .075

func celebrating() -> bool:
	return visible and player.current_animation == &"Victory" and not _victory_done

func act(direction: Vector2, boosted: bool, moving := false) -> void:
	if not visible: return
	if direction != Vector2.ZERO:
		_shot_yaw = atan2(direction.x, direction.y)
	if moving:
		_shot_clip = &"RunShootPistol"
	else:
		_shot_clip = &"ShootPistol" if is_pistol_shot(direction, boosted, false) else &"ShootRifle"
	_shot_time = 0.0
	_shot_fresh = true

func sync(battle, height: float, aboard: bool, delta: float, fx = null) -> void:
	var step: Vector2 = battle.hero - Vector2(position.x,position.z)
	position = Vector3(battle.hero.x,height,battle.hero.y)
	visible = battle.hero_kind==0
	if not visible:
		_shot_clip = &""
		_dust_dist = 0.0
		_victory_done = false
		return
	# Keep the marker on the water as the hull rises and falls.
	_ring.position.y = .03-height
	_ring.scale = Vector3(1.95,.2,1.95) if aboard else Vector3(1,.2,1)
	_rim.albedo_color = Color("efc682") if (battle.boost>0 or battle.state=="won") else Color("7df4ab")

	if battle.state == "won":
		_shot_clip = &""
		_shot_fresh = false
		_dust_dist = 0.0
		var vlen := player.get_animation(&"Victory").length
		if _victory_time < 0.0:
			_victory_time = 0.0
			_victory_done = false
			player.play(&"Victory", 0.0)
		_victory_time = minf(vlen, _victory_time + maxf(0.0, delta))
		_victory_done = _victory_time >= vlen - 0.001
		player.seek(minf(_victory_time, maxf(0.0, vlen - 0.002)), true)
		return
	_victory_time = -1.0
	_victory_done = false

	var direction: Vector2 = battle._hero_goal - battle.hero
	var running := not aboard and direction!=Vector2.ZERO
	if running:
		var sprinting: bool = battle.on_trail or (battle.state=="active" and battle.boost>0.0)
		var moved := step.length()
		if sprinting and fx and moved > 0.0:
			_dust_dist += moved
			if _dust_dist >= DUST_STEP:
				_dust_dist = fposmod(_dust_dist, DUST_STEP)
				fx.sprint_dust(battle.hero, direction, _dust_side)
				_dust_side = -_dust_side
		elif not sprinting:
			_dust_dist = 0.0

		if _shot_clip == &"RunShootPistol":
			rotation.y = _shot_yaw
			var rate := 1.35 if battle.boost > 0.0 else 1.0
			var clip_len := player.get_animation(&"RunShootPistol").length
			if _shot_fresh:
				_shot_fresh = false
				player.play(&"RunShootPistol", 0.0)
			_shot_time += delta * rate
			if _shot_time < clip_len:
				player.seek(_shot_time, true)
				return
			_shot_clip = &""
		else:
			_shot_clip = &""
			_shot_fresh = false

		rotation.y = atan2(direction.x,direction.y)
		var clip := &"Sprint" if sprinting else &"Run"
		if player.current_animation!=clip:
			player.play(clip,.08)
		# Measure actual travel so boosts, trail and double speed stay in step.
		player.advance(moved/(SPRINT_SPEED if sprinting else RUN_SPEED))
		return

	_dust_dist = 0.0
	if step!=Vector2.ZERO:
		rotation.y = atan2(step.x,step.y)
	if _shot_clip != &"":
		if _shot_clip == &"RunShootPistol":
			_shot_clip = &"ShootPistol"
			_shot_fresh = true
		rotation.y = _shot_yaw
		var rate := 1.45 if battle.boost > 0.0 else 1.0
		var clip_len := player.get_animation(_shot_clip).length
		if _shot_fresh:
			_shot_fresh = false
			player.play(_shot_clip, 0.0)
		_shot_time += delta * rate
		if _shot_time < clip_len:
			player.seek(_shot_time, true)
			return
		_shot_clip = &""

	var rest_clip := &"Boat" if aboard else &"Idle"
	if player.current_animation!=rest_clip:
		player.play(rest_clip,.10)
	player.advance(delta)
