extends Node3D

const TowerShot = preload("res://tower_shot.gd")
const Battle = preload("res://battle.gd")

# Construction, loose stone, gunsmoke and road dust share two meshes across the map.
const STONE := [Color("cfad80"), Color("a58463"), Color("e4c594"), Color("b5956f")]
const DUST := Color("e6c39974")
const EARTH := Color("805333")
const ROCK := Color("766357")
const SMOKE := Color("dcd6cb90")
const SPREAD := [.63, .84, 1.75, .51]

var _block := BoxMesh.new()
var _puff := SphereMesh.new()
var _paint := {}
var _heights := {}
var _shots: Array[TowerShot] = []

func _init() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_puff.radial_segments = 7
	_puff.rings = 3

func _part(parent: Node3D, mesh: Mesh, tint: Color, unshaded := false) -> MeshInstance3D:
	var key := [tint, unshaded]
	if not _paint.has(key):
		var mat := StandardMaterial3D.new()
		mat.albedo_color = tint
		mat.roughness = 1.0
		if unshaded:
			mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		if tint.a < 1:
			mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_paint[key] = mat
	var part := MeshInstance3D.new()
	part.mesh = mesh
	part.material_override = _paint[key]
	part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(part)
	return part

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
	# Replacing a tower mid-build frees its masonry and cancels its tween.
	var work := Node3D.new()
	model.add_child(work)
	work.top_level = true
	work.global_transform = model.global_transform
	for i in 8:
		var stone := _part(work, _block, STONE[(i * 3 + kind) % 4])
		stone.rotation.y = PI * .5 if i % 4 >= 2 else 0.0
	for i in 8:
		_part(work, _puff, DUST)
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
		var slide := 1.0 - smoothstep(0, 1, age)
		block.position = block.basis.x.normalized() * offset * (1.0 + slide) + Vector3.UP * (y + .18*slide)
		var puff := work.get_child(i + 8) as Node3D
		var life := clampf((t - .12 - .046 * i) / .52, 0.0, 1.0)
		var out := Vector3.RIGHT.rotated(Vector3.UP, TAU * i / 8.0)
		puff.position = out * (.68 + life * .75) + Vector3.UP * (.1 + life * .35)
		puff.scale = Vector3(.74, .36, .65) * maxf(.001, sin(life * PI))

func remove_at(pos: Vector2) -> void:
	_heights.erase(pos)
	_scatter(pos,1.42,true,.22)

func impact(event: Dictionary, origin := Vector3.ZERO) -> void:
	match event.type:
		"pulse":
			if event.kind != Battle.HERO and origin != Vector3.ZERO:
				var shot := TowerShot.new(self,event,origin)
				add_child(shot)
				_shots.append(shot)
			else:
				_scatter(event.to,SPREAD[event.kind],event.kind==Battle.AREA)
		"kill":
			_scatter(event.pos,.65)
		"leak":
			_scatter(event.pos,1.05)

func advance_shots(delta: float, figures: Dictionary) -> void:
	for i in range(_shots.size()-1,-1,-1):
		var shot := _shots[i]
		if shot.advance(delta,figures):
			_scatter(Vector2(shot.target.x,shot.target.z),SPREAD[shot.kind],shot.kind==Battle.AREA)
			_shots.remove_at(i)
			shot.queue_free()

func _scatter(pos: Vector2, spread: float, rubble := false, height := .06) -> void:
	var group := Node3D.new()
	add_child(group)
	group.position = Vector3(pos.x,height,pos.y)
	group.rotation.y = pos.x * 2.3 + pos.y
	group.scale = Vector3.ONE * spread
	for i in (4 if rubble else 2):
		_part(group,_puff,DUST)
	for i in (3 if rubble else 1):
		_part(group,_block,ROCK if rubble else EARTH)
	_settle(0.0,group)
	var tween := group.create_tween()
	tween.tween_method(_settle.bind(group),0.0,1.0,.48 if rubble else .32)
	tween.tween_callback(group.queue_free)

func _settle(t: float, group: Node3D) -> void:
	# Clods fall back onto the road before the low dust cloud disperses.
	for i in group.get_child_count():
		var bit := group.get_child(i) as MeshInstance3D
		var out := Vector3.RIGHT.rotated(Vector3.UP, i*2.4)
		if bit.mesh == _puff:
			bit.position = out * (.1 + t*(.44 + .07*i)) + Vector3.UP * (.09 + .24*t)
			bit.scale = Vector3(.82,.43,.70) * maxf(.001,sin(PI*sqrt(t)))
		else:
			var age := minf(1.0,t*1.35)
			bit.position = out * age * (.58 + .18*(i%3)) + Vector3.UP * (1.28*age*(1.0-age))
			bit.rotation = Vector3(3.0*age,i,5.0*age)
			bit.scale = Vector3(.145,.115,.18) * maxf(.001,1.0-smoothstep(.72,1.0,age))
