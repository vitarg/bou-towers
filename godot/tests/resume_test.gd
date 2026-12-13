extends SceneTree
# Cover the profile and menu integration in addition to the snapshot codec.
const Scene = preload("res://main.tscn")
var path = "user://resume-%d.cfg" % OS.get_process_id()
var game
var failed = false

func _initialize():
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

func run():
	var stored = ConfigFile.new()
	stored.set_value("game","completed",1)
	stored.set_value("game","muted",true)
	stored.set_value("waves","1",{"invalid":true})
	stored.save(path)
	boot()
	check(game.muted and game.completed==1 and game.saves.is_empty(),"Accept old profiles, ignore broken checkpoints")
	game.action("map0")
	game.selected = 2
	game.action("build0")
	game.selected = 2
	game.action("upgrade")
	boot()
	game.action("map0")
	check(game.b.gold==80 and game.b.towers[2].level==2 and game.world.towers.has(2),"Shopping survives reload")
	game.action("start")
	game.advance(92.0)
	check(game.b.wave==2 and game.b.state=="ready","Finish wave")
	var cash = game.b.gold
	game.action("start")
	game.advance(9.0)
	game.action("pause")
	game.selected = 2
	game.action("sell")
	game.action("menu")
	game.action("map1")
	game.action("heroes")
	game.action("hero1")
	check(game.b.hero_kind==0, "Leyla locked before forest victory")
	game.action("heroes")
	game.selected = 1
	game.action("build1")
	game.action("language")
	boot()
	check(game.saves.size()==2 and game.language==1,"Independent slots")
	game.action("map0")
	check(game.b.state=="ready" and game.b.wave==2 and game.b.towers.has(2) and game.b.gold==cash,"Resume at the previous wave boundary")
	game.action("again")
	boot()
	check(game.saves.has(1) and not game.saves.has(0),"Explicit restart clears only this level")
	game.action("map0")
	for i in 3:
		if game.b.state=="lost": break
		game.action("start")
		game.advance(115.0)
	check(game.b.state=="lost","Unattended defeat")
	var lost_wave = game.b.wave
	game.action("retry")
	check(game.b.state=="ready" and game.b.wave==lost_wave and game.b.hp>0,"Retry only the failed wave")
	game.completed = 2
	game.action("menu")
	game.action("map2")
	game.action("heroes")
	game.action("hero1")
	game.tap(game.world.project(Vector2(4,4)))
	game.advance(6.0)
	var goal = game.target
	check(game.b.hero.is_equal_approx(goal) and game.b.hero_kind==1 and goal.is_equal_approx(Vector2(4,4)), "Ready to fight")
	boot()
	game.action("map2")
	check(game.b.hero_kind==1 and game.b.hero.is_equal_approx(goal),"Hero and final position persisted")
	game.action("start")
	game.action("boost")
	game.action("jump")
	game.tap(game.world.project(Vector2(-4,2)))
	check(game.target==goal and game.b.mist_time>0 and game.b.post_time>0, "Roadblock does not redirect hero")
	game.action("heroes")
	check(game.dialog=="","No hero switching in battle")
	game.advance(6.01)
	game.action("pause")
	game.selected = 2
	game.action("build1")
	game.action("speed")
	game.zoom_at(Vector2(650,320),1.25)
	var current = game.b
	var time = game.b.time
	var frame = game.elapsed
	var cash_before = game.b.gold
	game.action("menu")
	game.action("map1")
	game.action("heroes")
	game.action("hero0")
	game.action("pause")
	game.action("menu")
	check(game.paused_battle(2)==current,"Offscreen battle stays in memory")
	game.action("map2")
	check(current==game.b and game.b.time==time and game.b.paused and game.b.gold==cash_before,
		"Return to exact paused moment")
	check(game.world.towers.has(2) and game.b.towers.has(2) and game.speed==2 and game.elapsed==frame
		and game.world.zoom==1.25 and game.world.figures.size()==game.b.enemies.size(),"Restore paused purchases, units and view")
	game.action("again")
	check(game.b.hero_kind==1 and game.hero_choice==0,"Restart keeps this battle's hero")
	check(not game.paused_games.has(2) and game.paused_games.has(1),"Independent pause slots")
	game.selected = 2
	game.go_back()
	check(game.selected==-1 and not game.b.paused,"Back dismisses shop first")
	game.action("help")
	game.go_back()
	check(game.dialog=="" and not game.b.paused,"Back dismisses help")
	game.go_back()
	check(game.b.paused and not game.campaign,"Pause before going to menu")
	game.go_back()
	check(game.campaign and game.b.paused,"Back preserves a paused game")
	game.action("challenges")
	game.go_back()
	check(game.campaign and not game.challenges,"Back leaves challenges")
	if FileAccess.file_exists(path): DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	if not failed: print("Profile resumption checks passed")
	quit(1 if failed else 0)
