extends Node3D

const Battle = preload("res://battle.gd")
const World = preload("res://world.gd")
const Hud = preload("res://hud.gd")

const LEVELS = 3
var profile_path = "user://campaign.cfg"
var completed = 0
var save_error = false
var campaign = true
var aiming = false
var target = Vector2.ZERO
var b
var language = 0
var muted = false
var audio
var fresh = true
var world
var hud = Hud.new()
var level = 0
var speed = 1
var elapsed = 0.0
var selected = -1
var dialog = ""
var reward = 0
var toast = ""
var timeout = 0.0
var pointers = {}
var origin = Vector2.ZERO
var dragged = false

func t(key):
	return preload("res://words.gd").TEXT[key][language]

func _ready():
	var shade = ColorRect.new()
	add_child(shade)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	shade.material = ShaderMaterial.new()
	shade.material.shader = preload("res://vignette.gdshader")
	add_child(hud)
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.game = self
	get_viewport().size_changed.connect(resized)
	var prefs = ConfigFile.new()
	if prefs.load(profile_path) == OK:
		completed = clampi(int(prefs.get_value("game","completed",0)),0,LEVELS)
		language = clampi(int(prefs.get_value("game","language",0)),0,2)
		muted = bool(prefs.get_value("game","muted",false))
	load_map(mini(completed,LEVELS-1))
	if DisplayServer.get_name() != "headless":
		audio = preload("res://audio.gd").new()
		add_child(audio)
		audio.set_muted(muted)
	campaign = true

func save():
	var prefs = ConfigFile.new()
	prefs.set_value("game","completed",completed)
	prefs.set_value("game","language",language)
	prefs.set_value("game","muted",muted)
	save_error = prefs.save(profile_path) != OK or (OS.has_feature("web") and not OS.is_userfs_persistent())

func load_map(index):
	if world:
		remove_child(world)
		world.queue_free()
	campaign = false
	dialog = ""
	aiming = false
	level = index
	b = Battle.new(index)
	world = World.new()
	add_child(world)
	world.setup(index, b)
	target = b.hero
	speed = 1
	elapsed = 0.0
	selected = -1
	toast = ""
	hud.queue_redraw()

func resized():
	if portrait(): pointers.clear()
	if world: world.adjust_camera()
	hud.queue_redraw()

func message(key):
	toast = key
	timeout = 2.0
	hud.queue_redraw()

func sound(key, pan=0.0):
	if audio: audio.play_fx(key,pan)

func action(key):
	if key == "block" or (dialog != "" and dialog != key): return
	var purchased = false
	if key != "jump": aiming = false
	match key:
		"map0", "map1", "map2":
			var index = int(key[-1])
			if index > completed: return
			if index == level and (fresh or b.paused): campaign = false
			else: load_map(index)
			fresh = false
		"language":
			language = (language+1)%3
			save()
		"sound":
			muted = not muted
			if audio: audio.set_muted(muted)
			save()
		"menu":
			campaign = true
			dialog = ""
		"next":
			if b.state == "won" and level+1 < LEVELS: load_map(level+1)
		"again": load_map(level)
		"boost":
			if b.use_skill(0,b.hero): sound("skill")
		"jump":
			if not b.paused and b.state == "active" and b.cooldowns[1] <= 0:
				toast = ""
				aiming = not aiming
		"close": pass
		"start":
			if b.start_wave():
				toast = ""
				sound("wave")
		"speed": speed = 3 - speed
		"pause", "unpause": b.paused = not b.paused
		"help", "report": dialog = "" if dialog == key else key
		"build0", "build1", "build2": purchased = b.build(selected, int(key[-1]))
		"upgrade": purchased = b.upgrade(selected)
		"sell": purchased = b.sell(selected)
		_: return
	if key in ["map0","map1","map2","again","next"] and not b.paused:
		if level > 0: message("heroHint")
		elif completed==0: message("hint")
		if audio: audio.setup(level)
	if audio:
		audio.set_paused(dialog != "" or campaign or b.paused)
	if purchased:
		world.update_pad(selected)
		sound("build" if key.begins_with("build") else key)
	elif key.begins_with("build") or key == "upgrade":
		message("price")
		return
	elif key not in ["start","boost"]: sound("click")
	selected = -1
	hud.queue_redraw()

func tap(point):
	var key = hud.action_at(point)
	if key != "":
		action(key)
		return
	if campaign or dialog != "" or b.state in ["lost", "won"]: return
	var spot = world.unproject(point)
	var outside = absf(spot.x)>16 or absf(spot.y)>8
	if aiming:
		if outside:
			message("blocked")
			return
		if b.use_skill(1,spot):
			toast = ""
			target = b.hero
			sound("skill")
		aiming = false
		hud.queue_redraw()
		return
	var nearest = -1
	var distance = maxf(48.0, 40.0 * world.zoom)
	for i in b.map.pads.size():
		var p = b.map.pads[i]
		var d = world.project(p).distance_to(point)
		if b.towers.has(i):
			var top = world.project(p, 1.8)
			d = minf(d, Geometry2D.get_closest_point_to_segment(point, top, world.project(p)).distance_to(point))
		if d < distance:
			distance = d
			nearest = i
	if selected < 0 and nearest < 0 and level > 0 and not outside:
		target = spot
		b.move_hero(target)
	selected = nearest if selected != nearest else -1
	if selected >= 0:
		toast = ""
		sound("click")
	hud.queue_redraw()

func zoom_at(pos, ratio):
	if campaign or dialog != "": return
	var before = world.unproject(pos)
	world.zoom = clampf(world.zoom * ratio, 1.0, 2.6)
	world.adjust_camera()
	world.focus += before - world.unproject(pos)
	resized()

# Treat a multi-touch gesture as one interaction, even when fingers lift separately.
func pointer(id, pos, down):
	if down:
		if pointers.is_empty(): origin = pos
		pointers[id] = pos
		dragged = pointers.size() > 1
	elif pointers.has(id):
		pointers.erase(id)
		if not dragged and origin.distance_to(pos) < 10: tap(pos)

func motion(id, pos):
	if campaign or dialog != "" or not pointers.has(id): return
	var previous = pointers[id]
	pointers[id] = pos
	if not dragged and origin.distance_to(pos) < 10: return
	dragged = true
	if pointers.size() == 2:
		var other = pointers.values()[1 if pointers.keys()[0] == id else 0]
		zoom_at((other + pos) * 0.5, pos.distance_to(other) / maxf(1, previous.distance_to(other)))
	elif pointers.size() == 1:
		world.focus += world.unproject(previous) - world.unproject(pos)
		resized()

func portrait():
	var size = get_viewport().get_visible_rect().size
	return size.y > size.x

func _input(e):
	if not world or portrait(): return
	if e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_LEFT: pointer(-1, e.position, e.pressed)
		elif e.pressed and e.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
			zoom_at(e.position, 1.16 if e.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0/1.16)
	elif e is InputEventScreenTouch:
		if e.canceled: pointers.erase(e.index)
		else: pointer(e.index, e.position, e.pressed)
	elif e is InputEventMouseMotion:
		var key = hud.action_at(e.position)
		Input.set_default_cursor_shape(Input.CURSOR_ARROW if key in ["","block"] else Input.CURSOR_POINTING_HAND)
		motion(-1, e.position)
	elif e is InputEventScreenDrag: motion(e.index, e.position)
	elif e is InputEventKey and e.pressed and not e.echo:
		if campaign or b.state in ["won","lost"]: return
		match e.keycode:
			KEY_SPACE, KEY_ESCAPE:
				action(dialog if dialog != "" else ("close" if selected >= 0 or aiming else "pause"))
			KEY_TAB:
				if dialog != "help": action("report")
			KEY_ENTER, KEY_KP_ENTER:
				if dialog == "" and b.state=="ready" and not b.paused: action("start")
			KEY_F:
				if dialog == "": action("speed")
			KEY_R: zoom_at(get_viewport().get_visible_rect().size/2,0.25)

func _process(delta):
	if toast != "":
		timeout -= delta
		if timeout <= 0:
			toast = ""
			hud.queue_redraw()
	if not advance(delta): return
	for event in b.events:
		world.fx.impact(event)
		if event.type=="pulse": sound("pulse%d"%event.kind,event.from.x/16.0)
		else: sound("hit" if event.type=="kill" else "leak",event.pos.x/16.0)
	b.events.clear()
	world.sync()
	hud.queue_redraw()

func advance(delta):
	if campaign or dialog != "" or b.paused or portrait(): return false
	if b.state == "ready" and level > 0 and not b.hero.is_equal_approx(target):
		elapsed += delta * speed
		while elapsed >= Battle.STEP:
			b.tick()
			elapsed -= Battle.STEP
		return true
	if b.state != "active": return false
	var before = b.gold
	elapsed += delta * speed
	while elapsed >= Battle.STEP and b.state == "active":
		b.tick()
		elapsed -= Battle.STEP
	if b.state != "active":
		elapsed = 0
		selected = -1
		aiming = false
		if b.state == "won":
			completed = maxi(completed,level+1)
			save()
			sound("victory")
		elif b.state == "ready":
			reward = b.gold - before
			message("cleared")
		else: sound("loss")
	return true
