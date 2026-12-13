extends SceneTree
# godot --headless -s tools/export_towers.gd -- /tmp/towers
const TYPES := preload("res://models.gd").TOWER_NAMES

func _initialize():
	var args := OS.get_cmdline_user_args()
	if args.size()!=1 or args[0].is_empty():
		printerr("Укажите папку для девяти GLB за пределами проекта.")
		quit(2)
		return
	var folder := ProjectSettings.globalize_path(args[0])
	if folder.is_relative_path():
		folder=ProjectSettings.globalize_path("res://").path_join(folder)
	folder=folder.simplify_path()
	if ProjectSettings.localize_path(folder).begins_with("res://"):
		printerr("Папка экспорта должна быть за пределами проекта.")
		quit(2)
		return
	if DirAccess.make_dir_recursive_absolute(folder)!=OK:
		printerr("Нельзя создать каталог ",folder)
		quit(1)
		return
	if not ResourceLoader.exists("res://stone.png"):
		printerr("Нет текстуры кладки. Выполните godot --headless --import.")
		quit(1)
		return
	var kit := preload("res://models.gd").new()
	for kind in TYPES.size():
		for level in range(1,4):
			var path := folder.path_join("%s-%d.glb"%[TYPES[kind],level])
			var err := save_tower(kit.reference_tower(kind,level),path)
			if err!=OK:
				printerr("Не удалось записать ",path," (",error_string(err),")")
				quit(1)
				return
			print(path)
	quit()

func save_tower(tower: MeshInstance3D, path: String) -> Error:
	# Godot 4.7.2 enables COLOR_0 only after reading the first primitive.
	# Split off the plinth using the same paint material, so both keep their colors.
	var mesh := ArrayMesh.new()
	var paint := tower.mesh.surface_get_arrays(0)
	var indices: PackedInt32Array = paint[Mesh.ARRAY_INDEX]
	for part in [indices.slice(0,36),indices.slice(36)]:
		paint[Mesh.ARRAY_INDEX]=part
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,paint)
		mesh.surface_set_material(mesh.get_surface_count()-1,tower.mesh.surface_get_material(0))
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,tower.mesh.surface_get_arrays(1))
	mesh.surface_set_material(2,tower.mesh.surface_get_material(1))
	tower.mesh=mesh
	var scene := Node3D.new()
	scene.add_child(tower)
	tower.owner=scene
	var state := GLTFState.new()
	var doc := GLTFDocument.new()
	var err := doc.append_from_scene(scene,state)
	if err==OK: err=doc.write_to_filesystem(state,path)
	scene.free()
	return err
