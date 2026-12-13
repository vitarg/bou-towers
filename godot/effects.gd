extends Node3D

# Short-lived silhouettes, no particles, textures or per-frame mesh updates.
const GLOW := [Color("82ffe5"), Color("ff9c77"), Color("ffcf58"), Color("bbff85")]
const STONE := [Color("cfad80"), Color("a58463"), Color("e4c594"), Color("b5956f")]
const DUST := Color("f4d5a862")
const GOLD := Color("ffde7f")
const RED := Color("ff7558")

var _shapes := {}
var _paint := {}
var _heights := {}

func _init() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	var orb := SphereMesh.new()
	orb.radial_segments = 8
	orb.rings = 4
	var loop := TorusMesh.new()
	loop.outer_radius = 1.0
	loop.inner_radius = 0.94
	loop.rings = 32
	loop.ring_segments = 4
	var glint := SphereMesh.new()
	glint.radial_segments = 4
	glint.rings = 1
	_shapes = {"orb": orb, "ring": loop, "glint": glint, "block": BoxMesh.new()}

func _part(parent: Node3D, shape: String, tint: Color, size: Vector3) -> MeshInstance3D:
	if not _paint.has(tint):
		var mat := StandardMaterial3D.new()
		mat.albedo_color = tint
		if not tint in STONE:
			mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		if tint.a < 1:
			mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_paint[tint] = mat
	var part := MeshInstance3D.new()
	part.mesh = _shapes[shape]
	part.material_override = _paint[tint]
	part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	part.scale = size
	parent.add_child(part)
	return part

func _at(p: Vector2, height: float) -> Vector3:
	return Vector3(p.x, height, p.y)

# The temporary masonry belongs to the model. Replacing a tower mid-build
# frees its blocks and cancels all outstanding animation on that model.
func register(model: Node3D) -> void:
	var pos := model.position
	var top := pos.y
	# Compute this once before the construction animation scales the model.
	# Imported towers can have several translated or rotated mesh children.
	var parts := [model] if model is MeshInstance3D else model.find_children("*","MeshInstance3D",true,false)
	for part in parts:
		if part.mesh and part.is_visible_in_tree():
			var bounds: AABB = part.global_transform * part.get_aabb()
			top = maxf(top,bounds.end.y)
	_heights[Vector2(pos.x,pos.z)] = top

func construct(model: Node3D, kind: int) -> void:
	register(model)
	var initial := model.scale
	var work := Node3D.new()
	model.add_child(work)
	work.top_level = true
	work.global_transform = model.global_transform
	for i in 8:
		var stone := _part(work, "block", STONE[(i * 3) % 4], Vector3(.76, .32, 1.54))
		stone.rotation.y = PI * .5 if i % 4 >= 2 else 0.0
	for i in 8:
		_part(work, "orb", DUST, Vector3.ONE)
	_part(work, "ring", GLOW[kind], Vector3.ONE)
	_assemble(0.0, model, work, initial)
	var tween := work.create_tween().set_pause_mode(Tween.TWEEN_PAUSE_PROCESS)
	tween.tween_method(_assemble.bind(model, work, initial), 0.0, 1.0, 1.0)
	tween.tween_callback(work.queue_free)

func _assemble(t: float, model: Node3D, work: Node3D, initial: Vector3) -> void:
	# Two interlocking stones per course, then a short settling bounce.
	var lift := smoothstep(.49, .85, t)
	var settle := .045 * sin(PI * smoothstep(.72, 1.0, t))
	var width := .01 + .99 * smoothstep(.49, .68, t)
	model.scale = initial * Vector3(width, .005 + .995 * lift + settle, width)
	for i in 8:
		var block := work.get_child(i) as Node3D
		var age := (t - i * .058) / .16
		block.visible = age >= 0.0 and t < .67
		block.scale = Vector3(.76, .32, 1.54) * (.01 + .99 * smoothstep(0, .34, age))
		var offset := .39 if i % 2 else -.39
		var y := .165 + floorf(i * .5) * .335
		var fall := 1.12 * (1.0 - clampf(age, 0, 1) ** 2)
		block.position = block.basis.x.normalized() * offset + Vector3.UP * (y + fall)
		var puff := work.get_child(i + 8) as Node3D
		var life := clampf((t - .12 - .046 * i) / .52, 0.0, 1.0)
		var out := Vector3.RIGHT.rotated(Vector3.UP, TAU * i / 8.0)
		puff.position = out * (.68 + life * .75) + Vector3.UP * (.1 + life * .64)
		puff.scale = Vector3(.64, .5, .64) * maxf(.001, sin(life * PI))
	var ring := work.get_child(16) as Node3D
	ring.visible = t > .67
	ring.position.y = .16
	ring.scale = Vector3.ONE * (1.0 + .39 * smoothstep(.67, 1.0, t))

func remove_at(pos: Vector2) -> void:
	_heights.erase(pos)
	_burst(pos, GOLD, .32, 5)
	_ripple(pos, GOLD, 1.13)

func impact(event: Dictionary, start := Vector3.INF) -> void:
	match event.type:
		"pulse":
			if start == Vector3.INF:
				start = _at(event.from, .86 if event.kind == 3 else _heights.get(event.from, 2.55))
			_pulse(start, event.to, event.kind)
		"kill":
			_burst(event.pos, GOLD, .13, 3)
		"leak":
			_burst(event.pos, RED, .23, 4)
			_ripple(event.pos, RED, 1.1)

func _burst(pos: Vector2, tint: Color, size: float, count: int) -> void:
	var group := Node3D.new()
	add_child(group)
	group.position = _at(pos, .36)
	var tween := group.create_tween().set_parallel()
	for i in count:
		var shape := Vector3(.66, 1.45, .66) * size
		var spark := _part(group, "glint", tint, shape)
		var out := Vector3.RIGHT.rotated(Vector3.UP, .4 + i * TAU / count)
		var end := out * size * 3.2 + Vector3.UP * size * (3.4 + (i % 3))
		var life := .18 + size * .82 + i * .02
		tween.tween_property(spark, "position", end, life).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tween.tween_property(spark, "scale", shape * .01, life * .65).set_delay(life * .35)
	tween.chain().tween_callback(group.queue_free)

func _ripple(pos: Vector2, tint: Color, size: float) -> void:
	var ring := _part(self, "ring", Color(tint, .69), Vector3.ONE * .24)
	ring.position = _at(pos, .21)
	var tween := ring.create_tween()
	tween.tween_property(ring, "scale", Vector3.ONE * size, .19).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tween.tween_callback(ring.queue_free)

func _pulse(start: Vector3, dest: Vector2, kind: int) -> void:
	var end := _at(dest, .56)
	var light := Node3D.new()
	add_child(light)
	var size := .26 if kind == 2 else .18
	_part(light, "orb", Color("fff7d4"), Vector3.ONE * size)
	_part(light, "orb", GLOW[kind], Vector3.ONE * size * .82)
	_part(light, "orb", Color(GLOW[kind], .66), Vector3.ONE * size * .59)
	var arc := 1.24 if kind == 2 else .42
	var travel := .07 + Vector2(start.x,start.z).distance_to(dest) * .017
	_fly(0.0, light, start, end, arc)
	var tween := light.create_tween()
	tween.tween_method(_fly.bind(light, start, end, arc), 0.0, 1.0, travel)
	if kind == 2:
		tween.tween_callback(_ripple.bind(dest, GLOW[kind], 1.34))
	tween.tween_callback(light.queue_free)

func _fly(t: float, light: Node3D, start: Vector3, end: Vector3, arc: float) -> void:
	for i in 3:
		var dot := light.get_child(i) as Node3D
		var u := clampf(t - i * .046, 0.0, 1.0)
		dot.position = start.lerp(end, u) + Vector3.UP * (4.0 * arc * u * (1.0 - u))
