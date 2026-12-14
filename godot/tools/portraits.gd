extends SceneTree
## Render the shop and wave previews from the same models used in battle.
## godot --audio-driver Dummy --resolution 896x896 -s tools/portraits.gd

func _initialize():
	run.call_deferred()

func run():
	if DisplayServer.get_name()=="headless":
		printerr("Для рендера миниатюр нужен графический режим.")
		quit(2)
		return
	root.transparent_bg = true
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	var world = preload("res://world.gd").new()
	root.add_child(world)
	world.setup(0,preload("res://battle.gd").new(0))
	world.set_process(false)
	for node in world.get_children():
		if node is Node3D and node!=world.camera and not node is Light3D: node.hide()
	world.camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	for i in 8:
		var tower := i<3
		var kind := i if tower else i-3
		var model = world.kit.tower(kind,1) if tower else world.kit.unit(kind)
		world.add_child(model)
		if tower and model is MeshInstance3D:
			var crew = world.Defenders.new()
			model.add_child(crew)
			crew.setup(kind,1,kind)
		elif not tower:
			model.march(.06,0)
		model.rotation_degrees.y = -28 if tower else (-48 if kind==3 else -22)
		var center := Vector3.UP * (2.35 if tower else 1.0)
		world.camera.size = 7.0 if tower else 2.85
		world.camera.position = center + Vector3(0,4.4 if tower else 2.3,10)
		world.camera.look_at(center)
		await process_frame
		RenderingServer.force_draw()
		var frame := root.get_texture().get_image()
		var bounds := frame.get_used_rect()
		var side := ceili(maxi(bounds.size.x,bounds.size.y)*1.08)
		var image := Image.create_empty(side,side,false,frame.get_format())
		image.blit_rect(frame,bounds,(image.get_size()-bounds.size)/2)
		image.resize(224,224,Image.INTERPOLATE_LANCZOS)
		image.fix_alpha_edges()
		var path := "res://icons/%s%d.png"%["tower" if tower else "unit",kind]
		if image.save_png(path)!=OK:
			push_error("Не удалось записать "+path)
			quit(1)
			return
		model.free()

	# Render Zelimkhan hero portrait from the same animated GLB used in battle.
	var hero := preload("res://heroes/zelimkhan.glb").instantiate()
	world.add_child(hero)
	var player: AnimationPlayer = hero.get_node("AnimationPlayer")
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	player.play(&"Idle", 0.0)
	player.seek(0.0, true)
	hero.rotation_degrees.y = -24
	var hcenter := Vector3(0.0, 1.06, 0.0)
	world.camera.size = 1.65
	world.camera.position = hcenter + Vector3(0.0, 0.55, 8.0)
	world.camera.look_at(hcenter)
	await process_frame
	RenderingServer.force_draw()
	var hframe := root.get_texture().get_image()
	var hbounds := hframe.get_used_rect()
	var hside := ceili(maxi(hbounds.size.x, hbounds.size.y) * 1.06)
	var himage := Image.create_empty(hside, hside, false, hframe.get_format())
	himage.blit_rect(hframe, hbounds, (himage.get_size() - hbounds.size) / 2)
	himage.resize(224, 224, Image.INTERPOLATE_LANCZOS)
	himage.fix_alpha_edges()
	if himage.save_png("res://icons/hero0.png") != OK:
		push_error("Не удалось записать res://icons/hero0.png")
		quit(1)
		return
	hero.free()
	world.free()
	quit()
