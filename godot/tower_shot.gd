extends Node3D
## A visual shot follows the map clock. Damage is still resolved on the battle tick.
const Battle = preload("res://battle.gd")
const Geometry = preload("res://geometry.gd")
const FLIGHT := [.26, .18, .34]
static var _arrow := ArrayMesh.new()
static var _flash := ArrayMesh.new()

var kind: int
var origin: Vector3
var target: Vector3
var target_id: int
var age := 0.0
var body: MeshInstance3D
var trail: MeshInstance3D
var flash: MeshInstance3D
var smoke: MeshInstance3D

static func _static_init() -> void:
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	# Broad facets and ivory flights keep the silhouette readable at map scale.
	var g := Geometry.new()
	g.link(Color("592e1c"),Vector3.BACK*.16,Vector3.BACK*1.07,.043,.036)
	g.link(Color("efb960"),Vector3.BACK*.2,Vector3.BACK*.3,.05,.05)
	g.link(Color("d4e4ee"),Vector3.BACK*.24,Vector3.ZERO,.1,.006,4)
	g.link(Color("fff1bd"),Vector3.BACK*.82,Vector3.BACK*1.06,.04,.105,4)
	g.link(Color("1d746a"),Vector3.BACK*1.02,Vector3.BACK*1.09,.105,.1,4)
	g.surface(_arrow,mat)
	g = Geometry.new()
	for i in 8:
		var ray := Vector3.RIGHT.rotated(Vector3.FORWARD,i*PI/4).rotated(Vector3.RIGHT,-PI/4)
		g.link(Color("ff9f31"),Vector3.ZERO,ray*(.68 if i%2 else .5),.17,.003,4)
	g.part(0,0,0,.53,.53,.53,Color("fff9d2"),.65,7)
	g.surface(_flash,mat)

func _init(fx, event: Dictionary, start: Vector3) -> void:
	kind = event.kind
	origin = start
	target = Vector3(event.to.x,.78,event.to.y)
	target_id = event.get("id",-1)
	trail = fx._part(self,fx._puff,Color("ffdc82cf"),true)
	if kind==Battle.SLOW:
		body = _model(_arrow)
	else:
		flash = _model(_flash)
		flash.position = origin
		smoke = fx._part(self,fx._puff,fx.SMOKE,true)
		if kind==Battle.FAR:
			body = fx._part(self,fx._block,Color("fffbd3"),true)
		else:
			body = fx._part(self,fx._puff,Color("39343c"))
	_flight(0.0)

func _model(mesh: Mesh) -> MeshInstance3D:
	var part := MeshInstance3D.new()
	part.mesh = mesh
	part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(part)
	return part

func advance(delta: float, figures: Dictionary) -> bool:
	age += delta
	# Keep the last known point if the enemy falls or leaves the road.
	if figures.has(target_id):
		var pawn = figures[target_id]
		target = pawn.position + Vector3.UP*(1.15 if pawn._kind==pawn.RIDER else .7)
	var t: float = age/FLIGHT[kind]
	if t>=1.0: return true
	_flight(t)
	return false

func _flight(t: float) -> void:
	var area := kind==Battle.AREA
	var line := target-origin
	if flash:
		flash.scale = Vector3.ONE*(1.12 if area else .84)*maxf(.001,1.0-age*7)
		smoke.position = origin+Vector3.UP*age*1.6
		smoke.scale = Vector3(.7,.5,.7)*maxf(.001,sin(t*PI))
	if kind==Battle.FAR:
		# A brief bright streak with a wider amber edge.
		var middle := origin+line*.5
		var facing := Basis(Quaternion(Vector3.FORWARD,line.normalized()))
		var width := .055*(1.0-t)
		body.transform = Transform3D(facing.scaled_local(Vector3(width,width,line.length())),middle)
		trail.transform = Transform3D(facing.scaled_local(Vector3(width*3,width*3,line.length())),middle)
	else:
		var lift := 4.0*(1.1 if area else .52)
		var tip := origin+line*t+Vector3.UP*lift*t*(1.0-t)
		var tangent := line+Vector3.UP*lift*(1.0-2.0*t)
		var facing := Basis(Quaternion(Vector3.FORWARD,tangent.normalized()))
		body.transform = Transform3D(facing.scaled(.31*Vector3.ONE) if area else facing,tip)
		var back := .13 if area else 1.05
		var length := clampf(origin.distance_to(tip)-back,.001,1.35)
		trail.transform = Transform3D(facing.scaled_local(Vector3(.12,.12,length)),tip+facing.z*(back+length*.5))
