extends Node3D

const Battle = preload("res://battle.gd")
const World = preload("res://world.gd")
const Hud = preload("res://hud.gd")

const LEVELS = Battle.STAGE_COUNT
const CHAPTERS = 3
const Checkpoint = preload("res://checkpoint.gd")
var profile = preload("res://profile.gd").new()
var saves = {}
var transfer = preload("res://progress_menu.gd").new()
# In-memory pauses include the active wave and purchases. Only preparations
# are written to disk. A paused battle owns no render or sound nodes.
var paused_games = {}
var profile_path = "user://campaign.cfg"
var completed = 0
var improved = false
var first_win = false
var save_error = false
var campaign = true
var challenges = false
var aiming = false
var preview_point := Vector2.INF
var sliding_skill := false
var multitouch := false
var target = Vector2.ZERO
var b
var language = 0
var hero_choice = 0
var muted = false
var audio
var fresh = true
var world
var hud = Hud.new()
var level = 0
var speed = 1
var elapsed = 0.0
var selected = -1
var selection_point = Vector2.INF
var dialog = ""
var roads = preload("res://route_view.gd").new()
var reward = 0
var toast = ""
var timeout = 0.0
var pointers = {}
var origin = Vector2.ZERO
var dragged = false
var press_target = ""
var prior_window_mode := Window.MODE_WINDOWED
var prior_frame := Rect2i()
var desktop_size := Vector2i.ZERO
var prior_power_mode := OS.low_processor_usage_mode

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
	get_viewport().size_changed.connect(_viewport_changed)
	var prefs = profile.read(profile_path)
	completed = prefs.completed
	profile.best = prefs.best
	language = prefs.language
	muted = prefs.muted
	hero_choice = prefs.hero
	saves = prefs.saves
	save_error = prefs.failed or (OS.has_feature("web") and not OS.is_userfs_persistent())
	if OS.has_feature("pc") and DisplayServer.get_name()!="headless":
		if get_tree().current_scene==self: _setup_desktop_window(prefs.window_size)
		_scale_desktop_ui()
		get_window().size_changed.connect(_scale_desktop_ui, CONNECT_DEFERRED)
		get_window().dpi_changed.connect(_scale_desktop_ui)
	load_map(mini(completed,LEVELS-1))
	challenges = completed>=CHAPTERS
	if OS.has_feature("android"):
		get_tree().quit_on_go_back = false
	if DisplayServer.get_name() != "headless":
		audio = preload("res://audio.gd").new()
		add_child(audio)
		audio.set_muted(muted)
		if OS.has_feature("pc"):
			get_tree().auto_accept_quit = false
			get_window().close_requested.connect(close_game, CONNECT_ONE_SHOT)
	campaign = true

func _exit_tree():
	OS.low_processor_usage_mode = prior_power_mode

func _scale_desktop_ui():
	var window := get_window()
	# Keep the layout between 1280×720 and 1920×1080 in display points.
	# The 3D camera still uses the entire window at its native resolution.
	var stretch := Vector2(window.size) / Vector2(window.content_scale_size)
	var dpi := maxf(1.0,DisplayServer.screen_get_scale(window.current_screen))
	var factor := 1.0 / clampf(minf(stretch.x,stretch.y)/dpi,1.0,1.5)
	if not is_equal_approx(window.content_scale_factor,factor):
		window.content_scale_factor = factor

func _setup_desktop_window(saved: Vector2i):
	var window := get_window()
	# Respect the editor, explicit launch resolutions and fullscreen launches.
	if window.is_embedded() or window.mode!=Window.MODE_WINDOWED or window.size!=window.content_scale_size:
		return
	var area := DisplayServer.screen_get_usable_rect(window.current_screen)
	var available := area.size - (window.get_size_with_decorations() - window.size)
	# Zero means maximized. Re-evaluate the work area after a monitor change.
	if saved.x>0 and saved.y>0 and saved.x<=available.x and saved.y<=available.y:
		window.size = saved
		var title_bar := window.position - window.get_position_with_decorations()
		window.position = area.position + (available-saved)/2 + title_bar
		desktop_size = window.size
	else:
		window.mode = Window.MODE_MAXIMIZED
	# macOS reports a resize before the fullscreen mode change completes.
	window.size_changed.connect(_track_desktop_size, CONNECT_DEFERRED)
	tree_exiting.connect(_save_desktop_size.bind(desktop_size))

func _track_desktop_size():
	var window := get_window()
	# Fullscreen and minimized bounds must never replace the normal window size.
	# After F11 the old frame can be back before macOS reports it as maximized.
	var restored := prior_window_mode==Window.MODE_MAXIMIZED and window.size==prior_frame.size
	if window.mode==Window.MODE_MAXIMIZED or restored:
		desktop_size = Vector2i.ZERO
	elif window.mode==Window.MODE_WINDOWED:
		desktop_size = window.size

func _save_desktop_size(saved: Vector2i):
	if desktop_size==saved: return
	profile.settings.window_size = desktop_size
	if not profile.commit(profile_path,completed): push_warning("Не удалось сохранить размер окна")

func close_game():
	# Let the mixer release its playback buffers before shutting down.
	audio.set_muted(true)
	await get_tree().create_timer(0.1, true, false, true).timeout
	await get_tree().process_frame
	get_tree().quit()

func save():
	save_error = not profile.commit(profile_path,completed)
	if OS.has_feature("web") and not OS.is_userfs_persistent(): save_error = true
	if save_error: message("nosave")

func forget_wave():
	saves.erase(level)
	profile.slots[level] = null
	save()

func remember_wave():
	if b.state!="ready": return
	saves[level] = Checkpoint.capture(b,level,target)
	profile.slots[level] = saves[level]
	save()

func paused_battle(index):
	if level==index and b.paused: return b
	if paused_games.has(index): return paused_games[index].battle
	return null

func return_to_map(index):
	if index!=level and b.paused:
		paused_games[level] = {"battle":b, "target":target, "elapsed":elapsed,
			"speed":speed, "zoom":world.zoom, "focus":world.focus,
			"heading":world.ferry.rotation.y if world.ferry else 0.0}
	if index==level and b.paused:
		campaign = false
	elif paused_games.has(index):
		load_map(index,paused_games[index])
		paused_games.erase(index)
	elif saves.has(index):
		var restored = Checkpoint.restore(saves[index],completed)
		load_map(index,restored)
		if not restored.is_empty(): message("restored")
	elif fresh and index==level:
		campaign = false
	else:
		load_map(index)
	fresh = false

func load_map(index, restored = {}):
	cancel_gesture()
	if world:
		remove_child(world)
		world.queue_free()
	campaign = false
	dialog = ""
	aiming = false
	level = index
	b = Battle.new(index, hero_choice if Battle.hero_unlocked(hero_choice,completed) else 0) if restored.is_empty() else restored.battle
	world = World.new()
	add_child(world)
	world.setup(index, b)
	target = b.hero if restored.is_empty() else restored.target
	for pad in b.towers: world.update_pad(pad,false)
	speed = restored.get("speed",1)
	elapsed = restored.get("elapsed",0.0)
	if b.paused:
		world.zoom = restored.zoom
		world.focus = restored.focus
		if world.ferry: world.ferry.rotation.y = restored.heading
		world.adjust_camera()
		world.sync()
	selected = -1
	toast = ""
	hud.queue_redraw()

func cancel_gesture():
	if sliding_skill: aiming = false
	sliding_skill = false
	preview_point = Vector2.INF
	multitouch = false
	pointers.clear()
	press_target = ""
	if hud: hud.clear_preview()

func _viewport_changed():
	cancel_gesture()
	resized()

func resized():
	if world: world.adjust_camera()
	hud.queue_redraw()

func message(key):
	toast = key
	timeout = 2.0
	hud.queue_redraw()

func sound(key, pan=0.0):
	if audio: audio.play_fx(key,pan)

const DIALOG_LINKS = {
	"heroes": ["hero0","hero1","hero2"],
	"restart": ["again"],
	"help": ["keys"],
	"keys": ["help"],
	"routes": ["report","route0","route1"],
	"report": ["routes"],
}

func action(key):
	cancel_gesture()
	if key == "block": return
	if campaign and (key=="transfer" or dialog=="transfer"):
		transfer.act(self,key)
		return
	if dialog != "" and dialog != key and key not in DIALOG_LINKS.get(dialog,[]): return
	var purchased = false
	if key != "jump": aiming = false
	var map_key = key.begins_with("map") and key.substr(3).is_valid_int()
	match "map" if map_key else key:
		"chapters", "challenges":
			if not campaign: return
			challenges = key=="challenges"
		"map":
			if not map_key: return
			var index = int(key.substr(3))
			if index<0 or index>=LEVELS or index>completed: return
			return_to_map(index)
		"language":
			language = (language+1)%3
			profile.settings.language = language
			save()
		"sound":
			muted = not muted
			profile.settings.muted = muted
			if audio: audio.set_muted(muted)
			save()
		"menu":
			challenges = level >= CHAPTERS or (b.state=="won" and level+1==CHAPTERS)
			campaign = true
			dialog = ""
		"next":
			if b.state == "won" and level+1 < LEVELS: return_to_map(level+1)
		"retry":
			if b.state != "lost" or not saves.has(level): return
			return_to_map(level)
		"restart":
			dialog = "" if dialog=="restart" else "restart"
		"again":
			var hero = b.hero_kind
			forget_wave()
			load_map(level)
			b.hero_kind = hero
			world.sync_hero()
		"heroes":
			if level==0 or b.wave!=1 or b.state!="ready": return
			dialog = "heroes" if dialog=="" else ""
		"hero0", "hero1", "hero2":
			if dialog!="heroes" or b.wave!=1 or b.state!="ready" or level==0: return
			var choice = int(key[-1])
			if not Battle.hero_unlocked(choice,completed): return
			hero_choice = choice
			profile.settings.hero = choice
			b.hero_kind = choice
			world.sync_hero()
			dialog = ""
			message(hud.HEROES[choice].name+"Hint")
			remember_wave()
		"boost":
			if b.use_skill(0,b.hero):
				sound(hud.HEROES[b.hero_kind].skills[0], b.hero.x/32.0)
		"jump":
			if can_aim():
				toast = ""
				aiming = not aiming
		"close": pass
		"start":
			if b.state!="ready" or b.paused: return
			toast = ""
			remember_wave()
			if b.start_wave():
				sound("wave")
		"speed": speed = 3 - speed
		"pause", "unpause": b.paused = not b.paused
		"routes", "route0", "route1":
			if campaign or b.state in ["won","lost"]: return
			var route = 1 if key=="route1" else 0
			if route>=b.map.paths.size(): return
			if dialog!="routes":
				roads.open(world,route)
				dialog = "routes"
			elif key=="routes":
				roads.close(world)
				dialog = ""
			else: roads.index = route
		"help", "keys", "report":
			if dialog=="routes": roads.close(world)
			dialog = "" if dialog == key else key
		"build0", "build1", "build2": purchased = b.build(selected, int(key[-1]))
		"upgrade": purchased = b.upgrade(selected)
		"sell": purchased = b.sell(selected)
		_: return
	if map_key or key in ["again","next","retry"]:
		if save_error: message("nosave")
		elif toast=="" and not b.paused:
			if level > 0: message(hud.HEROES[b.hero_kind].name+"Hint")
		if audio: audio.setup(level)
	if audio:
		audio.set_paused(dialog != "" or campaign or b.paused)
	if purchased:
		world.update_pad(selected)
		remember_wave()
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
	hud.clear_preview()
	var spot = world.unproject(point)
	var outside = absf(spot.x)>16 or absf(spot.y)>8
	if aiming:
		preview_point = Vector2.INF
		if outside:
			message("blocked")
			return
		if b.use_skill(1,spot):
			toast = ""
			if not b.hero_kind: target = spot
			sound(hud.HEROES[b.hero_kind].skills[1], spot.x/32.0)
		aiming = false
		hud.queue_redraw()
		return
	var nearest = -1
	var distance = maxf(48.0, 40.0 * world.zoom) / get_window().content_scale_factor
	for i in b.map.pads.size():
		var p = b.map.pads[i]
		# Aim at the raised stone disk. Its ground point sits lower in perspective.
		var center = world.project(p,.18)
		var d = center.distance_to(point)
		if b.towers.has(i):
			var top = world.project(p, world.tower_height(i))
			var hit = Geometry2D.get_closest_point_to_segment(point, top, center)
			# A nearby pad takes priority over the upper floors in front of it.
			d = hit.distance_to(point) + .25 * hit.distance_to(center)
		if d < distance:
			distance = d
			nearest = i
	if selected < 0 and nearest < 0 and level > 0 and not outside:
		target = spot
		b.move_hero(target)
		remember_wave()
	selected = nearest if selected != nearest else -1
	if selected >= 0:
		selection_point = point
		toast = ""
		sound("click")
	hud.queue_redraw()

func can_aim():
	return not campaign and dialog=="" and level>0 and not b.paused and b.state=="active" and b.cooldowns[1]<=0

func preview_skill(pos):
	preview_point = Vector2.INF
	if not aiming or hud.action_at(pos)!="": return
	var point = world.unproject(pos)
	if absf(point.x)<=16 and absf(point.y)<=8: preview_point = point

func zoom_at(pos, ratio):
	if campaign or dialog != "": return
	var before = world.unproject(pos)
	world.zoom = clampf(world.zoom * ratio, 1.0, 2.6)
	world.adjust_camera()
	world.focus += before - world.unproject(pos)
	resized()
	if aiming and not multitouch: preview_skill(pos)

# Treat a multi-touch gesture as one interaction, even when fingers lift separately.
func pointer(id, pos, down):
	if down:
		if pointers.is_empty():
			origin = pos
			press_target = hud.action_at(pos)
			multitouch = false
			if aiming: preview_skill(pos)
		pointers[id] = pos
		dragged = pointers.size() > 1
		if dragged:
			multitouch = true
			if sliding_skill: aiming = false
			sliding_skill = false
			preview_point = Vector2.INF
			hud.clear_preview()
		elif selected>=0: hud.begin_preview(press_target)
	elif pointers.has(id):
		pointers.erase(id)
		preview_point = Vector2.INF
		if sliding_skill:
			sliding_skill = false
			preview_skill(pos)
			if can_aim() and preview_point.is_finite():
				tap(pos)
			else:
				aiming = false
				hud.queue_redraw()
			return
		var inspect = hud.hold_time>=hud.HOLD_TIME
		hud.clear_preview()
		# Never release onto a button that appeared under a stationary finger.
		if not dragged and not inspect and origin.distance_to(pos)<10 and press_target==hud.action_at(pos):
			tap(pos)

func motion(id, pos):
	if campaign or dialog != "" or not pointers.has(id): return
	var previous = pointers[id]
	pointers[id] = pos
	if not dragged and origin.distance_to(pos) < 10: return
	hud.clear_preview()
	dragged = true
	# Slide directly from the skill button, or adjust an armed skill on the
	# field. A second finger always takes over for the camera until both lift.
	if not multitouch and (press_target=="jump" or (aiming and press_target=="")) and can_aim():
		sliding_skill = true
		aiming = true
		toast = ""
		preview_skill(pos)
		hud.queue_redraw()
		return
	if pointers.size() == 2:
		var other = pointers.values()[1 if pointers.keys()[0] == id else 0]
		zoom_at((other + pos) * 0.5, pos.distance_to(other) / maxf(1, previous.distance_to(other)))
	elif pointers.size() == 1:
		world.focus += world.unproject(previous) - world.unproject(pos)
		resized()

func portrait():
	var size = get_viewport().get_visible_rect().size
	return size.y > size.x

func go_back():
	# Native Back unwinds one layer. Leaving a live game requires a pause.
	if dialog=="transfer":
		action("transfer")
	elif campaign:
		if challenges: action("chapters")
		else: get_tree().quit()
	elif dialog=="keys": action("help")
	elif dialog!="": action(dialog)
	elif selected>=0 or aiming: action("close")
	elif b.paused or b.state in ["won","lost"]: action("menu")
	else: action("pause")

func _notification(what):
	if what==NOTIFICATION_WM_GO_BACK_REQUEST and world:
		go_back()
		return
	if what==NOTIFICATION_WM_MOUSE_EXIT:
		preview_point = Vector2.INF
	if what not in [NOTIFICATION_APPLICATION_FOCUS_OUT, NOTIFICATION_APPLICATION_PAUSED,
			NOTIFICATION_WM_WINDOW_FOCUS_OUT]: return
	# A release can be lost when the OS switches tabs during a gesture.
	cancel_gesture()
	if campaign or not b or b.paused or b.state!="active": return
	b.paused = true
	aiming = false
	selected = -1
	if audio: audio.set_paused(true)
	hud.queue_redraw()

func _input(e):
	if not world: return
	if e is InputEventKey and e.pressed and not e.echo:
		shortcut(e)
		return
	if portrait(): return
	if e is InputEventMouseButton:
		if e.canceled:
			cancel_gesture()
			return
		if e.button_index == MOUSE_BUTTON_LEFT: pointer(-1, e.position, e.pressed)
		elif e.pressed and e.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
			zoom_at(e.position, 1.16 if e.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0/1.16)
	elif e is InputEventScreenTouch:
		if e.canceled: cancel_gesture()
		else: pointer(e.index, e.position, e.pressed)
	elif e is InputEventMouseMotion:
		var key = hud.action_at(e.position)
		if selected>=0 and pointers.is_empty(): hud.hover(key)
		if aiming and pointers.is_empty(): preview_skill(e.position)
		Input.set_default_cursor_shape(Input.CURSOR_ARROW if key in ["","block"] else Input.CURSOR_POINTING_HAND)
		motion(-1, e.position)
	elif e is InputEventScreenDrag: motion(e.index, e.position)

func shortcut(e: InputEventKey):
	# Physical key positions also work with the Russian keyboard layout.
	if e.ctrl_pressed or e.alt_pressed or e.meta_pressed or e.shift_pressed: return
	var code = e.physical_keycode if e.physical_keycode else e.keycode
	if code == KEY_F11 and OS.has_feature("pc"):
		var window = get_window()
		if window.mode in [Window.MODE_FULLSCREEN,Window.MODE_EXCLUSIVE_FULLSCREEN]:
			# The Dock is still hidden when macOS computes the maximized frame.
			if OS.has_feature("macos") and prior_window_mode==Window.MODE_MAXIMIZED:
				window.mode = Window.MODE_WINDOWED
				window.size = prior_frame.size
				window.position = prior_frame.position
			else:
				window.mode = prior_window_mode
		else:
			prior_window_mode = window.mode
			prior_frame = Rect2i(window.position,window.size)
			window.mode = Window.MODE_FULLSCREEN
		return
	if portrait(): return
	if dialog=="transfer":
		var key = transfer.shortcut(code)
		if key!="": action(key)
		return
	if dialog != "":
		if code in [KEY_ESCAPE,KEY_SPACE] or (code==KEY_TAB and dialog in ["report","routes"]):
			action(dialog)
		return
	if code == KEY_M:
		action("sound")
		return
	if campaign or b.state in ["won","lost"]: return
	match code:
		KEY_SPACE, KEY_ESCAPE: action("close" if selected >= 0 or aiming else "pause")
		KEY_TAB: action("report")
		KEY_ENTER, KEY_KP_ENTER:
			if b.state=="ready" and not b.paused: action("start")
		KEY_F: action("speed")
		KEY_R: zoom_at(get_viewport().get_visible_rect().size/2,0.25)
		KEY_H: action("help")
		KEY_1, KEY_2, KEY_3:
			if selected>=0 and not b.towers.has(selected): action("build%d"%(code-KEY_1))
		KEY_U:
			if b.towers.has(selected) and b.towers[selected].level<3: action("upgrade")
		KEY_Q, KEY_W:
			var skill = 0 if code==KEY_Q else 1
			if level>0 and b.state=="active" and not b.paused and b.cooldowns[skill]<=0:
				action("boost" if skill==0 else "jump")
				if aiming: preview_skill(get_viewport().get_mouse_position())

func _process(delta):
	hud.hold_preview(delta)
	var won_anim: bool = not campaign and dialog=="" and not portrait() and b.state=="won" and level>0 and world.zelimkhan!=null and world.zelimkhan.visible and (world.zelimkhan.player.current_animation!=&"Victory" or world.zelimkhan.celebrating())
	var still: bool = campaign or b.paused or dialog!="" or portrait() or (b.state in ["won","lost"] and not won_anim)
	world.set_process(not still)
	# Skip identical frames. Input, tweens and HUD changes still trigger a draw.
	if OS.low_processor_usage_mode != still:
		OS.low_processor_usage_mode = still
	if toast != "" and not campaign and dialog=="" and not portrait():
		timeout -= delta
		if timeout <= 0:
			var show_advice = toast in ["cleared","restored"] and b.state=="ready"
			toast = b.advice() if show_advice else ""
			timeout = 5.0
			hud.queue_redraw()
	if not advance(delta):
		# Idle, Boat and Victory stay animated when the simulation has no ticks.
		if not still and level>0: world.sync_hero(delta * (1.0 if b.state=="won" else speed))
		return
	for event in b.events:
		if event.type == "boss":
			sound("boss", event.pos.x/32.0)
			continue
		world.impact(event)
		if event.type=="pulse":
			var cue := "pulse%d"%event.kind
			if event.kind==Battle.HERO and b.hero_kind==0:
				var aboard: bool = world.ferry!=null and world.ferry.visible
				var moving: bool = not aboard and not b.hero.is_equal_approx(b._hero_goal)
				cue = "pistol" if World.Zelimkhan.is_pistol_shot(event.to-event.from,b.boost>0.0,moving) else "rifle"
			sound(cue,event.from.x/16.0)
		else: sound("hit" if event.type=="kill" else "leak",event.pos.x/16.0)
	b.events.clear()
	world.sync(delta * speed)
	hud.queue_redraw()

func advance(delta):
	if campaign or dialog != "" or b.paused or portrait(): return false
	if b.state == "ready" and level > 0 and not b.hero.is_equal_approx(target):
		elapsed += delta * speed
		while elapsed >= Battle.STEP:
			b.tick()
			elapsed -= Battle.STEP
		if b.hero.is_equal_approx(target): remember_wave()
		return true
	if b.state != "active": return false
	var before = b.gold
	elapsed += delta * speed
	while elapsed >= Battle.STEP and b.state == "active":
		b.tick()
		elapsed -= Battle.STEP
	if b.state != "active":
		elapsed = 0
		cancel_gesture()
		selected = -1
		aiming = false
		if b.state == "won":
			first_win = level>=completed
			var previous = profile.best.get(level,0)
			improved = previous>0 and b.hp>previous
			profile.best[level] = maxi(previous,b.hp)
			completed = maxi(completed,level+1)
			forget_wave()
			sound("victory")
		elif b.state == "ready":
			reward = b.gold - before
			message("cleared")
			sound("cleared")
			remember_wave()
		else: sound("loss")
	return true
