extends SceneTree
# Run with a graphics display. The shop and menus receive pointer events after
# rendering. Between taps, advance battle time without waiting in real time.
const Plans = preload("res://tests/battle_test.gd")
const Scene = preload("res://main.tscn")
const Valley = preload("res://tests/highland_test.gd")
const Lake = preload("res://tests/lake_test.gd")
const Mills = preload("res://tests/mill_test.gd")
const ORDERS = [Plans.GORGE_A, Plans.FOREST, Plans.PASS, Valley.FLANKS, Lake.PLAN, Mills.PLAN]
const GOALS = [Vector2.ZERO, Vector2(7,3), Vector2(-7.3,3.8), Vector2(0,3.8), Lake.HERO_GOAL, Mills.HERO_GOAL]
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
	for pad in b.map.pads:
		var point = game.world.project(pad)
		check(Rect2(Vector2.ZERO,game.hud.size).has_point(point) and game.hud.action_at(point)=="",
			"Building site visible and clear of controls: %s"%pad)
		check(game.world.unproject(point).distance_to(pad)<.03,"Tap hits site at %s"%pad)
	if game.hud.hits.has("route0"):
		await tap("route0")
		check(game.dialog=="routes" and game.roads.index==0, "Inspect a marked entrance")
		if b.map.paths.size()>1:
			await tap("route1")
			check(game.roads.index==1, "Switch entrance")
		await tap("routes")
		check(game.dialog=="" and b.state=="ready", "Dismiss routes without starting")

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
			var point = game.hud.size * Vector2(.42,.53)
			var anchor = game.world.unproject(point)
			game.zoom_at(point,1.5)
			check(game.world.unproject(point).distance_to(anchor)<.03,"Zoom stays anchored to the ground")
			var previous = game.world.focus
			await tap("wave" if index==0 else "report")
			check(game.dialog=="report" and not game.advance(10) and b.time==0, "Inspecting wave freezes the action")
			await tap("routes")
			check(game.dialog=="routes" and game.world.zoom==1.0, "See the full route")
			check(not game.advance(5) and b.time==0, "Inspecting routes freezes the action")
			await tap("report")
			check(game.dialog=="report" and game.world.focus==previous and game.world.zoom==1.5, "Restore camera")
			await tap("report")
			game.zoom_at(point,0.5)
		if index>0 and wave==0:
			await tap(game.world.project(GOALS[index]))
			await tap("jump")
			await tap(game.hud.size/2-Vector2(0,game.hud.size.y/2-50))
			check(game.aiming and b.cooldowns[1]==0.0,"HUD intercepts skill tap")
			await tap(game.world.project(GOALS[index]))
			check(b.cooldowns[1]>0.0,"Mountain trail")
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
	await tap("challenges")
	check(not game.hud.hits.has("map3") and not game.hud.hits.has("map4") and not game.hud.hits.has("map5"),
		"All challenges start locked")
	await tap("chapters")
	await tap("map0")
	await tap("help")
	await tap("keys")
	check(game.dialog=="keys" and not game.hud.hits.has("start"),"Keyboard guide blocks the map")
	await tap("help")
	await tap("help")
	await tap("pause")
	# Opening a shop and double-tapping the same pad must never spend gold.
	await tap(3)
	await tap(3)
	check(game.b.gold==260 and game.b.towers.is_empty() and game.selected<0,"Cancel on repeated tap")
	await tap(6)
	await inspect_shop()
	await tap("build0")
	await tap(6)
	await tap("upgrade")
	await tap(6)
	await tap("sell")
	check(game.b.paused and game.b.gold==260 and game.b.towers.is_empty(),"Paused shop")
	await tap("restart")
	check(game.dialog=="restart" and game.hud.hits.has("again"),"Warn before clearing the slot")
	await tap("restart")
	check(game.dialog=="" and game.b.paused and game.saves.has(0),"Cancel preserves game")
	await tap("menu")
	await tap("language")
	await tap("map0")
	check(game.b.paused,"Return to paused game")
	await tap("pause")
	for index in game.LEVELS:
		if index==2 or index==3:
			await tap("heroes")
			check(game.hud.hits.has("hero2")==(index==3),"Idris unlocks after Sharoy")
			await tap("heroes")
		if index==5:
			var wheel = game.world.terrain.wheel
			check(wheel!=null,"Watermill visible")
			for i in game.b.map.pads.size():
				await tap(i)
				check(game.selected==i,"Mill pad %d reachable"%i)
				await tap("close")
			game.action("pause")
			game._process(0.01)
			var angle = wheel.rotation.z
			await RenderingServer.frame_post_draw
			check(is_equal_approx(angle,wheel.rotation.z),"Watermill follows pause")
			game.action("pause")
			game._process(0.01)
			await RenderingServer.frame_post_draw
			await RenderingServer.frame_post_draw
			check(not is_equal_approx(angle,wheel.rotation.z),"Watermill restarts")
		await play(index)
		if failed: break
		if index+1<game.LEVELS: await tap("next")
	await boot()
	check(game.hud.hits.has("map4") and game.hud.hits.has("map5"),"All challenges unlocked")
	await tap("map4")
	await tap(11)
	await tap("build0")
	await tap(11)
	await tap(11)
	check(game.b.towers.has(11) and game.selected<0,"No accidental sale near the edge")
	await tap(11)
	await tap("sell")
	var water = Vector2(-8,-.5)
	await tap(game.world.project(water))
	# Projecting onto a scaled viewport can shift a tap by a fraction of a pixel.
	var landing = game.target
	check(landing.distance_to(water)<0.03,"Tap lands at lake center")
	game.advance(4.0)
	game.world.sync()
	check(game.world.ferry.visible and game.b.hero.is_equal_approx(landing),"Embark at the shore")
	game.world.ferry.rotation.y = 1.25
	await tap("pause")
	await tap("menu")
	await tap("map3")
	await tap("pause")
	await tap("menu")
	await tap("map4")
	check(game.b.paused and is_equal_approx(game.world.ferry.rotation.y,1.25),"Keep ferry direction on pause")
	await boot()
	await tap("map4")
	check(game.world.ferry.visible and game.b.hero.is_equal_approx(landing),"Reload the ferry on the lake")
	await tap(game.world.project(Lake.HERO_GOAL))
	game.advance(4.0)
	game.world.sync()
	check(not game.world.ferry.visible,"Return to land")
	await tap("pause")
	await tap("menu")
	await tap("chapters")
	await tap("map2")
	await tap("heroes")
	await tap("hero1")
	check(game.b.hero_kind==1 and game.dialog=="","Select Leyla")
	await tap("start")
	var finger = game.hud.hits.jump.get_center()
	game.pointer(7,finger,true)
	game.action("pause")
	await RenderingServer.frame_post_draw
	game.pointer(7,finger,false)
	check(game.dialog=="" and game.b.paused and game.saves.has(2),"Holding a skill across pause cannot restart")
	await tap("pause")
	await tap("boost")
	await tap("jump")
	await tap(game.world.project(Vector2(0,0)))
	check(game.b.posts.size()==2 and game.b.mist_time>0,"Use support abilities")
	await boot()
	check(game.completed==game.LEVELS and game.language==1,"Saved campaign and language")
	await tap("chapters")
	await tap("map0")
	await tap("start")
	game.advance(100.0)
	game.hud.queue_redraw()
	await RenderingServer.frame_post_draw
	await tap("start")
	var button_under_finger = game.hud.size/2+Vector2(0,232)
	game.pointer(1,button_under_finger,true)
	game.advance(100.0)
	game.hud.queue_redraw()
	await RenderingServer.frame_post_draw
	game.pointer(1,button_under_finger,false)
	check(game.b.state=="lost" and game.dialog=="" and game.saves.has(0),"A late release after defeat cannot erase a game")
	await tap("restart")
	var click = InputEventMouseButton.new()
	click.position = game.hud.hits.again.get_center()
	click.button_index = MOUSE_BUTTON_LEFT
	click.pressed = true
	game._input(click)
	click.canceled = true
	click.pressed = false
	game._input(click)
	check(game.dialog=="restart" and game.saves.has(0),"Canceled mouse event preserves checkpoint")
	await tap("again")
	check(game.b.wave==1 and not game.saves.has(0),"Deliberate restart clears just this slot")
	# Transfer this run to a second, fresh profile via the actual keypad.
	var records = game.profile.best.duplicate()
	var digits = game.transfer.Code.encode(game.completed,records).replace("-","")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	await boot()
	await tap("map0")
	await tap(2)
	await tap("build0")
	await tap("pause")
	await tap("menu")
	await tap("transfer")
	check(not game.hud.hits.has("map0"),"Transfer keypad covers campaign")
	await tap("1")
	await tap("clearCode")
	for digit in digits.left(9): await tap(digit)
	await tap(str((int(digits[9])+1)%10))
	check(not game.hud.hits.has("applyCode") and game.completed==0,"Reject incorrect checksum")
	await tap("erase")
	await tap(digits[9])
	check(game.hud.hits.has("applyCode") and game.completed==0,"Require explicit import")
	await tap("applyCode")
	check(game.completed==game.LEVELS and game.profile.best==records,"Import the run")
	await tap("transfer")
	await tap("chapters")
	await tap("map0")
	check(game.b.paused and game.b.towers.has(2),"Transfer leaves the local game paused")
	await boot()
	check(game.completed==game.LEVELS and game.profile.best==records and game.saves.has(0),"Transferred record and local slot saved")
	await tap("map3")
	await tap("heroes")
	await tap("hero2")
	check(game.b.hero_kind==game.Battle.IDRIS and game.dialog=="","Transferred progress unlocks Idris")
	await boot()
	await tap("map3")
	check(game.b.hero_kind==game.Battle.IDRIS and game.hero_choice==game.Battle.IDRIS,"Idris remains selected")
	await tap("start")
	await tap("boost")
	var goal = game.target
	var beacon = Vector2(-10,-4)
	var button = game.hud.hits.jump.get_center()
	var drop = game.world.project(beacon)
	var finger_down = InputEventScreenTouch.new()
	finger_down.position = button
	finger_down.pressed = true
	game._input(finger_down)
	var drag = InputEventScreenDrag.new()
	drag.position = drop
	game._input(drag)
	await RenderingServer.frame_post_draw
	check(game.preview_point.distance_to(beacon)<0.03 and game.b.beacon_time==0,"Preview without spending")
	finger_down.position = drop
	finger_down.pressed = false
	game._input(finger_down)
	await RenderingServer.frame_post_draw
	check(game.target==goal and game.b.beacon.distance_to(beacon)<0.03,"Flag does not move the hero")
	await tap("pause")
	check(game.b.chime_time==6 and game.b.beacon_time==5 and not game.advance(3),"Pause both effects")
	await tap("pause")
	game.advance(6.1)
	check(game.b.chime_time==0 and game.b.beacon_time==0,"Idris skills expire")
	if FileAccess.file_exists(path): DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	if not failed: print("Rendered HUD replay passed")
	quit(1 if failed else 0)
