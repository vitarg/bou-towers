extends SceneTree

const Battle = preload("res://battle.gd")
const Hud = preload("res://hud.gd")
const Words = preload("res://words.gd")
var failed := false

func _initialize():
	run.call_deferred()

func check(ok, description):
	if not ok:
		failed = true
		push_error(description)

func run():
	var b = Battle.new(0)
	check(Hud.opening_advice(b)=="hint","Direct player to a pad")
	b.build(3,2)
	check(Hud.opening_advice(b)=="secondPad","Any first choice works")
	b.build(7,1)
	check(Hud.opening_advice(b)=="beginNow","Start once two are ready")
	b.paused = true
	check(Hud.opening_advice(b)=="","No prompt to start while paused")
	b.sell(7)
	b.upgrade(3)
	check(Hud.opening_advice(b)=="","No recommendation outside the budget")
	b.paused = false
	check(Hud.opening_advice(b)=="beginNow","Can start with one upgraded tower")
	b.sell(3)
	check(b.start_wave() and Hud.opening_advice(b)=="buildLive","Allow starting early and building later")
	b.paused = true
	check(Hud.opening_advice(b)=="hint","Show the pad on pause")
	b.build(2,1)
	check(Hud.opening_advice(b)=="","No distraction during battle")
	for key in ["hint","buildLive","secondPad","beginNow","junction","twoChiefs","heroHint","leylaHint","idrisHint","beaconPoint","nosave","mistPoint"]:
		for caption in Words.TEXT[key]:
			var lines = Hud.notice_lines(caption)
			check(" ".join(lines)==caption and lines.size()<=2,"Preserve all words")
			for line in lines:
				check(Hud.TEXT.get_string_size(line,0,-1,23).x<=510,"Full-size text for "+line)
	var original = OS.low_processor_usage_mode
	var game = preload("res://main.tscn").instantiate()
	game.profile_path = "user://tutorial-%d.cfg"%OS.get_process_id()
	root.add_child(game)
	game.set_process(false)
	game._process(0.01)
	check(OS.low_processor_usage_mode,"Do not redraw the static campaign")
	game.action("map0")
	game._process(0.01)
	check(not OS.low_processor_usage_mode,"Live scenery in preparation")
	game.message("restored")
	game.action("help")
	game._process(9)
	check(OS.low_processor_usage_mode,"Still guide")
	check(game.toast=="restored","Hidden toasts wait until the guide closes")
	game.action("help")
	game._process(3)
	check(game.toast=="","Visible message elapses")
	game.action("start")
	game._process(0.2)
	check(not OS.low_processor_usage_mode and game.b.time>0,"Running wave")
	game.action("pause")
	var t = game.b.time
	game._process(1)
	check(OS.low_processor_usage_mode and game.b.time==t,"Pause saves work")
	game.action("pause")
	game._process(0.2)
	check(not OS.low_processor_usage_mode and game.b.time>t,"Resume simulation")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(game.profile_path))
	game.free()
	check(OS.low_processor_usage_mode==original,"Restore initial render mode")
	if not failed: print("Opening advice and notice layout passed")
	quit(1 if failed else 0)
