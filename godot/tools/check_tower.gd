extends SceneTree
# godot --headless -s tools/check_tower.gd -- tower.glb
# godot --audio-driver Dummy -s tools/check_tower.gd -- tower.glb /tmp/views
var low := Vector3.INF
var high := -Vector3.INF
var triangles := 0
var textured := 0
var failed := false

func _initialize():
	run.call_deferred()

func reject(reason: String):
	failed = true
	printerr("GLB · ", reason)

func run():
	var args := OS.get_cmdline_user_args()
	if args.size() not in [1,2] or (args.size()==2 and DisplayServer.get_name()=="headless"):
		printerr("Укажите файл.glb и при необходимости папку для PNG. Для снимков нужен графический режим.")
		quit(2)
		return
	var file := FileAccess.open(args[0],FileAccess.READ)
	if not file or file.get_length()<20 or file.get_32()!=0x46546c67 or file.get_32()!=2 or file.get_32()!=file.get_length():
		reject("Ожидается целый двоичный файл glTF 2.0 — "+args[0])
		quit(1)
		return
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	var err := doc.append_from_file(args[0],state)
	var scene := doc.generate_scene(state) if err==OK else null
	if not scene:
		reject("Не удалось импортировать "+args[0]+" ("+(error_string(err) if err else "пустая сцена")+")")
		quit(1)
		return
	var model := Node3D.new()
	root.add_child(model)
	model.add_child(scene)
	for node in model.find_children("*","MeshInstance3D",true,false):
		if node.is_visible_in_tree() and node.mesh: inspect(node)
	if not triangles:
		reject("Нет видимых треугольников.")
	else:
		var size := high-low
		print("Габариты XYZ ",size,", низ Y ",low.y,", треугольники ",triangles,", поверхности с текстурой ",textured)
		# Allow both the old compact models and the new galleries and poles.
		if size.y<2.2 or size.y>5.8 or minf(size.x,size.z)<1.25 or maxf(size.x,size.z)>2.8:
			reject("Проверьте масштаб и оси. Вверх +Y, высота 2,2–5,8, ширина и глубина 1,25–2,8.")
		var center := (low+high)*.5
		if absf(low.y)>.03 or maxf(absf(center.x),absf(center.z))>.12:
			reject("Совместите центр основания с (0, 0, 0).")
		if not textured: reject("Для образца кладки нужна текстура базового цвета.")
	if not failed and args.size()==2:
		await render(model,args[1])
	model.free()
	quit(1 if failed else 0)

func inspect(node: MeshInstance3D):
	for i in node.mesh.get_surface_count():
		var label := "%s, поверхность %d. "%[node.name,i]
		var material := node.get_active_material(i) as BaseMaterial3D
		if not material or node.mesh.surface_get_primitive_type(i)!=Mesh.PRIMITIVE_TRIANGLES:
			reject(label+"Нужны треугольники и материал.")
			continue
		var data := node.mesh.surface_get_arrays(i)
		if data[Mesh.ARRAY_COLOR]!=null and not material.vertex_color_use_as_albedo:
			printerr("GLB · Предупреждение. ",label,"Godot игнорирует COLOR_0. Проверьте цвет на снимках.")
		var points: PackedVector3Array = data[Mesh.ARRAY_VERTEX]
		var indices = data[Mesh.ARRAY_INDEX]
		if indices==null: indices=range(points.size())
		if not indices or indices.size()%3:
			reject(label+"Некорректное число индексов.")
			continue
		triangles+=indices.size()/3
		for p in points:
			var v := node.global_transform*p
			if not v.is_finite():
				reject(label+"Некорректная вершина.")
				return
			low=low.min(v)
			high=high.max(v)
		if not material.albedo_texture: continue
		textured+=1
		var uv = data[Mesh.ARRAY_TEX_UV]
		if not uv or uv.size()!=points.size():
			reject(label+"У материала с текстурой отсутствует UV0.")
			continue
		var mapped := false
		for j in range(0,indices.size(),3):
			var a: Vector2 = uv[indices[j]]
			var b: Vector2 = uv[indices[j+1]]
			var c: Vector2 = uv[indices[j+2]]
			if not (a.is_finite() and b.is_finite() and c.is_finite()):
				reject(label+"Некорректные координаты UV0.")
				return
			# Unused end caps can be collapsed, visible wall faces must be mapped.
			if absf((b-a).cross(c-a))>1e-10: mapped=true
		if not mapped: reject(label+"Все UV-треугольники имеют нулевую площадь.")

func render(model: Node3D, folder: String):
	if DirAccess.make_dir_recursive_absolute(folder)!=OK:
		reject("Нельзя создать каталог "+folder)
		return
	var world = preload("res://world.gd").new()
	root.add_child(world)
	world.setup(0,preload("res://battle.gd").new(0))
	model.position=world.pads[2].position+Vector3.UP*.13
	model.rotation_degrees.y=-26
	world.camera.current=true
	for shot in ["game","detail"]:
		if shot=="detail":
			for node in world.get_children():
				if node is Node3D and node!=world.camera and not node is Light3D: node.hide()
			var focus := model.position+Vector3.UP*high.y*.5
			world.camera.projection=Camera3D.PROJECTION_ORTHOGONAL
			world.camera.size=high.y+1.1
			world.camera.position=focus+Vector3(0,3,12)
			world.camera.look_at(focus)
		await RenderingServer.frame_post_draw
		var path := folder.path_join("tower-"+shot+".png")
		if root.get_texture().get_image().save_png(path)!=OK: reject("Не удалось сохранить "+path)
		else: print(path)
	world.free()
