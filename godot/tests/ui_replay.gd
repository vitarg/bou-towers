extends SceneTree
# Run with a graphics display. The shop and menus receive pointer events after
# rendering. Between taps, advance battle time without waiting in real time.
const Plans = preload("res://tests/battle_test.gd")
const Scene = preload("res://main.tscn")
const Valley = preload("res://tests/highland_test.gd")
const ORDERS = [Plans.GORGE_A, Plans.FOREST, Plans.PASS, Valley.FLANKS]
const GOALS = [Vector2.ZERO, Vector2(7,3), Vector2(-7.3,3.8), Vector2(0,3.8)]
var path = "user://replay-%d.cfg" % OS.get_process_id()
var game
var failed = false
var touch = true

func _initialize():
	if DisplayServer.get_name()=="headless":
		push_error("A window system is required for HUD rendering")
		quit(1)
		return
	run.call_deferred()

func check(ok, description):
	if not ok:
		failed = true
		push_error(description)

func boot():
	if game: game.free()
	game = Scene.instantiate()
	game.profile_path = path
	root.add_child(game)
	game.set_process(false)
	game.audio.set_muted(true)
	await RenderingServer.frame_post_draw

func tap(target):
	if target is String:
		if not game.hud.hits.has(target):
			check(false,"Missing control "+target)
			return
		target = game.hud.hits[target].get_center()
	elif target is int:
		target = game.world.project(game.b.map.pads[target])
	for down in [true,false]:
		var event
		if touch:
			event = InputEventScreenTouch.new()
			event.index = 0
		else:
			event = InputEventMouseButton.new()
			event.button_index = MOUSE_BUTTON_LEFT
		event.pressed = down
		event.position = target
		game._input(event)
	touch = not touch
	await RenderingServer.frame_post_draw

func play(index):
	var b = game.b
	var n = 0
	for wave in b.wave_count:
		while n < ORDERS[index].size():
			var item = ORDERS[index][n]
			var pad = item[0]
			var build = item.size()==2
			var cost = b.cost(item[1],1) if build else b.cost(b.towers[pad].kind,b.towers[pad].level+1)
			if cost>b.gold: break
			var gold = b.gold
			await tap(pad)
			check(game.selected==pad,"Pad %d on map %d" % [pad,index])
			await tap("build%d"%item[1] if build else "upgrade")
			check(b.gold==gold-cost,"Exactly one purchase")
			if failed: return
			n += 1
		await tap("start")
		if wave==0:
			await tap("report")
			check(game.dialog=="report" and not game.advance(10) and b.time==0, "Inspecting wave freezes the action")
			await tap("report")
		if index>0 and wave==0:
			await tap(game.world.project(GOALS[index]))
			await tap("jump")
			await tap(game.hud.size/2-Vector2(0,game.hud.size.y/2-50))
			check(game.aiming and b.cooldowns[1]==0.0,"HUD intercepts skill tap")
			await tap(game.world.project(GOALS[index]))
			check(b.cooldowns[1]>0.0,"Teleport")
		for second in 125:
			if b.state!="active": break
			if index>0 and b.cooldowns[0]==0.0: await tap("boost")
			game.advance(1.0)
			b.events.clear()
		game.hud.queue_redraw()
		await RenderingServer.frame_post_draw
		if failed or b.state!="ready": break
	print("HUD replay ",index+1," · ",b.state," · HP ",b.hp," · purchases ",n)
	check(b.state=="won" and n==ORDERS[index].size(),"Victory through HUD")

func inspect_shop():
	var hud = game.hud
	var hover = InputEventMouseMotion.new()
	hover.position = hud.hits.build2.get_center()
	game._input(hover)
	await RenderingServer.frame_post_draw
	check(hud.preview_kind==2 and hud.hits.has("build2"),"Mouse previews and keeps radial options")
	for kind in 3:
		var key = "build%d"%kind
		var finger = InputEventScreenTouch.new()
		finger.position = hud.hits[key].get_center()
		finger.pressed = true
		game._input(finger)
		hud.hold_preview(0.45)
		await RenderingServer.frame_post_draw
		check(hud.preview_kind==kind and not hud.hits.has(key),"Hold reveals coverage")
		finger.pressed = false
		game._input(finger)
		await RenderingServer.frame_post_draw
		check(hud.preview_kind==-1 and hud.hits.has(key) and game.b.gold==260 and game.b.towers.is_empty(),
			"Release brings back the shop without buying")

func run():
	await boot()
	check(game.completed==0 and not game.hud.hits.has("map1"),"Fresh profile")
	await tap("map0")
	await tap("help")
	await tap("help")
	await tap("pause")
	await tap(6)
	await inspect_shop()
	await tap("build0")
	await tap(6)
	await tap("upgrade")
	await tap(6)
	await tap("sell")
	check(game.b.paused and game.b.gold==260 and game.b.towers.is_empty(),"Paused shop")
	await tap("menu")
	await tap("language")
	await tap("map0")
	check(game.b.paused,"Return to paused game")
	await tap("pause")
	for index in game.LEVELS:
		await play(index)
		if failed: break
		if index+1<game.LEVELS: await tap("next")
	await boot()
	await tap("map2")
	await tap("heroes")
	await tap("hero1")
	check(game.b.hero_kind==1 and game.dialog=="","Select Leyla")
	await tap("start")
	await tap("boost")
	await tap("jump")
	await tap(game.world.project(Vector2(0,0)))
	check(game.b.posts.size()==2 and game.b.mist_time>0,"Use support abilities")
	await boot()
	check(game.completed==game.LEVELS and game.language==1,"Saved campaign and language")
	if FileAccess.file_exists(path): DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	if not failed: print("Rendered HUD replay passed")
	quit(1 if failed else 0)
