extends SceneTree

const Hero = preload("res://heroes/zelimkhan.gd")
const Pawn = preload("res://pawns.gd")
var failed := false

func _initialize():
	run.call_deferred()

func run():
	check_hero()
	for kind in 5: check_pawn(kind)
	if not failed: print("Animated mesh checks passed")
	quit(1 if failed else 0)

func check(ok: bool, message: String):
	if not ok:
		failed = true
		push_error(message)

func check_hero():
	var original := Hero.MODEL.instantiate()
	var hero := Hero.new(CylinderMesh.new())
	var actor := hero.get_child(0)
	var parts := original.find_children("*","MeshInstance3D",true,false)
	check(not parts.is_empty(),"Hero has animated meshes")
	for part: MeshInstance3D in parts:
		var instance: MeshInstance3D = actor.get_node(original.get_path_to(part))
		var source := part.mesh as ArrayMesh
		var merged := instance.mesh as ArrayMesh
		check(instance.skin!=null and instance.skeleton==part.skeleton,"Preserve skeleton binding")
		check(merged!=source and merged.get_surface_count()==1,"Batch each hero mesh without changing the GLB")
		var material := merged.surface_get_material(0) as ShaderMaterial
		if not material:
			check(false,"Missing hero palette")
			continue
		var colors: PackedColorArray = material.get_shader_parameter("tint")
		var finish: PackedVector2Array = material.get_shader_parameter("metallic_roughness")
		var arrays := merged.surface_get_arrays(0)
		var slots: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV2]
		var paint_colors: PackedColorArray = arrays[Mesh.ARRAY_COLOR]
		var vertices := 0
		var indices := 0
		for i in source.get_surface_count():
			var mat := source.surface_get_material(i) as StandardMaterial3D
			var paint_layer = source.surface_get_arrays(i)[Mesh.ARRAY_COLOR]
			var tint: Color = paint_layer[0] if paint_layer!=null else Color.WHITE
			check(paint_colors[vertices]==tint,"Preserve vertex paint or use the material colour alone")
			check(slots[vertices].x==i and colors[i]==mat.albedo_color,"Keep each surface colour")
			check(finish[i]==Vector2(mat.metallic,mat.roughness),"Keep each material finish")
			vertices += source.surface_get_array_len(i)
			indices += source.surface_get_array_index_len(i)
		check(vertices==slots.size() and indices==merged.surface_get_array_index_len(0),"Keep all hero triangles")
	var textured: ArrayMesh = parts[0].mesh.duplicate()
	var paint := textured.surface_get_material(0).duplicate() as StandardMaterial3D
	paint.albedo_texture = GradientTexture1D.new()
	textured.surface_set_material(0,paint)
	check(Hero._batch(textured)==textured,"Preserve unsupported materials")
	hero.free()
	original.free()

func check_pawn(kind: int):
	var a := Pawn.new(kind)
	var b := Pawn.new(kind)
	root.add_child(a)
	root.add_child(b)
	var first := a.get_child(0) as MeshInstance3D
	var second := b.get_child(0) as MeshInstance3D
	check(first.mesh==second.mesh and first.material_override!=second.material_override,"Share geometry only")
	var material := first.material_override as ShaderMaterial
	var rest: PackedVector4Array = material.get_shader_parameter("rows").duplicate()
	check(rest.size()>=3*a.get_bone_count(),"Every joint fits the shader")
	a.march(.2,1)
	var stride: PackedVector4Array = material.get_shader_parameter("rows").duplicate()
	check(stride!=rest,"Upload the stride")
	a.march(.2,1)
	check(material.get_shader_parameter("rows")==stride,"Stationary figures keep their pose")
	a.fall(.27)
	check(material.get_shader_parameter("rows")!=stride,"Upload the fall")
	check(second.material_override.get_shader_parameter("rows")==rest,"Other figures keep their own pose")
	a.free()
	b.free()
