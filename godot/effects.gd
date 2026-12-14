extends Node3D

const TowerShot = preload("res://tower_shot.gd")
const Battle = preload("res://battle.gd")

# Construction, loose stone, gunsmoke and road dust share two meshes across the map.
const STONE := [Color("cfad80"), Color("a58463"), Color("e4c594"), Color("b5956f")]
const DUST := Color("e6c39974")
const EARTH := Color("805333")
const ROCK := Color("766357")
const FLASH_CORE := Color("fff2bc")
const FLASH_GLOW := Color("ff9e42cc")
const SMOKE := Color("dcd6cb90")
const STREAK := Color("ffefc2b8")
const SPREAD := [.63, .84, 1.75, .51]

var _block := BoxMesh.new()
var _puff := SphereMesh.new()
var _paint := {}
var _heights := {}
var _shots: Array[TowerShot] = []
var _live: Array[Dictionary] = []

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
	step(delta)

func gunshot(muzzle: Vector3, target: Vector3, pistol: bool) -> void:
	var span := target - muzzle
	var dist := span.length()
	var dir := span / dist if dist > 0.001 else Vector3.BACK
	var right := dir.cross(Vector3.UP)
	right = right.normalized() if right.length_squared() > 0.0001 else Vector3.RIGHT
	var group := Node3D.new()
	add_child(group)
	group.position = muzzle
	var core := _part(group, _puff, FLASH_CORE, true)
	var glow := _part(group, _puff, FLASH_GLOW, true)
	var streak := _part(group, _block, STREAK, true)
	var puffs: Array[MeshInstance3D] = []
	var count := 3 if pistol else 4
	for i in count:
		puffs.append(_part(group, _puff, SMOKE))
	var item := {
		"kind": "shot",
		"node": group,
		"core": core,
		"glow": glow,
		"streak": streak,
		"puffs": puffs,
		"dir": dir,
		"right": right,
		"dist": dist,
		"pistol": pistol,
		"age": 0.0,
		"life": .46 if pistol else .62,
	}
	_update_shot(item)
	_live.append(item)

func sprint_dust(pos: Vector2, heading: Vector2, side: float) -> void:
	var dir := heading.normalized() if heading.length_squared() > 0.0001 else Vector2.DOWN
	var perp := Vector2(-dir.y, dir.x)
	var back := Vector3(-dir.x, 0.0, -dir.y)
	var across := Vector3(perp.x, 0.0, perp.y) * side
	var group := Node3D.new()
	add_child(group)
	group.position = Vector3(pos.x, .08, pos.y) + back * .24 + across * .14
	var puffs: Array[MeshInstance3D] = []
	for i in 2:
		puffs.append(_part(group, _puff, DUST))
	var clod := _part(group, _block, EARTH)
	var item := {
		"kind": "dust",
		"node": group,
		"puffs": puffs,
		"clod": clod,
		"back": back,
		"across": across,
		"age": 0.0,
		"life": .36,
	}
	_update_dust(item)
	_live.append(item)

func step(delta: float) -> void:
	if delta <= 0.0 or _live.is_empty():
		return
	var i := _live.size() - 1
	while i >= 0:
		var item := _live[i]
		item.age += delta
		if item.age >= item.life:
			item.node.queue_free()
			_live.remove_at(i)
		elif item.kind == "shot":
			_update_shot(item)
		else:
			_update_dust(item)
		i -= 1

func _update_shot(item: Dictionary) -> void:
	var age: float = item.age
	var dir: Vector3 = item.dir
	var right: Vector3 = item.right
	var pistol: bool = item.pistol
	var scale_k := .76 if pistol else 1.0
	var yaw := atan2(dir.x, dir.z)
	var pitch := -asin(clampf(dir.y, -1.0, 1.0))

	# Crisp muzzle spark & elongated amber burst right at the barrel tip.
	var core: MeshInstance3D = item.core
	var core_life := age / .08
	core.visible = core_life < 1.0
	if core.visible:
		var s := sin(clampf(core_life, 0.0, 1.0) * PI)
		core.position = dir * (.03 + .04 * core_life)
		core.rotation = Vector3(pitch, yaw, 0.0)
		core.scale = Vector3(.10, .10, .18) * scale_k * maxf(.01, .50 + .65 * s)

	var glow: MeshInstance3D = item.glow
	var glow_life := age / .10
	glow.visible = glow_life < 1.0
	if glow.visible:
		var s := sin(clampf(glow_life, 0.0, 1.0) * PI)
		glow.position = dir * (.06 + .10 * glow_life)
		glow.rotation = Vector3(pitch, yaw, 0.0)
		glow.scale = Vector3(.17, .17, .34) * scale_k * maxf(.01, .45 + .80 * s)

	# Fast warm lead streak flashing from muzzle to target.
	var streak: MeshInstance3D = item.streak
	var streak_life := age / .10
	var dist: float = item.dist
	streak.visible = streak_life < 1.0 and dist > .25
	if streak.visible:
		var seg := minf(dist * .48, .90 if pistol else 1.35)
		var travel := lerpf(seg * .5, maxf(seg * .5, dist - seg * .25), smoothstep(0.0, 1.0, streak_life))
		var fade := 1.0 - smoothstep(.35, 1.0, streak_life)
		var thick := (.022 if pistol else .030) * maxf(.15, fade)
		streak.position = dir * travel
		streak.rotation = Vector3(pitch, yaw, 0.0)
		streak.scale = Vector3(thick, thick, seg * (.65 + .35 * fade))

	# Soft billowing black-powder smoke puffs rising gently from the muzzle.
	var puffs: Array = item.puffs
	var count := puffs.size()
	for i in count:
		var p: MeshInstance3D = puffs[i]
		var t := clampf((age - i * .024) / (item.life - i * .024), 0.0, 1.0)
		p.visible = age >= i * .024 and t < 1.0
		if not p.visible:
			continue
		var spread := (i - (count - 1) * .5) * .11
		var reach := (.08 + .11 * i) + (.34 + .10 * i) * sqrt(t)
		var rise := (.03 + .035 * i) + (.36 + .08 * i) * t
		p.position = dir * (reach * scale_k) + right * (spread * (0.45 + 1.1 * t)) + Vector3.UP * rise
		var bloom := sin(PI * pow(t, .60))
		var r := (.11 + .038 * i) * scale_k * (.45 + 1.0 * bloom)
		p.scale = Vector3(r, r * .88, r)

func _update_dust(item: Dictionary) -> void:
	var t: float = clampf(item.age / item.life, 0.0, 1.0)
	var back: Vector3 = item.back
	var across: Vector3 = item.across
	var puffs: Array = item.puffs
	for i in puffs.size():
		var p: MeshInstance3D = puffs[i]
		var lt := clampf((t - i * .08) / (1.0 - i * .08), 0.0, 1.0)
		p.position = back * (.06 + lt * (.48 + .16 * i)) + across * (.05 + .10 * i * lt) + Vector3.UP * (.04 + .22 * lt)
		var s := maxf(.001, sin(PI * sqrt(lt))) * (.34 + .08 * i)
		p.scale = Vector3(s, s * .65, s)
	var clod: MeshInstance3D = item.clod
	var ct := minf(1.0, t * 1.25)
	clod.position = back * (.12 + ct * .55) + across * (.08 + ct * .12) + Vector3.UP * (.52 * ct * (1.0 - ct))
	clod.rotation = Vector3(4.0 * ct, 1.7, 5.5 * ct)
	clod.scale = Vector3(.085, .065, .095) * maxf(.001, 1.0 - smoothstep(.65, 1.0, ct))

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
