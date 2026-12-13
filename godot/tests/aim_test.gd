extends SceneTree

var failed = false

func _initialize():
	run.call_deferred()

func check(ok, label):
	if not ok:
		failed = true
		push_error(label)

func run():
	var game = preload("res://main.tscn").instantiate()
	game.profile_path = "user://focus-%d.cfg"%OS.get_process_id()
	root.add_child(game)
	game.set_process(false)
	game.completed = 4
	game.hero_choice = 1
	game.load_map(4)
	game.action("start")
	game._process(0.5)
	var pad = game.world.project(game.b.map.pads[9])
	var center = game.world.project(Vector2.ZERO)
	for code in [Node.NOTIFICATION_APPLICATION_FOCUS_OUT, Node.NOTIFICATION_WM_WINDOW_FOCUS_OUT, Node.NOTIFICATION_APPLICATION_PAUSED]:
		game.action("jump")
		game.pointer(4,pad,true)
		check(game.aiming and game.pointers.has(4),"Pick a target before switching")
		var stamp = game.b.time
		game.notification(code)
		game._process(1.0)
		check(game.b.paused and not game.aiming and game.pointers.is_empty(),"Cancel aim and pending contact on blur %d"%code)
		game.notification(Node.NOTIFICATION_APPLICATION_FOCUS_IN)
		game.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_IN)
		game.pointer(4,pad,false)
		game._process(0.5)
		check(game.b.paused and game.b.time==stamp,"Wait for explicit unpause")
		check(game.selected<0 and game.b.mist_time==0 and game.b.cooldowns[1]<=0,"Lost release neither opens shop nor spends skill")
		game.pointer(-1,pad,true)
		game.pointer(-1,pad,false)
		check(game.selected==9,"First fresh click after focus opens shop")
		game.action("close")
		game.action("pause")
		game._process(0.3)
		check(game.b.time>stamp and not game.aiming,"Resume without aiming")
	game.action("jump")
	game.pointer(1,center,true)
	game.pointer(1,center,false)
	check(game.b.mist_time>0 and game.b.cooldowns[1]>0,"New roadblock after resume")
	for kind in 3:
		game.hero_choice = kind
		game.load_map(3)
		game.action("start")
		var skill_button = Vector2(1020,640)
		game.hud.hits.jump = Rect2(skill_button-Vector2(70,31),Vector2(140,62))
		var goal = Vector2(1.5,2.0)
		var point = game.world.project(goal)
		var focus = game.world.focus
		# A second finger can take over for camera control at any point.
		game.pointer(1,skill_button,true)
		game.motion(1,point)
		check(game.aiming and game.preview_point.distance_to(goal)<0.001,"Drag previews ground target")
		game.pointer(2,point+Vector2(12,10),true)
		game.pointer(2,point,false)
		game.motion(1,point+Vector2(10,10))
		game.pointer(1,point,false)
		check(not game.aiming and not game.preview_point.is_finite() and game.b.cooldowns[1]==0,
			"Pinch cannot trigger a skill")
		# Ignore releases over the initiating button or beyond the map.
		for discard in [skill_button, game.world.project(Vector2(17,0))]:
			game.pointer(3,skill_button,true)
			game.motion(3,point)
			game.pointer(3,discard,false)
			check(not game.aiming and game.b.cooldowns[1]==0,"Drop outside playable ground cancels")
		game.pointer(4,skill_button,true)
		game.motion(4,point)
		game.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_OUT)
		game.pointer(4,point,false)
		check(game.b.paused and not game.aiming and game.b.cooldowns[1]==0,"Blur during drag cancels")
		game.action("pause")
		game.pointer(5,skill_button,true)
		game.motion(5,point)
		check(game.world.focus==focus and game.b.cooldowns[1]==0,"No pan or cooldown during preview")
		game.pointer(5,point,false)
		var actual = [game.target,game.b.mist,game.b.beacon][kind]
		check(game.b.cooldowns[1]>0 and not game.aiming and actual.distance_to(goal)<0.001,
			"One release applies the skill at the previewed position")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(game.profile_path))
	game.free()
	if not failed: print("Focus, aim cancellation, idle release and next click passed")
	quit(1 if failed else 0)
