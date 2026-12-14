extends Node3D

const Terrain=preload("res://terrain.gd")
const Models=preload("res://models.gd")
const Defenders=preload("res://defenders.gd")
const Zelimkhan=preload("res://heroes/zelimkhan.gd")
var camera=Camera3D.new()
var kit=Models.new()
var fx = preload("res://effects.gd").new()
var atmosphere = preload("res://atmosphere.gd").new()
var figures={}
var _falling := {}
var ferry: MeshInstance3D
var zelimkhan: Zelimkhan
var terrain=Terrain.new()
var shadow = CylinderMesh.new()
var towers={}
var crews: Dictionary[Vector2, Defenders] = {}
var village_flag: MeshInstance3D
var _clock := 0.0
var pads=[]
var battle
var zoom=1.0
var focus=Vector2.ZERO

func ground(p:Vector2, h:=0.0)->Vector3:
	return Vector3(p.x,h,p.y)

func project(p:Vector2, h:=0.0)->Vector2:
	return camera.unproject_position(ground(p,h))

# Markers attached to 3D objects keep their size relative to the terrain.
func marker_scale() -> float:
	return zoom / get_window().content_scale_factor

func unproject(p:Vector2)->Vector2:
	var origin=camera.project_ray_origin(p)
	var dir=camera.project_ray_normal(p)
	var pos=origin-dir*origin.y/dir.y
	return Vector2(pos.x,pos.z)

func adjust_camera():
	var size=get_viewport().get_visible_rect().size
	# Frame both southern entrances as well as the village on narrow screens.
	var span = maxf(20.0,38.0*size.y/size.x)
	var distance = span/(2.0*tan(deg_to_rad(camera.fov)*.5)*zoom)
	var pitch = deg_to_rad(48.0-5.0*(zoom-1.0))
	var limit=Vector2(16.8,11)*(1.0-1.0/zoom)
	focus=focus.clamp(-limit,limit)
	var center = ground(focus + Vector2(0,-.3))
	camera.position=center+Vector3(0,sin(pitch),cos(pitch))*distance
	camera.look_at(center)

func setup(index:int,b):
	battle=b
	add_child(fx)
	shadow.height = 0.006
	shadow.radial_segments = 10
	var shade = StandardMaterial3D.new()
	shade.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	shade.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	shade.albedo_color = Color("201a2377")
	shadow.material = shade
	var sky=Environment.new()
	sky.background_mode=Environment.BG_COLOR
	sky.background_color=Color("#182a30")
	sky.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	sky.ambient_light_color=Color("#dbeaff")
	sky.ambient_light_energy=0.39
	camera.environment=sky
	camera.fov=32.0
	camera.near=.35
	camera.far=125.0
	add_child(camera)
	adjust_camera()
	var sun=DirectionalLight3D.new()
	sun.rotation_degrees=Vector3(-44,-57,0)
	sun.light_color=Color("#ffefd3")
	sun.light_energy=.45
	sun.shadow_enabled=true
	sun.directional_shadow_mode=DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance=72.0
	sun.shadow_bias=.09
	sun.shadow_normal_bias=.8
	add_child(sun)
	add_child(terrain)
	terrain.setup(index,battle.map)
	village_flag = Defenders.create_flag(0)
	village_flag.position = terrain.flag_anchor()
	village_flag.scale = Vector3.ONE * .8
	if battle.map.village.x < 0: village_flag.rotation.y = PI
	terrain.add_child(village_flag)
	if index==Terrain.SPRING:
		ferry=terrain.make_ferry()
	if index>0:
		zelimkhan = Zelimkhan.new(shadow)
		add_child(zelimkhan)
		zelimkhan.position = ground(battle.hero)
		sync_hero()
	add_child(atmosphere)
	atmosphere.setup(index,battle.map,terrain)
	for point in battle.map.pads:
		var pad=kit.pad()
		add_child(pad)
		pad.position=ground(point,.02)
		pads.append(pad)

func update_pad(i:int,animate:=true):
	var point: Vector2 = battle.map.pads[i]
	if towers.has(i):
		crews.erase(point)
		towers[i].queue_free()
		towers.erase(i)
	if battle.towers.has(i):
		var data=battle.towers[i]
		var model=kit.tower(data.kind,data.level)
		model.position=pads[i].position+Vector3.UP*.13
		model.rotation_degrees.y=-26
		add_child(model)
		towers[i]=model
		if animate: fx.construct(model,data.kind)
		else: fx.register(model)
		# Custom GLBs supply their own roof and decorations.
		if model is MeshInstance3D:
			var crew := Defenders.new()
			model.add_child(crew)
			crew.setup(data.kind,data.level,i)
			crews[point] = crew
	else:
		fx.remove_at(point)

func tower_height(i: int) -> float:
	var point: Vector2 = battle.map.pads[i]
	if crews.has(point):
		# Stop at the gallery, so a flag cannot steal taps on a pad behind it.
		var data = battle.towers[i]
		return towers[i].position.y + Models.platform_height(data.kind,data.level)
	return fx._heights[point]

func _process(delta: float) -> void:
	_clock += delta
	atmosphere.animate(_clock)
	village_flag.material_override.set_shader_parameter("clock",_clock)
	for crew in crews.values(): crew.animate(_clock)
	fx.advance_shots(delta,figures)
	for pawn in _falling.keys():
		var age: float = _clock - _falling[pawn]
		if age < .68:
			pawn.fall(age)
		else:
			_falling.erase(pawn)
			pawn.queue_free()

func impact(event: Dictionary) -> void:
	var origin := Vector3.ZERO
	if event.type=="pulse":
		if event.kind==battle.HERO:
			if zelimkhan and battle.hero_kind==0:
				var dir: Vector2 = event.to - event.from
				var boosted: bool = battle.boost > 0.0
				var aboard := ferry!=null and ferry.visible
				var moving: bool = not aboard and not battle.hero.is_equal_approx(battle._hero_goal)
				var pistol := Zelimkhan.is_pistol_shot(dir, boosted, moving)
				zelimkhan.act(dir, boosted, moving)
				fx.gunshot(zelimkhan.muzzle_point(dir, pistol), ground(event.to, .95), pistol)
		elif crews.has(event.from):
			origin = crews[event.from].act(_clock,event.to-event.from)
		else:
			origin = ground(event.from,fx._heights[event.from])
	elif event.type=="kill" and figures.has(event.id):
		var pawn = figures[event.id]
		pawn.position = ground(event.pos,.076)
		_falling[pawn] = _clock
		figures.erase(event.id)
	fx.impact(event,origin)

func _sync_ferry():
	var pos: Vector2 = battle.hero
	var water := -terrain._bank(pos.x,pos.y)
	ferry.visible = water>0.0
	if not ferry.visible: return
	var dir: Vector2 = pos.direction_to(battle._hero_goal)
	if dir!=Vector2.ZERO: ferry.rotation.y = atan2(-dir.x,-dir.y)
	ferry.position = ground(pos,.14+.024*sin(battle.time*3.0))
	ferry.scale = Vector3.ONE*lerpf(.25,1.33,smoothstep(0.0,.62,water))

func sync_hero(delta := 0.0) -> void:
	if not zelimkhan: return
	if ferry: _sync_ferry()
	var aboard := ferry!=null and ferry.visible
	zelimkhan.sync(battle,ferry.position.y if aboard else .014,aboard,delta,fx)

func sync(delta := 0.0):
	sync_hero(delta)
	var alive={}
	for e in battle.enemies:
		alive[e.id]=true
		if not figures.has(e.id):
			var model=kit.unit(e.kind)
			add_child(model)
			var contact = MeshInstance3D.new()
			contact.mesh = shadow
			contact.scale = Vector3(.86,1,1.55 if e.kind==3 else .85)
			model.add_child(contact)
			figures[e.id]=model
		var m=figures[e.id]
		m.position=ground(battle.figure_pos(e),.076)
		m.march(-e.remaining,e.id,e.hp,battle.time)
		m.rotation.y=atan2(e.dir.x,e.dir.y)
	for id in figures.keys():
		if not alive.has(id):
			figures[id].queue_free()
			figures.erase(id)
