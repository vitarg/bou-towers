extends SceneTree

var failed = false
var g

func _initialize():
	run.call_deferred()

func check(ok, description):
	if not ok:
		failed = true
		push_error(description)

func press(code, physical=0, ctrl=false, echo=false):
	var e = InputEventKey.new()
	e.keycode = code
	e.physical_keycode = physical
	e.pressed = true
	e.ctrl_pressed = ctrl
	e.echo = echo
	g._input(e)

func run():
	g = preload("res://main.tscn").instantiate()
	g.profile_path = "user://keys-%d.cfg"%OS.get_process_id()
	root.add_child(g)
	g.set_process(false)
	g.action("transfer")
	press(KEY_BACKSPACE)
	press(KEY_KP_1)
	press(KEY_0)
	press(KEY_M)
	check(g.transfer.digits=="10" and not g.muted,"Number row, keypad and no action behind transfer")
	g.go_back()
	check(g.campaign and g.dialog=="" and g.transfer.digits.is_empty(),"Back clears the code")
	press(KEY_ENTER)
	press(KEY_M)
	check(g.campaign and g.muted and g.b.state=="ready","Menu accepts sound only")
	g.action("map0")
	press(KEY_SPACE)
	g.selected = 2
	press(KEY_1,0,true)
	press(KEY_2,0,false,true)
	check(g.b.towers.is_empty() and g.selected==2,"Ignore modifiers and key repeat")
	press(KEY_1)
	g.selected = 2
	press(KEY_3)
	press(KEY_U)
	check(g.b.towers[2].kind==0 and g.b.towers[2].level==2 and g.b.paused,"Paused build and upgrade")
	press(KEY_H)
	g.action("keys")
	press(KEY_M)
	press(KEY_TAB)
	press(KEY_SPACE)
	check(g.dialog=="" and g.b.paused and g.muted,"No action through the keyboard guide")
	press(KEY_SPACE)
	press(KEY_ENTER)
	press(KEY_W)
	check(g.b.state=="active" and not g.aiming,"No target on first map")
	g.completed = 2
	g.load_map(1)
	g.action("heroes")
	g.action("hero1")
	press(KEY_ENTER)
	press(KEY_TAB)
	press(KEY_Q)
	check(g.dialog=="report" and g.b.post_time==0,"No skills over report")
	press(KEY_TAB)
	press(KEY_Q)
	press(KEY_W)
	check(g.b.post_time>0 and g.aiming,"Both skills")
	press(KEY_ESCAPE)
	press(KEY_ESCAPE)
	press(KEY_W)
	check(g.b.paused and not g.aiming,"Cancel, pause and block skills")
	press(KEY_UNKNOWN,KEY_F)
	check(g.speed==2,"Physical keys")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(g.profile_path))
	g.free()
	if not failed: print("Keyboard shortcuts passed")
	quit(1 if failed else 0)
