extends SceneTree

const Scene = preload("res://main.tscn")
var failed := false

func _initialize():
	run.call_deferred()

func check(ok: bool, message: String):
	if not ok:
		failed = true
		push_error(message)

func run():
	var game = Scene.instantiate()
	var path := "user://zelimkhan-%d.cfg" % OS.get_process_id()
	game.profile_path = path
	root.add_child(game)
	game.set_process(false)
	check(game.world.zelimkhan==null,"No hero in the first chapter")
	game.completed = 5
	game.load_map(1)
	var hero = game.world.zelimkhan
	var player: AnimationPlayer = hero.player
	check(hero.visible and player.current_animation==&"Idle","Spawn Zelimkhan before wave one")
	game._process(3.1)
	check(is_equal_approx(player.current_animation_position,.1),"Idle loops between waves")
	game.action("heroes")
	game._process(.5)
	check(is_equal_approx(player.current_animation_position,.1),"Hero picker freezes Idle")
	for kind in [1,2,0]:
		game.action("hero%d"%kind)
		check(hero.visible==(kind==0),"Only Zelimkhan has the model")
		if kind!=0: game.action("heroes")

	game.target = game.b.hero + Vector2.LEFT * 7.8
	game.b.move_hero(game.target)
	game._process(.2)
	check(player.current_animation==&"Run" and is_equal_approx(hero.rotation.y,-PI/2),"Face the target and run")
	check(is_equal_approx(player.current_animation_position,.2),"Normal pace")
	game.action("pause")
	var frozen: Vector3 = hero.position
	game._process(.5)
	check(hero.position==frozen and is_equal_approx(player.current_animation_position,.2),"Pause freezes Run")
	game.action("pause")
	game.action("speed")
	game._process(.301)
	check(is_equal_approx(player.current_animation_position,.2) and hero.position!=frozen,"Double speed completes a stride")
	game._process(.5)
	check(player.current_animation==&"Idle" and Vector2(hero.position.x,hero.position.z).is_equal_approx(game.target),"Stop at destination")

	game.action("speed")
	game.action("start")
	game.action("boost")
	game.target = game.b.hero + Vector2.UP * 8
	game.b.move_hero(game.target)
	game._process(.1)
	check(player.current_animation==&"Sprint","Dash switches to Sprint")
	check(is_equal_approx(player.current_animation_position,1.04/hero.SPRINT_SPEED),"Dash advances Sprint by travel")
	game.target = game.b.hero + Vector2.RIGHT * 8
	check(game.b.use_skill(1,game.target),"Activate mountain trail")
	game._process(.1)
	var expected_trail: float = fposmod(1.04/hero.SPRINT_SPEED + 1.56/hero.SPRINT_SPEED, player.get_animation(&"Sprint").length)
	check(player.current_animation==&"Sprint" and is_equal_approx(hero.rotation.y,PI/2),"Trail keeps Sprint and turns")
	check(is_equal_approx(player.current_animation_position,expected_trail),"Trail advances Sprint by travel")

	# Stop at destination and test rifle vs pistol shooting animations.
	game.b.boost = 0.0
	game.b.on_trail = false
	game.b._hero_goal = game.b.hero
	game.world.sync(0.0)
	check(player.current_animation==&"Idle" and not hero._rifle.visible and not hero._pistol.visible,"Return to Idle with weapons hidden")
	game.world.impact({"type":"pulse","kind":game.b.HERO,"from":game.b.hero,"to":game.b.hero+Vector2(3.5,0)})
	game.world.sync(.15)
	check(player.current_animation==&"ShootRifle" and is_equal_approx(hero.rotation.y,PI/2),"Distant target triggers ShootRifle")
	check(hero._rifle.visible and not hero._pistol.visible,"Only rifle visible during ShootRifle")
	var mid_shot: float = player.current_animation_position
	game.world.sync(0.0)
	check(is_equal_approx(player.current_animation_position,mid_shot),"Pause holds ShootRifle pose")
	game.world.sync(.8)
	check(player.current_animation==&"Idle" and not hero._rifle.visible,"ShootRifle returns to Idle and hides rifle")
	game.world.impact({"type":"pulse","kind":game.b.HERO,"from":game.b.hero,"to":game.b.hero+Vector2(0,1.6)})
	game.world.sync(.12)
	check(player.current_animation==&"ShootPistol" and is_equal_approx(hero.rotation.y,0.0),"Close target triggers ShootPistol")
	check(hero._pistol.visible and not hero._rifle.visible,"Only pistol visible during ShootPistol")
	game.world.sync(.6)
	check(player.current_animation==&"Idle" and not hero._pistol.visible,"ShootPistol returns to Idle and hides pistol")

	game.load_map(4)
	hero = game.world.zelimkhan
	game.target = Vector2(-8,-.5)
	game.b.move_hero(game.target)
	game._process(2.3)
	check(game.world.ferry.visible and game.b.hero!=game.target,"Crossing the lake")
	check(hero.player.current_animation==&"Idle" and hero.position.is_equal_approx(game.world.ferry.position),"Stand in the moving boat")
	game._process(2.0)
	game.target = Vector2(6.2,1.9)
	game.b.move_hero(game.target)
	game._process(2.6)
	check(not game.world.ferry.visible and hero.player.current_animation==&"Run","Resume running on shore")
	game.free()
	if FileAccess.file_exists(path): DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	if not failed: print("Zelimkhan selection, animation, speed, pause and lake checks passed")
	quit(1 if failed else 0)
