extends SceneTree
# Exercise the controller and real profile file without spending a frame per tick.
const Plans = preload("res://tests/battle_test.gd")
const Scene = preload("res://main.tscn")
const Valley = preload("res://tests/highland_test.gd")
const Lake = preload("res://tests/lake_test.gd")
const Mills = preload("res://tests/mill_test.gd")
const ORDERS = [Plans.GORGE_A, Plans.FOREST, Plans.PASS, Valley.FLANKS, Lake.PLAN, Mills.PLAN]
const GOALS = [Vector2.ZERO, Vector2(7,3), Vector2(-7.3,3.8), Vector2(0,3.8), Lake.HERO_GOAL, Mills.HERO_GOAL]
var path = "user://test-%d.cfg" % OS.get_process_id()
var game
var failed = false

func _initialize():
	run.call_deferred()

func check(ok, name):
	if not ok:
		failed = true
		push_error(name)

func boot():
	if game: game.free()
	game = Scene.instantiate()
	game.profile_path = path
	root.add_child(game)
	game.set_process(false)

func play(index, defend):
	var b = game.b
	var n = 0
	var cycles = 0
	while b.state == "ready" and cycles < 12:
		cycles += 1
		while defend and n < ORDERS[index].size():
			var item = ORDERS[index][n]
			game.selected = item[0]
			game.action("build%d"%item[1] if item.size()==2 else "upgrade")
			if game.selected != -1: break
			n += 1
		game.action("start")
		if defend and index > 0:
			game.tap(game.world.project(GOALS[index]))
			check(game.target.is_equal_approx(GOALS[index]),"Hero movement")
		for i in 121:
			if b.state != "active": break
			if defend and index > 0 and b.cooldowns[0] <= 0: game.action("boost")
			game.advance(1.0)
			b.events.clear()
	check(b.state == ("won" if defend else "lost"),"Unexpected result on map %d"%index)
	print("Controller %d %s · %.1f s · unlocked %d" % [index+1,b.state,b.time,game.completed])

func run():
	boot()
	check(game.completed==0 and game.campaign,"Clean profile")
	game.action("map1")
	check(game.campaign,"No early unlock")
	for index in game.LEVELS:
		game.action("map%d"%index)
		check(game.level==index and not game.campaign,"Choose map")
		var session = game.b
		game.action("pause")
		game.action("menu")
		game.action("language")
		game.action("map%d"%index)
		check(game.b == session and game.b.paused, "Paused session survives changing settings")
		game.action("pause")
		if index>0:
			game.action("start")
			game.action("boost")
			game.action("jump")
			game.tap(game.world.project(Vector2(-19,0)))
			check(game.aiming and game.b.cooldowns[1]==0,"Invalid destination keeps skill available")
			game.tap(game.world.project(Vector2(2,1)))
			check(game.target.is_equal_approx(Vector2(2,1)) and game.b.on_trail,"Trail destination")
			game.advance(1.0)
			check(game.b.hero.is_equal_approx(game.target) and game.b.boost>0,"Arrive while boosted")
			game.action("again")
			play(index,false)
			check(game.completed==index and not game.profile.best.has(index),"Loss must preserve progress")
			check(game.b.greatest_threat()>=0,"Identify the breach on defeat")
			game.action("again")
			check(game.b.hp==game.b.max_hp and game.b.time==0,"Restart after loss")
		play(index,true)
		var result = game.b.hp
		check(not game.save_error and game.first_win,"First victory saved")
		boot()
		check(game.completed==index+1,"Restore unlock after relaunch")
		check(game.profile.best.get(index)==result,"Keep the best health for each map")
	game.action("map0")
	check(not game.campaign and game.level==0,"Replay first map")
	if FileAccess.file_exists(path): DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	if not failed: print("Campaign checks passed")
	quit(1 if failed else 0)
