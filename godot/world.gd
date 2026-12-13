extends Node3D

const Terrain=preload("res://terrain.gd")
const Models=preload("res://models.gd")
var camera=Camera3D.new()
var kit=Models.new()
var fx = preload("res://effects.gd").new()
var atmosphere = preload("res://atmosphere.gd").new()
var figures={}
var ferry: MeshInstance3D
var terrain=Terrain.new()
var shadow = CylinderMesh.new()
var towers={}
var pads=[]
var battle
var zoom=1.0
var focus=Vector2.ZERO

func ground(p:Vector2, h:=0.0)->Vector3:
	return Vector3(p.x,h,p.y)

func project(p:Vector2, h:=0.0)->Vector2:
	return camera.unproject_position(ground(p,h))

func unproject(p:Vector2)->Vector2:
	var origin=camera.project_ray_origin(p)
	var dir=camera.project_ray_normal(p)
	var pos=origin-dir*origin.y/dir.y
	return Vector2(pos.x,pos.z)

func adjust_camera():
	var size=get_viewport().get_visible_rect().size
	camera.size=maxf(18.5,33.6*size.y/size.x)/zoom
	var limit=Vector2(16.8,11)*(1.0-1.0/zoom)
	focus=focus.clamp(-limit,limit)
	camera.position=ground(focus)+Vector3(0,26,17)
	camera.look_at(ground(focus))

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
	sky.ambient_light_color=Color("#d9e7ff")
	sky.ambient_light_energy=0.38
	camera.environment=sky
	camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	add_child(camera)
	adjust_camera()
	var sun=DirectionalLight3D.new()
	sun.rotation_degrees=Vector3(-49,-39,0)
	sun.light_color=Color("#fff4dd")
	sun.light_energy=0.58
	add_child(sun)
	var rim=DirectionalLight3D.new()
	rim.rotation_degrees=Vector3(-30,150,0)
	rim.light_color=Color("#bfe9ff")
	rim.light_energy=0.34
	add_child(rim)
	add_child(terrain)
	terrain.setup(index,battle.map)
	if index==Terrain.SPRING:
		ferry=terrain.make_ferry()
		_sync_ferry()
	add_child(atmosphere)
	atmosphere.setup(index,battle.map,terrain)
	for point in battle.map.pads:
		var pad=kit.pad()
		add_child(pad)
		pad.position=ground(point,.02)
		pads.append(pad)

func update_pad(i:int,animate:=true):
	if towers.has(i):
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
	else:
		fx.remove_at(battle.map.pads[i])

func _sync_ferry():
	var pos: Vector2 = battle.hero
	var water := -terrain._bank(pos.x,pos.y)
	ferry.visible = water>0.0
	if not ferry.visible: return
	var dir: Vector2 = pos.direction_to(battle._hero_goal)
	if dir!=Vector2.ZERO: ferry.rotation.y = atan2(-dir.x,-dir.y)
	ferry.position = ground(pos,.14+.024*sin(battle.time*3.0))
	ferry.scale = Vector3.ONE*lerpf(.25,1.33,smoothstep(0.0,.62,water))

func sync():
	if ferry: _sync_ferry()
	var alive={}
	for e in battle.enemies:
		alive[e.id]=true
		if not figures.has(e.id):
			var model=Node3D.new()
			add_child(model)
			model.add_child(kit.unit(e.kind))
			var contact = MeshInstance3D.new()
			contact.mesh = shadow
			contact.scale = Vector3(.86,1,1.55 if e.kind==3 else .85)
			model.add_child(contact)
			figures[e.id]=model
		var m=figures[e.id]
		m.position=ground(e.pos,.076)
		var step = battle.time * (14 if e.kind in [1,3] else 9) + e.id
		m.get_child(0).position.y = absf(sin(step))*.095
		m.get_child(0).rotation.z = cos(step)*.09
		m.rotation.y=atan2(e.dir.x,e.dir.y)
	for id in figures.keys():
		if not alive.has(id):
			figures[id].queue_free()
			figures.erase(id)
